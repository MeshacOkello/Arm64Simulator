/** Debug single test */
import { Memory, Executor, assemble } from '../simulator';

const source = `
.global _start
_start:
    movz    x0, #0x1234, lsl #48
    movk    x0, #0x5678, lsl #32
    ret
`;

const { binary, entryPoint } = assemble(source);
console.log('Entry:', entryPoint.toString(), 'Binary length:', binary.length);

const memory = new Memory();
memory.clear();
const executor = new Executor(memory);
executor.reset();
executor.loadProgram(binary, entryPoint);

let steps = 0;
while (!executor.getState().halted && steps < 20) {
  const s = executor.getState();
  const enc = memory.read32(s.PC);
  const step = executor.step();
  if (!step) break;
  const s2 = executor.getState();
  console.log(`Step ${steps}: PC=0x${s.PC.toString(16)} enc=0x${(enc>>>0).toString(16)} X0=0x${s2.X[0].toString(16)} X30=0x${s2.X[30].toString(16)} insn=${step.instruction.mnemonic}`);
  steps++;
}
console.log('Final:', executor.getState().halted ? 'HALTED' : 'RUNNING', 'X0=', executor.getState().X[0].toString(16));
