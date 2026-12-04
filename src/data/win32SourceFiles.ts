import win32Readme from '../../win32/README.md?raw';
import win32Makefile from '../../win32/Makefile?raw';
import win32ResourceH from '../../win32/resource.h?raw';
import win32FolioRc from '../../win32/folio.rc?raw';
import win32PipelineH from '../../win32/pipeline_win32.h?raw';
import win32PipelineC from '../../win32/pipeline_win32.c?raw';
import win32MainC from '../../win32/main.c?raw';

export interface Win32SourceFile {
  path: string;
  language: 'makefile' | 'cpp' | 'lua' | 'text';
  platform: 'win32';
  summary: string;
  content: string;
}

export const WIN32_SOURCE_FILES: Win32SourceFile[] = [
  {
    path: 'win32/README.md',
    language: 'text',
    platform: 'win32',
    summary: 'Windows 95 through Windows 11 compatibility notes and cross-compile / MSVC build instructions.',
    content: win32Readme,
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
    summary: 'Win32 menu, accelerator, dialog, control, and WM_FOLIO_PIPE_DONE identifiers.',
    content: win32ResourceH,
  },
  {
    path: 'win32/folio.rc',
    language: 'cpp',
    platform: 'win32',
    summary: 'Win95-compatible MS Sans Serif menus, accelerators, Headers/Footers & Citation dialogs, and VERSIONINFO.',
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
    summary: 'Win95-safe file saves, CreatePipe/CreateProcessA worker thread, and native GDI printing with running headers/footers.',
    content: win32PipelineC,
  },
  {
    path: 'win32/main.c',
    language: 'cpp',
    platform: 'win32',
    summary: 'Pure ANSI Win32 application using RICHED32.DLL, live LISTBOX outline, PageSetupDlgA, and STATUSCLASSNAMEA.',
    content: win32MainC,
  },
];
