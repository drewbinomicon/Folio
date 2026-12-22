import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getSpellingSuggestions,
  isWordMisspelled,
  tokenizeMarkdownStyles,
  type StyleCode,
} from '../utils/markdownEngine';

export interface MarkdownEditorHandle {
  wrapSelection: (prefix: string, suffix: string, placeholder: string) => void;
  applyHeading: (level: number) => void;
  insertFootnote: () => void;
  insertCitation: (key: string) => void;
  insertTable: () => void;
  insertImage: (alt: string, src: string, width?: string) => string;
  insertPageBreak: () => void;
  getCursorOffset: () => number;
  setCaretOffset: (offset: number) => void;
  jumpToOffset: (byteOffset: number) => void;
  focus: () => void;
}

interface MarkdownEditorProps {
  value: string;
  onChange: (next: string) => void;
  spellEnabled: boolean;
  sessionDict: Set<string>;
  onAddSessionWord: (word: string) => void;
  onCursorOffsetChange: (offset: number) => void;
  onSaveShortcut: () => void;
  onCompileShortcut: () => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  word: string;
  wordStart: number;
  wordEnd: number;
  isMisspelled: boolean;
  suggestions: string[];
}

const STYLE_CLASS_MAP: Record<StyleCode, string> = {
  A: 'text-slate-900',
  B: 'text-[#184E8A] font-semibold',
  C: 'text-slate-950 font-semibold',
  D: 'text-slate-700 italic',
  E: 'text-[#695230]',
  F: 'text-[#7C3A98]',
  G: 'text-[#147656] font-semibold',
  H: 'text-[#823E18]',
  I: 'text-[#C62020] italic underline decoration-wavy decoration-[#C62020]/70 underline-offset-2',
};

export const MarkdownEditor = forwardRef<MarkdownEditorHandle, MarkdownEditorProps>(
  (
    {
      value,
      onChange,
      spellEnabled,
      sessionDict,
      onAddSessionWord,
      onCursorOffsetChange,
      onSaveShortcut,
      onCompileShortcut,
    },
    ref
  ) => {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const highlightRef = useRef<HTMLPreElement | null>(null);
    const gutterRef = useRef<HTMLDivElement | null>(null);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

    const styledRuns = useMemo(
      () => tokenizeMarkdownStyles(value, spellEnabled, sessionDict),
      [value, spellEnabled, sessionDict]
    );

    const lineCount = useMemo(
      () => (value.length === 0 ? 1 : value.split('\n').length),
      [value]
    );

    const syncScroll = useCallback(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      if (highlightRef.current) {
        highlightRef.current.scrollTop = ta.scrollTop;
        highlightRef.current.scrollLeft = ta.scrollLeft;
      }
      if (gutterRef.current) {
        gutterRef.current.scrollTop = ta.scrollTop;
      }
    }, []);

    const updateSelection = useCallback(
      (nextValue: string, selStart: number, selEnd: number) => {
        onChange(nextValue);
        requestAnimationFrame(() => {
          const ta = textareaRef.current;
          if (!ta) return;
          ta.focus();
          ta.setSelectionRange(selStart, selEnd);
          onCursorOffsetChange(selStart);
        });
      },
      [onChange, onCursorOffsetChange]
    );

    const wrapSelection = useCallback(
      (prefix: string, suffix: string, placeholder: string) => {
        const ta = textareaRef.current;
        const start = ta ? ta.selectionStart : value.length;
        const end = ta ? ta.selectionEnd : value.length;
        const selected = value.slice(start, end);

        if (end > start) {
          if (selected.startsWith(prefix) && selected.endsWith(suffix) && selected.length >= prefix.length + suffix.length) {
            const unwrapped = selected.slice(prefix.length, selected.length - suffix.length);
            const next = value.slice(0, start) + unwrapped + value.slice(end);
            updateSelection(next, start, start + unwrapped.length);
          } else {
            const wrapped = prefix + selected + suffix;
            const next = value.slice(0, start) + wrapped + value.slice(end);
            updateSelection(next, start + prefix.length, start + prefix.length + selected.length);
          }
        } else {
          const inserted = prefix + placeholder + suffix;
          const next = value.slice(0, start) + inserted + value.slice(end);
          updateSelection(next, start + prefix.length, start + prefix.length + placeholder.length);
        }
      },
      [value, updateSelection]
    );

    const applyHeading = useCallback(
      (level: number) => {
        const ta = textareaRef.current;
        const pos = ta ? ta.selectionStart : 0;
        const lineStart = value.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
        let lineEnd = value.indexOf('\n', pos);
        if (lineEnd === -1) lineEnd = value.length;

        const line = value.slice(lineStart, lineEnd).replace(/^#{1,6}\s+/, '');
        const prefix = '#'.repeat(Math.max(1, Math.min(6, level))) + ' ';
        const updatedLine = prefix + line;
        const next = value.slice(0, lineStart) + updatedLine + value.slice(lineEnd);
        updateSelection(next, lineStart + updatedLine.length, lineStart + updatedLine.length);
      },
      [value, updateSelection]
    );

    const insertAtCursor = useCallback(
      (snippet: string): string => {
        const ta = textareaRef.current;
        const start = ta ? ta.selectionStart : value.length;
        const end = ta ? ta.selectionEnd : value.length;
        const next = value.slice(0, start) + snippet + value.slice(end);
        const caret = start + snippet.length;
        updateSelection(next, caret, caret);
        return next;
      },
      [value, updateSelection]
    );

    const jumpToOffset = useCallback(
      (byteOffset: number) => {
        const ta = textareaRef.current;
        if (!ta) return;
        const clamped = Math.max(0, Math.min(byteOffset, value.length));
        ta.focus();
        ta.setSelectionRange(clamped, clamped);
        onCursorOffsetChange(clamped);

        // Estimate scroll target from line index (22px line-height)
        const lineIdx = value.slice(0, clamped).split('\n').length - 1;
        ta.scrollTop = Math.max(0, lineIdx * 22 - 48);
        syncScroll();
      },
      [value, onCursorOffsetChange, syncScroll]
    );

    useImperativeHandle(
      ref,
      () => ({
        wrapSelection,
        applyHeading,
        insertFootnote: () => wrapSelection('^[', ']', 'Footnote text'),
        insertCitation: (key: string) => {
          const clean = key.trim().replace(/^@/, '') || 'macfarlane2024';
          insertAtCursor(`[@${clean}]`);
        },
        insertTable: () => {
          insertAtCursor(
            '\n| Column 1 | Column 2 | Column 3 |\n| -------- | -------- | -------- |\n| Cell 1   | Cell 2   | Cell 3   |\n| Cell 4   | Cell 5   | Cell 6   |\n'
          );
        },
        insertImage: (alt: string, src: string, width?: string) => {
          const cleanAlt = alt.replace(/[\[\]]/g, '').trim() || 'Figure';
          const attr = width ? `{width=${width}}` : '';
          return insertAtCursor(`\n![${cleanAlt}](${src})${attr}\n`);
        },
        insertPageBreak: () => {
          insertAtCursor('\n\\newpage\n\n');
        },
        getCursorOffset: () => textareaRef.current?.selectionStart ?? value.length,
        setCaretOffset: (offset: number) => {
          requestAnimationFrame(() => {
            const ta = textareaRef.current;
            if (!ta) return;
            const clamped = Math.max(0, Math.min(offset, ta.value.length));
            ta.focus();
            ta.setSelectionRange(clamped, clamped);
            onCursorOffsetChange(clamped);
          });
        },
        jumpToOffset,
        focus: () => textareaRef.current?.focus(),
      }),
      [wrapSelection, applyHeading, insertAtCursor, jumpToOffset, value.length, onCursorOffsetChange]
    );

    useEffect(() => {
      if (!contextMenu) return;
      const close = () => setContextMenu(null);
      window.addEventListener('click', close);
      window.addEventListener('keydown', close);
      return () => {
        window.removeEventListener('click', close);
        window.removeEventListener('keydown', close);
      };
    }, [contextMenu]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onSaveShortcut();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        onCompileShortcut();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        wrapSelection('**', '**', 'bold text');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        wrapSelection('*', '*', 'italic text');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        applyHeading(Number(e.key));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        insertAtCursor('\n\\newpage\n\n');
      }
    };

    const handleContextMenu = (e: React.MouseEvent<HTMLTextAreaElement>) => {
      e.preventDefault();
      const ta = textareaRef.current;
      if (!ta) return;

      const pos = ta.selectionStart;
      let wStart = pos;
      let wEnd = pos;
      while (wStart > 0 && /[A-Za-z']/.test(value[wStart - 1])) wStart--;
      while (wEnd < value.length && /[A-Za-z']/.test(value[wEnd])) wEnd++;

      const word = value.slice(wStart, wEnd);
      const misspelled =
        spellEnabled && word.length >= 2 && isWordMisspelled(word, sessionDict);
      const suggestions = misspelled ? getSpellingSuggestions(word, sessionDict) : [];

      setContextMenu({
        x: Math.min(e.clientX, window.innerWidth - 220),
        y: Math.min(e.clientY, window.innerHeight - 240),
        word,
        wordStart: wStart,
        wordEnd: wEnd,
        isMisspelled: misspelled,
        suggestions,
      });
    };

    const replaceWord = (replacement: string) => {
      if (!contextMenu) return;
      const next =
        value.slice(0, contextMenu.wordStart) +
        replacement +
        value.slice(contextMenu.wordEnd);
      const caret = contextMenu.wordStart + replacement.length;
      setContextMenu(null);
      updateSelection(next, caret, caret);
    };

    return (
      <div className="relative flex h-full flex-col bg-[#FCFCFA] overflow-hidden">
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* FLTK-style Line Number Gutter */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-11 shrink-0 overflow-hidden border-r border-slate-200 bg-[#F4F5F7] py-4 pr-2.5 text-right font-editor text-xs leading-[22px] text-slate-400 select-none tabular-nums"
          >
            {Array.from({ length: lineCount }, (_, idx) => (
              <div key={idx}>{idx + 1}</div>
            ))}
          </div>

          {/* Synchronized Syntax Highlight Overlay + Editable Textarea */}
          <div className="relative flex-1 min-w-0 overflow-hidden">
            <pre
              ref={highlightRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre-wrap break-words p-4 font-editor text-[13.5px] leading-[22px]"
            >
              {styledRuns.map((run, idx) => (
                <span key={idx} className={STYLE_CLASS_MAP[run.style]}>
                  {run.text}
                </span>
              ))}
              {value.endsWith('\n') ? '\n ' : ''}
            </pre>

            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                onCursorOffsetChange(e.target.selectionStart);
              }}
              onScroll={syncScroll}
              onKeyDown={handleKeyDown}
              onContextMenu={handleContextMenu}
              onClick={(e) => onCursorOffsetChange(e.currentTarget.selectionStart)}
              onKeyUp={(e) => onCursorOffsetChange(e.currentTarget.selectionStart)}
              spellCheck={false}
              aria-label="Markdown document editor"
              className="absolute inset-0 h-full w-full resize-none overflow-y-auto bg-transparent p-4 font-editor text-[13.5px] leading-[22px] text-transparent caret-slate-900 selection:bg-sky-600/20 focus:outline-none"
            />
          </div>
        </div>

        {/* Right-click Hunspell Context Menu */}
        {contextMenu && (
          <div
            role="menu"
            style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 w-52 rounded border border-slate-300 bg-[#F8F9FA] py-1 shadow-lg text-[13px] text-slate-800"
          >
            {contextMenu.isMisspelled && (
              <>
                <div className="px-3 py-1 text-[11px] font-medium text-slate-500">
                  Hunspell: “{contextMenu.word}”
                </div>
                {contextMenu.suggestions.length === 0 ? (
                  <div className="px-3 py-1.5 text-xs text-slate-400 italic">
                    No suggestions
                  </div>
                ) : (
                  contextMenu.suggestions.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      role="menuitem"
                      onClick={() => replaceWord(sug)}
                      className="flex w-full items-center px-3 py-1.5 text-left font-medium text-slate-900 hover:bg-[#2C66A8] hover:text-white"
                    >
                      {sug}
                    </button>
                  ))
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onAddSessionWord(contextMenu.word.toLowerCase());
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center px-3 py-1.5 text-left text-slate-700 hover:bg-[#2C66A8] hover:text-white"
                >
                  Add to Session Dictionary
                </button>
                <div className="my-1 border-t border-slate-200" />
              </>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const ta = textareaRef.current;
                if (ta) {
                  const sel = value.slice(ta.selectionStart, ta.selectionEnd);
                  if (sel) navigator.clipboard?.writeText(sel);
                }
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#2C66A8] hover:text-white"
            >
              <span>Copy</span>
              <span className="font-mono text-[11px] opacity-65">Ctrl+C</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setContextMenu(null);
                try {
                  const clip = await navigator.clipboard?.readText();
                  if (clip) insertAtCursor(clip);
                } catch {
                  // Browser clipboard permissions may restrict programmatic paste
                }
              }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[#2C66A8] hover:text-white"
            >
              <span>Paste</span>
              <span className="font-mono text-[11px] opacity-65">Ctrl+V</span>
            </button>
          </div>
        )}
      </div>
    );
  }
);

MarkdownEditor.displayName = 'MarkdownEditor';
