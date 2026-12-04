# Folio

**The intention of Folio is to make a word processing application to be used on systems like the Raspberry Pi Zero and Zero 2.**

Folio is an ultra-low-memory (< 20 MB idle RSS) open-source C++17 Markdown word processor built for minimalist X11/Linux environments—including Raspberry Pi OS, Devuan, Armbian, and lightweight window managers such as Fluxbox, Window Maker, Openbox, and XLibre.

It avoids Electron, WebKit, GTK, and Qt completely. Instead, Folio pairs **FLTK** with **Hunspell**, **MuPDF** (capped to a 4 MiB cache store), **libzip**, **Pandoc**, **Typst / LaTeX**, and **Document Liberation Project** CLI filters executed asynchronously over `posix_spawnp`, `pipe`, and `poll` so the UI stays instant even on a 512 MB single-core Raspberry Pi Zero.

---

## Key Features

- **Ultra-Low Memory Footprint (< 20 MB Idle RAM):** Native FLTK 1.3/1.4 GUI with zero heavy background daemons.
- **Pandoc-Flavored Markdown Source:** Native support for YAML frontmatter, inline footnotes (`^[...]`), math (`$...$`), tables, `.bib`/`.ris` citations (`[@key]`), and cross-format page breaks (`filters/pagebreak.lua`).
- **Live Split-Pane PDF Preview:** Compiles via `pandoc --pdf-engine=typst` (with automatic fallback to `xelatex` and `pdflatex`) and renders directly into an FLTK `Fl_RGB_Image` canvas using `libmupdf`.
- **Page Setup (Margins, Headers & Footers):** Configurable US Letter / A4 paper size, individual margins, and running headers/footers wired into Typst and LaTeX (`geometry` + `fancyhdr`).
- **Inline Hunspell Spellchecking:** Real-time misspelling highlights with right-click suggestions and a session dictionary.
- **Live Document Outline:** `Fl_Hold_Browser` sidebar parsing `#` headings for instant jump-to-section navigation.
- **Multi-Stage Document Import & Export:**
  - **Native:** `.md`, `.tex`, `.txt`, `.bib`, `.ris`
  - **Direct Pandoc:** `.docx`, `.odt`, `.fodt`, `.rtf`, `.epub`, `.html`, `.rst`, `.org`
  - **Two-Stage Legacy Import (via `/tmp` HTML -> Pandoc):** `.doc` (`wvHtml` / `antiword`), `.wpd` (`wpd2html`), `.pages` (`pages2html`), `.wps` / `.wri` (`wps2html`), `.pdf` (`pdftohtml`), plus optional `tesseract` OCR for scanned images and PDFs.
  - **Container Inspection:** Uses `libzip` to inspect `.docx`, `.odt`, `.epub`, and `.pages` archives.

---

## Prerequisites by Distribution

### Raspberry Pi OS Trixie (Debian 13) / Devuan Excalibur / Armbian

#### 1. Compile-Time Libraries (Required)

```bash
sudo apt update
sudo apt install -y \
  g++ make pkg-config \
  libfltk1.3-dev libhunspell-dev libmupdf-dev libzip-dev \
  hunspell-en-us
```

> **Note for Raspberry Pi OS Trixie:** If your system provides FLTK 1.4 (`libfltk1.4-dev`), `fltk-config` is detected automatically by the `Makefile`. On 512 MB boards (Raspberry Pi Zero / Zero 2), compile with `make -j1` to avoid out-of-memory errors during C++ compilation.

#### 2. Runtime Converters & PDF Engines (Recommended / Optional)

Install `pandoc` plus whichever PDF engine and legacy Document Liberation filters you need:

```bash
sudo apt install -y \
  pandoc \
  poppler-utils \
  wv antiword \
  libwpd-tools libetonyek-tools libwps-tools \
  tesseract-ocr tesseract-ocr-eng
```

#### 3. PDF Engine (Typst or LaTeX)

- **Typst (recommended, fast & lightweight on Pi Zero 2 / ARM64):**
  Download the latest Linux `aarch64` or `armv7` release binary from [Typst Releases](https://github.com/typst/typst/releases) and place `typst` in `/usr/local/bin/`.
- **LaTeX fallback (works on all architectures including ARMv6 Pi Zero):**
  ```bash
  sudo apt install -y texlive-latex-base texlive-latex-recommended texlive-xetex
  ```

---

### Ubuntu (22.04 / 24.04 LTS / 25.04+) & Debian Bookworm

```bash
sudo apt update
sudo apt install -y \
  build-essential pkg-config \
  libfltk1.3-dev libhunspell-dev libmupdf-dev libzip-dev \
  hunspell-en-us \
  pandoc poppler-utils wv antiword \
  libwpd-tools libetonyek-tools libwps-tools \
  tesseract-ocr
```

For PDF compilation, install either **Typst** (recommended) or `texlive-xetex` / `texlive-latex-base`.

---

### Fedora

```bash
sudo dnf install -y \
  gcc-c++ make pkgconf-pkg-config \
  fltk-devel hunspell-devel mupdf-devel libzip-devel \
  hunspell-en-US \
  pandoc poppler-utils antiword \
  libwpd-tools libetonyek-tools libwps-tools \
  tesseract
```

---

### Arch Linux / Manjaro

```bash
sudo pacman -S --needed \
  base-devel pkgconf \
  fltk hunspell libmupdf libzip hunspell-en_us \
  pandoc-cli typst poppler antiword \
  libwpd libetonyek libwps tesseract
```

---

## Building & Installing

```bash
git clone https://github.com/<your-username>/folio.git
cd folio

# Verify compile-time and optional runtime CLI tools
make check-deps

# Build size-optimized stripped binary
# (On Raspberry Pi Zero / Zero 2 with 512 MB RAM, use: make -j1 release)
make release

# Run directly
./folio

# Optional system-wide install (/usr/local/bin/folio + /usr/local/share/folio/filters/pagebreak.lua)
sudo make install
```

If MuPDF requires extra third-party static libraries on your distro, override `MUPDF_LIBS` when invoking `make`:

```bash
make release MUPDF_LIBS="-lmupdf -lmupdf-third -lfreetype -lharfbuzz -ljbig2dec -ljpeg -lopenjp2 -lz -lm"
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| -------- | ------ |
| `Ctrl+N` | New document |
| `Ctrl+O` | Open or import document |
| `Ctrl+S` | Save & compile live PDF preview |
| `F5` | Refresh PDF preview |
| `Ctrl+B` / `Ctrl+I` | Bold / Italic |
| `Ctrl+1` / `Ctrl+2` / `Ctrl+3` | Apply Heading 1–3 |
| `Ctrl+Alt+F` | Insert inline footnote `^[]` |
| `Ctrl+Alt+C` | Insert citation `[@key]` |
| `Ctrl+Enter` | Insert cross-format page break (`\newpage`) |
| `F9` / `F10` | Toggle Outline sidebar / PDF preview pane |

---

## Win32 Edition (`win32/`) — Windows 95 through Windows 11

A separate, barebones pure-Win32 C99 edition lives in [`win32/`](win32/README.md). It targets **PE Subsystem 4.0 (`WINVER=0x0400`)** and `i486` using ANSI Win32 APIs and `RICHED32.DLL` so a single ~45 KB `folio.exe` runs natively on **Windows 95, 98, ME, NT 4.0, 2000, XP, Vista, 7, 8, 10, and 11** with zero external DLLs—complete with live outline navigation, an **Export As** menu (`.docx`, `.odt`, `.rtf`, `.html`, `.epub`, `.tex`, `.txt`, `.pdf`), native `PageSetupDlgA` margins, running headers/footers, and native GDI printing (`Ctrl+P`).

```powershell
# On Windows: pull MinGW i686, NSIS, Pandoc, Typst & GPL-3.0 text, compile, and bake installer
powershell -ExecutionPolicy Bypass -File win32\build-installer.ps1
```

```bash
# Or cross-compile standalone win32/folio.exe from Linux / Raspberry Pi OS / Ubuntu
sudo apt install -y gcc-mingw-w64-i686
cd win32 && make
```

---

## License & Credits

Copyright (C) 2026 **Andrew D. Harris** `<andrew2325@gmail.com>` with the help of Gemini.

Licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See [`LICENSE`](LICENSE) for details.
