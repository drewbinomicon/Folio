/**
 * Folio — Ultra-Lightweight FLTK C++17 Word Processor
 * Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  FileUp,
  Save,
  Table,
  SeparatorHorizontal,
  Play,
  PanelLeft,
  PanelRight,
  SpellCheck,
  BookOpen,
  MessageSquareQuote,
  Download,
  SlidersHorizontal,
  FileDown,
  ChevronDown,
  ImagePlus,
} from 'lucide-react';
import { OutlinePane } from './components/OutlinePane';
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
} from './components/MarkdownEditor';
import { PdfPreview, type FocusFootnoteRequest } from './components/PdfPreview';
import {
  PipelineView,
  type PipelineSettings,
} from './components/PipelineView';
import { SourceExplorer } from './components/SourceExplorer';
import { BuildGuide } from './components/BuildGuide';
import { PageSetupModal } from './components/PageSetupModal';
import {
  computeStats,
  extractOutline,
  INITIAL_DOCUMENT,
  insertPageFootnoteInMarkdown,
  SAMPLE_BIBLIOGRAPHY,
  updateFootnoteInMarkdown,
  updateImageWidthInMarkdown,
  type RenderedFootnote,
} from './utils/markdownEngine';
import {
  buildYamlLayoutSnippet,
  DEFAULT_PAGE_SETUP,
  type PageSetupConfig,
} from './types/pageSetup';
import { buildZipArchive, inspectZipBuffer } from './utils/zipBuilder';
import {
  EXPORT_FORMATS,
  exportDocumentAs,
  type ClientExportFormat,
} from './utils/documentExporters';
import { CPP_SOURCE_FILES } from './data/cppSourceFiles';
import {
  WIN32_BINARY_FILES,
  WIN32_SOURCE_FILES,
} from './data/win32SourceFiles';
import folioIconSvg from '../public/folio-icon.svg?raw';

type ActiveTab = 'editor' | 'pipeline' | 'source' | 'build';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('editor');
  const [fileName, setFileName] = useState<string>('minimalist-typesetting.md');
  const [markdown, setMarkdown] = useState<string>(INITIAL_DOCUMENT);
  const [compiledMarkdown, setCompiledMarkdown] = useState<string>(INITIAL_DOCUMENT);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [cursorOffset, setCursorOffset] = useState<number>(0);

  const [showOutline, setShowOutline] = useState<boolean>(true);
  const [showPreview, setShowPreview] = useState<boolean>(true);
  const [spellEnabled, setSpellEnabled] = useState<boolean>(true);
  const [sessionDict, setSessionDict] = useState<Set<string>>(() => new Set());

  const [outlineWidth, setOutlineWidth] = useState<number>(216);
  const [previewWidth, setPreviewWidth] = useState<number>(520);

  const [pipelineSettings, setPipelineSettings] = useState<PipelineSettings>({
    referenceDocx: 'reference.docx',
    referenceOdt: 'reference.odt',
    cslStyle: 'chicago-author-date.csl',
    bibliographyFile: 'references.bib',
    pdfEngine: 'auto',
  });

  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [compileStatus, setCompileStatus] = useState<string>('PDF compiled (typst)');
  const [citeDialogOpen, setCiteDialogOpen] = useState<boolean>(false);
  const [customCiteKey, setCustomCiteKey] = useState<string>('macfarlane2024');
  const [pageSetup, setPageSetup] = useState<PageSetupConfig>(DEFAULT_PAGE_SETUP);
  const [pageSetupOpen, setPageSetupOpen] = useState<boolean>(false);
  const [exportMenuPos, setExportMenuPos] = useState<{ left: number; top: number } | null>(null);
  const [imageRegistry, setImageRegistry] = useState<Record<string, string>>({});
  const [focusFootnoteReq, setFocusFootnoteReq] = useState<FocusFootnoteRequest | null>(null);

  const editorRef = useRef<MarkdownEditorHandle | null>(null);
  const openFileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const imageUrlsRef = useRef<string[]>([]);
  const returnCaretRef = useRef<number | null>(null);
  const exportBtnRef = useRef<HTMLButtonElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const compileTimerRef = useRef<number | null>(null);

  const headings = useMemo(() => extractOutline(markdown), [markdown]);
  const stats = useMemo(() => computeStats(markdown), [markdown]);

  const activeEngineLabel = useMemo(() => {
    switch (pipelineSettings.pdfEngine) {
      case 'typst':
        return 'typst';
      case 'xelatex':
        return 'xelatex';
      case 'pdflatex':
        return 'pdflatex';
      default:
        return 'typst';
    }
  }, [pipelineSettings.pdfEngine]);

  const triggerCompilePreview = useCallback(
    (sourceText: string, reason = 'Compiled') => {
      if (compileTimerRef.current !== null) {
        window.clearTimeout(compileTimerRef.current);
      }
      setIsCompiling(true);
      setCompileStatus(`Compiling via ${activeEngineLabel}...`);

      compileTimerRef.current = window.setTimeout(() => {
        setCompiledMarkdown(sourceText);
        setIsCompiling(false);
        setCompileStatus(`${reason} (${activeEngineLabel})`);
        compileTimerRef.current = null;
      }, 160);
    },
    [activeEngineLabel]
  );

  useEffect(() => {
    return () => {
      if (compileTimerRef.current !== null) {
        window.clearTimeout(compileTimerRef.current);
      }
      for (const url of imageUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      imageUrlsRef.current = [];
    };
  }, []);

  // Zero-RAM-overhead live sync so edits, footnotes, and image changes appear immediately in the viewer
  useEffect(() => {
    if (!showPreview || markdown === compiledMarkdown) return;
    const id = window.setTimeout(() => {
      setCompiledMarkdown(markdown);
    }, 120);
    return () => window.clearTimeout(id);
  }, [markdown, compiledMarkdown, showPreview]);

  const handleDownloadSourceBundle = useCallback(() => {
    const zipBlob = buildZipArchive([
      ...CPP_SOURCE_FILES.map((f) => ({
        path: `folio/${f.path}`,
        content: f.content,
      })),
      {
        path: 'folio/assets/folio-icon.svg',
        content: folioIconSvg,
      },
      ...WIN32_SOURCE_FILES.map((f) => ({
        path: `folio/${f.path}`,
        content: f.content,
      })),
      ...WIN32_BINARY_FILES.map((f) => ({
        path: `folio/${f.path}`,
        content: f.bytes,
      })),
    ]);
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'folio-source.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, []);

  const handleSaveMarkdown = useCallback(() => {
    setIsDirty(false);
    triggerCompilePreview(markdown, 'Saved & compiled');
  }, [markdown, triggerCompilePreview]);

  const handleExportMarkdownFile = useCallback(() => {
    const outName = exportDocumentAs(
      'md',
      fileName,
      markdown,
      pipelineSettings.cslStyle,
      pageSetup
    );
    setIsDirty(false);
    triggerCompilePreview(markdown, `Saved ${outName}`);
  }, [markdown, fileName, pipelineSettings.cslStyle, pageSetup, triggerCompilePreview]);

  const handleExportAs = useCallback(
    (format: ClientExportFormat) => {
      setExportMenuPos(null);
      const outName = exportDocumentAs(
        format,
        fileName,
        markdown,
        pipelineSettings.cslStyle,
        pageSetup
      );
      setCompileStatus(`Exported ${outName}`);
    },
    [fileName, markdown, pipelineSettings.cslStyle, pageSetup]
  );

  const toggleExportMenu = useCallback(() => {
    if (exportMenuPos) {
      setExportMenuPos(null);
      return;
    }
    const btn = exportBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 280;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
    setExportMenuPos({ left, top: rect.bottom + 4 });
  }, [exportMenuPos]);

  useEffect(() => {
    if (!exportMenuPos) return;
    const onMouseDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        exportMenuRef.current?.contains(target) ||
        exportBtnRef.current?.contains(target)
      ) {
        return;
      }
      setExportMenuPos(null);
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setExportMenuPos(null);
    };
    const onResize = () => setExportMenuPos(null);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [exportMenuPos]);

  const handleImportFile = useCallback(
    async (file: File) => {
      const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
      if (['.md', '.markdown', '.tex', '.txt', '.bib', '.ris'].includes(ext)) {
        const text = await file.text();
        setFileName(file.name);
        setMarkdown(text);
        setIsDirty(false);
        triggerCompilePreview(text, `Loaded ${file.name}`);
        return;
      }

      const buf = await file.arrayBuffer();
      const zip = inspectZipBuffer(buf);
      if (zip) {
        setCompileStatus(
          `Inspected ${zip.summary} — run native Folio binary for Pandoc import`
        );
        return;
      }
      setCompileStatus(
        `Classified ${file.name} — see Pipeline tab for CLI filter chain`
      );
    },
    [triggerCompilePreview]
  );

  const handleInsertImageFile = useCallback(
    (file: File) => {
      const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_') || 'image.png';
      const relPath = `assets/${safeName}`;
      const caption =
        file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .trim() || 'Figure';
      const blobUrl = URL.createObjectURL(file);
      imageUrlsRef.current.push(blobUrl);

      setImageRegistry((prev) => ({
        ...prev,
        [relPath]: blobUrl,
      }));

      const nextMarkdown = editorRef.current?.insertImage(caption, relPath, '80%');
      if (typeof nextMarkdown === 'string') {
        setIsDirty(true);
        setCompiledMarkdown(nextMarkdown);
        setCompileStatus(`Inserted ${relPath}`);
      } else {
        setCompileStatus(`Inserted ${relPath}`);
      }
    },
    []
  );

  const handleInsertPageFootnote = useCallback(() => {
    const pos = editorRef.current?.getCursorOffset() ?? markdown.length;
    const { nextMarkdown, caretAfterRef, label, pageIndex } =
      insertPageFootnoteInMarkdown(markdown, pos);
    setMarkdown(nextMarkdown);
    setCompiledMarkdown(nextMarkdown);
    setIsDirty(true);
    returnCaretRef.current = caretAfterRef;
    setCompileStatus(`Inserted footnote [^${label}] at bottom of page ${pageIndex + 1}`);

    if (showPreview) {
      setFocusFootnoteReq({ label, pageIndex, nonce: Date.now() });
    } else {
      const defOffset = nextMarkdown.indexOf(`[^${label}]: `);
      editorRef.current?.setCaretOffset(
        defOffset >= 0 ? defOffset + `[^${label}]: `.length : caretAfterRef
      );
    }
  }, [markdown, showPreview]);

  const handleUpdateFootnote = useCallback((fn: RenderedFootnote, nextText: string) => {
    setMarkdown((prev) => {
      const updated = updateFootnoteInMarkdown(prev, fn, nextText);
      setCompiledMarkdown(updated);
      return updated;
    });
    setIsDirty(true);
  }, []);

  const handleResizeImage = useCallback((imageIndex: number, widthPct: number) => {
    setMarkdown((prev) => {
      const updated = updateImageWidthInMarkdown(prev, imageIndex, widthPct);
      setCompiledMarkdown(updated);
      return updated;
    });
    setIsDirty(true);
    setCompileStatus(`Resized image to ${widthPct}%`);
  }, []);

  const handleReturnFocusToEditor = useCallback(() => {
    if (returnCaretRef.current !== null) {
      const target = returnCaretRef.current;
      returnCaretRef.current = null;
      editorRef.current?.setCaretOffset(target);
    } else {
      editorRef.current?.focus();
    }
  }, []);

  const handleSyncPageSetupToYaml = useCallback(() => {
    const snippet = buildYamlLayoutSnippet(pageSetup);
    const layoutKeys = new Set([
      'papersize',
      'margin-top',
      'margin-bottom',
      'margin-left',
      'margin-right',
      'header-left',
      'header-center',
      'header-right',
      'footer-left',
      'footer-center',
      'footer-right',
    ]);

    let nextMarkdown: string;
    if (markdown.startsWith('---\n') || markdown.startsWith('---\r\n')) {
      const lines = markdown.split('\n');
      let closeIdx = -1;
      for (let i = 1; i < lines.length; i++) {
        const clean = lines[i].replace(/\r$/, '').trim();
        if (clean === '---' || clean === '...') {
          closeIdx = i;
          break;
        }
      }
      if (closeIdx > 0) {
        const preserved = lines.slice(1, closeIdx).filter((l) => {
          const colon = l.indexOf(':');
          if (colon <= 0) return true;
          return !layoutKeys.has(l.slice(0, colon).trim().toLowerCase());
        });
        nextMarkdown = [
          '---',
          ...preserved,
          snippet,
          ...lines.slice(closeIdx),
        ].join('\n');
      } else {
        nextMarkdown = `---\n${snippet}\n---\n\n${markdown}`;
      }
    } else {
      nextMarkdown = `---\n${snippet}\n---\n\n${markdown}`;
    }

    setMarkdown(nextMarkdown);
    setIsDirty(true);
    triggerCompilePreview(nextMarkdown, 'Synced page setup to YAML');
  }, [markdown, pageSetup, triggerCompilePreview]);

  // Draggable FL_Tile splitters
  const startResizeOutline = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = outlineWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(150, Math.min(340, startW + (ev.clientX - startX)));
      setOutlineWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizePreview = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = previewWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(320, Math.min(760, startW - (ev.clientX - startX)));
      setPreviewWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F3F4F6] text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-8 border-b border-slate-300 bg-white px-5">
        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
        >
          <img
            src="/folio-icon.svg"
            alt=""
            width={22}
            height={22}
            className="h-[22px] w-[22px] shrink-0"
          />
          <span>Folio</span>
        </button>

        <nav
          aria-label="Primary sections"
          className="flex items-center gap-6 text-sm font-medium"
        >
          {(
            [
              ['editor', 'Editor'],
              ['pipeline', 'Pipeline'],
              ['source', 'Source'],
              ['build', 'Build'],
            ] as const
          ).map(([id, label]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-[#2C66A8]" />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={handleDownloadSourceBundle}
          className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Download Source
        </button>
      </header>

      {/* Main Content Area */}
      {activeTab === 'editor' ? (
        <div className="flex flex-1 min-h-0 flex-col">
          {/* FLTK-style Formatting & Document Toolbar */}
          <div className="flex shrink-0 items-center justify-between gap-3 overflow-x-auto border-b border-slate-300 bg-[#ECEEF2] px-3 py-1.5">
            <div className="flex items-center gap-1">
              <input
                ref={openFileInputRef}
                type="file"
                className="hidden"
                accept=".md,.markdown,.tex,.txt,.bib,.ris,.docx,.odt,.epub,.pages,.pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportFile(f);
                  e.target.value = '';
                }}
              />
              <input
                ref={imageInputRef}
                type="file"
                className="hidden"
                accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/bmp,image/tiff"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleInsertImageFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => openFileInputRef.current?.click()}
                title="Open or Inspect Document (Ctrl+O)"
                className="inline-flex h-7 items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FileUp className="h-3.5 w-3.5 text-slate-600" />
                Open
              </button>
              <button
                type="button"
                onClick={handleExportMarkdownFile}
                title="Save .md & Compile Preview (Ctrl+S)"
                className="inline-flex h-7 items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Save className="h-3.5 w-3.5 text-slate-600" />
                Save
              </button>
              <button
                ref={exportBtnRef}
                type="button"
                onClick={toggleExportMenu}
                aria-haspopup="menu"
                aria-expanded={exportMenuPos !== null}
                title="Export document as DOCX, ODT, RTF, HTML, LaTeX, Markdown, or Plain Text"
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  exportMenuPos
                    ? 'border-sky-700/50 bg-sky-50 text-sky-900'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <FileDown className="h-3.5 w-3.5 text-slate-600" />
                Export As
                <ChevronDown className="h-3 w-3 text-slate-500" />
              </button>

              <div className="mx-1.5 h-4 w-px bg-slate-300 shrink-0" />

              <button
                type="button"
                onClick={() => editorRef.current?.wrapSelection('**', '**', 'bold text')}
                title="Bold (Ctrl+B)"
                aria-label="Bold"
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shrink-0"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => editorRef.current?.wrapSelection('*', '*', 'italic text')}
                title="Italic (Ctrl+I)"
                aria-label="Italic"
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shrink-0"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>

              <div className="mx-1.5 h-4 w-px bg-slate-300 shrink-0" />

              {[1, 2, 3].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => editorRef.current?.applyHeading(lvl)}
                  title={`Heading ${lvl} (Ctrl+${lvl})`}
                  className="inline-flex h-7 items-center justify-center rounded border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  H{lvl}
                </button>
              ))}

              <div className="mx-1.5 h-4 w-px bg-slate-300 shrink-0" />

              <button
                type="button"
                onClick={handleInsertPageFootnote}
                title="Insert bottom-of-page footnote [^n] and edit directly in the page viewer"
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <MessageSquareQuote className="h-3.5 w-3.5 text-slate-600" />
                Footnote
              </button>
              <button
                type="button"
                onClick={() => setCiteDialogOpen(true)}
                title="Insert Citation [@key]"
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-3.5 w-3.5 text-slate-600" />
                Cite
              </button>
              <button
                type="button"
                onClick={() => editorRef.current?.insertTable()}
                title="Insert Markdown Table"
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Table className="h-3.5 w-3.5 text-slate-600" />
                Table
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Insert Image via Native File Picker (![Caption](path))"
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <ImagePlus className="h-3.5 w-3.5 text-slate-600" />
                Image
              </button>
              <button
                type="button"
                onClick={() => editorRef.current?.insertPageBreak()}
                title="Insert Cross-Format Page Break (Ctrl+Enter)"
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <SeparatorHorizontal className="h-3.5 w-3.5 text-slate-600" />
                Page Break
              </button>
              <button
                type="button"
                onClick={() => setPageSetupOpen(true)}
                title="Configure Paper Size, Margins, Running Headers & Footers"
                className="inline-flex h-7 items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-600" />
                Page Setup
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSpellEnabled((s) => !s)}
                title="Toggle Hunspell Inline Spellcheck"
                className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  spellEnabled
                    ? 'border-sky-700/40 bg-sky-50 text-sky-900'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <SpellCheck className="h-3.5 w-3.5" />
                Spell
              </button>
              <button
                type="button"
                onClick={() => setShowOutline((v) => !v)}
                title="Toggle Outline Sidebar"
                aria-label="Toggle Outline Sidebar"
                className={`inline-flex h-7 w-7 items-center justify-center rounded border transition-colors shrink-0 ${
                  showOutline
                    ? 'border-sky-700/40 bg-sky-50 text-sky-900'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <PanelLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                title="Toggle Live PDF Preview"
                aria-label="Toggle Live PDF Preview"
                className={`inline-flex h-7 w-7 items-center justify-center rounded border transition-colors shrink-0 ${
                  showPreview
                    ? 'border-sky-700/40 bg-sky-50 text-sky-900'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <PanelRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => triggerCompilePreview(markdown, 'PDF compiled')}
                title="Compile Live PDF Preview (F5)"
                className="ml-1 inline-flex h-7 items-center gap-1.5 rounded bg-[#2C66A8] px-3 text-xs font-medium text-white hover:bg-[#23538A] transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="h-3 w-3 fill-current" />
                Compile PDF
              </button>
            </div>
          </div>

          {/* 3-Pane Fl_Tile Split Workspace */}
          <div className="flex flex-1 min-h-0 overflow-hidden">
            {showOutline && (
              <>
                <div
                  style={{ width: `${outlineWidth}px` }}
                  className="hidden md:block h-full shrink-0"
                >
                  <OutlinePane
                    headings={headings}
                    activeOffset={cursorOffset}
                    onJumpToOffset={(offset) => editorRef.current?.jumpToOffset(offset)}
                  />
                </div>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onMouseDown={startResizeOutline}
                  className="hidden md:block w-1 shrink-0 cursor-col-resize bg-slate-300/70 hover:bg-sky-600/60 transition-colors"
                />
              </>
            )}

            <div className="flex-1 min-w-0 h-full">
              <MarkdownEditor
                ref={editorRef}
                value={markdown}
                onChange={(next) => {
                  setMarkdown(next);
                  setIsDirty(true);
                }}
                spellEnabled={spellEnabled}
                sessionDict={sessionDict}
                onAddSessionWord={(w) => {
                  setSessionDict((prev) => {
                    const next = new Set(prev);
                    next.add(w);
                    return next;
                  });
                }}
                onCursorOffsetChange={setCursorOffset}
                onSaveShortcut={handleSaveMarkdown}
                onCompileShortcut={() => triggerCompilePreview(markdown, 'PDF compiled')}
              />
            </div>

            {showPreview && (
              <>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  onMouseDown={startResizePreview}
                  className="hidden lg:block w-1 shrink-0 cursor-col-resize bg-slate-300/70 hover:bg-sky-600/60 transition-colors"
                />
                <div
                  style={{ width: `${previewWidth}px` }}
                  className="hidden lg:block h-full shrink-0"
                >
                  <PdfPreview
                    compiledMarkdown={compiledMarkdown}
                    cslStyle={pipelineSettings.cslStyle}
                    pdfEngineLabel={activeEngineLabel}
                    isCompiling={isCompiling}
                    pageSetup={pageSetup}
                    imageRegistry={imageRegistry}
                    onResizeImage={handleResizeImage}
                    onUpdateFootnote={handleUpdateFootnote}
                    focusFootnoteRequest={focusFootnoteReq}
                    onReturnFocusToEditor={handleReturnFocusToEditor}
                  />
                </div>
              </>
            )}
          </div>

          {/* Compact Word Processor Status Bar */}
          <footer className="flex h-7 shrink-0 items-center justify-between gap-4 border-t border-slate-300 bg-[#E8EBF0] px-3 text-xs text-slate-700 select-none overflow-hidden">
            <div className="flex items-center gap-2 font-mono tabular-nums whitespace-nowrap">
              <span className="font-sans font-medium text-slate-900">
                {fileName}
                {isDirty ? ' *' : ''}
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>{stats.words} words</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>{stats.chars} chars</span>
            </div>

            <div className="hidden md:flex items-center gap-2 text-slate-600 truncate">
              <span>
                {pageSetup.paperSize === 'a4' ? 'A4' : 'Letter'} ({pageSetup.marginTopIn}/{pageSetup.marginLeftIn}in)
              </span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Ref: {pipelineSettings.referenceDocx || 'None'}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Bib: {pipelineSettings.bibliographyFile || 'None'}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>CSL: {pipelineSettings.cslStyle}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Dict: en_US</span>
            </div>

            <div className="font-medium text-[#1E5086] whitespace-nowrap shrink-0">
              {compileStatus}
            </div>
          </footer>
        </div>
      ) : (
        <main className="flex-1 overflow-y-auto">
          {activeTab === 'pipeline' && (
            <PipelineView
              settings={pipelineSettings}
              onChangeSettings={(next) => {
                setPipelineSettings(next);
                triggerCompilePreview(markdown, 'Updated settings & recompiled');
              }}
              onLoadFileIntoEditor={(name, content, status) => {
                setFileName(name);
                setMarkdown(content);
                setCompiledMarkdown(content);
                setIsDirty(false);
                setCompileStatus(status);
                setActiveTab('editor');
              }}
              onExportFormat={handleExportAs}
            />
          )}
          {activeTab === 'source' && (
            <SourceExplorer onDownloadBundle={handleDownloadSourceBundle} />
          )}
          {activeTab === 'build' && <BuildGuide />}
        </main>
      )}

      {/* Citation Picker Modal (replaces native fl_input) */}
      {citeDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4"
          onClick={() => setCiteDialogOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cite-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-lg border border-slate-300 bg-white p-5 shadow-lg"
          >
            <h2
              id="cite-modal-title"
              className="text-base font-semibold text-slate-950"
            >
              Insert Pandoc Citation
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Select an entry from <code className="font-editor">{pipelineSettings.bibliographyFile || 'references.bib'}</code> or type a custom key.
            </p>

            <div className="mt-3 space-y-1.5">
              {Object.values(SAMPLE_BIBLIOGRAPHY).map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    editorRef.current?.insertCitation(entry.key);
                    setCiteDialogOpen(false);
                  }}
                  className="flex w-full items-start justify-between gap-3 rounded border border-slate-200 px-3 py-2 text-left hover:border-sky-600 hover:bg-sky-50/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {entry.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {entry.author} · {entry.year}
                    </div>
                  </div>
                  <span className="font-editor text-xs text-emerald-800 shrink-0">
                    @{entry.key}
                  </span>
                </button>
              ))}
            </div>

            <form
              className="mt-4 flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (customCiteKey.trim()) {
                  editorRef.current?.insertCitation(customCiteKey);
                  setCiteDialogOpen(false);
                }
              }}
            >
              <input
                type="text"
                value={customCiteKey}
                onChange={(e) => setCustomCiteKey(e.target.value)}
                placeholder="author2026"
                className="flex-1 rounded border border-slate-300 px-3 py-1.5 font-editor text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCiteDialogOpen(false)}
                className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded bg-[#2C66A8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#23538A]"
              >
                Insert
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Page Setup Modal (Margins, Running Headers & Footers) */}
      <PageSetupModal
        open={pageSetupOpen}
        config={pageSetup}
        pdfEngine={pipelineSettings.pdfEngine}
        onChange={(next) => {
          setPageSetup(next);
          setCompileStatus(`Layout updated (${next.paperSize.toUpperCase()}, ${next.marginTopIn}in)`);
        }}
        onWriteToYaml={handleSyncPageSetupToYaml}
        onClose={() => setPageSetupOpen(false)}
      />

      {/* Export As Popover Menu (fixed so toolbar overflow-x never clips it) */}
      {exportMenuPos && (
        <div
          ref={exportMenuRef}
          role="menu"
          aria-label="Export document format"
          style={{ left: `${exportMenuPos.left}px`, top: `${exportMenuPos.top}px` }}
          className="fixed z-50 w-72 rounded-md border border-slate-300 bg-white py-1.5 shadow-lg"
        >
          <div className="border-b border-slate-200 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Export Document As
          </div>
          <div className="py-1">
            {EXPORT_FORMATS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                role="menuitem"
                onClick={() => handleExportAs(fmt.id)}
                className="flex w-full items-start justify-between gap-2 px-3 py-1.5 text-left hover:bg-sky-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900">
                    {fmt.label}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {fmt.description}
                  </div>
                </div>
                <span className="font-editor text-[11px] font-semibold text-sky-800 shrink-0 pt-0.5">
                  {fmt.extension}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
