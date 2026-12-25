import * as P from '../../shared/protocols/incott';

// SC900 query replies encode these fields in the same positions as the SET report.
// Re-encode only reversible settings. Never turn an unknown reply into a write.
export function incottSnapshot(target: Uint8Array, reply: Uint8Array | null) {
  const cmd = target[1] | 0x80;
  const sub = target[2];
  if (!reply || reply.length < 9 || !P.frameMatches(reply, cmd, P.SUB_ECHOING.includes(cmd) ? sub : null))
    throw Error('No SC900 baseline');
  switch (cmd) {
    case P.CMD.Q_POLLING: {
      const hz = P.decodePolling(reply);
      if (hz) return P.setPolling(hz);
      break;
    }
    case P.CMD.Q_DPI_VALUE: {
      const value = P.decodeDpiStage(reply, sub, 0);
      if (value && !target[8]) return P.setDpiStage(sub, value);
      break;
    }
    case P.CMD.Q_DPI_CYCLE: {
      const cycle = P.decodeDpiCycle(reply);
      if (cycle) return P.setDpiCycle(cycle.count, cycle.active, cycle.ledEffect, cycle.extra);
      break;
    }
    case P.CMD.Q_BUTTON: {
      const value = P.decodeButtonCode(reply, sub);
      if (sub < P.BUTTON_COUNT && value !== null) return P.setButton(sub, value);
      break;
    }
    case P.CMD.Q_SENSOR: {
      if (sub === P.SUB.LOD && P.decodeLiftOff(reply) != null) return P.setLiftOff(P.decodeLiftOff(reply)!);
      if (sub === P.SUB.PERFORMANCE && P.decodePerformance(reply) != null) return P.setPerformance(reply[3]);
      if ([2,3,4].includes(sub) && P.decodeToggle(reply, sub) != null) return P.setToggle(sub, !!reply[3]);
      break;
    }
    case P.CMD.Q_TIMING: {
      if (sub === P.SUB.DEBOUNCE && P.decodeDebounce(reply) != null) return P.setDebounce(reply[3]);
      if (sub === P.SUB.SLEEP) return P.setSleep(P.decodeSleep(reply)!);
      if (sub === P.SUB.FIRE_KEY && reply[3] <= 3) return P.setFireKey(reply[3], reply[4]);
    }
  }
  throw Error('NOT_SUPPORTED: SC900 setting cannot be restored');
}
