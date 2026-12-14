import type { KnobGesture } from '@shared/knob';

const MATCH_MS = 55;

/** Each physical HID report can identify at most one Windows media-key event. */
export class KnobPair {
  private raw: { gesture: KnobGesture; when: number }[] = [];
  private hooks: { gesture: KnobGesture; when: number; deadline: ReturnType<typeof setTimeout>; deliver: (confirmed: boolean) => void }[] = [];

  physical(gesture: KnobGesture) {
    const now = performance.now();
    const index = this.hooks.findIndex(event => event.gesture === gesture && now - event.when < MATCH_MS);
    if (index >= 0) {
      const [event] = this.hooks.splice(index, 1);
      clearTimeout(event.deadline);
      event.deliver(true);
      return;
    }
    this.raw = this.raw.filter(event => now - event.when < MATCH_MS);
    this.raw.push({ gesture, when: now });
  }

  intercepted(gesture: KnobGesture, deliver: (confirmed: boolean) => void) {
    const now = performance.now();
    this.raw = this.raw.filter(event => now - event.when < MATCH_MS);
    const index = this.raw.findIndex(event => event.gesture === gesture);
    if (index >= 0) {
      this.raw.splice(index, 1);
      deliver(true);
      return;
    }
    const event = {
      gesture,
      when: now,
      deliver,
      deadline: setTimeout(() => {
        this.hooks = this.hooks.filter(item => item !== event);
        deliver(false);
      }, MATCH_MS),
    };
    this.hooks.push(event);
  }

  reset() {
    this.raw = [];
    const hooks = this.hooks.splice(0);
    for (const event of hooks) {
      clearTimeout(event.deadline);
      event.deliver(false);
    }
  }
}
