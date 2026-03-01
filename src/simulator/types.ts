/**
 * ARM64 CPU Simulator - Type Definitions
 * High-fidelity type system for cycle-accurate state representation
 */

/** Memory segment identifiers */
export type MemorySegment = 'stack' | 'heap' | 'bss' | 'rodata' | 'code';

/** NZCV condition flags - bits [31:28] of PSTATE */
export interface NZCVFlags {
  /** N - Negative: result was negative */
  N: boolean;
  /** Z - Zero: result was zero */
  Z: boolean;
  /** C - Carry: unsigned overflow/carry */
  C: boolean;
  /** V - Overflow: signed overflow */
  V: boolean;
}

/** Full CPU state - 100% state transparency */
export interface CPUState {
  /** General-purpose registers X0-X30 (64-bit) */
  X: bigint[];
  /** Stack pointer */
  SP: bigint;
  /** Program counter */
  PC: bigint;
  /** Link register (X30) - also in X[30] */
  LR: bigint;
  /** Condition flags */
  NZCV: NZCVFlags;
  /** Execution cycle count for cycle-accurate simulation */
  cycles: number;
  /** Last executed instruction (for debugging) */
  lastInstruction?: string;
  /** Halted state */
  halted: boolean;
}

/** Decoded instruction representation */
export interface DecodedInstruction {
  /** Instruction mnemonic */
  mnemonic: string;
  /** Operands as strings */
  operands: string[];
  /** Raw 32-bit encoding */
  encoding: number;
  /** Memory address of instruction */
  address: bigint;
  /** Instruction size in bytes (4 for ARM64) */
  size: number;
}

/** Memory region with bounds */
export interface MemoryRegion {
  segment: MemorySegment;
  start: bigint;
  end: bigint;
  size: number;
}

/** Single memory cell for inspection */
export interface MemoryCell {
  address: bigint;
  value: number;
  segment: MemorySegment;
}

/** Execution step result */
export interface ExecutionStep {
  /** State before execution */
  stateBefore: CPUState;
  /** State after execution */
  stateAfter: CPUState;
  /** Decoded instruction */
  instruction: DecodedInstruction;
  /** Cycles consumed */
  cycles: number;
}
