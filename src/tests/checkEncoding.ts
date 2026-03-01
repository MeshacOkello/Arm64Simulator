import { assemble } from '../simulator';

const { binary } = assemble(`
.global _start
_start:
    movz    x0, #0x1234, lsl #48
    movk    x0, #0x5678, lsl #32
    ret
`);

console.log('Binary:', Array.from(binary).map(b => b.toString(16).padStart(2,'0')).join(' '));
// Little-endian: bytes 4-7 are insn2
const insn2 = (binary[4]! | (binary[5]!<<8) | (binary[6]!<<16) | (binary[7]!<<24)) >>> 0;
console.log('Insn2 (movk) hex:', insn2.toString(16));
// ARM64: hw in bits 22-21, imm16 in bits 20-5
const hw = (insn2 >>> 21) & 3;
const imm16 = (insn2 >>> 5) & 0xffff;
console.log('hw:', hw, 'imm16: 0x' + imm16.toString(16), 'expected hw=2 imm16=0x5678');
// Manual: 0xd2eacf00, bits 22-21 = (0xd2eacf00 >> 21) & 3
console.log('(0xd2eacf00>>21)&3=', (0xd2eacf00 >>> 21) & 3);
