import { assemble } from '../simulator';

const src = `
.global _start
_start:
    mov     x1, #100
    mov     x2, #58
    subs    x3, x1, x2
`;
const { binary } = assemble(src);
for (let i = 0; i < Math.min(16, binary.length); i += 4) {
  const w = (binary[i]! | (binary[i+1]!<<8) | (binary[i+2]!<<16) | (binary[i+3]!<<24)) >>> 0;
  const op0 = (w >> 25) & 0x7f;
  const imm12 = (w >> 10) & 0xfff;
  const Rn = (w >> 5) & 0x1f;
  const Rd = w & 0x1f;
  console.log(`0x${i.toString(16)}: 0x${w.toString(16)} op0=0x${op0.toString(16)} imm12=${imm12} Rn=${Rn} Rd=${Rd}`);
}
