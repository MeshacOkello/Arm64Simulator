/**
 * ARM64 Deterministic Execution Engine
 * Cycle-accurate state transitions for high-fidelity simulation
 */

import { Memory } from './memory';
import { createCPUState, cloneState, updateNZCV64 } from './cpu';
import { decodeInstruction } from './decoder';
import type { CPUState, ExecutionStep } from './types';

function bits(insn: number, hi: number, lo: number): number {
  return (insn >>> lo) & ((1 << (hi - lo + 1)) - 1);
}

function signExtend(val: number, bits: number): number {
  const m = 1 << (bits - 1);
  return (val ^ m) - m;
}

/** Check condition code against NZCV */
function checkCondition(cond: number, nzcv: { N: boolean; Z: boolean; C: boolean; V: boolean }): boolean {
  const { N, Z, C, V } = nzcv;
  switch (cond) {
    case 0: return Z;           // EQ
    case 1: return !Z;          // NE
    case 2: return C;           // CS/HS
    case 3: return !C;         // CC/LO
    case 4: return N;           // MI
    case 5: return !N;          // PL
    case 6: return V;           // VS
    case 7: return !V;          // VC
    case 8: return C && !Z;     // HI
    case 9: return !C || Z;     // LS
    case 10: return N === V;    // GE
    case 11: return N !== V;    // LT
    case 12: return !Z && (N === V); // GT
    case 13: return Z || (N !== V);  // LE
    case 14: return true;      // AL
    default: return false;
  }
}

export class Executor {
  private memory: Memory;
  private state: CPUState;

  constructor(memory: Memory) {
    this.memory = memory;
    this.state = createCPUState();
  }

  getState(): CPUState {
    return cloneState(this.state);
  }

  getMemory(): Memory {
    return this.memory;
  }

  /** Load program and set PC */
  loadProgram(code: Uint8Array, entryPoint = 0n): void {
    this.memory.loadCode(code);
    this.state.PC = entryPoint;
    this.state.X[30] = 0n; // LR = 0 so top-level RET halts
    this.state.halted = false;
  }

  /** Reset CPU to initial state */
  reset(): void {
    this.state = createCPUState();
    this.state.SP = 0x00080000n;
  }

  /** Execute single instruction - returns step result for debugging */
  step(): ExecutionStep | null {
    if (this.state.halted) return null;

    const stateBefore = cloneState(this.state);
    const addr = this.state.PC;

    const encoding = this.memory.read32(addr);
    const enc = encoding >>> 0; // ensure unsigned 32-bit
    const decoded = decodeInstruction(encoding, addr);

    let cycles = 1;
    this.state.lastInstruction = `${decoded.mnemonic} ${decoded.operands.join(', ')}`;

    const Rd = bits(encoding, 4, 0);
    const Rn = bits(encoding, 9, 5);
    const Rm = bits(encoding, 20, 16);
    const imm12 = bits(encoding, 21, 10);
    const imm19 = bits(encoding, 23, 5);
    const imm26 = bits(encoding, 25, 0);
    const op0 = bits(encoding, 31, 25);
    const op0_2 = bits(encoding, 24, 23);

    /** XZR (r=31) reads as 0; X has indices 0-30 */
    const getX = (r: number) => (r === 31 ? 0n : this.state.X[r]);
    /** Base register for load/store: Rn=31 means SP */
    const getBase = (r: number) => (r === 31 ? this.state.SP : this.state.X[r]);
    /** Write to Rd or SP when Rd=31 */
    const setRd = (r: number, val: bigint) => {
      if (r === 31) this.state.SP = val & 0xffffffffffffffffn;
      else this.state.X[r] = val & 0xffffffffffffffffn;
    };

    // SVC - halt (check before data processing; SVC encoding matches SUB pattern)
    if (((encoding & 0xffe0001f) >>> 0) === 0xd4000001) {
      this.state.halted = true;
      this.state.PC += 4n;
    }
    // MOVZ (op 0xd28)
    else if (((enc & 0xff800000) >>> 0) === (0xd2800000 >>> 0)) {
      const imm16 = BigInt(bits(enc, 20, 5));
      const hw = bits(enc, 22, 21);
      const shift = hw * 16;
      this.state.X[Rd] = (imm16 << BigInt(shift)) & 0xffffffffffffffffn;
      this.state.PC += 4n;
    }
    // MOVK (op 0xf2a)
    else if (((enc & 0xff800000) >>> 0) === (0xf2800000 >>> 0)) {
      const imm16 = BigInt(bits(enc, 20, 5));
      const hw = bits(enc, 22, 21);
      const shift = hw * 16;
      const mask = 0xffffn << BigInt(shift);
      const insert = imm16 << BigInt(shift);
      this.state.X[Rd] = (this.state.X[Rd] & ~mask) | insert;
      this.state.PC += 4n;
    }
    // RET (BR Xn) - check early; halt when target is 0, self, or outside code
    else if (((enc & 0xfffffc1f) >>> 0) === (0xd65f0000 >>> 0)) {
      const target = this.state.X[Rn];
      const codeSize = BigInt(this.memory.getCodeSize());
      const inCode = target >= 0n && target < codeSize;
      if (target === 0n || target === addr || !inCode) {
        this.state.halted = true;
      }
      this.state.PC = target;
      cycles = 1;
    }
    // LDR/STR (unsigned offset) - must be before SUB immediate (encoding overlap)
    // Match 0x39 (V=0) and 0xf9 (V=1) - both mask to 0x39 with 0x3b
    else if (((encoding & 0x3b000000) >>> 0) === 0x39000000) {
      const size = bits(encoding, 31, 30);
      const opc = bits(encoding, 23, 22);
      const scale = size === 0 ? 1 : size === 1 ? 2 : size === 2 ? 4 : 8; // 8/16/32/64-bit
      const offset = BigInt(imm12 * scale);
      const base = getBase(Rn);
      const addr = base + offset;
      if ((opc & 1) === 1) {
        if (Rd !== 31) this.state.X[Rd] = this.memory.read64(addr);
      } else {
        const val = Rd === 31 ? 0n : this.state.X[Rd];
        this.memory.write64(addr, val);
      }
      this.state.PC += 4n;
      cycles = 2;
    }
    // B (unconditional) - must be before ADDI (encoding overlap)
    else if (((encoding & 0xfc000000) >>> 0) === 0x14000000) {
      const offset = BigInt(signExtend(imm26 << 2, 28));
      this.state.PC = addr + 4n + offset;
      cycles = 1;
    }
    // BL - must be before ADDI (encoding overlap)
    else if (((encoding & 0xfc000000) >>> 0) === 0x94000000) {
      this.state.X[30] = addr + 4n; // LR
      this.state.LR = addr + 4n;
      const offset = BigInt(signExtend(imm26 << 2, 28));
      this.state.PC = addr + 4n + offset;
      cycles = 1;
    }
    // MUL (MADD with Ra=XZR) - must be before ADDI (encoding overlap)
    else if (((encoding & 0xffe0fc00) >>> 0) === (0x9b007c00 >>> 0)) {
      const Ra = bits(encoding, 14, 10);
      if (Ra === 31) {
        this.state.X[Rd] = (getX(Rn) * getX(Rm)) & 0xffffffffffffffffn;
        this.state.PC += 4n;
      }
    }
    // Data processing - immediate (ADDI, ADDS, SUBI, SUBS)
    else if ((op0 & 0b1111000) === 0b1001000) {
      const imm = signExtend(imm12, 12);
      // Rn=31: XZR (0) when Rd!=31, else SP
      const rnVal = (Rn === 31 && Rd === 31) ? this.state.SP : (Rn === 31 ? 0n : getX(Rn));
      if (op0_2 === 0b00) {
        setRd(Rd, rnVal + BigInt(imm));
      } else if (op0_2 === 0b01) {
        const result = rnVal + BigInt(imm);
        const res = result & 0xffffffffffffffffn;
        setRd(Rd, res);
        const carry = result !== res;
        const overflow = ((rnVal ^ BigInt(imm)) >= 0n) && ((rnVal ^ res) < 0n);
        this.state.NZCV = updateNZCV64(this.state.NZCV, res, carry, overflow);
      } else if (op0_2 === 0b10) {
        setRd(Rd, rnVal - BigInt(imm));
      } else if (op0_2 === 0b11) {
        const result = rnVal - BigInt(imm);
        const res = result & 0xffffffffffffffffn;
        setRd(Rd, res);
        const carry = rnVal >= BigInt(imm);
        const overflow = ((rnVal ^ BigInt(imm)) >= 0n) && ((rnVal ^ res) < 0n);
        this.state.NZCV = updateNZCV64(this.state.NZCV, res, carry, overflow);
      }
      this.state.PC += 4n;
      cycles = 1;
    }
    // Data processing - immediate (SUBI, SUBS, CMP)
    else if ((op0 & 0b1111000) === 0b1101000 || (op0 & 0b1111000) === 0b1111000) {
      const imm = signExtend(imm12, 12);
      const rnVal = (Rn === 31 && Rd === 31) ? this.state.SP : (Rn === 31 ? 0n : getX(Rn));
      if (Rd === 31 && Rn !== 31) {
        // CMP: SUBS XZR, Xn, #imm - only update NZCV, never write to SP
        const result = rnVal - BigInt(imm);
        const res64 = result & 0xffffffffffffffffn;
        const carry = rnVal >= BigInt(imm);
        const overflow = ((rnVal ^ BigInt(imm)) >= 0n) && ((rnVal ^ res64) < 0n);
        this.state.NZCV = updateNZCV64(this.state.NZCV, res64, carry, overflow);
      } else if (op0_2 === 0b10) {
        setRd(Rd, rnVal - BigInt(imm));
      } else if (op0_2 === 0b11) {
        const result = rnVal - BigInt(imm);
        const res = result & 0xffffffffffffffffn;
        setRd(Rd, res);
        const carry = rnVal >= BigInt(imm);
        const overflow = ((rnVal ^ BigInt(imm)) >= 0n) && ((rnVal ^ res) < 0n);
        this.state.NZCV = updateNZCV64(this.state.NZCV, res, carry, overflow);
      }
      this.state.PC += 4n;
      cycles = 1;
    }
    // MOV (ORR)
    else if ((encoding & 0x7f800000) === 0x2a000000) {
      this.state.X[Rd] = getX(Rm);
      this.state.PC += 4n;
    }
    // ADD/ADDS (register)
    else if ((encoding & 0x7f200000) === 0x0b000000) {
      const S = bits(encoding, 29, 29);
      const result = getX(Rn) + getX(Rm);
      this.state.X[Rd] = result & 0xffffffffffffffffn;
      if (S) {
        const carry = result !== this.state.X[Rd];
        const overflow = ((getX(Rn) ^ getX(Rm)) >= 0n) && ((getX(Rn) ^ this.state.X[Rd]) < 0n);
        this.state.NZCV = updateNZCV64(this.state.NZCV, this.state.X[Rd], carry, overflow);
      }
      this.state.PC += 4n;
    }
    // SUB/SUBS (register) - match both SUB (0x4b) and SUBS (0x6b)
    else if (((encoding & 0x7f200000) === 0x4b000000) || ((encoding & 0x7f200000) === 0x6b000000)) {
      const S = bits(encoding, 29, 29);
      const result = getX(Rn) - getX(Rm);
      this.state.X[Rd] = result & 0xffffffffffffffffn;
      if (S) {
        const carry = getX(Rn) >= getX(Rm);
        const overflow = ((getX(Rn) ^ getX(Rm)) < 0n) && ((getX(Rn) ^ this.state.X[Rd]) < 0n);
        this.state.NZCV = updateNZCV64(this.state.NZCV, this.state.X[Rd], carry, overflow);
      }
      this.state.PC += 4n;
    }
    // AND/ORR/EOR
    else if ((encoding & 0x7f800000) === 0x0a000000) {
      const opc = bits(encoding, 30, 29);
      const rnVal = getX(Rn);
      const rmVal = getX(Rm);
      if (opc === 0) this.state.X[Rd] = rnVal & rmVal;
      else if (opc === 1) this.state.X[Rd] = rnVal | rmVal;
      else this.state.X[Rd] = rnVal ^ rmVal;
      this.state.PC += 4n;
    }
    // CMP
    else if (((encoding & 0xffe0fc1f) >>> 0) === 0xeb00001f) {
      const result = getX(Rn) - getX(Rm);
      const res64 = result & 0xffffffffffffffffn;
      const carry = getX(Rn) >= getX(Rm);
      const overflow = ((getX(Rn) ^ getX(Rm)) < 0n) && ((getX(Rn) ^ res64) < 0n);
      this.state.NZCV = updateNZCV64(this.state.NZCV, res64, carry, overflow);
      this.state.PC += 4n;
    }
    // B.cond
    else if ((encoding & 0xff000010) === 0x54000000) {
      const cond = bits(encoding, 3, 0);
      const offset = BigInt(signExtend(imm19 << 2, 21));
      if (checkCondition(cond, this.state.NZCV)) {
        this.state.PC = addr + 4n + offset;
      } else {
        this.state.PC = addr + 4n;
      }
      cycles = 1;
    }
    // CBZ
    else if ((encoding & 0x7e000000) === 0x34000000) {
      const op = bits(encoding, 24, 24);
      const Rt = bits(encoding, 4, 0);
      const offset = BigInt(signExtend(imm19 << 2, 21));
      const isZero = this.state.X[Rt] === 0n;
      const takeBranch = op ? !isZero : isZero;
      this.state.PC = addr + 4n + (takeBranch ? offset : 0n);
      cycles = 1;
    }
    // BLR
    else if ((encoding & 0xfe000000) === 0xd6000000 && bits(encoding, 24, 21) === 1) {
      this.state.X[30] = addr + 4n;
      this.state.LR = addr + 4n;
      this.state.PC = this.state.X[Rn];
      cycles = 1;
    }
    // BR
    else if ((encoding & 0xfe000000) === 0xd6000000 && bits(encoding, 24, 21) === 0) {
      this.state.PC = this.state.X[Rn];
      cycles = 1;
    }
    // NOP
    else if (encoding === 0xd503201f) {
      this.state.PC += 4n;
    }
    // SVC - halt
    else if (((encoding & 0xffe0001f) >>> 0) === 0xd4000001) {
      this.state.halted = true;
      this.state.PC += 4n;
    }
    // Unknown - halt on all-zero (padding / past end of program)
    else {
      if (encoding === 0) {
        this.state.halted = true;
      }
      this.state.PC += 4n;
    }

    this.state.cycles += cycles;

    return {
      stateBefore,
      stateAfter: cloneState(this.state),
      instruction: decoded,
      cycles,
    };
  }

  /** Run until halt or maxSteps */
  run(maxSteps = 10000): number {
    let steps = 0;
    while (!this.state.halted && steps < maxSteps) {
      this.step();
      steps++;
    }
    return steps;
  }
}
