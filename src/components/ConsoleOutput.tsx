/**
 * Console Output Panel
 * Displays program output and simulator messages
 */

interface ConsoleOutputProps {
  lines: string[];
  onClear: () => void;
}

export function ConsoleOutput({ lines, onClear }: ConsoleOutputProps) {
  return (
    <div className="console-output">
      <div className="console-header">
        <h3>Console Output</h3>
        <button onClick={onClear}>Clear</button>
      </div>
      <div className="console-content">
        {lines.length === 0 ? (
          <span className="console-empty">No output</span>
        ) : (
          lines.map((line, i) => (
            <div key={i} className="console-line">
              {line}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
