import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

type DistroId = 'trixie' | 'ubuntu' | 'fedora' | 'arch' | 'win32';

const DISTRO_GUIDES: Record<
  DistroId,
  { label: string; note: string; commands: string }
> = {
  trixie: {
    label: 'Pi OS Trixie / Devuan',
    note: 'Tested for Raspberry Pi OS Trixie (Debian 13), Devuan Excalibur, and Armbian. On 512 MB Pi Zero / Zero 2 boards, compile with make -j1 release to avoid out-of-memory pressure.',
    commands: `# 1. Compile-time libraries (Required)
sudo apt update
sudo apt install -y g++ make pkg-config \\
  libfltk1.3-dev libhunspell-dev libmupdf-dev libzip-dev hunspell-en-us

# 2. Runtime conversion filters & OCR (Optional — install only what you use)
sudo apt install -y pandoc poppler-utils wv antiword \\
  libwpd-tools libetonyek-tools libwps-tools tesseract-ocr tesseract-ocr-eng

# 3. PDF Engine (Typst binary recommended on ARM64, or LaTeX fallback on ARMv6 Pi Zero)
sudo apt install -y texlive-latex-base texlive-xetex

# 4. Verify toolchain & build stripped release binary
make check-deps
make -j1 release
./folio`,
  },
  ubuntu: {
    label: 'Ubuntu 24.04 / 25.04+',
    note: 'Applies to Ubuntu Desktop/Server 22.04, 24.04 LTS, 25.04+, and Debian Bookworm.',
    commands: `# 1. Compile-time & runtime packages
sudo apt update
sudo apt install -y build-essential pkg-config \\
  libfltk1.3-dev libhunspell-dev libmupdf-dev libzip-dev hunspell-en-us \\
  pandoc poppler-utils wv antiword \\
  libwpd-tools libetonyek-tools libwps-tools tesseract-ocr

# 2. Build & install
make check-deps
make release
sudo make install`,
  },
  fedora: {
    label: 'Fedora',
    note: 'Uses Fedora DNF development packages and Document Liberation tools.',
    commands: `sudo dnf install -y gcc-c++ make pkgconf-pkg-config \\
  fltk-devel hunspell-devel mupdf-devel libzip-devel hunspell-en-US \\
  pandoc poppler-utils antiword \\
  libwpd-tools libetonyek-tools libwps-tools tesseract

make check-deps
make release
./folio`,
  },
  arch: {
    label: 'Arch Linux',
    note: 'Arch ships Typst and pandoc-cli directly in the official repositories.',
    commands: `sudo pacman -S --needed base-devel pkgconf \\
  fltk hunspell libmupdf libzip hunspell-en_us \\
  pandoc-cli typst poppler antiword \\
  libwpd libetonyek libwps tesseract

make check-deps
make release
./folio`,
  },
  win32: {
    label: 'Windows 95–11 (win32/)',
    note: 'Standalone ~45 KB Win32 C99 binary targeting PE Subsystem 4.0 and i486, plus an ANSI NSIS installer with GPL-3.0 license agreement. The PowerShell build script automatically pulls MinGW i686, NSIS, Pandoc, Typst, and canonical GPLv3 text and bakes them into Folio-Setup-Win32.exe.',
    commands: `# Option 1 (Windows): Automated PowerShell build + installer with baked prerequisites
# Pulls MinGW i686 MSVCRT, NSIS 3.x, Pandoc, Typst & GPL-3.0 text automatically:
powershell -ExecutionPolicy Bypass -File win32\\build-installer.ps1

# Optional Win95-sized barebones installer (skips Pandoc/Typst; native RTF/HTML/TXT/GDI Print):
powershell -ExecutionPolicy Bypass -File win32\\build-installer.ps1 -LiteOnly

# Option 2: Cross-compile standalone win32/folio.exe from Linux / Raspberry Pi OS / Ubuntu
sudo apt install -y gcc-mingw-w64-i686
cd win32
make

# Option 3: Visual C++ 6.0 / Legacy Windows SDK (cl.exe)
rc folio.rc
cl /O1 /DWIN32_LEAN_AND_MEAN /DWINVER=0x0400 /D_WIN32_WINDOWS=0x0400 \\
  main.c pipeline_win32.c folio.res \\
  user32.lib gdi32.lib comdlg32.lib comctl32.lib shell32.lib \\
  /link /SUBSYSTEM:WINDOWS,4.0 /OUT:folio.exe`,
  },
};

const MEMORY_BUDGET = [
  {
    component: 'FLTK 1.3/1.4 + X11 Xlib/Xft',
    budget: '5.2 MiB',
    notes: 'Direct X11 rendering; zero GTK, Qt, WebKit, or Electron runtime.',
  },
  {
    component: 'Hunspell (en_US dictionary)',
    budget: '3.8 MiB',
    notes: 'Single in-process instance; shared across document editing session.',
  },
  {
    component: 'MuPDF (4 MiB store cap)',
    budget: '6.4 MiB',
    notes: 'fz_new_context capped at 4 MiB + fz_empty_store() after each page blit.',
  },
  {
    component: 'libzip + Fl_Text_Buffer + Stack',
    budget: '1.8 MiB',
    notes: 'Active document + style buffer; external converters run out-of-process and exit.',
  },
];

export const BuildGuide: React.FC = () => {
  const [distro, setDistro] = useState<DistroId>('trixie');
  const [copied, setCopied] = useState(false);

  const active = DISTRO_GUIDES[distro];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.commands);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="mx-auto max-w-[1040px] px-6 py-8 space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">
          Build & Deployment Guide
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          The intention of Folio is to make a word processing application to be used on systems like the Raspberry Pi Zero and Zero 2. Compile natively with{' '}
          <code className="font-editor text-slate-800">g++ -std=c++17</code> on Raspberry Pi OS Trixie, Devuan, Armbian, Ubuntu, Fedora, or Arch Linux.
        </p>
      </div>

      {/* Distro Switcher & Build Commands */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-1">
            {(Object.keys(DISTRO_GUIDES) as DistroId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setDistro(id);
                  setCopied(false);
                }}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  distro === id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {DISTRO_GUIDES[id].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                Copy Commands
              </>
            )}
          </button>
        </div>

        <div className="px-4 py-2.5 text-xs text-slate-600 border-b border-slate-200 bg-white">
          {active.note}
        </div>

        <pre className="p-4 bg-[#0F172A] text-slate-100 font-editor text-xs leading-relaxed overflow-x-auto">
          {active.commands}
        </pre>
      </section>

      {/* Idle RSS Memory Budget */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-baseline justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-semibold text-slate-900">
            Idle Resident Memory Budget (Target &lt; 20 MiB RSS)
          </h2>
          <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
            Total ~17.2 MiB
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="px-4 py-2.5 font-medium">Subsystem</th>
                <th className="px-4 py-2.5 font-medium text-right">Typical RSS</th>
                <th className="px-4 py-2.5 font-medium">Engineering Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {MEMORY_BUDGET.map((row) => (
                <tr key={row.component}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {row.component}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {row.budget}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
