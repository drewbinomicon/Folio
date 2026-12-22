import React, { useMemo, useState } from 'react';
import { Copy, Check, FileCode2, Download } from 'lucide-react';
import { CPP_SOURCE_FILES } from '../data/cppSourceFiles';
import { WIN32_SOURCE_FILES } from '../data/win32SourceFiles';

interface SourceExplorerProps {
  onDownloadBundle: () => void;
}

type PlatformFilter = 'all' | 'linux' | 'win32';

export const SourceExplorer: React.FC<SourceExplorerProps> = ({ onDownloadBundle }) => {
  const allFiles = useMemo(
    () => [
      ...CPP_SOURCE_FILES.map((f) => ({ ...f, platform: 'linux' as const })),
      ...WIN32_SOURCE_FILES,
    ],
    []
  );

  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [selectedPath, setSelectedPath] = useState<string>(allFiles[0].path);
  const [copied, setCopied] = useState(false);

  const visibleFiles = useMemo(() => {
    if (platformFilter === 'all') return allFiles;
    return allFiles.filter((f) => f.platform === platformFilter);
  }, [allFiles, platformFilter]);

  const activeFile =
    visibleFiles.find((f) => f.path === selectedPath) ?? visibleFiles[0];
  const lines = activeFile.content.split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard write unavailable
    }
  };

  const handleDownloadFile = () => {
    const fileName = activeFile.path.split('/').pop() || 'file.txt';
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-950">
            Folio Source Repository
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {allFiles.length} files (Linux FLTK C++17 + Win32 C99) · GPL-3.0-or-later · Copyright (C) 2026 Andrew D. Harris &lt;andrew2325@gmail.com&gt; with the help of Gemini
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 p-1">
            {(
              [
                ['all', `All (${allFiles.length})`],
                ['linux', `Linux FLTK (${CPP_SOURCE_FILES.length})`],
                ['win32', `Win32 95–11 (${WIN32_SOURCE_FILES.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPlatformFilter(id);
                  const nextList =
                    id === 'all'
                      ? allFiles
                      : allFiles.filter((f) => f.platform === id);
                  if (nextList.length > 0 && !nextList.some((f) => f.path === selectedPath)) {
                    setSelectedPath(nextList[0].path);
                  }
                  setCopied(false);
                }}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  platformFilter === id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onDownloadBundle}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download Complete ZIP
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* File Tree */}
        <aside className="lg:col-span-3 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
            {platformFilter === 'win32' ? 'folio/win32/' : 'folio/'}
          </div>
          <ul className="divide-y divide-slate-100 max-h-[68vh] overflow-y-auto">
            {visibleFiles.map((file) => {
              const isSelected = file.path === activeFile.path;
              return (
                <li key={file.path}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPath(file.path);
                      setCopied(false);
                    }}
                    className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-editor text-xs transition-colors ${
                      isSelected
                        ? 'bg-[#2C66A8] text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <FileCode2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? 'text-sky-100' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{file.path}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Source Viewer */}
        <section className="lg:col-span-9 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
            <div className="min-w-0">
              <div className="font-editor text-sm font-semibold text-slate-900">
                {activeFile.path}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {activeFile.summary}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs tabular-nums text-slate-500 mr-1">
                {lines.length} lines
              </span>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" />
                Download File
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    Copy File
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="max-h-[68vh] overflow-auto bg-[#0F172A] text-slate-100">
            <table className="w-full border-collapse font-editor text-xs leading-[1.6]">
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i} className="hover:bg-slate-800/40">
                    <td className="w-12 select-none border-r border-slate-800 px-3 py-0.5 text-right text-slate-500 tabular-nums align-top">
                      {i + 1}
                    </td>
                    <td className="whitespace-pre px-4 py-0.5 text-slate-100">
                      {line || ' '}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
