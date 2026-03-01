import { assemble } from '../simulator';

const src = `
.global _start
_start:
    ret
`;
const { binary } = assemble(src);
console.log('Bytes 0-7:', Array.from(binary.slice(0, 8)).map(b => b.toString(16).padStart(2,'0')));
const w = (binary[0]! | (binary[1]!<<8) | (binary[2]!<<16) | (binary[3]!<<24)) >>> 0;
console.log('Word:', w.toString(16), 'Rn:', (w >> 5) & 31);
