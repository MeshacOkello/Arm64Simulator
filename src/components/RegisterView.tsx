/**
 * Real-time Register Visualization
 * Compact layout: all registers visible without scrolling
 */

import type { CPUState } from '../simulator';

interface RegisterViewProps {
  state: CPUState;
}

function formatHex(val: bigint): string {
  return '0x' + val.toString(16).padStart(16, '0');
}

function formatBitsGrouped(val: bigint): string {
  const bits = val.toString(2).padStart(64, '0');
  return bits.match(/.{1,8}/g)!.join(' ');
}

export function RegisterView({ state }: RegisterViewProps) {
  const regs = state.X.map((val, i) => ({
    name: `X${i}`,
    value: val,
    alt: i === 30 ? 'LR' : undefined,
  }));

  return (
    <div className="register-view">
      <h3>CPU Registers</h3>
      <div className="register-grid-compact">
        {regs.map(({ name, value, alt }) => (
          <div key={name} className="register-cell" title={formatBitsGrouped(value)}>
            <span className="reg-name">{name}{alt && ` (${alt})`}</span>
            <span className="reg-value">{formatHex(value)}</span>
          </div>
        ))}
      </div>
      <div className="special-regs-row">
        <div className="register-cell" title={formatBitsGrouped(state.LR)}>
          <span className="reg-name">LR</span>
          <span className="reg-value">{formatHex(state.LR)}</span>
        </div>
        <div className="register-cell" title={formatBitsGrouped(state.PC)}>
          <span className="reg-name">PC</span>
          <span className="reg-value">{formatHex(state.PC)}</span>
        </div>
        <div className="register-cell" title={formatBitsGrouped(state.SP)}>
          <span className="reg-name">SP</span>
          <span className="reg-value">{formatHex(state.SP)}</span>
        </div>
      </div>
      <div className="flags-row">
        <span className="flags-label">NZCV</span>
        <span className={`flag ${state.NZCV.N ? 'set' : ''}`} title="Negative">N</span>
        <span className={`flag ${state.NZCV.Z ? 'set' : ''}`} title="Zero">Z</span>
        <span className={`flag ${state.NZCV.C ? 'set' : ''}`} title="Carry">C</span>
        <span className={`flag ${state.NZCV.V ? 'set' : ''}`} title="Overflow">V</span>
        <span className="cycles">Cycles: {state.cycles}</span>
      </div>
    </div>
  );
}
