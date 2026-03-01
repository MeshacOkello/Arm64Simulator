/**
 * Memory Inspection Grid
 * Hex dump view of memory segments with address highlighting
 */

import { Memory } from '../simulator';
import type { MemorySegment } from '../simulator';

interface MemoryGridProps {
  memory: Memory;
  pc?: bigint;
  sp?: bigint;
  segment: MemorySegment;
  rows?: number;
}

const SEGMENT_LABELS: Record<MemorySegment, string> = {
  code: 'Code',
  rodata: 'Rodata',
  bss: 'BSS',
  heap: 'Heap',
  stack: 'Stack',
};

export function MemoryGrid({ memory, pc, sp, segment, rows = 16 }: MemoryGridProps) {
  const region = memory.getRegion(segment);
  const bytesPerRow = 16;
  const totalBytes = rows * bytesPerRow;

  const start = Number(region.start);
  const end = Math.min(start + totalBytes, Number(region.end) + 1);

  const cells: { addr: bigint; bytes: number[] }[] = [];
  for (let addr = start; addr < end; addr += bytesPerRow) {
    const bytes: number[] = [];
    for (let i = 0; i < bytesPerRow; i++) {
      bytes.push(memory.read8(BigInt(addr + i)));
    }
    cells.push({ addr: BigInt(addr), bytes });
  }

  const isPC = (addr: bigint) => pc !== undefined && addr <= pc && pc < addr + 16n;
  const isSP = (addr: bigint) => sp !== undefined && addr <= sp && sp < addr + 16n;

  return (
    <div className="memory-grid">
      <h3>{SEGMENT_LABELS[segment]} Segment</h3>
      <div className="memory-header">
        <span className="addr-col">Address</span>
        <span className="hex-col">Hex</span>
        <span className="ascii-col">ASCII</span>
      </div>
      {cells.map(({ addr, bytes }) => (
        <div
          key={Number(addr)}
          className={`memory-row ${isPC(addr) ? 'pc-row' : ''} ${isSP(addr) ? 'sp-row' : ''}`}
        >
          <span className="addr-col">{'0x' + addr.toString(16).padStart(8, '0')}</span>
          <span className="hex-col">
            {bytes.map((b, i) => (
              <span key={i} className="byte">
                {b.toString(16).padStart(2, '0')}
              </span>
            ))}
          </span>
          <span className="ascii-col">
            {bytes.map((b, i) => (
              <span key={i} className="char">
                {b >= 32 && b < 127 ? String.fromCharCode(b) : '.'}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}
