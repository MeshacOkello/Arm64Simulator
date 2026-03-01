/**
 * ARM64 Assembly Parser & Encoder
 * Two-pass assembler with label support for branch targets
 */

interface LineInfo {
  line: string;
  label?: string;
  mnemonic: string;
  args: string[];
  address: number;
}

function parseLines(source: string): { lines: LineInfo[]; lineIndexMap: Map<number, number> } {
  const rawLines = source.split('\n');
  const result: LineInfo[] = [];
  const lineIndexMap = new Map<number, number>();
  let addr = 0;

  for (let displayIdx = 0; displayIdx < rawLines.length; displayIdx++) {
    const rawLine = rawLines[displayIdx];
    const line = rawLine.replace(/\/\/.*$/, '').trim();
    if (line.length === 0) continue;
    // Skip directives (e.g. .global main:)
    if (line.startsWith('.')) continue;
    let label: string | undefined;
    let rest = line;

    const labelMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*:/);
    if (labelMatch) {
      label = labelMatch[1];
      rest = line.slice(labelMatch[0].length).trim();
    } else {
      // Label without colon (e.g. "main" on its own line) - but not if it's a known instruction
      const labelOnlyMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*$/);
      if (labelOnlyMatch) {
        const id = labelOnlyMatch[1].toLowerCase();
        if (['ret', 'nop'].includes(id)) {
          rest = line; // treat as instruction
        } else {
          label = labelOnlyMatch[1];
          rest = '';
        }
      }
    }

    if (rest.length === 0) {
      result.push({ line, label, mnemonic: '', args: [], address: addr });
      continue; // label-only: don't increment addr
    }

    const parts = rest.trim().split(/\s+/).filter(Boolean);
    const mnemonic = parts[0]?.toLowerCase() ?? '';
    const argsStr = parts.slice(1).join(' ');
    const args = splitArgs(argsStr).map(a => a.trim()).filter(a => a.length > 0);

    result.push({ line, label, mnemonic, args, address: addr });
    lineIndexMap.set(addr, displayIdx);
    addr += 4;
  }

  return { lines: result, lineIndexMap };
}

/** Split by comma, but not inside brackets (e.g. [sp, #0] stays together) */
function splitArgs(s: string): string[] {
  const result: string[] = [];
  let current = '';
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '[') depth++;
    else if (c === ']') depth--;
    else if (c === ',' && depth === 0) {
      result.push(current.trim());
      current = '';
      continue;
    }
    current += c;
  }
  result.push(current.trim());
  return result;
}

function buildLabelMap(lines: LineInfo[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const l of lines) {
    if (l.label) map.set(l.label, l.address);
  }
  return map;
}

/** Get entry point: _start or main, else 0 */
function getEntryPoint(labels: Map<string, number>): bigint {
  const addr = labels.get('_start') ?? labels.get('main');
  return addr !== undefined ? BigInt(addr) : 0n;
}

/** Result of assembly: binary and address-to-source-line mapping */
export interface AssembleResult {
  binary: Uint8Array;
  /** Maps instruction address (e.g. 0, 4, 8) to 0-based line index in source */
  addressToLine: Map<number, number>;
  /** Entry point address (main or _start), or 0 if neither found */
  entryPoint: bigint;
}

/** Encode ARM64 instructions - returns binary and line mapping */
export function assemble(source: string): AssembleResult {
  const { lines, lineIndexMap } = parseLines(source);
  const labels = buildLabelMap(lines);
  const output: number[] = [];

  const reg = (r: string): number => {
    const m = r.match(/^[xw](\d+)$/i);
    if (m) return parseInt(m[1], 10);
    if (r === 'sp' || r === 'xzr') return 31;
    return 0;
  };

  const imm = (s: string): number => {
    const t = (s ?? '').trim();
    if (t.startsWith('#')) return parseInt(t.slice(1), 0); // 0 = auto (hex 0x, decimal)
    const labelAddr = labels.get(t);
    if (labelAddr !== undefined) return labelAddr;
    return parseInt(t, 0);
  };

  const branchOffset = (target: string, fromAddr: number): number => {
    const labelAddr = labels.get(target);
    if (labelAddr !== undefined) return (labelAddr - fromAddr - 4) >> 2;
    return imm(target) >> 2;
  };

  const parseLsl = (args: string[], start: number): number => {
    for (let i = start; i < args.length; i++) {
      const m = args[i].match(/lsl\s*#(\d+)/i);
      if (m) {
        const shift = parseInt(m[1], 10);
        if (shift === 0) return 0;
        if (shift === 16) return 1;
        if (shift === 32) return 2;
        if (shift === 48) return 3;
        return 0;
      }
    }
    return 0;
  };

  for (const { mnemonic, args, address } of lines) {
    if (!mnemonic) continue;

    let insn = 0;

    // ADD Xd, Xn, Xm
    if (mnemonic === 'add' && args.length === 3 && !args[2].startsWith('#')) {
      insn = 0x8b000000 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // ADDS Xd, Xn, Xm
    else if (mnemonic === 'adds' && args.length === 3 && !args[2].startsWith('#')) {
      insn = 0xab000000 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // ADD Xd, Xn, #imm
    else if (mnemonic === 'add' && args.length === 3 && args[2].startsWith('#')) {
      const i = imm(args[2]) & 0xfff;
      insn = 0x90000000 | (i << 10) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // SUB Xd, Xn, Xm
    else if (mnemonic === 'sub' && args.length === 3 && !args[2].startsWith('#')) {
      insn = 0xcb000000 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // SUBS Xd, Xn, Xm
    else if (mnemonic === 'subs' && args.length === 3 && !args[2].startsWith('#')) {
      insn = 0xeb000000 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // SUB Xd, Xn, #imm
    else if (mnemonic === 'sub' && args.length === 3 && args[2].startsWith('#')) {
      const i = imm(args[2]) & 0xfff;
      insn = 0xd1000000 | (i << 10) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // MOVZ Xd, #imm16 [, lsl #0|16|32|48]  -- hw at bits 22-21
    else if (mnemonic === 'movz' && args.length >= 2) {
      const imm16 = imm(args[1]) & 0xffff;
      const hw = parseLsl(args, 2);
      insn = 0xd2800000 | ((hw & 3) << 21) | (imm16 << 5) | reg(args[0]);
    }
    // MOVK Xd, #imm16 [, lsl #0|16|32|48]  -- opcode 0xf2a, hw at bits 22-21; clear hw in base
    else if (mnemonic === 'movk' && args.length >= 2) {
      const imm16 = imm(args[1]) & 0xffff;
      const hw = parseLsl(args, 2);
      insn = (0xf2a00000 & 0xff9fffff) | ((hw & 3) << 21) | (imm16 << 5) | reg(args[0]);
    }
    // MOV Xd, Xm
    else if (mnemonic === 'mov' && args.length >= 2) {
      const immArg = (args[1] ?? '').trim();
      if (immArg.startsWith('#')) {
        const val = imm(immArg);
        if (val <= 0xfff) {
          insn = 0x90000000 | ((val & 0xfff) << 10) | (31 << 5) | reg(args[0]!); // ADD Xd, XZR, #imm
        } else if (val <= 0xffff) {
          insn = 0xd2800000 | ((val & 0xffff) << 5) | reg(args[0]); // MOVZ Xd, #imm
        } else {
          throw new Error(`MOV #imm: value 0x${val.toString(16)} requires MOVZ/MOVK sequence`);
        }
      } else {
        insn = 0xaa000000 | (reg(args[1]) << 16) | reg(args[0]);
      }
    }
    // AND Xd, Xn, Xm
    else if (mnemonic === 'and' && args.length === 3) {
      insn = 0x8a000000 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // ORR Xd, Xn, Xm
    else if (mnemonic === 'orr' && args.length === 3) {
      insn = 0xaa000000 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // EOR Xd, Xn, Xm
    else if (mnemonic === 'eor' && args.length === 3) {
      insn = 0xca000000 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // MUL Xd, Xn, Xm (MADD Xd, Xn, Xm, XZR)
    else if (mnemonic === 'mul' && args.length === 3) {
      insn = 0x9b007c00 | (reg(args[2]) << 16) | (reg(args[1]) << 5) | reg(args[0]);
    }
    // CMP Xn, Xm
    else if (mnemonic === 'cmp' && args.length === 2 && !args[1].startsWith('#')) {
      insn = 0xeb00001f | (reg(args[1]) << 16) | (reg(args[0]) << 5);
    }
    // CMP Xn, #imm
    else if (mnemonic === 'cmp' && args.length === 2 && args[1].startsWith('#')) {
      const i = imm(args[1]) & 0xfff;
      insn = 0xf100001f | (i << 10) | (reg(args[0]) << 5); // SUBS XZR, Xn, #imm
    }
    // B label
    else if (mnemonic === 'b' && args.length === 1) {
      const offset = branchOffset(args[0], address);
      insn = 0x14000000 | (offset & 0x3ffffff);
    }
    // BL label
    else if (mnemonic === 'bl' && args.length === 1) {
      const offset = branchOffset(args[0], address);
      insn = 0x94000000 | (offset & 0x3ffffff);
    }
    // B.eq, B.ne, etc.
    else if (mnemonic.startsWith('b.') && args.length === 1) {
      const condMap: Record<string, number> = {
        'eq': 0, 'ne': 1, 'cs': 2, 'cc': 3, 'mi': 4, 'pl': 5,
        'vs': 6, 'vc': 7, 'hi': 8, 'ls': 9, 'ge': 10, 'lt': 11,
        'gt': 12, 'le': 13, 'al': 14
      };
      const cond = condMap[mnemonic.slice(2)] ?? 14;
      const offset = branchOffset(args[0], address);
      insn = 0x54000000 | (cond << 0) | ((offset & 0x7ffff) << 5);
    }
    // CBZ Xt, label
    else if (mnemonic === 'cbz' && args.length === 2) {
      const offset = branchOffset(args[1], address);
      insn = 0x34000000 | (reg(args[0]) << 0) | ((offset & 0x7ffff) << 5);
    }
    // CBNZ Xt, label
    else if (mnemonic === 'cbnz' && args.length === 2) {
      const offset = branchOffset(args[1], address);
      insn = 0x35000000 | (reg(args[0]) << 0) | ((offset & 0x7ffff) << 5);
    }
    // RET (bare "ret" = ret x30; "ret xn" = ret to register)
    else if (mnemonic === 'ret' && args.length <= 1) {
      const hasReg = args.length === 1 && args[0]!.trim().length > 0;
      const rn = hasReg ? reg(args[0]!) : 30;
      insn = 0xd65f0000 | (rn << 5);  // Rn in bits [9:5]
    }
    // SVC #0
    else if (mnemonic === 'svc' && args.length === 1) {
      insn = 0xd4000001;
    }
    // NOP
    else if (mnemonic === 'nop') {
      insn = 0xd503201f;
    }
    // LDR Xd, [Xn, #offset]
    else if (mnemonic === 'ldr' && args.length === 2) {
      const m = args[1].match(/\[([^\]]+),\s*#(\d+)\]/);
      if (m) {
        const offset = parseInt(m[2], 10) / 8;
        insn = 0xf9400000 | (offset << 10) | (reg(m[1]) << 5) | reg(args[0]);
      } else throw new Error(`Invalid LDR: ${args[1]}`);
    }
    // STR Xd, [Xn, #offset]
    else if (mnemonic === 'str' && args.length === 2) {
      const m = args[1].match(/\[([^\]]+),\s*#(\d+)\]/);
      if (m) {
        const offset = parseInt(m[2], 10) / 8;
        insn = 0xf9000000 | (offset << 10) | (reg(m[1]) << 5) | reg(args[0]);
      } else throw new Error(`Invalid STR: ${args[1]}`);
    }
    else {
      throw new Error(`Unknown or unsupported: ${mnemonic} ${args.join(', ')}`);
    }

    output.push(insn & 0xff, (insn >> 8) & 0xff, (insn >> 16) & 0xff, (insn >> 24) & 0xff);
  }

  return {
    binary: new Uint8Array(output),
    addressToLine: lineIndexMap,
    entryPoint: getEntryPoint(labels),
  };
}
