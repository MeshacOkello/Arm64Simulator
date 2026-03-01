/** Minimal test - single MOVZ */
import { Memory, Executor, assemble } from '../simulator';

const { binary, entryPoint } = assemble(`
.global _start
_start:
    movz x0, #0x1234, lsl #48
    ret
`);

const mem = new Memory();
mem.clear();
const ex = new Executor(mem);
ex.reset();
ex.loadProgram(binary, entryPoint);

// Before step
console.log('Before: PC=', ex.getState().PC.toString(), 'X0=', ex.getState().X[0].toString(16));
console.log('Mem at 0:', mem.read32(0n).toString(16), 'unsigned:', (mem.read32(0n) >>> 0).toString(16));
const u = mem.read32(0n) >>> 0;
const masked = u & 0xff800000;
const expect = 0xd2800000 >>> 0;
console.log('u=', u.toString(16), 'masked=', masked.toString(16), 'expect=', expect.toString(16), 'match=', masked === expect);

ex.step();

console.log('After: PC=', ex.getState().PC.toString(), 'X0=', ex.getState().X[0].toString(16));
const expected = 0x1234000000000000n;
console.log('Expected', expected.toString(16), 'got', ex.getState().X[0].toString(16), 'pass=', ex.getState().X[0] === expected);
