import win32Readme from '../../win32/README.md?raw';
import win32Makefile from '../../win32/Makefile?raw';
import win32BuildPs1 from '../../win32/build-installer.ps1?raw';
import win32CompileBat from '../../win32/compile.bat?raw';
import win32InstallerNsi from '../../win32/installer.nsi?raw';
import win32LicenseAgreement from '../../win32/LICENSE_AGREEMENT.txt?raw';
import win32DepsLicense from '../../win32/DEPENDENCIES_LICENSE.txt?raw';
import win32ResourceH from '../../win32/resource.h?raw';
import win32FolioRc from '../../win32/folio.rc?raw';
import win32PipelineH from '../../win32/pipeline_win32.h?raw';
import win32PipelineC from '../../win32/pipeline_win32.c?raw';
import win32MainC from '../../win32/main.c?raw';
import { decodeWin32FolioIco } from './win32FolioIco';

export interface Win32SourceFile {
  path: string;
  language: 'makefile' | 'cpp' | 'lua' | 'text';
  platform: 'win32';
  summary: string;
  content: string;
}

export interface Win32BinaryFile {
  path: string;
  bytes: Uint8Array;
}

export const WIN32_BINARY_FILES: Win32BinaryFile[] = [
  {
    path: 'win32/folio.ico',
    bytes: decodeWin32FolioIco(),
  },
];

export const WIN32_SOURCE_FILES: Win32SourceFile[] = [
  {
    path: 'win32/build-installer.ps1',
    language: 'text',
    platform: 'win32',
    summary: 'Self-contained PowerShell script with all Win32 repo files baked in; unpacks sources, pulls prerequisites, executes compile.bat (MinGW or VS Community 2026), and builds the NSIS installer.',
    content: win32BuildPs1,
  },
  {
    path: 'win32/compile.bat',
    language: 'text',
    platform: 'win32',
    summary: 'Windows batch compiler supporting MinGW-w64 i686 (Win95–11 PE 4.0) and Visual Studio Community 2026 (cl.exe /MT via vswhere).',
    content: win32CompileBat,
  },
  {
    path: 'win32/README.md',
    language: 'text',
    platform: 'win32',
    summary: 'Windows 95 through Windows 11 compatibility notes, installer packaging, and build instructions.',
    content: win32Readme,
  },
  {
    path: 'win32/installer.nsi',
    language: 'text',
    platform: 'win32',
    summary: 'ANSI NSIS installer (Windows 95–11) with GPL-3.0-or-later attribution, license agreement page, bundled tools, shortcuts, and uninstaller.',
    content: win32InstallerNsi,
  },
  {
    path: 'win32/LICENSE_AGREEMENT.txt',
    language: 'text',
    platform: 'win32',
    summary: 'GPL-3.0-or-later software license agreement header & offline fallback crediting Andrew D. Harris with the help of Gemini.',
    content: win32LicenseAgreement,
  },
  {
    path: 'win32/DEPENDENCIES_LICENSE.txt',
    language: 'text',
    platform: 'win32',
    summary: 'Bundled dependencies license acceptance text covering Pandoc (GPL-2.0-or-later), Typst (Apache-2.0), and optional Antiword.',
    content: win32DepsLicense,
  },
  {
    path: 'win32/Makefile',
    language: 'makefile',
    platform: 'win32',
    summary: 'MinGW i686 Makefile targeting i486 + PE subsystem 4.0 (Windows 95–11) with zero external DLLs.',
    content: win32Makefile,
  },
  {
    path: 'win32/resource.h',
    language: 'cpp',
    platform: 'win32',
    summary: 'Win32 menu, toolbar button, accelerator, dialog, and WM_FOLIO_PIPE_DONE identifiers.',
    content: win32ResourceH,
  },
  {
    path: 'win32/folio.rc',
    language: 'cpp',
    platform: 'win32',
    summary: 'Win95-compatible MS Sans Serif menus (with Export As submenu), accelerators, dialogs, and VERSIONINFO.',
    content: win32FolioRc,
  },
  {
    path: 'win32/pipeline_win32.h',
    language: 'cpp',
    platform: 'win32',
    summary: 'Win32 file I/O, PageSetup margins/headers/footers, async CreateProcessA IPC, and GDI printing interface.',
    content: win32PipelineH,
  },
  {
    path: 'win32/pipeline_win32.c',
    language: 'cpp',
    platform: 'win32',
    summary: 'Win95-safe file saves, bundled tools\\pandoc/typst discovery, native Win95 RTF/HTML/TXT writers, and GDI printing.',
    content: win32PipelineC,
  },
  {
    path: 'win32/main.c',
    language: 'cpp',
    platform: 'win32',
    summary: 'Pure ANSI Win32 application with compact Open/Save/Export As/Print strip, RICHED32.DLL, live outline, and PageSetupDlgA.',
    content: win32MainC,
  },
];
