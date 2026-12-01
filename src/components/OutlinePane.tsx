import React from 'react';
import type { HeadingEntry } from '../utils/markdownEngine';

interface OutlinePaneProps {
  headings: HeadingEntry[];
  activeOffset: number;
  onJumpToOffset: (offset: number) => void;
}

export const OutlinePane: React.FC<OutlinePaneProps> = ({
  headings,
  activeOffset,
  onJumpToOffset,
}) => {
  // Highlight the heading immediately at or preceding the cursor offset
  let activeIndex = -1;
  for (let i = 0; i < headings.length; i++) {
    if (headings[i].byteOffset <= activeOffset) {
      activeIndex = i;
    } else {
      break;
    }
  }

  return (
    <aside
      aria-label="Document Outline"
      className="flex h-full flex-col bg-[#F5F6F8] border-r border-slate-300/90 select-none"
    >
      <div className="flex items-center justify-between px-3 h-8 border-b border-slate-300/80 bg-[#E8EBF0]">
        <span className="text-xs font-semibold tracking-wide text-slate-700">
          Outline
        </span>
        <span className="text-xs font-mono tabular-nums text-slate-500">
          {headings.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto py-1.5">
        {headings.length === 0 ? (
          <div className="px-3 py-6 text-xs text-slate-500 leading-relaxed">
            No headings found. Add a line starting with{' '}
            <code className="font-mono text-slate-700"># Title</code> to populate
            the section outline.
          </div>
        ) : (
          <ul role="listbox" aria-label="Document headings" className="space-y-0.5 px-1">
            {headings.map((h, idx) => {
              const isSelected = idx === activeIndex;
              const indentPx = Math.min(h.level - 1, 4) * 12 + 8;
              return (
                <li key={`${h.byteOffset}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => onJumpToOffset(h.byteOffset)}
                    style={{ paddingLeft: `${indentPx}px` }}
                    className={`group flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sky-700 ${
                      isSelected
                        ? 'bg-[#2C66A8] text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-200/80 hover:text-slate-950'
                    }`}
                  >
                    <span
                      className={`truncate ${
                        h.level === 1 ? 'font-semibold' : 'font-normal'
                      }`}
                    >
                      {h.title}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        isSelected
                          ? 'text-sky-100'
                          : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                    >
                      L{h.lineNumber}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
};
