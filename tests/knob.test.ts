import { afterEach, expect, it, vi } from 'vitest';
import { knobGesture } from '@shared/knob';
import { knobAction } from '../src/main/knobActions';
import { KnobPair } from '../src/main/knobPair';

afterEach(() => vi.useRealTimers());

it('recognizes the three recorded USB and receiver reports and ignores release', () => {
  for (const [prefix, link] of [[3, 'usb'], [1, '2.4g']] as const) {
    for (const [usage, gesture] of [[0xe2, 'press'], [0xea, 'left'], [0xe9, 'right']] as const) {
      expect(knobGesture(Uint8Array.of(prefix, usage, 0), link)).toBe(gesture);
    }
    expect(knobGesture(Uint8Array.of(prefix, 0, 0), link)).toBeUndefined();
  }
  expect(knobGesture(Uint8Array.of(1, 0xe2, 0), 'usb')).toBeUndefined();
});

it('matches in both arrival orders, consumes one report at a time and passes unrelated keys through', () => {
  vi.useFakeTimers();
  const pair = new KnobPair();
  const first = vi.fn(), unrelated = vi.fn(), second = vi.fn();
  pair.physical('press');
  pair.intercepted('press', first);
  pair.intercepted('press', unrelated);
  pair.intercepted('right', second);
  pair.physical('right');
  expect(first).toHaveBeenCalledExactlyOnceWith(true);
  expect(second).toHaveBeenCalledExactlyOnceWith(true);
  vi.advanceTimersByTime(60);
  expect(unrelated).toHaveBeenCalledExactlyOnceWith(false);
});

it('releases pending stock actions when the keyboard disconnects', () => {
  vi.useFakeTimers();
  const pair = new KnobPair();
  const delivered = vi.fn();
  pair.intercepted('left', delivered);
  pair.reset();
  vi.runAllTimers();
  expect(delivered).toHaveBeenCalledExactlyOnceWith(false);
});

it('maps play/pause, modified keys, defaults and single-shot macros', () => {
  expect(knobAction({type:'media',usage:0xcd},[])).toEqual(['key 179 1','key 179 3']);
  expect(knobAction({type:'key',code:6,mods:1},[])).toEqual(['key 162 0','key 67 0','key 67 2','key 162 2']);
  expect(knobAction({type:'default'},[])).toBeUndefined();
  expect(knobAction({type:'macro',index:0,mode:0},[{id:'test',name:'test',steps:[{kind:'KEY_DOWN',code:4}]}]))
    .toEqual(['key 65 0','key 65 2']);
});
