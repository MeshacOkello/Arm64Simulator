/**
 * ARM64 CPU Core
 * Full register and flag emulation (NZCV) for assembly-level execution
 * 31 general-purpose registers (X0-X30), SP, PC, LR
 */

import type { CPUState, NZCVFlags } from './types';

/** Create initial NZCV flags */
export function createNZCV(): NZCVFlags {
  return { N: false, Z: false, C: false, V: false };
}

/** Create fresh CPU state */
export function createCPUState(): CPUState {
  const X = new Array<bigint>(31);
  for (let i = 0; i < 31; i++) X[i] = 0n;
  return {
    X,
    SP: 0x00080000n, // Stack top
    PC: 0n,
    LR: 0n,
    NZCV: createNZCV(),
    cycles: 0,
    halted: false,
  };
}

/** Update NZCV from 64-bit result (for ADDS, SUBS, etc.) */
export function updateNZCV64(
  _flags: NZCVFlags,
  result: bigint,
  carry: boolean,
  overflow: boolean
): NZCVFlags {
  return {
    N: (result & 0x8000000000000000n) !== 0n,
    Z: result === 0n,
    C: carry,
    V: overflow,
  };
}

/** Update NZCV from 32-bit result */
export function updateNZCV32(
  _flags: NZCVFlags,
  result: number,
  carry: boolean,
  overflow: boolean
): NZCVFlags {
  return {
    N: (result & 0x80000000) !== 0,
    Z: result === 0,
    C: carry,
    V: overflow,
  };
}

/** Deep clone CPU state for cycle-accurate history */
export function cloneState(state: CPUState): CPUState {
  return {
    X: [...state.X],
    SP: state.SP,
    PC: state.PC,
    LR: state.LR,
    NZCV: { ...state.NZCV },
    cycles: state.cycles,
    lastInstruction: state.lastInstruction,
    halted: state.halted,
  };
}
