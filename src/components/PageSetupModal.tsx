import React from 'react';
import { X } from 'lucide-react';
import {
  buildPandocLayoutFlags,
  MARGIN_PRESETS,
  type PageSetupConfig,
} from '../types/pageSetup';

interface PageSetupModalProps {
  open: boolean;
  config: PageSetupConfig;
  pdfEngine: 'auto' | 'typst' | 'xelatex' | 'pdflatex';
  onChange: (next: PageSetupConfig) => void;
  onWriteToYaml: () => void;
  onClose: () => void;
}

export const PageSetupModal: React.FC<PageSetupModalProps> = ({
  open,
  config,
  pdfEngine,
  onChange,
  onWriteToYaml,
  onClose,
}) => {
  if (!open) return null;

  const updateMargin = (
    key: 'marginTopIn' | 'marginBottomIn' | 'marginLeftIn' | 'marginRightIn',
    raw: string
  ) => {
    const num = Number.parseFloat(raw);
    if (!Number.isNaN(num)) {
      const clamped = Math.max(0.25, Math.min(2.5, Number(num.toFixed(2))));
      onChange({ ...config, [key]: clamped });
    }
  };

  const flags = buildPandocLayoutFlags(config, pdfEngine);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="page-setup-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg border border-slate-300 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50">
          <div>
            <h2
              id="page-setup-title"
              className="text-base font-semibold text-slate-950"
            >
              Page Setup — Margins, Headers & Footers
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Applies immediately to the live PDF preview and Pandoc Typst/LaTeX export flags.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Page Setup"
            className="rounded p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Paper Size & Margin Presets */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold text-slate-900">
                Paper & Margins (inches)
              </div>
              <div className="inline-flex rounded-md bg-slate-100 p-0.5">
                {(
                  [
                    ['letter', 'US Letter (8.5 × 11 in)'],
                    ['a4', 'A4 (210 × 297 mm)'],
                  ] as const
                ).map(([size, label]) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => onChange({ ...config, paperSize: size })}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      config.paperSize === size
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MARGIN_PRESETS.map((preset) => {
                const isActive =
                  config.marginTopIn === preset.top &&
                  config.marginBottomIn === preset.bottom &&
                  config.marginLeftIn === preset.left &&
                  config.marginRightIn === preset.right;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        marginTopIn: preset.top,
                        marginBottomIn: preset.bottom,
                        marginLeftIn: preset.left,
                        marginRightIn: preset.right,
                      })
                    }
                    className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'border-[#2C66A8] bg-sky-50 text-sky-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {(
                [
                  ['marginTopIn', 'Top (in)'],
                  ['marginBottomIn', 'Bottom (in)'],
                  ['marginLeftIn', 'Left (in)'],
                  ['marginRightIn', 'Right (in)'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="block">
                  <span className="text-xs font-medium text-slate-600">
                    {label}
                  </span>
                  <input
                    type="number"
                    min={0.25}
                    max={2.5}
                    step={0.05}
                    value={config[field]}
                    onChange={(e) => updateMargin(field, e.target.value)}
                    className="mt-1 block w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-[#2C66A8] focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Running Headers */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">
                Running Header
              </div>
              <div className="font-editor text-[11px] text-slate-500">
                Tokens: {'{title}'} · {'{author}'} · {'{date}'} · {'{page}'} · {'{pages}'}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Left</span>
                <input
                  type="text"
                  value={config.headerLeft}
                  onChange={(e) => onChange({ ...config, headerLeft: e.target.value })}
                  placeholder="{title}"
                  className="mt-1 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2C66A8] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Center</span>
                <input
                  type="text"
                  value={config.headerCenter}
                  onChange={(e) => onChange({ ...config, headerCenter: e.target.value })}
                  placeholder="Optional"
                  className="mt-1 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2C66A8] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Right</span>
                <input
                  type="text"
                  value={config.headerRight}
                  onChange={(e) => onChange({ ...config, headerRight: e.target.value })}
                  placeholder="{author}"
                  className="mt-1 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2C66A8] focus:outline-none"
                />
              </label>
            </div>
          </section>

          {/* Running Footers */}
          <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="text-sm font-semibold text-slate-900">
              Running Footer
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Left</span>
                <input
                  type="text"
                  value={config.footerLeft}
                  onChange={(e) => onChange({ ...config, footerLeft: e.target.value })}
                  placeholder="{date}"
                  className="mt-1 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2C66A8] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Center</span>
                <input
                  type="text"
                  value={config.footerCenter}
                  onChange={(e) => onChange({ ...config, footerCenter: e.target.value })}
                  placeholder="Optional"
                  className="mt-1 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2C66A8] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Right</span>
                <input
                  type="text"
                  value={config.footerRight}
                  onChange={(e) => onChange({ ...config, footerRight: e.target.value })}
                  placeholder="Page {page} of {pages}"
                  className="mt-1 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2C66A8] focus:outline-none"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.suppressFirstPage}
                onChange={(e) =>
                  onChange({ ...config, suppressFirstPage: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#2C66A8] focus:ring-[#2C66A8]"
              />
              <span className="text-xs text-slate-700">
                Suppress running header on first (title) page
              </span>
            </label>
          </section>

          {/* Generated Pandoc CLI flags */}
          <section className="border-t border-slate-200 pt-4">
            <div className="text-xs font-medium text-slate-500 mb-1.5">
              Generated DocumentPipeline Pandoc Arguments
            </div>
            <pre className="rounded border border-slate-200 bg-slate-950 px-3 py-2 font-editor text-[11px] text-slate-100 overflow-x-auto">
              {`pandoc -f markdown --pdf-engine=${pdfEngine === 'auto' ? 'typst' : pdfEngine} ${flags.join(' ')}`}
            </pre>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onWriteToYaml}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Sync to YAML Frontmatter
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-[#2C66A8] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#23538A] transition-colors"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </div>
  );
};
