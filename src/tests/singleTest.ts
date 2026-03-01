/** Run first test with step trace */
import { Memory, Executor, assemble } from '../simulator';

const source = `// alu_shift_test.S
.global _start
_start:
    movz    x0, #0x1234, lsl #48
    movk    x0, #0x5678, lsl #32
    movk    x0, #0xabcd, lsl #16
    movk    x0, #0xef00

    add     x1, x0, #1
    sub     x1, x1, #1
    eor     x2, x1, x0
    cbnz    x2, fail

    ret

fail:
    mov     x0, #0xdead
    ret`;

const { binary, entryPoint } = assemble(source);
const memory = new Memory();
memory.clear();
const executor = new Executor(memory);
executor.reset();
executor.loadProgram(binary, entryPoint);

console.log('Code size:', memory.getCodeSize(), 'bytes');
console.log('First insn at 0:', (memory.read32(0n) >>> 0).toString(16));
console.log('MOVZ match?', ((memory.read32(0n) >>> 0) & 0xff800000) >>> 0 === (0xd2800000 >>> 0));

let step = 0;
while (!executor.getState().halted && step < 30) {
  const s = executor.getState();
  const enc = memory.read32(s.PC) >>> 0;
  const res = executor.step();
  if (!res) break;
  const s2 = executor.getState();
  console.log(`Step ${step}: PC=0x${s.PC.toString(16)} enc=0x${enc.toString(16)} X0=0x${s2.X[0].toString(16)} insn=${res.instruction.mnemonic}`);
  step++;
}

const final = executor.getState();
console.log('Final: halted=', final.halted, 'X0=0x' + final.X[0].toString(16));
console.log('Expected 0x12345678abcdef00, pass=', final.X[0] === 0x12345678abcdef00n);
