/**
 * Test harness for ARM64 simulator - runs all 5 test programs
 */

import { Memory, Executor, assemble } from '../simulator';

const TESTS = [
  {
    name: '1) ALU + shifts',
    source: `// alu_shift_test.S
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
    ret`,
    expected: 0x12345678abcdef00n,
  },
  {
    name: '2) Flags + conditional branch',
    source: `// flags_branch_test.S
.global _start
_start:
    mov     x1, #100
    mov     x2, #58
    subs    x3, x1, x2
    b.eq    fail
    b.lt    fail
    b.gt    ok
    b       fail

ok:
    mov     x0, x3
    ret

fail:
    mov     x0, #0xdead
    ret`,
    expected: 42n,
  },
  {
    name: '3) Load/store',
    source: `// mem_load_store_test.S
.global _start
_start:
    sub     sp, sp, #32

    movz    x1, #0x1122, lsl #48
    movk    x1, #0x3344, lsl #32
    movk    x1, #0x5566, lsl #16
    movk    x1, #0x7788

    str     x1, [sp, #8]
    ldr     x2, [sp, #8]

    cmp     x2, x1
    b.ne    fail

    mov     x0, x2
    add     sp, sp, #32
    ret

fail:
    mov     x0, #0xdead
    add     sp, sp, #32
    ret`,
    expected: 0x1122334455667788n,
  },
  {
    name: '4) Loop sum 1..10',
    source: `// loop_sum_test.S
.global _start
_start:
    mov     x0, #0
    mov     x1, #1
    mov     x2, #10

loop:
    add     x0, x0, x1
    add     x1, x1, #1
    cmp     x1, x2
    b.le    loop

    ret`,
    expected: 55n,
  },
  {
    name: '5) Factorial(5)',
    source: `// call_stack_test.S
.global _start
_start:
    mov     x0, #5
    bl      fact
    ret

fact:
    sub     sp, sp, #16
    str     x30, [sp, #8]

    cmp     x0, #1
    b.le    base

    mov     x1, x0
    sub     x0, x0, #1
    str     x1, [sp, #0]
    bl      fact
    ldr     x1, [sp, #0]
    mul     x0, x0, x1
    b       done

base:
    mov     x0, #1

done:
    ldr     x30, [sp, #8]
    add     sp, sp, #16
    ret`,
    expected: 120n,
  },
];

function runTest(test: (typeof TESTS)[0]): { pass: boolean; actual?: bigint; error?: string } {
  try {
    const { binary, entryPoint } = assemble(test.source);
    const memory = new Memory();
    memory.clear();
    const executor = new Executor(memory);
    executor.reset();
    executor.loadProgram(binary, entryPoint);

    const steps = executor.run(50000);
    const state = executor.getState();

    if (!state.halted) {
      return { pass: false, error: `Did not halt after ${steps} steps (PC=0x${state.PC.toString(16)})` };
    }

    const actual = state.X[0];
    const pass = actual === test.expected;
    return { pass, actual };
  } catch (e) {
    return { pass: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function main() {
  console.log('ARM64 Simulator Test Suite\n');
  let passed = 0;
  let failed = 0;

  for (const test of TESTS) {
    const result = runTest(test);
    if (result.pass) {
      console.log(`  ✓ ${test.name}: x0 = ${test.expected}n`);
      passed++;
    } else {
      console.log(`  ✗ ${test.name}`);
      if (result.error) console.log(`    Error: ${result.error}`);
      else console.log(`    Expected x0 = ${test.expected}n, got ${result.actual}n`);
      failed++;
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
