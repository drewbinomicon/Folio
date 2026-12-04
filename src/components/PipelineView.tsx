import React, { useRef, useState } from 'react';
import { Upload, ArrowRight, FileArchive, Check, FileDown } from 'lucide-react';
import {
  formatByteSize,
  inspectZipBuffer,
  type ArchiveInspection,
} from '../utils/zipBuilder';
import {
  EXPORT_FORMATS,
  type ClientExportFormat,
} from '../utils/documentExporters';

export interface PipelineSettings {
  referenceDocx: string;
  referenceOdt: string;
  cslStyle: string;
  bibliographyFile: string;
  pdfEngine: 'auto' | 'typst' | 'xelatex' | 'pdflatex';
}

interface PipelineViewProps {
  settings: PipelineSettings;
  onChangeSettings: (next: PipelineSettings) => void;
  onLoadFileIntoEditor: (fileName: string, content: string, status: string) => void;
  onExportFormat: (format: ClientExportFormat) => void;
}

interface RouteSpec {
  id: string;
  ext: string;
  label: string;
  routeEnum: string;
  stage1: string;
  stage2?: string;
  notes: string;
}

const ROUTE_SPECS: RouteSpec[] = [
  {
    id: 'md',
    ext: '.md / .tex / .txt / .bib / .ris',
    label: 'Native Source Text',
    routeEnum: 'FileRoute::NativeText',
    stage1: 'Direct read/write via Fl_Text_Buffer & atomic rename',
    notes: 'Zero external process spawn. Instant load and atomic temp-file commit on Ctrl+S.',
  },
  {
    id: 'docx',
    ext: '.docx / .odt / .fodt / .rtf / .epub / .html / .rst / .org',
    label: 'Direct Pandoc Import',
    routeEnum: 'FileRoute::DirectPandoc',
    stage1: 'pandoc -f <ext> -t markdown --wrap=none <input>',
    notes: 'ZIP-based containers (.docx, .odt, .epub) are pre-inspected with libzip before spawning Pandoc.',
  },
  {
    id: 'doc',
    ext: '.doc',
    label: 'Legacy MS Word 97–2003',
    routeEnum: 'FileRoute::LegacyDoc',
    stage1: 'wvHtml <input.doc> /tmp/folio-doc-XXXXXX/stage1.html',
    stage2: 'pandoc -f html -t markdown --wrap=none stage1.html (antiword fallback)',
    notes: 'Falls back automatically to antiword -x db -> pandoc -f docbook if wvHtml is absent.',
  },
  {
    id: 'wpd',
    ext: '.wpd',
    label: 'WordPerfect Document',
    routeEnum: 'FileRoute::LegacyWpd',
    stage1: 'wpd2html <input.wpd> > /tmp/folio-dlp-XXXXXX/stage1.html',
    stage2: 'pandoc -f html -t markdown --wrap=none stage1.html',
    notes: 'Uses Document Liberation libwpd-tools with stdout redirected directly to a 0600 file descriptor.',
  },
  {
    id: 'pages',
    ext: '.pages',
    label: 'Apple Pages',
    routeEnum: 'FileRoute::LegacyPages',
    stage1: 'pages2html <input.pages> > /tmp/folio-dlp-XXXXXX/stage1.html',
    stage2: 'pandoc -f html -t markdown --wrap=none stage1.html',
    notes: 'libzip validates Index.zip / Metadata structure prior to running libetonyek-tools.',
  },
  {
    id: 'wps',
    ext: '.wps / .wri',
    label: 'MS Works & Windows Write',
    routeEnum: 'FileRoute::LegacyWps',
    stage1: 'wps2html <input.wps> > /tmp/folio-dlp-XXXXXX/stage1.html',
    stage2: 'pandoc -f html -t markdown --wrap=none stage1.html',
    notes: 'Handled via libwps-tools inside an RAII ScopedTempDir removed automatically on completion.',
  },
  {
    id: 'pdf',
    ext: '.pdf',
    label: 'PDF Text Extraction',
    routeEnum: 'FileRoute::PdfTextImport',
    stage1: 'pdftohtml -s -noframes <input.pdf> /tmp/folio-pdf-XXXXXX/extracted',
    stage2: 'pandoc -f html -t markdown --wrap=none extracted-html.html',
    notes: 'Powered by poppler-utils. Use OCR Import for image-only scanned PDFs.',
  },
  {
    id: 'ocr',
    ext: '.png / .jpg / .tif / Scanned .pdf',
    label: 'Tesseract OCR Import',
    routeEnum: 'FileRoute::OcrImport',
    stage1: 'pdftoppm -png -r 300 <scan.pdf> page (for PDFs)',
    stage2: 'tesseract <page.png> stdout -l eng',
    notes: 'Joins multi-page scanned PDFs with \\newpage markers ready for Typst/DOCX export.',
  },
];

export const PipelineView: React.FC<PipelineViewProps> = ({
  settings,
  onChangeSettings,
  onLoadFileIntoEditor,
  onExportFormat,
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState<string>('docx');
  const [inspectedFileName, setInspectedFileName] = useState<string | null>(null);
  const [inspectedSize, setInspectedSize] = useState<number>(0);
  const [archiveInfo, setArchiveInfo] = useState<ArchiveInspection | null>(null);
  const [inspectMessage, setInspectMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedRoute =
    ROUTE_SPECS.find((r) => r.id === selectedRouteId) ?? ROUTE_SPECS[0];

  const handleFileInspect = async (file: File) => {
    setInspectedFileName(file.name);
    setInspectedSize(file.size);
    setArchiveInfo(null);
    setInspectMessage(null);

    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    if (['.md', '.markdown', '.tex', '.txt', '.bib', '.ris'].includes(ext)) {
      setSelectedRouteId('md');
      const text = await file.text();
      setInspectMessage(`Native text loaded (${formatByteSize(file.size)}). Ready to open in Editor.`);
      onLoadFileIntoEditor(file.name, text, `Loaded native file (${file.name})`);
      return;
    }

    const buf = await file.arrayBuffer();
    const zip = inspectZipBuffer(buf);
    if (zip) {
      setArchiveInfo(zip);
      if (ext === '.pages') setSelectedRouteId('pages');
      else setSelectedRouteId('docx');
      setInspectMessage(
        `Inspected container via ZIP central directory: ${zip.summary}. On desktop Linux, DocumentPipeline spawns Pandoc / pages2html automatically.`
      );
      return;
    }

    if (ext === '.doc') setSelectedRouteId('doc');
    else if (ext === '.wpd') setSelectedRouteId('wpd');
    else if (ext === '.wps' || ext === '.wri') setSelectedRouteId('wps');
    else if (ext === '.pdf') setSelectedRouteId('pdf');
    else if (['.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp', '.webp'].includes(ext)) {
      setSelectedRouteId('ocr');
    }

    setInspectMessage(
      `Classified "${file.name}" (${formatByteSize(file.size)}). Inspect the posix_spawnp command chain on the right.`
    );
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Document Conversion & Export Pipeline
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Inspect how <code className="font-editor text-slate-800">DocumentPipeline</code> routes
            native, Pandoc, Document Liberation, and OCR files using shell-free{' '}
            <code className="font-editor text-slate-800">posix_spawnp</code> IPC and{' '}
            <code className="font-editor text-slate-800">libzip</code> container validation.
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileInspect(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Upload className="h-4 w-4 text-slate-600" />
            Inspect Local File (.docx, .odt, .epub, .md)
          </button>
        </div>
      </div>

      {/* Real Client-Side Container Inspection Output */}
      {inspectedFileName && (
        <section className="rounded-lg border border-slate-300 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <FileArchive className="h-4 w-4 text-sky-800" />
              <span className="font-semibold text-sm text-slate-900">
                {inspectedFileName}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {formatByteSize(inspectedSize)}
              </span>
            </div>
            <span className="text-xs font-mono text-slate-600">
              {selectedRoute.routeEnum}
            </span>
          </div>
          {inspectMessage && (
            <p className="mt-3 text-sm text-slate-700">{inspectMessage}</p>
          )}
          {archiveInfo && (
            <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4 border-t border-slate-100 pt-4">
              <div>
                <div className="text-xs text-slate-500">Detected Container</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900">
                  {archiveInfo.detectedType}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Archive Entries</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {archiveInfo.entryCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Uncompressed Size</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {formatByteSize(archiveInfo.totalUncompressedBytes)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Embedded Media</div>
                <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                  {archiveInfo.mediaCount}
                </div>
              </div>
              {archiveInfo.sampleEntries.length > 0 && (
                <div className="md:col-span-4">
                  <div className="text-xs text-slate-500 mb-1.5">
                    Central Directory Entries (first {archiveInfo.sampleEntries.length})
                  </div>
                  <div className="rounded bg-slate-50 border border-slate-200 p-2.5 font-editor text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {archiveInfo.sampleEntries.map((entry) => (
                      <div key={entry} className="truncate">
                        {entry}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Extension Router Matrix + Command Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-900">
              Extension Router Table
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {ROUTE_SPECS.map((spec) => {
              const active = spec.id === selectedRoute.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => setSelectedRouteId(spec.id)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                    active
                      ? 'bg-sky-50/90 text-slate-950'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">
                      {spec.label}
                    </div>
                    <div className="mt-0.5 font-editor text-xs text-slate-500 truncate">
                      {spec.ext}
                    </div>
                  </div>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-sky-700' : 'text-slate-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-950">
                {selectedRoute.label}
              </h2>
              <span className="font-editor text-xs text-sky-800">
                {selectedRoute.routeEnum}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="text-xs font-medium text-slate-500 mb-1">
                  Stage 1 Process Vector
                </div>
                <pre className="rounded border border-slate-200 bg-slate-950 px-3.5 py-2.5 font-editor text-xs text-slate-100 overflow-x-auto">
                  {selectedRoute.stage1}
                </pre>
              </div>

              {selectedRoute.stage2 && (
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-1">
                    Stage 2 Pandoc Conversion
                  </div>
                  <pre className="rounded border border-slate-200 bg-slate-950 px-3.5 py-2.5 font-editor text-xs text-slate-100 overflow-x-auto">
                    {selectedRoute.stage2}
                  </pre>
                </div>
              )}

              <p className="text-sm text-slate-600 leading-relaxed pt-1">
                {selectedRoute.notes}
              </p>
            </div>
          </section>

          {/* Export & Live Preview Configuration (synced with Editor Status Bar & PDF Preview) */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="pb-3 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-950">
                Export Templates, Citations & PDF Engine
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Changes here update the active Editor status bar and live PDF Preview citation style immediately.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Reference DOCX Template
                </span>
                <select
                  value={settings.referenceDocx}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, referenceDocx: e.target.value })
                  }
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-700 focus:outline-none"
                >
                  <option value="reference.docx">templates/reference.docx</option>
                  <option value="academic-manuscript.docx">academic-manuscript.docx</option>
                  <option value="">None (Pandoc default)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Reference ODT Template
                </span>
                <select
                  value={settings.referenceOdt}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, referenceOdt: e.target.value })
                  }
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-700 focus:outline-none"
                >
                  <option value="reference.odt">templates/reference.odt</option>
                  <option value="libre-report.odt">libre-report.odt</option>
                  <option value="">None (Pandoc default)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  CSL Citation Stylesheet (--citeproc)
                </span>
                <select
                  value={settings.cslStyle}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, cslStyle: e.target.value })
                  }
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-700 focus:outline-none"
                >
                  <option value="chicago-author-date.csl">chicago-author-date.csl</option>
                  <option value="ieee.csl">ieee.csl (numeric [1])</option>
                  <option value="apa.csl">apa.csl (Author, Year)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  Bibliography File (.bib / .ris)
                </span>
                <select
                  value={settings.bibliographyFile}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, bibliographyFile: e.target.value })
                  }
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-700 focus:outline-none"
                >
                  <option value="references.bib">references.bib</option>
                  <option value="library.ris">library.ris</option>
                  <option value="">None</option>
                </select>
              </label>
            </div>

            <div className="mt-4">
              <div className="text-xs font-medium text-slate-700 mb-1.5">
                Live Preview PDF Engine
              </div>
              <div className="inline-flex flex-wrap gap-1 rounded-md bg-slate-100 p-1">
                {(
                  [
                    ['auto', 'Auto (Typst -> LaTeX)'],
                    ['typst', 'Typst'],
                    ['xelatex', 'XeLaTeX'],
                    ['pdflatex', 'pdfLaTeX'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeSettings({ ...settings, pdfEngine: val })}
                    className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.pdfEngine === val
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {settings.pdfEngine === val && <Check className="h-3.5 w-3.5 text-sky-700" />}
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 border-t border-slate-200 pt-4">
              <div className="text-xs font-medium text-slate-700 mb-2">
                Export Active Document As
              </div>
              <div className="flex flex-wrap gap-2">
                {EXPORT_FORMATS.map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => onExportFormat(fmt.id)}
                    title={fmt.description}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-sky-600 hover:bg-sky-50/70 transition-colors whitespace-nowrap"
                  >
                    <FileDown className="h-3.5 w-3.5 text-slate-600" />
                    {fmt.extension}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
