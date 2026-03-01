import { useState, useCallback, useEffect, useRef } from 'react';
import { Memory, Executor, assemble } from './simulator';
import { RegisterView } from './components/RegisterView';
import { MemoryRegions } from './components/MemoryRegions';
import { ExecutionControls } from './components/ExecutionControls';
import { CodeEditor, DEFAULT_CODE } from './components/CodeEditor';
import { ConsoleOutput } from './components/ConsoleOutput';
import './App.css';

function App() {
  const [memory] = useState(() => new Memory());
  const [executor] = useState(() => new Executor(memory));
  const [state, setState] = useState(() => executor.getState());
  const [code, setCode] = useState(DEFAULT_CODE);
  const [error, setError] = useState<string | undefined>();
  const [consoleLines, setConsoleLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [addressToLine, setAddressToLine] = useState<Map<number, number>>(new Map());
  const runRef = useRef<number | null>(null);

  const refreshState = useCallback(() => {
    setState(executor.getState());
  }, [executor]);

  const handleStep = useCallback(() => {
    executor.step();
    refreshState();
  }, [executor, refreshState]);

  const handleRun = useCallback(() => {
    if (state.halted) return;
    setRunning(true);
    const run = () => {
      if (executor.getState().halted) {
        setRunning(false);
        refreshState();
        return;
      }
      executor.step();
      refreshState();
      runRef.current = window.setTimeout(run, 1000);
    };
    runRef.current = window.setTimeout(run, 1000);
  }, [executor, refreshState, state.halted]);

  const handlePause = useCallback(() => {
    if (runRef.current) {
      clearTimeout(runRef.current);
      runRef.current = null;
    }
    setRunning(false);
  }, []);

  const handleAssemble = useCallback(() => {
    try {
      setError(undefined);
      const { binary, addressToLine: addrMap, entryPoint } = assemble(code);
      setAddressToLine(addrMap);
      memory.clear();
      executor.reset();
      executor.loadProgram(binary, entryPoint);
      refreshState();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [code, memory, executor, refreshState]);

  const handleReset = useCallback(() => {
    handlePause();
    handleAssemble();
  }, [handlePause, handleAssemble]);

  const handleClearConsole = useCallback(() => {
    setConsoleLines([]);
  }, []);

  useEffect(() => {
    return () => {
      if (runRef.current) clearTimeout(runRef.current);
    };
  }, []);

  // Load default program on mount
  useEffect(() => {
    handleAssemble();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <h1>ARM64 CPU Simulator</h1>
        <p className="subtitle">High-fidelity simulator with cycle-accurate execution</p>
      </header>

      <main className="app-main">
        <div className="top-row">
          <section className="code-panel">
            <CodeEditor
              value={code}
              onChange={setCode}
              onAssemble={handleAssemble}
              error={error}
              currentLine={addressToLine.get(Number(state.PC)) ?? -1}
            />
          </section>
          <section className="right-panel">
            <ExecutionControls
              onStep={handleStep}
              onRun={handleRun}
              onPause={handlePause}
              onReset={handleReset}
              halted={state.halted}
              running={running}
              pc={state.PC}
              lastInstruction={state.lastInstruction}
              error={error}
            />
            <RegisterView state={state} />
          </section>
        </div>
        <div className="bottom-row">
          <MemoryRegions memory={memory} sp={state.SP} />
        </div>
        <div className="console-panel">
          <ConsoleOutput lines={consoleLines} onClear={handleClearConsole} />
        </div>
      </main>
    </div>
  );
}

export default App;
