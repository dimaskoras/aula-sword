import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const checksum = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

export async function backup(label: string, data: Uint8Array, root?: string) {
  const dir = join(root ?? (await import('electron')).app.getPath('userData'), 'backups', 'hardware', label);
  await mkdir(dir, {recursive:true});
  const file = join(dir, Date.now() + '-' + randomUUID() + '.bin');
  const hash = checksum(data);
  await writeFile(file, data, { flag: 'wx', flush: true, mode: 0o600 });
  await writeFile(file + '.sha256', hash, { flag: 'wx', flush: true, mode: 0o600 });
  if (checksum(await readFile(file)) !== hash || await readFile(file + '.sha256', 'utf8') !== hash) {
    throw Error('Backup verification failed');
  }
  return file;
}

// A timeout is not proof of failure. Re-read before deciding whether rollback is needed.
export async function transaction(label: string, before: Uint8Array, next: Uint8Array,
  read: () => Promise<Uint8Array>, write: (data: Buffer) => Promise<void>, root?: string) {
  const old = Buffer.from(before), target = Buffer.from(next);
  if (!old.length || old.length !== target.length) throw Error('Invalid settings block');
  if (old.equals(target)) return;
  await backup(label, old, root);
  if (!old.equals(await read())) throw Error('Device changed since backup');
  try {
    await write(target);
    if (!target.equals(await read())) throw Error('Read-back mismatch');
  } catch (error) {
    try {
      const current = await read().catch(() => null);
      if (!current || !old.equals(current)) {
        await write(old);
        if (!old.equals(await read())) throw Error('Rollback mismatch');
      }
    } catch { throw Error('Rollback unconfirmed. Stop and restore the backup.'); }
    throw error;
  }
}

export interface HardwareBlock {
  before: Uint8Array;
  after: Uint8Array;
  read: () => Promise<Uint8Array>;
  write: (data: Uint8Array) => Promise<void>;
}

/** Caller holds the device lock. A backup contains the blocks in commit order. */
export async function hardwareTransaction(label: string, blocks: HardwareBlock[], root?: string): Promise<void> {
  const pages = blocks.map(block => ({ ...block, before: Buffer.from(block.before), after: Buffer.from(block.after) }));
  if (pages.some(p => !p.before.length || p.before.length !== p.after.length)) throw Error('Invalid settings block');
  if (pages.every(p => p.before.equals(p.after))) return;
  const file = await backup(label, Buffer.concat(pages.map(p => p.before)), root);
  for (const p of pages) {
    if (!p.before.equals(await p.read())) throw Error('Device changed since backup');
  }

  const attempted: typeof pages = [];
  try {
    for (const p of pages) {
      if (p.before.equals(p.after)) continue;
      attempted.push(p);
      await p.write(p.after);
    }
    for (const p of pages) {
      if (!p.after.equals(await p.read())) throw Error('Read-back mismatch');
    }
  } catch (error) {
    try {
      // Reconcile every affected bank before rollback. Stop if the device cannot be read.
      const current = [];
      for (const p of pages) current.push({ p, bytes: await p.read() });
      for (const { p, bytes } of current.reverse()) {
        if (attempted.includes(p) && !p.before.equals(bytes)) await p.write(p.before);
      }
      for (const p of pages) {
        if (!p.before.equals(await p.read())) throw Error('Rollback mismatch');
      }
    } catch {
      throw Error(`UNKNOWN: hardware rollback unconfirmed. Backup: ${file}`);
    }
    throw error;
  }
}

export type PacketPort = Pick<import('./transport').HidPort, 'write' | 'nextInput'>;

export class Exchange {
  private tail: Promise<unknown> = Promise.resolve();
  constructor(private port: PacketPort, private timeout = 600) {}
  request(report: number, data: Uint8Array, match: (reply: Buffer) => boolean, readOnly = false) {
    const run = async () => {
      for (let attempt = 0; attempt < (readOnly ? 2 : 1); attempt++) {
        const deadline = Date.now() + this.timeout;
        await this.port.write(report, data);
        while (Date.now() < deadline) {
          const reply = await this.port.nextInput(Math.max(1, deadline - Date.now()));
          if (!reply) break;
          if (match(reply)) return reply;
        }
      }
      throw Error('HID timeout');
    };
    const result = this.tail.then(run, run);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
