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

### Self-Contained PowerShell Bootstrap & Installer (`build-installer.ps1` — Recommended)

`build-installer.ps1` has **every required repository file baked directly inside it** (`main.c`, `pipeline_win32.c`, `pipeline_win32.h`, `resource.h`, `folio.rc`, `compile.bat`, `installer.nsi`, `LICENSE_AGREEMENT.txt`, `README.md`, `Makefile`, and `filters\pagebreak.lua`). You can download just `build-installer.ps1`, drop it into any empty folder, and run:

```powershell
# Unpacks all files, pulls prerequisites (MinGW/NSIS/Pandoc/Typst/GPLv3), runs compile.bat, and builds installer:
powershell -ExecutionPolicy Bypass -File build-installer.ps1

# Force Visual Studio Community 2026 (cl.exe) or MinGW-w64 i686:
powershell -ExecutionPolicy Bypass -File build-installer.ps1 -Compiler MSVC
powershell -ExecutionPolicy Bypass -File build-installer.ps1 -Compiler MinGW

# Unpack all files & prerequisites only, ready to invoke compile.bat manually:
powershell -ExecutionPolicy Bypass -File build-installer.ps1 -PrepareOnly

# Minimal Windows 95-sized installer without Pandoc/Typst (native RTF/HTML/TXT/GDI Print):
powershell -ExecutionPolicy Bypass -File build-installer.ps1 -LiteOnly
```

### Direct Compilation with `compile.bat` (MinGW or Visual Studio Community 2026)

Once unpacked, run `compile.bat` directly anytime:

```bat
compile.bat          &REM Auto-detects MinGW-w64 i686 or Visual Studio Community 2026
compile.bat mingw    &REM Compile with 32-bit MinGW-w64 i686 (Win95-11 PE Subsystem 4.0)
compile.bat msvc     &REM Compile with Visual Studio Community 2026 / 2022 / 2019 (cl.exe /MT)
```

### Cross-Compile Standalone Binary on Linux / Raspberry Pi OS / Ubuntu

```bash
sudo apt install -y gcc-mingw-w64-i686
cd win32
make
```

This produces a standalone `win32/folio.exe` (~45 KB).

## License & Credits

Copyright (C) 2026 **Andrew D. Harris** `<andrew2325@gmail.com>` with the help of Gemini.
Licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See `../LICENSE` and `LICENSE_AGREEMENT.txt`.
