/**
 * Assembly Code Editor
 * Edit and assemble ARM64 assembly, with blue highlight for instruction at PC
 * Highlight scrolls with content so it stays on the PC line when scrolling
 */

import { useRef, useEffect } from 'react';

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onAssemble: () => void;
  error?: string;
  /** 0-based line index of the instruction at PC (for highlighting) */
  currentLine?: number;
}

const DEFAULT_CODE = `// alu_shift_test.S - ALU sanity check
// main can also be _start
.global main:
main
    movz    x0, #0x1234, lsl #48
    movk    x0, #0x5678, lsl #32
    movk    x0, #0xabcd, lsl #16
    movk    x0, #0xef00

    // simple ALU sanity
    add     x1, x0, #1
    sub     x1, x1, #1
    eor     x2, x1, x0
    // x2 should be 0 if everything consistent
    cbnz    x2, fail

    // return result in x0
    ret

fail:
    mov     x0, #0xdead
    ret
`;

const LINE_HEIGHT = 22;
const PADDING_PX = 16; // 1rem ≈ 16px

export function CodeEditor({ value, onChange, onAssemble, error, currentLine = -1 }: CodeEditorProps) {
  const lineCount = value.split('\n').length;
  const showHighlight = currentLine >= 0 && currentLine < lineCount;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Sync overlay scroll with textarea scroll so highlight stays on the PC line
  const handleScroll = () => {
    if (textareaRef.current && overlayRef.current) {
      overlayRef.current.scrollTop = textareaRef.current.scrollTop;
      overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  useEffect(() => {
    handleScroll();
  }, [currentLine]);

  return (
    <div className="code-editor">
      <div className="editor-header">
        <h3>Assembly Code</h3>
        <button onClick={onAssemble}>Load</button>
      </div>
      <div className="code-editor-body">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          placeholder="Enter ARM64 assembly..."
          spellCheck={false}
          style={{ lineHeight: `${LINE_HEIGHT}px` }}
        />
        <div
          ref={overlayRef}
          className="line-highlight-overlay"
          aria-hidden
        >
          <div
            className="line-highlight-inner"
            style={{ height: PADDING_PX * 2 + lineCount * LINE_HEIGHT }}
          >
            {showHighlight && (
              <div
                className="line-highlight current"
                style={{
                  top: PADDING_PX + currentLine * LINE_HEIGHT,
                  height: LINE_HEIGHT,
                }}
              />
            )}
          </div>
        </div>
      </div>
      {error && <div className="editor-error">{error}</div>}
    </div>
  );
}

export { DEFAULT_CODE };
