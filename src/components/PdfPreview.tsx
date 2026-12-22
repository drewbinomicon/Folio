import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus, Maximize2 } from 'lucide-react';
import {
  compileMarkdownToPages,
  SAMPLE_BIBLIOGRAPHY,
  type RenderedBlock,
  type RenderedFootnote,
} from '../utils/markdownEngine';
import {
  interpolateRunningText,
  type PageSetupConfig,
} from '../types/pageSetup';

export interface FocusFootnoteRequest {
  label: string;
  pageIndex: number;
  nonce: number;
}

interface PdfPreviewProps {
  compiledMarkdown: string;
  cslStyle: string;
  pdfEngineLabel: string;
  isCompiling: boolean;
  pageSetup: PageSetupConfig;
  imageRegistry?: Record<string, string>;
  onResizeImage?: (imageIndex: number, widthPct: number) => void;
  onUpdateFootnote?: (fn: RenderedFootnote, nextText: string) => void;
  focusFootnoteRequest?: FocusFootnoteRequest | null;
  onReturnFocusToEditor?: () => void;
}

function parseWidthPct(width?: string): number {
  if (!width) return 80;
  const pct = /^(\d+(?:\.\d+)?)%$/.exec(width.trim());
  if (pct) return Math.max(15, Math.min(100, Math.round(Number(pct[1]))));
  return 80;
}

function footnoteKey(fn: RenderedFootnote): string {
  return fn.kind === 'ref' ? `ref:${fn.label ?? fn.num}` : `inline:${fn.inlineIdx ?? fn.num}`;
}

function renderInlineSpans(
  text: string,
  onClickFootnoteNum?: (num: number) => void
): React.ReactNode[] {
  // Parse bold (**), italic (*), inline code (`), inline math ($), and footnote markers ({{FN:n}})
  const tokenRegex =
    /(\{\{FN:\d+\}\}|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\$[^$]+\$)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    const fnMatch = /^\{\{FN:(\d+)\}\}$/.exec(part);
    if (fnMatch) {
      const fnNum = Number(fnMatch[1]);
      return (
        <sup
          key={idx}
          onClick={onClickFootnoteNum ? () => onClickFootnoteNum(fnNum) : undefined}
          title={onClickFootnoteNum ? `Edit footnote ${fnNum} at bottom of page` : undefined}
          className={`ml-0.5 font-sans text-[10px] font-semibold text-sky-800 ${
            onClickFootnoteNum ? 'cursor-pointer hover:underline' : ''
          }`}
        >
          {fnMatch[1]}
        </sup>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1 py-0.5 font-editor text-[0.85em] text-slate-800"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('$') && part.endsWith('$')) {
      return (
        <span
          key={idx}
          className="font-paper italic tracking-wide text-slate-900"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface ResizableFigureProps {
  block: Extract<RenderedBlock, { type: 'image' }>;
  imageRegistry?: Record<string, string>;
  onResizeImage?: (imageIndex: number, widthPct: number) => void;
  onClickFootnoteNum?: (num: number) => void;
}

const ResizableFigure: React.FC<ResizableFigureProps> = ({
  block,
  imageRegistry,
  onResizeImage,
  onClickFootnoteNum,
}) => {
  const figureRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [dragPct, setDragPct] = useState<number | null>(null);

  const committedPct = parseWidthPct(block.width);
  const activePct = dragPct ?? committedPct;
  const resolved =
    imageRegistry?.[block.src] ??
    (/^(?:https?:|data:|blob:|\/)/i.test(block.src) ? block.src : undefined);

  const startDragResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!onResizeImage || !figureRef.current || !frameRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const containerW = figureRef.current.clientWidth || 360;
    const startX = e.clientX;
    const startW = frameRef.current.getBoundingClientRect().width;
    let latestPct = committedPct;

    const onMove = (ev: PointerEvent) => {
      // Centered figure expands symmetrically on both sides, so multiply dx by 2
      const nextW = Math.max(containerW * 0.15, Math.min(containerW, startW + (ev.clientX - startX) * 2));
      latestPct = Math.max(15, Math.min(100, Math.round((nextW / containerW) * 100)));
      setDragPct(latestPct);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragPct(null);
      if (latestPct !== committedPct) {
        onResizeImage(block.imageIndex, latestPct);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <figure ref={figureRef} className="my-4 flex w-full flex-col items-center">
      <div
        ref={frameRef}
        style={{ width: `${activePct}%`, maxWidth: '100%' }}
        className={`group relative select-none ${
          dragPct !== null ? 'ring-1 ring-[#2C66A8]' : ''
        }`}
      >
        {resolved ? (
          <img
            src={resolved}
            alt={block.alt || block.src}
            draggable={false}
            className="block w-full h-auto max-h-96 rounded-sm border border-slate-200 object-contain"
          />
        ) : (
          <div className="flex flex-col items-center justify-center rounded-sm border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center font-editor text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">[Image]</span>
            <span className="mt-1 break-all">{block.src}</span>
          </div>
        )}

        {/* Lightweight hover-only resize controls (no modal, zero extra DOM overhead) */}
        {onResizeImage && (
          <>
            <div
              className={`absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded border border-slate-300/90 bg-white/95 px-1 py-0.5 font-mono text-[10px] text-slate-700 shadow-sm transition-opacity ${
                dragPct !== null ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <button
                type="button"
                aria-label="Shrink image 10%"
                title="Shrink image (-10%)"
                onClick={() => onResizeImage(block.imageIndex, Math.max(15, committedPct - 10))}
                className="flex h-4 w-4 items-center justify-center rounded hover:bg-slate-200"
              >
                −
              </button>
              <span className="px-1 tabular-nums">{activePct}%</span>
              <button
                type="button"
                aria-label="Grow image 10%"
                title="Grow image (+10%)"
                onClick={() => onResizeImage(block.imageIndex, Math.min(100, committedPct + 10))}
                className="flex h-4 w-4 items-center justify-center rounded hover:bg-slate-200"
              >
                +
              </button>
            </div>

            <button
              type="button"
              aria-label="Drag to resize image"
              title="Drag corner to resize image in document"
              onPointerDown={startDragResize}
              className={`absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-[#2C66A8] shadow transition-opacity ${
                dragPct !== null ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            />
          </>
        )}
      </div>

      {block.alt && (
        <figcaption className="mt-1.5 text-center text-[11.5px] italic text-slate-600">
          {renderInlineSpans(block.alt, onClickFootnoteNum)}
        </figcaption>
      )}
    </figure>
  );
};

function renderBlock(
  block: RenderedBlock,
  idx: number,
  imageRegistry?: Record<string, string>,
  onResizeImage?: (imageIndex: number, widthPct: number) => void,
  onClickFootnoteNum?: (num: number) => void
): React.ReactNode {
  switch (block.type) {
    case 'heading': {
      const sizes: Record<number, string> = {
        1: 'text-[21px] font-bold mt-5 mb-2.5 pb-1 border-b border-slate-200 text-slate-950',
        2: 'text-[16.5px] font-semibold mt-4 mb-2 text-slate-900',
        3: 'text-[14.5px] font-semibold mt-3.5 mb-1.5 text-slate-800',
      };
      return (
        <div key={idx} className={sizes[block.level] ?? 'text-sm font-semibold mt-3 mb-1'}>
          {renderInlineSpans(block.text, onClickFootnoteNum)}
        </div>
      );
    }
    case 'paragraph':
      return (
        <p key={idx} className="mb-3 text-[13px] leading-[1.68] text-slate-800">
          {renderInlineSpans(block.text, onClickFootnoteNum)}
        </p>
      );
    case 'blockquote':
      return (
        <blockquote
          key={idx}
          className="my-3.5 rounded bg-slate-50 px-4 py-3 text-[12.5px] italic leading-relaxed text-slate-700 border border-slate-200"
        >
          {renderInlineSpans(block.text, onClickFootnoteNum)}
        </blockquote>
      );
    case 'code':
      return (
        <pre
          key={idx}
          className="my-3 overflow-x-auto rounded border border-slate-200 bg-slate-50 p-3 font-editor text-[11.5px] leading-relaxed text-slate-800"
        >
          <code>{block.content}</code>
        </pre>
      );
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          key={idx}
          className={`mb-3 space-y-1.5 pl-5 text-[13px] leading-[1.6] text-slate-800 ${
            block.ordered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {block.items.map((item, i) => (
            <li key={i}>{renderInlineSpans(item, onClickFootnoteNum)}</li>
          ))}
        </ListTag>
      );
    }
    case 'table':
      return (
        <div key={idx} className="my-3.5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-y border-slate-400 bg-slate-50/80">
                {block.headers.map((h, i) => (
                  <th key={i} className="px-2.5 py-1.5 font-semibold text-slate-900">
                    {renderInlineSpans(h, onClickFootnoteNum)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-slate-200">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 tabular-nums">
                      {renderInlineSpans(cell, onClickFootnoteNum)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'image':
      return (
        <ResizableFigure
          key={idx}
          block={block}
          imageRegistry={imageRegistry}
          onResizeImage={onResizeImage}
          onClickFootnoteNum={onClickFootnoteNum}
        />
      );
    case 'hr':
      return <hr key={idx} className="my-4 border-slate-300" />;
  }
}

export const PdfPreview: React.FC<PdfPreviewProps> = ({
  compiledMarkdown,
  cslStyle,
  pdfEngineLabel,
  isCompiling,
  pageSetup,
  imageRegistry,
  onResizeImage,
  onUpdateFootnote,
  focusFootnoteRequest,
  onReturnFocusToEditor,
}) => {
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [editingFnKey, setEditingFnKey] = useState<string | null>(null);
  const activeFnInputRef = useRef<HTMLInputElement | null>(null);

  const doc = useMemo(
    () => compileMarkdownToPages(compiledMarkdown, cslStyle),
    [compiledMarkdown, cslStyle]
  );

  useEffect(() => {
    if (!focusFootnoteRequest) return;
    setPageIdx(focusFootnoteRequest.pageIndex);
    setEditingFnKey(`ref:${focusFootnoteRequest.label}`);
  }, [focusFootnoteRequest]);

  useEffect(() => {
    if (!editingFnKey) return;
    const raf = requestAnimationFrame(() => {
      const inp = activeFnInputRef.current;
      if (inp) {
        inp.focus();
        inp.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [editingFnKey, pageIdx, focusFootnoteRequest]);

  const totalPages = Math.max(1, doc.pages.length);
  const safePageIdx = Math.min(pageIdx, totalPages - 1);
  const currentPage = doc.pages[safePageIdx];
  const isLastPage = safePageIdx === totalPages - 1;

  // Physical paper dimensions in inches (US Letter vs A4)
  const paperWidthIn = pageSetup.paperSize === 'a4' ? 8.27 : 8.5;
  const paperHeightIn = pageSetup.paperSize === 'a4' ? 11.69 : 11.0;
  const pxPerIn = 61 * zoom;

  const pageWidthPx = Math.round(paperWidthIn * pxPerIn);
  const pageMinHeightPx = Math.round(paperHeightIn * pxPerIn);
  const padTopPx = Math.round(pageSetup.marginTopIn * pxPerIn);
  const padBottomPx = Math.round(pageSetup.marginBottomIn * pxPerIn);
  const padLeftPx = Math.round(pageSetup.marginLeftIn * pxPerIn);
  const padRightPx = Math.round(pageSetup.marginRightIn * pxPerIn);

  const hfCtx = {
    title: doc.meta.title ?? 'Untitled Document',
    author: doc.meta.author ?? '',
    date: doc.meta.date ?? '',
    page: currentPage.pageNumber,
    pages: totalPages,
  };

  const showRunningHeader =
    !(pageSetup.suppressFirstPage && currentPage.pageNumber === 1) &&
    Boolean(pageSetup.headerLeft || pageSetup.headerCenter || pageSetup.headerRight);
  const showRunningFooter = Boolean(
    pageSetup.footerLeft || pageSetup.footerCenter || pageSetup.footerRight
  );

  const handleClickFootnoteNum = onUpdateFootnote
    ? (num: number) => {
        const match = currentPage.footnotes.find((f) => f.num === num);
        if (match) setEditingFnKey(footnoteKey(match));
      }
    : undefined;

  return (
    <section
      aria-label="Live PDF Preview"
      className="flex h-full flex-col bg-[#D6DAE0] border-l border-slate-300/90"
    >
      {/* MuPDF Preview Control Strip */}
      <div className="flex items-center justify-between gap-2 px-2.5 h-8 border-b border-slate-300/80 bg-[#E8EBF0] shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
            disabled={safePageIdx <= 0}
            aria-label="Previous page"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="px-2 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
            {safePageIdx + 1} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
            disabled={safePageIdx >= totalPages - 1}
            aria-label="Next page"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
            aria-label="Zoom out"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-11 text-center font-mono text-xs tabular-nums text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
            aria-label="Zoom in"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1.0)}
            title="Fit page width"
            className="ml-1 flex h-6 items-center gap-1 rounded border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>
        </div>
      </div>

      {/* Scrollable MuPDF RGB Surface */}
      <div className="relative flex-1 overflow-auto p-5">
        {isCompiling && (
          <div className="mb-3 text-center text-xs font-medium text-slate-600">
            Compiling PDF via {pdfEngineLabel}...
          </div>
        )}

        <div className="mx-auto flex justify-center">
          <article
            style={{
              width: `${pageWidthPx}px`,
              minHeight: `${pageMinHeightPx}px`,
              paddingTop: `${Math.max(16, padTopPx)}px`,
              paddingBottom: `${Math.max(16, padBottomPx)}px`,
              paddingLeft: `${Math.max(16, padLeftPx)}px`,
              paddingRight: `${Math.max(16, padRightPx)}px`,
            }}
            className={`relative font-paper flex flex-col justify-between bg-white border border-slate-400/70 shadow-sm transition-opacity duration-150 ${
              isCompiling ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {/* Running Header positioned inside top margin zone */}
            {showRunningHeader && (
              <div
                style={{
                  left: `${Math.max(16, padLeftPx)}px`,
                  right: `${Math.max(16, padRightPx)}px`,
                  top: `${Math.max(8, Math.round(padTopPx * 0.42))}px`,
                }}
                className="pointer-events-none absolute grid grid-cols-3 items-center gap-2 border-b border-slate-200/80 pb-1 font-sans text-[10px] text-slate-500 tabular-nums"
              >
                <span className="truncate text-left">
                  {interpolateRunningText(pageSetup.headerLeft, hfCtx)}
                </span>
                <span className="truncate text-center">
                  {interpolateRunningText(pageSetup.headerCenter, hfCtx)}
                </span>
                <span className="truncate text-right">
                  {interpolateRunningText(pageSetup.headerRight, hfCtx)}
                </span>
              </div>
            )}

            <div>
              {currentPage.isTitlePage && (
                <header className="mb-6 pb-4 border-b border-slate-200 text-center">
                  {doc.meta.title && (
                    <h1 className="text-[22px] font-bold leading-snug text-slate-950 [text-wrap:balance]">
                      {doc.meta.title}
                    </h1>
                  )}
                  {(doc.meta.author || doc.meta.date) && (
                    <div className="mt-2 flex items-center justify-center gap-2 text-[12.5px] text-slate-600">
                      {doc.meta.author && <span>{doc.meta.author}</span>}
                      {doc.meta.author && doc.meta.date && <span aria-hidden="true">·</span>}
                      {doc.meta.date && <span>{doc.meta.date}</span>}
                    </div>
                  )}
                </header>
              )}

              {currentPage.blocks.map((b, i) =>
                renderBlock(b, i, imageRegistry, onResizeImage, handleClickFootnoteNum)
              )}

              {/* Auto-rendered Citeproc Bibliography on final page */}
              {isLastPage && doc.citedKeys.length > 0 && (
                <section className="mt-7 pt-4 border-t border-slate-300">
                  <h2 className="mb-2.5 text-[15px] font-semibold text-slate-950">
                    References
                  </h2>
                  <ol className="space-y-1.5 text-[11.5px] leading-relaxed text-slate-700">
                    {doc.citedKeys.map((key, idx) => {
                      const entry = SAMPLE_BIBLIOGRAPHY[key];
                      const prefix = cslStyle.includes('ieee') ? `[${idx + 1}] ` : '';
                      if (!entry) {
                        return (
                          <li key={key} className="font-editor text-[11px] text-slate-500">
                            {prefix}@{key} (unresolved key — add to active .bib/.ris file)
                          </li>
                        );
                      }
                      return (
                        <li key={key}>
                          {prefix}
                          {entry.author} ({entry.year}). <em>{entry.title}</em>. {entry.venue}.
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}
            </div>

            {/* Bottom-of-Page Footnotes (directly editable in-place, zero extra buffers) */}
            <footer className="mt-6">
              {currentPage.footnotes.length > 0 && (
                <div className="mb-3 pt-2.5 border-t border-slate-300/90 space-y-1">
                  {currentPage.footnotes.map((fn) => {
                    const key = footnoteKey(fn);
                    const isEditing = Boolean(onUpdateFootnote && editingFnKey === key);
                    return (
                      <div
                        key={key}
                        className="flex items-baseline gap-1 text-[11px] leading-snug text-slate-600"
                      >
                        <sup className="shrink-0 font-sans font-semibold text-slate-800">
                          {fn.num}
                        </sup>
                        {isEditing ? (
                          <input
                            ref={activeFnInputRef}
                            type="text"
                            value={fn.text}
                            placeholder="Type footnote text (Enter to return to document)..."
                            aria-label={`Edit footnote ${fn.num}`}
                            onChange={(e) => onUpdateFootnote?.(fn, e.target.value)}
                            onBlur={() => setEditingFnKey(null)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                e.preventDefault();
                                setEditingFnKey(null);
                                onReturnFocusToEditor?.();
                              }
                            }}
                            className="w-full bg-sky-50/70 px-1 py-0.5 font-paper text-[11px] leading-snug text-slate-900 rounded-sm outline-1 outline-sky-600/50"
                          />
                        ) : (
                          <span
                            onClick={onUpdateFootnote ? () => setEditingFnKey(key) : undefined}
                            title={onUpdateFootnote ? 'Click to edit footnote directly at bottom of page' : undefined}
                            className={`flex-1 rounded-sm px-0.5 ${
                              onUpdateFootnote
                                ? 'cursor-text hover:bg-slate-100/90'
                                : ''
                            } ${!fn.text ? 'italic text-slate-400' : ''}`}
                          >
                            {fn.text || 'Click to write footnote...'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </footer>

            {showRunningFooter && (
              <div
                style={{
                  left: `${Math.max(16, padLeftPx)}px`,
                  right: `${Math.max(16, padRightPx)}px`,
                  bottom: `${Math.max(8, Math.round(padBottomPx * 0.42))}px`,
                }}
                className="pointer-events-none absolute grid grid-cols-3 items-center gap-2 border-t border-slate-200/80 pt-1 font-sans text-[10px] text-slate-500 tabular-nums"
              >
                <span className="truncate text-left">
                  {interpolateRunningText(pageSetup.footerLeft, hfCtx)}
                </span>
                <span className="truncate text-center">
                  {interpolateRunningText(pageSetup.footerCenter, hfCtx)}
                </span>
                <span className="truncate text-right">
                  {interpolateRunningText(pageSetup.footerRight, hfCtx)}
                </span>
              </div>
            )}
          </article>
        </div>
      </div>
    </section>
  );
};
