import { transaction } from './transaction';
import type { HidPort } from './transport';
import {
  READ_CONFIG,
  READ_BATTERY,
  REPORT_SIZE,
  decodeConfig,
  encodeWrite,
  answers,
  type YjxMouseConfig,
} from '../../shared/yjx';

export async function yjx(port: HidPort, action: { type: 'yjx'; config?: YjxMouseConfig } | { type: 'battery' }) {
  async function request(bytes: readonly number[] | Uint8Array) {
    const packet = Buffer.alloc(REPORT_SIZE);
    packet.set(bytes);
    port.flushInput();
    await port.write(0, packet);
    const deadline = Date.now() + 1500;
    while (Date.now() < deadline) {
      let reply = await port.nextInput(Math.max(1, deadline - Date.now()));
      if (!reply) break;
      if (reply.length === 65 && reply[0] === 0) reply = reply.subarray(1);
      if (answers(reply, [...packet])) return reply;
    }
    throw Error('YJX device did not answer');
  }
  if (action.type === 'battery') {
    const reply = await request(READ_BATTERY);
    if (reply.length < 9 || reply[8] > 100) throw Error('Battery unavailable');
    return reply[8];
  }
  let read = await request(READ_CONFIG);
  if (action.config) {
    // Preserve all unrecognized bytes and only write supported settings.
    const packet = encodeWrite(read, action.config);
    const snapshot = (data: Buffer) => Buffer.from(encodeWrite(data, decodeConfig(data)));
    await transaction('YJX', snapshot(read), packet,
      async () => snapshot(await request(READ_CONFIG)), async data => { await request(data); });
    read = await request(READ_CONFIG);
  }
  return decodeConfig(read);
}
