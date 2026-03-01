/**
 * ARM64 Memory Model
 * Sophisticated system memory encompassing Stack, Heap, BSS, and Rodata segments
 * Enables precise emulation of deep recursion and dynamic memory allocation
 */

import type { MemorySegment } from './types';

/** Memory layout constants (64-bit address space) */
export const MEMORY_LAYOUT = {
  /** Code segment: 0x0000_0000 - 0x0000_FFFF (64KB) */
  CODE_START: 0x0000_0000n,
  CODE_END: 0x0000_FFFFn,
  CODE_SIZE: 64 * 1024,

  /** Rodata (read-only data): 0x0001_0000 - 0x0001_FFFF (64KB) */
  RODATA_START: 0x0001_0000n,
  RODATA_END: 0x0001_FFFFn,
  RODATA_SIZE: 64 * 1024,

  /** BSS (uninitialized data): 0x0002_0000 - 0x0002_FFFF (64KB) */
  BSS_START: 0x0002_0000n,
  BSS_END: 0x0002_FFFFn,
  BSS_SIZE: 64 * 1024,

  /** Heap: 0x0003_0000 - 0x0007_FFFF (320KB) */
  HEAP_START: 0x0003_0000n,
  HEAP_END: 0x0007_FFFFn,
  HEAP_SIZE: 320 * 1024,

  /** Stack: grows downward from 0x0008_0000 */
  STACK_START: 0x0008_0000n,
  STACK_END: 0x0008_FFFFn,
  STACK_SIZE: 64 * 1024,
} as const;

/** Total addressable memory */
const TOTAL_MEMORY = 512 * 1024;

export class Memory {
  private buffer: Uint8Array;
  private heapPointer: bigint;
  private codeSize: number;

  constructor() {
    this.buffer = new Uint8Array(TOTAL_MEMORY);
    this.heapPointer = MEMORY_LAYOUT.HEAP_START;
    this.codeSize = 0;
  }

  /** Get segment for an address */
  getSegment(addr: bigint): MemorySegment {
    if (addr >= MEMORY_LAYOUT.CODE_START && addr <= MEMORY_LAYOUT.CODE_END)
      return 'code';
    if (addr >= MEMORY_LAYOUT.RODATA_START && addr <= MEMORY_LAYOUT.RODATA_END)
      return 'rodata';
    if (addr >= MEMORY_LAYOUT.BSS_START && addr <= MEMORY_LAYOUT.BSS_END)
      return 'bss';
    if (addr >= MEMORY_LAYOUT.HEAP_START && addr <= MEMORY_LAYOUT.HEAP_END)
      return 'heap';
    if (addr >= MEMORY_LAYOUT.STACK_END && addr <= MEMORY_LAYOUT.STACK_START)
      return 'stack';
    return 'bss'; // fallback
  }

  /** Check if address is valid */
  isValidAddress(addr: bigint): boolean {
    const a = Number(addr);
    return a >= 0 && a < TOTAL_MEMORY;
  }

  /** Read byte */
  read8(addr: bigint): number {
    if (!this.isValidAddress(addr)) return 0;
    return this.buffer[Number(addr)];
  }

  /** Read 16-bit little-endian */
  read16(addr: bigint): number {
    return this.read8(addr) | (this.read8(addr + 1n) << 8);
  }

  /** Read 32-bit little-endian */
  read32(addr: bigint): number {
    return (
      this.read8(addr) |
      (this.read8(addr + 1n) << 8) |
      (this.read8(addr + 2n) << 16) |
      (this.read8(addr + 3n) << 24) >>> 0
    );
  }

  /** Read 64-bit little-endian */
  read64(addr: bigint): bigint {
    const lo = BigInt(this.read32(addr));
    const hi = BigInt(this.read32(addr + 4n));
    return lo | (hi << 32n);
  }

  /** Write byte */
  write8(addr: bigint, value: number): void {
    if (!this.isValidAddress(addr)) return;
    const seg = this.getSegment(addr);
    if (seg === 'rodata' || seg === 'code') return; // read-only
    this.buffer[Number(addr)] = value & 0xff;
  }

  /** Write 32-bit little-endian */
  write32(addr: bigint, value: number): void {
    this.write8(addr, value & 0xff);
    this.write8(addr + 1n, (value >> 8) & 0xff);
    this.write8(addr + 2n, (value >> 16) & 0xff);
    this.write8(addr + 3n, (value >> 24) & 0xff);
  }

  /** Write 64-bit little-endian */
  write64(addr: bigint, value: bigint): void {
    this.write32(addr, Number(value & 0xffffffffn));
    this.write32(addr + 4n, Number((value >> 32n) & 0xffffffffn));
  }

  /** Load code into code segment */
  loadCode(data: Uint8Array, offset = 0): void {
    const start = Number(MEMORY_LAYOUT.CODE_START) + offset;
    const len = Math.min(data.length, MEMORY_LAYOUT.CODE_SIZE - offset);
    this.buffer.set(data.subarray(0, len), start);
    this.codeSize = len;
  }

  /** Get code segment size in bytes */
  getCodeSize(): number {
    return this.codeSize;
  }

  /** Stack bytes used (stack grows down, so STACK_START - SP) */
  getStackBytesUsed(sp: bigint): number {
    if (sp >= MEMORY_LAYOUT.STACK_START) return 0;
    return Number(MEMORY_LAYOUT.STACK_START - sp);
  }

  /** Get stack contents as 64-bit values from SP upward (for visualization) */
  getStackContents(sp: bigint): bigint[] {
    const contents: bigint[] = [];
    let addr = sp;
    while (addr < MEMORY_LAYOUT.STACK_START) {
      contents.push(this.read64(addr));
      addr += 8n;
    }
    return contents;
  }

  /** Load data into rodata */
  loadRodata(data: Uint8Array, offset = 0): void {
    const start = Number(MEMORY_LAYOUT.RODATA_START) + offset;
    const len = Math.min(data.length, MEMORY_LAYOUT.RODATA_SIZE - offset);
    this.buffer.set(data.subarray(0, len), start);
  }

  /** Heap allocation (simple bump allocator) */
  heapAlloc(size: number): bigint {
    const addr = this.heapPointer;
    this.heapPointer += BigInt(size);
    if (this.heapPointer > MEMORY_LAYOUT.HEAP_END) {
      throw new Error('Heap overflow');
    }
    return addr;
  }

  /** Get current heap pointer */
  getHeapPointer(): bigint {
    return this.heapPointer;
  }

  /** Reset heap */
  resetHeap(): void {
    this.heapPointer = MEMORY_LAYOUT.HEAP_START;
  }

  /** Clear all memory */
  clear(): void {
    this.buffer.fill(0);
    this.heapPointer = MEMORY_LAYOUT.HEAP_START;
    this.codeSize = 0;
  }

  /** Get memory region for display */
  getRegion(segment: MemorySegment): { start: bigint; end: bigint } {
    switch (segment) {
      case 'code':
        return { start: MEMORY_LAYOUT.CODE_START, end: MEMORY_LAYOUT.CODE_END };
      case 'rodata':
        return { start: MEMORY_LAYOUT.RODATA_START, end: MEMORY_LAYOUT.RODATA_END };
      case 'bss':
        return { start: MEMORY_LAYOUT.BSS_START, end: MEMORY_LAYOUT.BSS_END };
      case 'heap':
        return { start: MEMORY_LAYOUT.HEAP_START, end: MEMORY_LAYOUT.HEAP_END };
      case 'stack':
        return { start: MEMORY_LAYOUT.STACK_END, end: MEMORY_LAYOUT.STACK_START };
      default:
        return { start: 0n, end: 0n };
    }
  }
}
