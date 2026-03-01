/**
 * ARM64 Instruction Decoder
 * Comprehensive instruction decoding for A64 base instruction set
 */

import type { DecodedInstruction } from './types';

/** Register names */
const X_REGS = ['x0', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9',
  'x10', 'x11', 'x12', 'x13', 'x14', 'x15', 'x16', 'x17', 'x18', 'x19',
  'x20', 'x21', 'x22', 'x23', 'x24', 'x25', 'x26', 'x27', 'x28', 'x29', 'x30'];
function bits(insn: number, hi: number, lo: number): number {
  return (insn >>> lo) & ((1 << (hi - lo + 1)) - 1);
}

function signExtend(val: number, bits: number): number {
  const m = 1 << (bits - 1);
  return (val ^ m) - m;
}

/** Decode ARM64 instruction from 32-bit encoding */
export function decodeInstruction(encoding: number, address: bigint): DecodedInstruction {
  const op0 = bits(encoding, 31, 25);
  const Rd = bits(encoding, 4, 0);
  const Rn = bits(encoding, 9, 5);
  const Rm = bits(encoding, 20, 16);
  const imm = bits(encoding, 21, 10);

  // MOVZ/MOVK (check before data processing - immediate, which overlaps)
  if ((encoding & 0xff800000) === 0xd2800000) {
    const imm16 = bits(encoding, 20, 5);
    const hw = bits(encoding, 22, 21);
    const shift = hw * 16;
    return { mnemonic: 'MOVZ', operands: [X_REGS[Rd], '#' + imm16 + (shift ? `, lsl #${shift}` : '')], encoding, address, size: 4 };
  }
  if ((encoding & 0xff800000) === 0xf2800000) {
    const imm16 = bits(encoding, 20, 5);
    const hw = bits(encoding, 22, 21);
    const shift = hw * 16;
    return { mnemonic: 'MOVK', operands: [X_REGS[Rd], '#' + imm16 + (shift ? `, lsl #${shift}` : '')], encoding, address, size: 4 };
  }

  // Data processing - immediate (ADD/ADDS)
  if ((op0 & 0b1111000) === 0b1001000) {
    const op0_2 = bits(encoding, 24, 23);
    if (op0_2 === 0b00) return { mnemonic: 'ADDI', operands: [X_REGS[Rd], X_REGS[Rn], '#' + imm], encoding, address, size: 4 };
    if (op0_2 === 0b01) return { mnemonic: 'ADDS', operands: [X_REGS[Rd], X_REGS[Rn], '#' + imm], encoding, address, size: 4 };
    if (op0_2 === 0b10) return { mnemonic: 'SUBI', operands: [X_REGS[Rd], X_REGS[Rn], '#' + imm], encoding, address, size: 4 };
    if (op0_2 === 0b11) return { mnemonic: 'SUBS', operands: [X_REGS[Rd], X_REGS[Rn], '#' + imm], encoding, address, size: 4 };
  }
  // Data processing - immediate (SUB/SUBS, CMP)
  if ((op0 & 0b1111000) === 0b1101000 || (op0 & 0b1111000) === 0b1111000) {
    const op0_2 = bits(encoding, 24, 23);
    if (Rd === 31) return { mnemonic: 'CMP', operands: [X_REGS[Rn], '#' + imm], encoding, address, size: 4 };
    if (op0_2 === 0b10) return { mnemonic: 'SUBI', operands: [X_REGS[Rd], X_REGS[Rn], '#' + imm], encoding, address, size: 4 };
    if (op0_2 === 0b11) return { mnemonic: 'SUBS', operands: [X_REGS[Rd], X_REGS[Rn], '#' + imm], encoding, address, size: 4 };
  }

  // MOV (ORR with zero)
  if ((encoding & 0x7f800000) === 0x2a000000) {
    return { mnemonic: 'MOV', operands: [X_REGS[Rd], X_REGS[Rm]], encoding, address, size: 4 };
  }

  // ADD/ADDS (register)
  if ((encoding & 0x7f200000) === 0x0b000000) {
    const S = bits(encoding, 29, 29);
    return { mnemonic: S ? 'ADDS' : 'ADD', operands: [X_REGS[Rd], X_REGS[Rn], X_REGS[Rm]], encoding, address, size: 4 };
  }

  // SUB/SUBS (register)
  if ((encoding & 0x7f200000) === 0x4b000000) {
    const S = bits(encoding, 29, 29);
    return { mnemonic: S ? 'SUBS' : 'SUB', operands: [X_REGS[Rd], X_REGS[Rn], X_REGS[Rm]], encoding, address, size: 4 };
  }

  // AND/ORR/EOR
  if ((encoding & 0x7f800000) === 0x0a000000) {
    const opc = bits(encoding, 30, 29);
    const names = ['AND', 'ORR', 'EOR'];
    return { mnemonic: names[opc], operands: [X_REGS[Rd], X_REGS[Rn], X_REGS[Rm]], encoding, address, size: 4 };
  }

  // MUL (MADD with Ra=XZR)
  if ((encoding & 0x7fe0fc00) === 0x9b007c00) {
    const Ra = bits(encoding, 14, 10);
    if (Ra === 31) return { mnemonic: 'MUL', operands: [X_REGS[Rd], X_REGS[Rn], X_REGS[Rm]], encoding, address, size: 4 };
  }

  // CMP (SUBS with zero register)
  if ((encoding & 0x7fe0fc00) === 0xeb00001f) {
    return { mnemonic: 'CMP', operands: [X_REGS[Rn], X_REGS[Rm]], encoding, address, size: 4 };
  }

  // LDR (literal) - simplified
  if ((encoding & 0xbf000000) === 0x58000000) {
    const imm19 = signExtend(bits(encoding, 23, 5) << 2, 21);
    return { mnemonic: 'LDR', operands: [X_REGS[Rd], `#${imm19}`], encoding, address, size: 4 };
  }

  // LDR/STR (unsigned offset)
  if ((encoding & 0x3b000000) === 0x39000000) {
    const size = bits(encoding, 31, 30);
    const V = bits(encoding, 26, 26);
    const opc = bits(encoding, 23, 22);
    const imm12 = bits(encoding, 21, 10);
    const scale = size === 0 ? 1 : size === 1 ? 2 : 4;
    const offset = imm12 * scale;
    if (V) return { mnemonic: '???', operands: [], encoding, address, size: 4 };
    const ld = (opc & 1) === 1;
    const Rt = bits(encoding, 4, 0);
    return { mnemonic: ld ? 'LDR' : 'STR', operands: [X_REGS[Rt], `[${X_REGS[Rn]}, #${offset}]`], encoding, address, size: 4 };
  }

  // LDR/STR (register offset) - simplified
  if ((encoding & 0x3fe0ec00) === 0x38206800) {
    const Rt = bits(encoding, 4, 0);
    return { mnemonic: 'LDR', operands: [X_REGS[Rt], `[${X_REGS[Rn]}, ${X_REGS[Rm]}]`], encoding, address, size: 4 };
  }

    // B (unconditional)
  if ((encoding & 0xfc000000) === 0x14000000) {
    const imm26Val = signExtend(bits(encoding, 25, 0) << 2, 28);
    return { mnemonic: 'B', operands: [`#${imm26Val}`], encoding, address, size: 4 };
  }

  // BL (branch with link)
  if ((encoding & 0xfc000000) === 0x94000000) {
    const imm26Val = signExtend(bits(encoding, 25, 0) << 2, 28);
    return { mnemonic: 'BL', operands: [`#${imm26Val}`], encoding, address, size: 4 };
  }

  // B.cond
  if ((encoding & 0xff000010) === 0x54000000) {
    const cond = bits(encoding, 3, 0);
    const imm19Val = signExtend(bits(encoding, 23, 5) << 2, 21);
    const condNames = ['eq', 'ne', 'cs', 'cc', 'mi', 'pl', 'vs', 'vc', 'hi', 'ls', 'ge', 'lt', 'gt', 'le', 'al'];
    return { mnemonic: 'B.' + (condNames[cond] || '?'), operands: [`#${imm19Val}`], encoding, address, size: 4 };
  }

  // CBZ/CBNZ
  if ((encoding & 0x7e000000) === 0x34000000) {
    const op = bits(encoding, 24, 24);
    const Rt = bits(encoding, 4, 0);
    const imm19Val = signExtend(bits(encoding, 23, 5) << 2, 21);
    return { mnemonic: op ? 'CBNZ' : 'CBZ', operands: [X_REGS[Rt], `#${imm19Val}`], encoding, address, size: 4 };
  }

  // RET
  if ((encoding & 0xfffffc1f) === 0xd65f0000) {
    return { mnemonic: 'RET', operands: Rn === 31 ? [] : [X_REGS[Rn]], encoding, address, size: 4 };
  }

  // BR/BLR
  if ((encoding & 0xfe000000) === 0xd6000000) {
    const op = bits(encoding, 24, 21);
    if (op === 0) return { mnemonic: 'BR', operands: [X_REGS[Rn]], encoding, address, size: 4 };
    if (op === 1) return { mnemonic: 'BLR', operands: [X_REGS[Rn]], encoding, address, size: 4 };
  }

  // NOP
  if (encoding === 0xd503201f) {
    return { mnemonic: 'NOP', operands: [], encoding, address, size: 4 };
  }

  // HVC/SVC - treat as HALT for simulator
  if ((encoding & 0xffe0001f) === 0xd4000001) {
    return { mnemonic: 'SVC', operands: ['#0'], encoding, address, size: 4 };
  }

  return { mnemonic: '???', operands: [`0x${encoding.toString(16)}`], encoding, address, size: 4 };
}
