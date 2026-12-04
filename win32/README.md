# Folio (Win32 Edition)

A standalone, barebones Win32 C99 port of **Folio** designed to run natively on **every 32-bit and 64-bit version of Windows from Windows 95 RTM through Windows 11** (~45 KB stripped binary, < 3 MB idle RAM, zero external DLL dependencies).

## Why It Works on Windows 95 Through Windows 11

- **Pure ANSI Win32 APIs (`WINVER=0x0400`, `_WIN32_WINDOWS=0x0400`):** Uses `RegisterClassA`, `CreateWindowExA`, `GetOpenFileNameA`, `PageSetupDlgA`, `PrintDlgA`, `CreateFileA`, and `CreateProcessA`—avoiding Unicode-only NT APIs so Windows 95/98/ME run without `unicows.dll`.
- **Windows 95 RTM `InitCommonControls()` & `RICHED32.DLL`:** Uses the original Windows 95 WordPad RichEdit engine (supporting multi-megabyte documents beyond the Win9x 64 KB `EDIT` limit) with an automatic fallback to `EDIT`.
- **Win95-Safe File Commits:** Avoids `MoveFileExA(MOVEFILE_REPLACE_EXISTING)` (unsupported on Win9x) by staging to `.ftmp` and swapping via `DeleteFileA` + `MoveFileA`.
- **PE Subsystem 4.0 + i486 Codegen:** Compiled with `-march=i486` and `-Wl,--subsystem,windows:4.0` so even a 486/Pentium running Windows 95 executes `folio.exe` cleanly.
- **Native GDI Printing (`Ctrl+P`):** Prints directly with custom margins (`File -> Page Setup`), running headers/footers (`File -> Headers & Footers`), and `\newpage` pagination even on an offline Windows 95 machine with no Pandoc or Typst installed.
- **Export As & Optional Pandoc / Typst Pipeline:** Includes a dedicated **Export As** button supporting `.docx`, `.odt`, `.rtf`, `.html`, `.epub`, `.tex`, `.txt`, and `.pdf`. Automatically discovers bundled `tools\pandoc.exe` / `tools\typst.exe` (or `PATH`), and falls back to built-in zero-dependency native Win95 writers for `.rtf`, `.html`, and `.txt`.

## Building & Creating the Windows Installer

### Automated Windows Build & Installer (`build-installer.ps1` — Recommended on Windows)

Run a single PowerShell command to automatically download all build & runtime prerequisites (32-bit MinGW-w64 i686 MSVCRT toolchain, NSIS 3.x, Pandoc, Typst, and canonical GNU GPL-3.0 text), compile `folio.exe`, and bake everything into `win32\dist\Folio-Setup-Win32-1.0.0.exe` with a full GPL-3.0 license agreement screen:

```powershell
powershell -ExecutionPolicy Bypass -File win32\build-installer.ps1
```

For a minimal Windows 95–sized installer without Pandoc/Typst (relying on built-in RTF/HTML/TXT export and GDI printing):

```powershell
powershell -ExecutionPolicy Bypass -File win32\build-installer.ps1 -LiteOnly
```

### Cross-Compile Standalone Binary on Linux / Raspberry Pi OS / Ubuntu

```bash
sudo apt install -y gcc-mingw-w64-i686
cd win32
make
```

This produces a standalone `win32/folio.exe` (~45 KB).

### Native Build on Windows (MinGW32 / MSYS2)

```bat
cd win32
mingw32-make CC=gcc WINDRES=windres
```

### Visual C++ 6.0 / Legacy Windows SDK (`cl.exe`)

```bat
rc folio.rc
cl /O1 /DWIN32_LEAN_AND_MEAN /DWINVER=0x0400 /D_WIN32_WINDOWS=0x0400 main.c pipeline_win32.c folio.res user32.lib gdi32.lib comdlg32.lib comctl32.lib shell32.lib /link /SUBSYSTEM:WINDOWS,4.0 /OUT:folio.exe
```

## License & Credits

Copyright (C) 2026 **Andrew D. Harris** `<andrew2325@gmail.com>` with the help of Gemini.
Licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See `../LICENSE` and `LICENSE_AGREEMENT.txt`.
