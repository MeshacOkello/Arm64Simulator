/**
 * Single-Step Execution Control
 * Step, Run, Pause, Reset with PC display and status
 */

interface ExecutionControlsProps {
  onStep: () => void;
  onRun: () => void;
  onPause: () => void;
  onReset: () => void;
  halted: boolean;
  running: boolean;
  pc: bigint;
  lastInstruction?: string;
  error?: string;
}

export function ExecutionControls({
  onStep,
  onRun,
  onPause,
  onReset,
  halted,
  running,
  pc,
  lastInstruction,
  error,
}: ExecutionControlsProps) {
  const status = halted ? 'Halted' : running ? 'Running...' : 'Ready to step';

  return (
    <div className="execution-controls">
      <h3>Execution Controls</h3>
      <div className="control-buttons">
        <button onClick={onStep} disabled={halted || running} title="Execute one instruction">
          Step
        </button>
        <button onClick={onRun} disabled={halted || running} title="Run until halt">
          Run
        </button>
        <button onClick={onPause} disabled={!running} title="Pause execution">
          Pause
        </button>
        <button onClick={onReset} title="Reset CPU state">
          Reset
        </button>
      </div>
      {error && (
        <div className="control-error">
          Error: {error}
        </div>
      )}
      <div className="pc-display">
        PC: 0x{pc.toString(16).padStart(8, '0')} ({Number(pc)}) | {lastInstruction || '—'}
      </div>
      <div className="control-status">{status}</div>
    </div>
  );
}
