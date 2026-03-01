/**
 * Memory Regions - Block visualization
 * Segments shown as blocks that grow/shrink with usage
 * Stack visualizer shows actual stack contents
 */

import { Memory, MEMORY_LAYOUT } from '../simulator';

interface MemoryRegionsProps {
  memory: Memory;
  sp: bigint;
}

function formatAddr(addr: bigint): string {
  return '0x' + addr.toString(16).toUpperCase().padStart(8, '0');
}

function formatVal(val: bigint): string {
  return '0x' + val.toString(16).toUpperCase().padStart(16, '0');
}

const SEGMENT_CONFIG = [
  {
    name: 'Code',
    start: MEMORY_LAYOUT.CODE_START,
    end: MEMORY_LAYOUT.CODE_END,
    size: MEMORY_LAYOUT.CODE_SIZE,
    color: 'cyan',
    getUsed: (m: Memory) => m.getCodeSize(),
  },
  {
    name: 'Rodata',
    start: MEMORY_LAYOUT.RODATA_START,
    end: MEMORY_LAYOUT.RODATA_END,
    size: MEMORY_LAYOUT.RODATA_SIZE,
    color: 'red',
    getUsed: () => 0,
  },
  {
    name: 'Data',
    start: MEMORY_LAYOUT.BSS_START,
    end: 0x0002_7FFFn,
    size: 0x8000,
    color: 'green',
    getUsed: () => 0,
  },
  {
    name: 'BSS',
    start: 0x0002_8000n,
    end: MEMORY_LAYOUT.BSS_END,
    size: 0x8000,
    color: 'orange',
    getUsed: () => 0,
  },
  {
    name: 'Heap',
    start: MEMORY_LAYOUT.HEAP_START,
    end: MEMORY_LAYOUT.HEAP_END,
    size: MEMORY_LAYOUT.HEAP_SIZE,
    color: 'blue',
    getUsed: (m: Memory) => Number(m.getHeapPointer() - MEMORY_LAYOUT.HEAP_START),
  },
  {
    name: 'Stack',
    start: MEMORY_LAYOUT.STACK_END,
    end: MEMORY_LAYOUT.STACK_START,
    size: MEMORY_LAYOUT.STACK_SIZE,
    color: 'purple',
    getUsed: (m: Memory, sp: bigint) => m.getStackBytesUsed(sp),
  },
] as const;

export function MemoryRegions({ memory, sp }: MemoryRegionsProps) {
  const stackContents = memory.getStackContents(sp);

  return (
    <div className="memory-regions">
      <h3>Memory Regions</h3>
      <p className="memory-map-label">Memory Map (usage grows/shrinks)</p>
      <div className="memory-blocks">
        {SEGMENT_CONFIG.map(({ name, start, end, size, color, getUsed }) => {
          const used = name === 'Stack' ? getUsed(memory, sp) : getUsed(memory);
          const usedPercent = size > 0 ? Math.min(100, (used / size) * 100) : 0;
          return (
            <div key={name} className="memory-block">
              <div className="block-header">
                <span className="block-name">{name}</span>
                <span className="block-range">{formatAddr(end)} - {formatAddr(start)}</span>
                <span className="block-usage">{used} / {size} B</span>
              </div>
              <div className="block-bar">
                <div
                  className={`block-fill block-fill--${color}`}
                  style={{ width: `${usedPercent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <div className="sp-display">SP → {formatAddr(sp)}</div>
      <div className="stack-visualizer">
        <h4>Stack Contents</h4>
        {stackContents.length === 0 ? (
          <div className="stack-empty">[Empty]</div>
        ) : (
          <div className="stack-entries">
            {stackContents.map((val, i) => (
              <div key={i} className="stack-entry">
                <span className="stack-addr">{formatAddr(sp + BigInt(i * 8))}</span>
                <span className="stack-val">{formatVal(val)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
