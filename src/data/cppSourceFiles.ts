import rootReadme from '../../README.md?raw';
import rootLicense from '../../LICENSE?raw';

export interface ProjectSourceFile {
  path: string;
  language: 'makefile' | 'cpp' | 'lua' | 'text';
  summary: string;
  content: string;
}

const GPL_HEADER_LINES = [
  'Folio — Ultra-Lightweight FLTK C++17 Word Processor',
  'Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini',
  'SPDX-License-Identifier: GPL-3.0-or-later',
];

function applyGplHeader(file: ProjectSourceFile): ProjectSourceFile {
  if (file.language === 'text') return file;
  const prefix =
    file.language === 'makefile' ? '# ' : file.language === 'lua' ? '-- ' : '// ';
  const banner = GPL_HEADER_LINES.map((line) => `${prefix}${line}`).join('\n');
  return {
    ...file,
    content: `${banner}\n\n${file.content}`,
  };
}

const LICENSE_FILE: ProjectSourceFile = {
  path: 'LICENSE',
  language: 'text',
  summary: 'GNU General Public License v3.0 or later (GPL-3.0-or-later) notice crediting Andrew D. Harris with the help of Gemini.',
  content: rootLicense,
};

const README_FILE: ProjectSourceFile = {
  path: 'README.md',
  language: 'text',
  summary: 'GitHub README explaining Folio for Raspberry Pi Zero / Zero 2, Linux prerequisites, and the Win32 (Windows 95–11) edition.',
  content: rootReadme,
};

const RAW_SOURCE_FILES: ProjectSourceFile[] = [
  README_FILE,
  LICENSE_FILE,
  {
    path: 'Makefile',
    language: 'makefile',
    summary: 'Portable GNU Make build using fltk-config --use-images and pkg-config for Hunspell, MuPDF, and libzip.',
    content: `# Folio — Ultra-lightweight FLTK/C++17 Word Processor
# Targets minimalist X11/Linux systems (Devuan, Armbian, Raspberry Pi OS)

TARGET      := folio
CXX         ?= g++
PREFIX      ?= /usr/local
PKG_CONFIG  ?= pkg-config
FLTK_CONFIG ?= fltk-config

SRC_DIR     := src
BUILD_DIR   := build
FILTER_DIR  := filters

SRCS := \\
\t$(SRC_DIR)/main.cpp \\
\t$(SRC_DIR)/DocumentPipeline.cpp \\
\t$(SRC_DIR)/EditorWidget.cpp \\
\t$(SRC_DIR)/PdfPreviewPane.cpp \\
\t$(SRC_DIR)/OutlineSidebar.cpp

OBJS := $(patsubst $(SRC_DIR)/%.cpp,$(BUILD_DIR)/%.o,$(SRCS))
DEPS := $(OBJS:.o=.d)

FLTK_CXXFLAGS := $(shell $(FLTK_CONFIG) --use-images --cxxflags)
FLTK_LDFLAGS  := $(shell $(FLTK_CONFIG) --use-images --ldflags)

HUNSPELL_CFLAGS := $(shell $(PKG_CONFIG) --cflags hunspell 2>/dev/null)
HUNSPELL_LIBS   := $(shell $(PKG_CONFIG) --libs hunspell 2>/dev/null || echo "-lhunspell")

LIBZIP_CFLAGS   := $(shell $(PKG_CONFIG) --cflags libzip 2>/dev/null)
LIBZIP_LIBS     := $(shell $(PKG_CONFIG) --libs libzip 2>/dev/null || echo "-lzip")

MUPDF_CFLAGS    := $(shell $(PKG_CONFIG) --cflags mupdf 2>/dev/null)
MUPDF_LIBS      ?= $(shell $(PKG_CONFIG) --libs mupdf 2>/dev/null || \\
                     echo "-lmupdf -lmupdf-third -lfreetype -lharfbuzz -ljbig2dec -ljpeg -lopenjp2 -lz -lm")

WARN_FLAGS := -Wall -Wextra -Wpedantic -Wno-unused-parameter
OPT_FLAGS  ?= -O2 -ffunction-sections -fdata-sections

CXXFLAGS += -std=c++17 $(OPT_FLAGS) $(WARN_FLAGS) \\
            -DFOLIO_DATA_DIR='"$(PREFIX)/share/folio"' \\
            $(FLTK_CXXFLAGS) $(HUNSPELL_CFLAGS) $(LIBZIP_CFLAGS) $(MUPDF_CFLAGS)

LDFLAGS  += -Wl,--gc-sections -Wl,--as-needed
LDLIBS   += $(FLTK_LDFLAGS) $(HUNSPELL_LIBS) $(MUPDF_LIBS) $(LIBZIP_LIBS) -lpthread

.PHONY: all release debug clean install uninstall check-deps

all: $(TARGET)

release: OPT_FLAGS := -Os -DNDEBUG -ffunction-sections -fdata-sections
release: clean $(TARGET)
\tstrip --strip-unneeded $(TARGET)

debug: OPT_FLAGS := -O0 -g3 -DDEBUG
debug: clean $(TARGET)

$(TARGET): $(OBJS)
\t$(CXX) $(LDFLAGS) -o $@ $^ $(LDLIBS)

$(BUILD_DIR)/%.o: $(SRC_DIR)/%.cpp | $(BUILD_DIR)
\t$(CXX) $(CXXFLAGS) -MMD -MP -c $< -o $@

$(BUILD_DIR):
\tmkdir -p $(BUILD_DIR)

install: $(TARGET)
\tinstall -Dm755 $(TARGET) $(DESTDIR)$(PREFIX)/bin/$(TARGET)
\tinstall -Dm644 $(FILTER_DIR)/pagebreak.lua $(DESTDIR)$(PREFIX)/share/folio/filters/pagebreak.lua

uninstall:
\trm -f $(DESTDIR)$(PREFIX)/bin/$(TARGET)
\trm -rf $(DESTDIR)$(PREFIX)/share/folio

check-deps:
\t@echo "Checking compile-time tools..."
\t@command -v $(FLTK_CONFIG) >/dev/null || { echo "Missing: fltk-config"; exit 1; }
\t@echo "Checking runtime conversion tools:"
\t@for bin in pandoc typst xelatex pdflatex wvHtml antiword wpd2html pages2html wps2html pdftohtml pdftoppm tesseract; do \\
\t\tif command -v $$bin >/dev/null 2>&1; then \\
\t\t\tprintf "  [OK]      %s (%s)\\n" "$$bin" "$$(command -v $$bin)"; \\
\t\telse \\
\t\t\tprintf "  [MISSING] %s\\n" "$$bin"; \\
\t\tfi; \\
\tdone

clean:
\trm -rf $(BUILD_DIR) $(TARGET)

-include $(DEPS)
`,
  },
  {
    path: 'filters/pagebreak.lua',
    language: 'lua',
    summary: 'Pandoc Lua filter translating \\newpage and \\pagebreak across DOCX, ODT, Typst, LaTeX, and HTML/EPUB.',
    content: `-- filters/pagebreak.lua
-- Cross-format Pandoc Lua filter converting \\newpage, \\pagebreak, or
-- <!-- pagebreak --> into native page breaks across DOCX, ODT, Typst,
-- LaTeX, and HTML/EPUB outputs.

local pagebreak_raw = {
  docx = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
  odt  = '<text:p text:style-name="Pagebreak"/>',
  typst = '#pagebreak()',
  latex = '\\\\newpage{}',
  html = '<div style="page-break-after: always;"></div>',
  epub = '<div style="page-break-after: always;"></div>'
}

local function make_pagebreak()
  if FORMAT:match('docx') then
    return pandoc.RawBlock('openxml', pagebreak_raw.docx)
  elseif FORMAT:match('odt') then
    return pandoc.RawBlock('opendocument', pagebreak_raw.odt)
  elseif FORMAT:match('typst') then
    return pandoc.RawBlock('typst', pagebreak_raw.typst)
  elseif FORMAT:match('latex') then
    return pandoc.RawBlock('latex', pagebreak_raw.latex)
  elseif FORMAT:match('html') or FORMAT:match('epub') then
    return pandoc.RawBlock('html', pagebreak_raw.html)
  end
  return pandoc.HorizontalRule()
end

local function is_pagebreak_command(text)
  return text:match('^%s*\\\\newpage%s*$')
      or text:match('^%s*\\\\pagebreak%s*$')
      or text:match('^%s*<!%-%-%s*pagebreak%s*%-%->%s*$')
end

function RawBlock(el)
  if is_pagebreak_command(el.text) then
    return make_pagebreak()
  end
end

function Para(el)
  if #el.content == 1 then
    local first = el.content[1]
    if first.t == 'RawInline' and is_pagebreak_command(first.text) then
      return make_pagebreak()
    elseif first.t == 'Str' and (first.text == '\\\\newpage' or first.text == '\\\\pagebreak') then
      return make_pagebreak()
    end
  end
end
`,
  },
  {
    path: 'src/DocumentPipeline.hpp',
    language: 'cpp',
    summary: 'Header defining FileRoute, libzip ArchiveInfo, posix_spawnp IPC runner, and async worker dispatch.',
    content: `#pragma once

#include <atomic>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <thread>
#include <vector>

namespace folio {

enum class FileRoute {
    NativeText,        // .md, .markdown, .tex, .txt, .bib, .ris
    DirectPandoc,      // .docx, .odt, .fodt, .rtf, .epub, .html, .htm, .rst, .org
    LegacyDoc,         // .doc  -> wvHtml (fallback: antiword) -> Pandoc
    LegacyWpd,         // .wpd  -> wpd2html -> Pandoc
    LegacyPages,       // .pages -> pages2html -> Pandoc
    LegacyWps,         // .wps, .wri -> wps2html -> Pandoc
    PdfTextImport,     // .pdf  -> pdftohtml -s -noframes -> Pandoc
    OcrImport,         // .png, .jpg, .jpeg, .tif, .tiff, .bmp, .webp (or forced PDF OCR)
    Unsupported
};

enum class ExportFormat {
    Markdown,
    Docx,
    Odt,
    Rtf,
    Html,
    Epub,
    Latex,
    PlainText,
    Pdf
};
enum class PdfEngine { Auto, Typst, XeLaTeX, PdfLaTeX };

struct PageLayoutConfig {
    std::string paperSize = "letter";        // "letter" or "a4"
    std::string marginTop = "1in";
    std::string marginBottom = "1in";
    std::string marginLeft = "1in";
    std::string marginRight = "1in";
    std::string headerLeft;
    std::string headerCenter;
    std::string headerRight;
    std::string footerLeft;
    std::string footerCenter;
    std::string footerRight = "Page {page}";
    bool suppressFirstPageHeader = true;
};

struct PipelineConfig {
    std::filesystem::path referenceDocx;
    std::filesystem::path referenceOdt;
    std::filesystem::path cslStyle;
    std::filesystem::path bibliographyPath;
    std::filesystem::path pagebreakFilter;
    std::string ocrLanguage = "eng";
    PdfEngine preferredPdfEngine = PdfEngine::Auto;
    PageLayoutConfig pageLayout;
    int processTimeoutMs = 45000;
};

struct ArchiveInfo {
    bool isZipArchive = false;
    std::string detectedType;
    std::uint64_t entryCount = 0;
    std::uint64_t totalUncompressedBytes = 0;
    std::uint64_t mediaCount = 0;
    std::string summary;
};

struct ProcessResult {
    int exitCode = -1;
    bool timedOut = false;
    bool cancelled = false;
    std::string stdoutData;
    std::string stderrData;
    bool ok() const noexcept { return exitCode == 0 && !timedOut && !cancelled; }
};

struct ImportResult {
    bool success = false;
    FileRoute route = FileRoute::Unsupported;
    std::filesystem::path sourcePath;
    std::string markdown;
    std::string statusMessage;
    std::string errorDetail;
    std::optional<ArchiveInfo> archiveInfo;
};

struct ExportResult {
    bool success = false;
    ExportFormat format = ExportFormat::Pdf;
    std::filesystem::path outputPath;
    std::string engineUsed;
    std::string statusMessage;
    std::string errorDetail;
};

class DocumentPipeline {
public:
    explicit DocumentPipeline(PipelineConfig config = {});
    ~DocumentPipeline();

    DocumentPipeline(const DocumentPipeline&) = delete;
    DocumentPipeline& operator=(const DocumentPipeline&) = delete;

    void setConfig(const PipelineConfig& config);
    PipelineConfig config() const;

    static FileRoute classifyPath(const std::filesystem::path& path);
    static bool hasExecutable(const std::string& name);
    static std::string routeName(FileRoute route);
    static std::optional<ArchiveInfo> inspectArchive(const std::filesystem::path& path);

    ImportResult importDocument(const std::filesystem::path& path,
                                bool forceOcr = false,
                                const std::atomic<bool>* cancelFlag = nullptr) const;
    bool saveNative(const std::filesystem::path& path,
                    const std::string& content,
                    std::string& errorOut) const;
    ExportResult exportDocument(const std::string& markdownContent,
                                const std::filesystem::path& outputPath,
                                ExportFormat format,
                                const std::filesystem::path& sourceDir = {},
                                const std::atomic<bool>* cancelFlag = nullptr) const;
    ExportResult compilePreviewPdf(const std::string& markdownContent,
                                   const std::filesystem::path& sourceDir = {},
                                   const std::atomic<bool>* cancelFlag = nullptr) const;

    void importDocumentAsync(const std::filesystem::path& path,
                             bool forceOcr,
                             std::function<void(ImportResult)> onComplete);
    void exportDocumentAsync(std::string markdownContent,
                             std::filesystem::path outputPath,
                             ExportFormat format,
                             std::filesystem::path sourceDir,
                             std::function<void(ExportResult)> onComplete);
    void compilePreviewPdfAsync(std::string markdownContent,
                                std::filesystem::path sourceDir,
                                std::function<void(ExportResult)> onComplete);
    void cancelAll();

    std::filesystem::path previewPdfPath() const { return sessionDir_ / "preview.pdf"; }

    static ProcessResult runProcess(const std::vector<std::string>& argv,
                                    const std::string& stdinData,
                                    const std::filesystem::path& workingDir,
                                    int timeoutMs,
                                    const std::atomic<bool>* cancelFlag = nullptr,
                                    const std::filesystem::path& stdoutFile = {});

private:
    class ScopedTempDir {
    public:
        explicit ScopedTempDir(const std::string& prefix);
        ~ScopedTempDir();
        const std::filesystem::path& path() const noexcept { return path_; }
        bool valid() const noexcept { return !path_.empty(); }
    private:
        std::filesystem::path path_;
    };

    static std::string toLowerExtension(const std::filesystem::path& path);
    static std::string pandocReaderForExtension(const std::string& ext);
    static bool readWholeFile(const std::filesystem::path& path, std::string& out, std::string& err);

    ImportResult importViaPandoc(const std::filesystem::path& path,
                                 const std::string& readerFormat,
                                 const PipelineConfig& cfg,
                                 const std::atomic<bool>* cancelFlag) const;
    ImportResult importHtmlToMarkdown(const std::filesystem::path& htmlFile,
                                      const std::filesystem::path& sourcePath,
                                      FileRoute route,
                                      const std::string& converterLabel,
                                      const PipelineConfig& cfg,
                                      const std::atomic<bool>* cancelFlag) const;
    ImportResult importLegacyDoc(const std::filesystem::path& path,
                                 const PipelineConfig& cfg,
                                 const std::atomic<bool>* cancelFlag) const;
    ImportResult importStdoutHtmlFilter(const std::filesystem::path& path,
                                        FileRoute route,
                                        const std::string& toolBinary,
                                        const PipelineConfig& cfg,
                                        const std::atomic<bool>* cancelFlag) const;
    ImportResult importPdfText(const std::filesystem::path& path,
                               const PipelineConfig& cfg,
                               const std::atomic<bool>* cancelFlag) const;
    ImportResult importViaOcr(const std::filesystem::path& path,
                              const PipelineConfig& cfg,
                              const std::atomic<bool>* cancelFlag) const;

    std::vector<std::string> buildCommonPandocArgs(const PipelineConfig& cfg,
                                                   const std::filesystem::path& sourceDir) const;
    std::vector<std::string> resolvePdfEngines(PdfEngine preferred) const;
    void joinFinishedWorkersLocked();
    void launchWorker(std::shared_ptr<std::atomic<bool>> cancelFlag,
                      std::function<void()> task);

    mutable std::mutex configMutex_;
    PipelineConfig config_;
    std::filesystem::path sessionDir_;

    std::mutex workerMutex_;
    struct WorkerEntry {
        std::thread thread;
        std::shared_ptr<std::atomic<bool>> cancelFlag;
        std::shared_ptr<std::atomic<bool>> finished;
    };
    std::vector<WorkerEntry> workers_;
    std::shared_ptr<std::atomic<bool>> activePreviewCancel_;
};

}  // namespace folio
`,
  },
  {
    path: 'src/DocumentPipeline.cpp',
    language: 'cpp',
    summary: 'Safe posix_spawnp/pipe/poll IPC, libzip archive inspection, two-stage legacy converters, OCR, and Typst/LaTeX PDF compiler.',
    content: `#include "DocumentPipeline.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <cerrno>
#include <chrono>
#include <csignal>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>

#include <fcntl.h>
#include <poll.h>
#include <spawn.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>
#include <zip.h>

extern char** environ;

namespace folio {

namespace {

void ignoreSigpipeOnce() {
    static std::once_flag once;
    std::call_once(once, []() {
        struct sigaction sa {};
        sa.sa_handler = SIG_IGN;
        sigemptyset(&sa.sa_mask);
        sigaction(SIGPIPE, &sa, nullptr);
    });
}

bool setNonBlocking(int fd) {
    const int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0) return false;
    return fcntl(fd, F_SETFL, flags | O_NONBLOCK) == 0;
}

bool createCloexecPipe(int fds[2]) {
#if defined(__linux__)
    if (pipe2(fds, O_CLOEXEC) == 0) return true;
#endif
    if (pipe(fds) != 0) return false;
    fcntl(fds[0], F_SETFD, FD_CLOEXEC);
    fcntl(fds[1], F_SETFD, FD_CLOEXEC);
    return true;
}

void closeIfValid(int& fd) {
    if (fd >= 0) {
        close(fd);
        fd = -1;
    }
}

std::string trimStderr(const std::string& s, std::size_t maxLen = 1024) {
    std::size_t start = s.find_first_not_of(" \\t\\r\\n");
    if (start == std::string::npos) return {};
    std::size_t end = s.find_last_not_of(" \\t\\r\\n");
    std::string trimmed = s.substr(start, end - start + 1);
    if (trimmed.size() > maxLen) {
        trimmed.resize(maxLen);
        trimmed += "...";
    }
    return trimmed;
}

std::string formatBytes(std::uint64_t bytes) {
    std::ostringstream oss;
    if (bytes >= 1024ULL * 1024ULL) {
        oss.precision(1);
        oss << std::fixed << (static_cast<double>(bytes) / (1024.0 * 1024.0)) << " MiB";
    } else if (bytes >= 1024ULL) {
        oss.precision(1);
        oss << std::fixed << (static_cast<double>(bytes) / 1024.0) << " KiB";
    } else {
        oss << bytes << " B";
    }
    return oss.str();
}

}  // namespace

DocumentPipeline::ScopedTempDir::ScopedTempDir(const std::string& prefix) {
    std::string tmpl = "/tmp/" + prefix + "-XXXXXX";
    std::vector<char> buf(tmpl.begin(), tmpl.end());
    buf.push_back('\\0');
    if (char* created = mkdtemp(buf.data()); created != nullptr) {
        path_ = created;
    }
}

DocumentPipeline::ScopedTempDir::~ScopedTempDir() {
    if (!path_.empty()) {
        std::error_code ec;
        std::filesystem::remove_all(path_, ec);
    }
}

DocumentPipeline::DocumentPipeline(PipelineConfig config)
    : config_(std::move(config)) {
    ignoreSigpipeOnce();

    if (config_.pagebreakFilter.empty()) {
        const std::vector<std::filesystem::path> candidates = {
            "filters/pagebreak.lua",
#ifdef FOLIO_DATA_DIR
            std::filesystem::path(FOLIO_DATA_DIR) / "filters/pagebreak.lua",
#endif
            "/usr/local/share/folio/filters/pagebreak.lua",
            "/usr/share/folio/filters/pagebreak.lua"
        };
        for (const auto& candidate : candidates) {
            std::error_code ec;
            if (std::filesystem::is_regular_file(candidate, ec)) {
                config_.pagebreakFilter = candidate;
                break;
            }
        }
    }

    std::string tmpl = "/tmp/folio-session-XXXXXX";
    std::vector<char> buf(tmpl.begin(), tmpl.end());
    buf.push_back('\\0');
    if (char* created = mkdtemp(buf.data()); created != nullptr) {
        sessionDir_ = created;
    } else {
        sessionDir_ = std::filesystem::temp_directory_path();
    }
}

DocumentPipeline::~DocumentPipeline() {
    cancelAll();
    std::vector<WorkerEntry> toJoin;
    {
        std::lock_guard<std::mutex> lock(workerMutex_);
        toJoin = std::move(workers_);
        workers_.clear();
    }
    for (auto& w : toJoin) {
        if (w.thread.joinable()) w.thread.join();
    }
    if (!sessionDir_.empty() && sessionDir_.filename().string().rfind("folio-session-", 0) == 0) {
        std::error_code ec;
        std::filesystem::remove_all(sessionDir_, ec);
    }
}

void DocumentPipeline::setConfig(const PipelineConfig& config) {
    std::lock_guard<std::mutex> lock(configMutex_);
    config_ = config;
}

PipelineConfig DocumentPipeline::config() const {
    std::lock_guard<std::mutex> lock(configMutex_);
    return config_;
}

std::string DocumentPipeline::toLowerExtension(const std::filesystem::path& path) {
    std::string ext = path.extension().string();
    std::transform(ext.begin(), ext.end(), ext.begin(), [](unsigned char c) {
        return static_cast<char>(std::tolower(c));
    });
    return ext;
}

FileRoute DocumentPipeline::classifyPath(const std::filesystem::path& path) {
    const std::string ext = toLowerExtension(path);
    if (ext == ".md" || ext == ".markdown" || ext == ".tex" ||
        ext == ".txt" || ext == ".bib" || ext == ".ris") return FileRoute::NativeText;
    if (ext == ".docx" || ext == ".odt" || ext == ".fodt" || ext == ".rtf" ||
        ext == ".epub" || ext == ".html" || ext == ".htm" || ext == ".rst" || ext == ".org")
        return FileRoute::DirectPandoc;
    if (ext == ".doc") return FileRoute::LegacyDoc;
    if (ext == ".wpd") return FileRoute::LegacyWpd;
    if (ext == ".pages") return FileRoute::LegacyPages;
    if (ext == ".wps" || ext == ".wri") return FileRoute::LegacyWps;
    if (ext == ".pdf") return FileRoute::PdfTextImport;
    if (ext == ".png" || ext == ".jpg" || ext == ".jpeg" ||
        ext == ".tif" || ext == ".tiff" || ext == ".bmp" || ext == ".webp")
        return FileRoute::OcrImport;
    return FileRoute::Unsupported;
}

std::string DocumentPipeline::routeName(FileRoute route) {
    switch (route) {
        case FileRoute::NativeText:    return "Native";
        case FileRoute::DirectPandoc:  return "Pandoc";
        case FileRoute::LegacyDoc:     return "wvHtml/antiword -> Pandoc";
        case FileRoute::LegacyWpd:     return "wpd2html -> Pandoc";
        case FileRoute::LegacyPages:   return "pages2html -> Pandoc";
        case FileRoute::LegacyWps:     return "wps2html -> Pandoc";
        case FileRoute::PdfTextImport: return "pdftohtml -> Pandoc";
        case FileRoute::OcrImport:     return "Tesseract OCR";
        case FileRoute::Unsupported:   return "Unsupported";
    }
    return "Unknown";
}

std::string DocumentPipeline::pandocReaderForExtension(const std::string& ext) {
    if (ext == ".docx") return "docx";
    if (ext == ".odt" || ext == ".fodt") return "odt";
    if (ext == ".rtf")  return "rtf";
    if (ext == ".epub") return "epub";
    if (ext == ".html" || ext == ".htm") return "html";
    if (ext == ".rst")  return "rst";
    if (ext == ".org")  return "org";
    return {};
}

bool DocumentPipeline::hasExecutable(const std::string& name) {
    if (name.empty()) return false;
    if (name.find('/') != std::string::npos) return access(name.c_str(), X_OK) == 0;
    const char* pathEnv = std::getenv("PATH");
    if (!pathEnv) return false;
    std::stringstream ss(pathEnv);
    std::string dir;
    while (std::getline(ss, dir, ':')) {
        if (dir.empty()) dir = ".";
        if (access((std::filesystem::path(dir) / name).c_str(), X_OK) == 0) return true;
    }
    return false;
}

std::optional<ArchiveInfo> DocumentPipeline::inspectArchive(const std::filesystem::path& path) {
    int zipErr = 0;
    zip_t* za = zip_open(path.c_str(), ZIP_RDONLY, &zipErr);
    if (!za) return std::nullopt;

    ArchiveInfo info;
    info.isZipArchive = true;
    const zip_int64_t numEntries = zip_get_num_entries(za, 0);
    info.entryCount = numEntries > 0 ? static_cast<std::uint64_t>(numEntries) : 0;

    bool hasWordDoc = false, hasOdtContent = false, hasEpubContainer = false, hasPagesIndex = false;

    for (zip_int64_t i = 0; i < numEntries; ++i) {
        zip_stat_t st;
        if (zip_stat_index(za, static_cast<zip_uint64_t>(i), 0, &st) != 0) continue;
        if (st.valid & ZIP_STAT_SIZE) info.totalUncompressedBytes += st.size;
        if (!(st.valid & ZIP_STAT_NAME) || !st.name) continue;
        const std::string name(st.name);

        if (name == "word/document.xml") hasWordDoc = true;
        else if (name == "content.xml") hasOdtContent = true;
        else if (name == "META-INF/container.xml") hasEpubContainer = true;
        else if (name == "Index.zip" || name == "index.xml" ||
                 name.rfind("Index/", 0) == 0 || name.rfind("Metadata/", 0) == 0)
            hasPagesIndex = true;

        if (name.rfind("word/media/", 0) == 0 || name.rfind("Pictures/", 0) == 0 ||
            name.rfind("OEBPS/images/", 0) == 0 || name.rfind("Data/", 0) == 0) {
            ++info.mediaCount;
        }
    }
    zip_close(za);

    if (hasWordDoc) info.detectedType = "DOCX";
    else if (hasOdtContent) info.detectedType = "ODT";
    else if (hasEpubContainer) info.detectedType = "EPUB";
    else if (hasPagesIndex) info.detectedType = "Apple Pages";
    else info.detectedType = "ZIP";

    std::ostringstream oss;
    oss << info.detectedType << " archive (" << info.entryCount << " entries, "
        << formatBytes(info.totalUncompressedBytes);
    if (info.mediaCount > 0) oss << ", " << info.mediaCount << " media assets";
    oss << ")";
    info.summary = oss.str();
    return info;
}

ProcessResult DocumentPipeline::runProcess(const std::vector<std::string>& argv,
                                           const std::string& stdinData,
                                           const std::filesystem::path& workingDir,
                                           int timeoutMs,
                                           const std::atomic<bool>* cancelFlag,
                                           const std::filesystem::path& stdoutFile) {
    ProcessResult result;
    if (argv.empty()) {
        result.stderrData = "Empty command vector";
        return result;
    }

    int stdinPipe[2] = {-1, -1}, stdoutPipe[2] = {-1, -1}, stderrPipe[2] = {-1, -1};
    int stdoutOutFd = -1;
    const bool useStdinPipe = !stdinData.empty();
    const bool useStdoutFile = !stdoutFile.empty();

    if (useStdinPipe && !createCloexecPipe(stdinPipe)) {
        result.stderrData = std::strerror(errno);
        return result;
    }
    if (useStdoutFile) {
        stdoutOutFd = open(stdoutFile.c_str(), O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
        if (stdoutOutFd < 0) {
            closeIfValid(stdinPipe[0]); closeIfValid(stdinPipe[1]);
            result.stderrData = std::strerror(errno);
            return result;
        }
    } else if (!createCloexecPipe(stdoutPipe)) {
        closeIfValid(stdinPipe[0]); closeIfValid(stdinPipe[1]);
        result.stderrData = std::strerror(errno);
        return result;
    }
    if (!createCloexecPipe(stderrPipe)) {
        closeIfValid(stdinPipe[0]); closeIfValid(stdinPipe[1]);
        closeIfValid(stdoutPipe[0]); closeIfValid(stdoutPipe[1]);
        closeIfValid(stdoutOutFd);
        result.stderrData = std::strerror(errno);
        return result;
    }

    posix_spawn_file_actions_t actions;
    posix_spawn_file_actions_init(&actions);
    if (useStdinPipe) posix_spawn_file_actions_adddup2(&actions, stdinPipe[0], STDIN_FILENO);
    else posix_spawn_file_actions_addopen(&actions, STDIN_FILENO, "/dev/null", O_RDONLY, 0);
    if (useStdoutFile) posix_spawn_file_actions_adddup2(&actions, stdoutOutFd, STDOUT_FILENO);
    else posix_spawn_file_actions_adddup2(&actions, stdoutPipe[1], STDOUT_FILENO);
    posix_spawn_file_actions_adddup2(&actions, stderrPipe[1], STDERR_FILENO);

#if defined(__GLIBC__) && (__GLIBC__ > 2 || (__GLIBC__ == 2 && __GLIBC_MINOR__ >= 29))
    if (!workingDir.empty()) posix_spawn_file_actions_addchdir_np(&actions, workingDir.c_str());
#endif

    std::vector<char*> cArgv;
    cArgv.reserve(argv.size() + 1);
    for (const auto& arg : argv) cArgv.push_back(const_cast<char*>(arg.c_str()));
    cArgv.push_back(nullptr);

    pid_t pid = -1;
    const int spawnErr = posix_spawnp(&pid, cArgv[0], &actions, nullptr, cArgv.data(), environ);
    posix_spawn_file_actions_destroy(&actions);

    closeIfValid(stdinPipe[0]);
    closeIfValid(stdoutPipe[1]);
    closeIfValid(stderrPipe[1]);
    closeIfValid(stdoutOutFd);

    if (spawnErr != 0) {
        closeIfValid(stdinPipe[1]); closeIfValid(stdoutPipe[0]); closeIfValid(stderrPipe[0]);
        result.stderrData = "Failed to spawn '" + argv[0] + "': " + std::strerror(spawnErr);
        return result;
    }

    if (useStdinPipe) setNonBlocking(stdinPipe[1]);
    if (!useStdoutFile) setNonBlocking(stdoutPipe[0]);
    setNonBlocking(stderrPipe[0]);

    std::size_t stdinOffset = 0;
    std::array<char, 8192> chunk{};
    const auto startTime = std::chrono::steady_clock::now();

    auto terminateChild = [&]() {
        if (pid > 0) {
            kill(pid, SIGTERM);
            for (int i = 0; i < 10; ++i) {
                int st = 0;
                if (waitpid(pid, &st, WNOHANG) == pid) { pid = -1; return; }
                usleep(20000);
            }
            kill(pid, SIGKILL);
            int st = 0;
            waitpid(pid, &st, 0);
            pid = -1;
        }
    };

    while (stdinPipe[1] >= 0 || stdoutPipe[0] >= 0 || stderrPipe[0] >= 0) {
        if (cancelFlag && cancelFlag->load(std::memory_order_relaxed)) {
            result.cancelled = true;
            terminateChild();
            break;
        }
        if (timeoutMs > 0) {
            const auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
                std::chrono::steady_clock::now() - startTime).count();
            if (elapsed >= timeoutMs) {
                result.timedOut = true;
                terminateChild();
                break;
            }
        }

        pollfd pfds[3];
        nfds_t nfds = 0;
        int stdinIdx = -1, stdoutIdx = -1, stderrIdx = -1;
        if (stdinPipe[1] >= 0)  { stdinIdx  = static_cast<int>(nfds); pfds[nfds++] = {stdinPipe[1],  POLLOUT, 0}; }
        if (stdoutPipe[0] >= 0) { stdoutIdx = static_cast<int>(nfds); pfds[nfds++] = {stdoutPipe[0], POLLIN,  0}; }
        if (stderrPipe[0] >= 0) { stderrIdx = static_cast<int>(nfds); pfds[nfds++] = {stderrPipe[0], POLLIN,  0}; }

        const int ready = poll(pfds, nfds, 50);
        if (ready <= 0) continue;

        if (stdinIdx >= 0 && (pfds[stdinIdx].revents & (POLLOUT | POLLERR | POLLHUP))) {
            const ssize_t n = write(stdinPipe[1], stdinData.data() + stdinOffset, stdinData.size() - stdinOffset);
            if (n > 0) {
                stdinOffset += static_cast<std::size_t>(n);
                if (stdinOffset >= stdinData.size()) closeIfValid(stdinPipe[1]);
            } else if (!(n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK))) {
                closeIfValid(stdinPipe[1]);
            }
        }
        if (stdoutIdx >= 0 && (pfds[stdoutIdx].revents & (POLLIN | POLLHUP | POLLERR))) {
            while (true) {
                const ssize_t n = read(stdoutPipe[0], chunk.data(), chunk.size());
                if (n > 0) result.stdoutData.append(chunk.data(), static_cast<std::size_t>(n));
                else { if (n == 0 || (errno != EAGAIN && errno != EWOULDBLOCK)) closeIfValid(stdoutPipe[0]); break; }
            }
        }
        if (stderrIdx >= 0 && (pfds[stderrIdx].revents & (POLLIN | POLLHUP | POLLERR))) {
            while (true) {
                const ssize_t n = read(stderrPipe[0], chunk.data(), chunk.size());
                if (n > 0) result.stderrData.append(chunk.data(), static_cast<std::size_t>(n));
                else { if (n == 0 || (errno != EAGAIN && errno != EWOULDBLOCK)) closeIfValid(stderrPipe[0]); break; }
            }
        }
    }

    closeIfValid(stdinPipe[1]); closeIfValid(stdoutPipe[0]); closeIfValid(stderrPipe[0]);
    if (pid > 0) {
        int status = 0;
        while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {}
        if (WIFEXITED(status)) result.exitCode = WEXITSTATUS(status);
        else if (WIFSIGNALED(status)) result.exitCode = 128 + WTERMSIG(status);
    }
    return result;
}

bool DocumentPipeline::readWholeFile(const std::filesystem::path& path, std::string& out, std::string& err) {
    std::ifstream ifs(path, std::ios::binary);
    if (!ifs) { err = "Unable to open file: " + path.string(); return false; }
    std::ostringstream oss;
    oss << ifs.rdbuf();
    out = oss.str();
    return true;
}

bool DocumentPipeline::saveNative(const std::filesystem::path& path, const std::string& content, std::string& errorOut) const {
    const std::filesystem::path tempPath = path.parent_path() / (".folio-tmp-" + path.filename().string());
    {
        std::ofstream ofs(tempPath, std::ios::binary | std::ios::trunc);
        if (!ofs) { errorOut = "Unable to open temp save file"; return false; }
        ofs.write(content.data(), static_cast<std::streamsize>(content.size()));
        ofs.flush();
        if (!ofs) { std::error_code ec; std::filesystem::remove(tempPath, ec); errorOut = "Write failed"; return false; }
    }
    std::error_code ec;
    std::filesystem::rename(tempPath, path, ec);
    if (ec) { errorOut = ec.message(); std::filesystem::remove(tempPath, ec); return false; }
    return true;
}

ImportResult DocumentPipeline::importDocument(const std::filesystem::path& path, bool forceOcr,
                                              const std::atomic<bool>* cancelFlag) const {
    ImportResult res;
    res.sourcePath = path;
    std::error_code ec;
    if (!std::filesystem::is_regular_file(path, ec)) {
        res.errorDetail = "File not found: " + path.string();
        return res;
    }

    const PipelineConfig cfg = config();
    const std::string ext = toLowerExtension(path);
    if (ext == ".docx" || ext == ".odt" || ext == ".epub" || ext == ".pages") {
        res.archiveInfo = inspectArchive(path);
    }
    if (forceOcr) {
        auto ocrRes = importViaOcr(path, cfg, cancelFlag);
        ocrRes.archiveInfo = res.archiveInfo;
        return ocrRes;
    }

    res.route = classifyPath(path);
    switch (res.route) {
        case FileRoute::NativeText: {
            std::string err;
            if (!readWholeFile(path, res.markdown, err)) { res.errorDetail = err; return res; }
            res.success = true;
            res.statusMessage = "Loaded native file (" + path.filename().string() + ")";
            return res;
        }
        case FileRoute::DirectPandoc: {
            auto r = importViaPandoc(path, pandocReaderForExtension(ext), cfg, cancelFlag);
            r.archiveInfo = res.archiveInfo;
            return r;
        }
        case FileRoute::LegacyDoc:     return importLegacyDoc(path, cfg, cancelFlag);
        case FileRoute::LegacyWpd:     return importStdoutHtmlFilter(path, FileRoute::LegacyWpd, "wpd2html", cfg, cancelFlag);
        case FileRoute::LegacyPages: {
            auto r = importStdoutHtmlFilter(path, FileRoute::LegacyPages, "pages2html", cfg, cancelFlag);
            r.archiveInfo = res.archiveInfo;
            return r;
        }
        case FileRoute::LegacyWps:     return importStdoutHtmlFilter(path, FileRoute::LegacyWps, "wps2html", cfg, cancelFlag);
        case FileRoute::PdfTextImport: return importPdfText(path, cfg, cancelFlag);
        case FileRoute::OcrImport:     return importViaOcr(path, cfg, cancelFlag);
        case FileRoute::Unsupported:
            res.errorDetail = "Unsupported extension: " + ext;
            return res;
    }
    return res;
}

ImportResult DocumentPipeline::importViaPandoc(const std::filesystem::path& path, const std::string& readerFormat,
                                               const PipelineConfig& cfg, const std::atomic<bool>* cancelFlag) const {
    ImportResult res;
    res.route = FileRoute::DirectPandoc;
    res.sourcePath = path;
    if (!hasExecutable("pandoc")) { res.errorDetail = "Missing 'pandoc' in PATH."; return res; }

    std::vector<std::string> argv = {"pandoc"};
    if (!readerFormat.empty()) { argv.push_back("-f"); argv.push_back(readerFormat); }
    argv.insert(argv.end(), {"-t", "markdown", "--wrap=none", path.string()});

    ProcessResult pr = runProcess(argv, {}, path.parent_path(), cfg.processTimeoutMs, cancelFlag);
    if (!pr.ok() && !pr.cancelled && toLowerExtension(path) == ".fodt") {
        pr = runProcess({"pandoc", "-t", "markdown", "--wrap=none", path.string()}, {},
                        path.parent_path(), cfg.processTimeoutMs, cancelFlag);
    }
    if (!pr.ok()) { res.errorDetail = trimStderr(pr.stderrData); return res; }
    res.success = true;
    res.markdown = std::move(pr.stdoutData);
    res.statusMessage = "Imported via Pandoc (" + readerFormat + ")";
    return res;
}

ImportResult DocumentPipeline::importHtmlToMarkdown(const std::filesystem::path& htmlFile,
                                                    const std::filesystem::path& sourcePath,
                                                    FileRoute route, const std::string& converterLabel,
                                                    const PipelineConfig& cfg,
                                                    const std::atomic<bool>* cancelFlag) const {
    ImportResult res;
    res.route = route;
    res.sourcePath = sourcePath;
    if (!hasExecutable("pandoc")) { res.errorDetail = "Missing 'pandoc' for Stage 2."; return res; }

    ProcessResult pr = runProcess({"pandoc", "-f", "html", "-t", "markdown", "--wrap=none", htmlFile.string()},
                                  {}, htmlFile.parent_path(), cfg.processTimeoutMs, cancelFlag);
    if (!pr.ok()) { res.errorDetail = trimStderr(pr.stderrData); return res; }
    res.success = true;
    res.markdown = std::move(pr.stdoutData);
    res.statusMessage = "Imported via " + converterLabel + " -> Pandoc";
    return res;
}

ImportResult DocumentPipeline::importLegacyDoc(const std::filesystem::path& path, const PipelineConfig& cfg,
                                               const std::atomic<bool>* cancelFlag) const {
    ImportResult res;
    res.route = FileRoute::LegacyDoc;
    res.sourcePath = path;
    ScopedTempDir tmp("folio-doc");
    if (!tmp.valid()) { res.errorDetail = "Failed to create /tmp staging dir."; return res; }

    if (hasExecutable("wvHtml")) {
        const std::filesystem::path htmlOut = tmp.path() / "stage1.html";
        ProcessResult pr = runProcess({"wvHtml", path.string(), htmlOut.string()}, {}, tmp.path(),
                                      cfg.processTimeoutMs, cancelFlag);
        std::error_code ec;
        if (pr.ok() && std::filesystem::is_regular_file(htmlOut, ec)) {
            return importHtmlToMarkdown(htmlOut, path, FileRoute::LegacyDoc, "wvHtml", cfg, cancelFlag);
        }
    }
    if (hasExecutable("antiword")) {
        ProcessResult dbPr = runProcess({"antiword", "-x", "db", path.string()}, {}, tmp.path(),
                                        cfg.processTimeoutMs, cancelFlag);
        if (dbPr.ok() && !dbPr.stdoutData.empty() && hasExecutable("pandoc")) {
            ProcessResult mdPr = runProcess({"pandoc", "-f", "docbook", "-t", "markdown", "--wrap=none"},
                                            dbPr.stdoutData, tmp.path(), cfg.processTimeoutMs, cancelFlag);
            if (mdPr.ok()) {
                res.success = true;
                res.markdown = std::move(mdPr.stdoutData);
                res.statusMessage = "Imported via antiword -> Pandoc";
                return res;
            }
        }
        ProcessResult txtPr = runProcess({"antiword", path.string()}, {}, tmp.path(),
                                         cfg.processTimeoutMs, cancelFlag);
        if (txtPr.ok()) {
            res.success = true;
            res.markdown = std::move(txtPr.stdoutData);
            res.statusMessage = "Imported via antiword (plain text)";
            return res;
        }
    }
    res.errorDetail = "Install 'wv' (wvHtml) or 'antiword' to import .doc files.";
    return res;
}

ImportResult DocumentPipeline::importStdoutHtmlFilter(const std::filesystem::path& path, FileRoute route,
                                                      const std::string& toolBinary, const PipelineConfig& cfg,
                                                      const std::atomic<bool>* cancelFlag) const {
    ImportResult res;
    res.route = route;
    res.sourcePath = path;
    if (!hasExecutable(toolBinary)) { res.errorDetail = "Missing '" + toolBinary + "' in PATH."; return res; }
    ScopedTempDir tmp("folio-dlp");
    if (!tmp.valid()) { res.errorDetail = "Failed to create /tmp staging dir."; return res; }

    const std::filesystem::path htmlOut = tmp.path() / "stage1.html";
    ProcessResult pr = runProcess({toolBinary, path.string()}, {}, tmp.path(),
                                  cfg.processTimeoutMs, cancelFlag, htmlOut);
    if (!pr.ok()) { res.errorDetail = trimStderr(pr.stderrData); return res; }
    return importHtmlToMarkdown(htmlOut, path, route, toolBinary, cfg, cancelFlag);
}

ImportResult DocumentPipeline::importPdfText(const std::filesystem::path& path, const PipelineConfig& cfg,
                                             const std::atomic<bool>* cancelFlag) const {
    ImportResult res;
    res.route = FileRoute::PdfTextImport;
    res.sourcePath = path;
    if (!hasExecutable("pdftohtml")) { res.errorDetail = "Missing 'pdftohtml' (poppler-utils)."; return res; }
    ScopedTempDir tmp("folio-pdf");
    if (!tmp.valid()) { res.errorDetail = "Failed to create /tmp staging dir."; return res; }

    ProcessResult pr = runProcess({"pdftohtml", "-s", "-noframes", path.string(), (tmp.path() / "extracted").string()},
                                  {}, tmp.path(), cfg.processTimeoutMs, cancelFlag);
    if (!pr.ok()) { res.errorDetail = trimStderr(pr.stderrData); return res; }

    std::filesystem::path htmlFile;
    std::error_code ec;
    for (const auto& entry : std::filesystem::directory_iterator(tmp.path(), ec)) {
        if (entry.is_regular_file() && toLowerExtension(entry.path()) == ".html") { htmlFile = entry.path(); break; }
    }
    if (htmlFile.empty()) { res.errorDetail = "No HTML emitted; try OCR Import."; return res; }
    return importHtmlToMarkdown(htmlFile, path, FileRoute::PdfTextImport, "pdftohtml", cfg, cancelFlag);
}

ImportResult DocumentPipeline::importViaOcr(const std::filesystem::path& path, const PipelineConfig& cfg,
                                            const std::atomic<bool>* cancelFlag) const {
    ImportResult res;
    res.route = FileRoute::OcrImport;
    res.sourcePath = path;
    if (!hasExecutable("tesseract")) { res.errorDetail = "Missing 'tesseract' in PATH."; return res; }
    const std::string lang = cfg.ocrLanguage.empty() ? "eng" : cfg.ocrLanguage;

    if (toLowerExtension(path) == ".pdf") {
        if (!hasExecutable("pdftoppm")) { res.errorDetail = "Missing 'pdftoppm' for PDF OCR."; return res; }
        ScopedTempDir tmp("folio-ocr");
        ProcessResult ppm = runProcess({"pdftoppm", "-png", "-r", "300", path.string(), (tmp.path() / "page").string()},
                                       {}, tmp.path(), cfg.processTimeoutMs * 2, cancelFlag);
        if (!ppm.ok()) { res.errorDetail = trimStderr(ppm.stderrData); return res; }

        std::vector<std::filesystem::path> pages;
        std::error_code ec;
        for (const auto& entry : std::filesystem::directory_iterator(tmp.path(), ec)) {
            if (entry.is_regular_file() && toLowerExtension(entry.path()) == ".png") pages.push_back(entry.path());
        }
        std::sort(pages.begin(), pages.end());
        std::ostringstream combined;
        for (std::size_t i = 0; i < pages.size(); ++i) {
            ProcessResult ocr = runProcess({"tesseract", pages[i].string(), "stdout", "-l", lang},
                                           {}, tmp.path(), cfg.processTimeoutMs, cancelFlag);
            if (!ocr.ok()) { res.errorDetail = trimStderr(ocr.stderrData); return res; }
            if (i > 0) combined << "\\n\\\\newpage\\n\\n";
            combined << ocr.stdoutData;
        }
        res.success = true;
        res.markdown = combined.str();
        res.statusMessage = "OCR completed (" + std::to_string(pages.size()) + " pages)";
        return res;
    }

    ProcessResult ocr = runProcess({"tesseract", path.string(), "stdout", "-l", lang},
                                   {}, path.parent_path(), cfg.processTimeoutMs, cancelFlag);
    if (!ocr.ok()) { res.errorDetail = trimStderr(ocr.stderrData); return res; }
    res.success = true;
    res.markdown = std::move(ocr.stdoutData);
    res.statusMessage = "OCR completed (" + path.filename().string() + ")";
    return res;
}

std::vector<std::string> DocumentPipeline::buildCommonPandocArgs(const PipelineConfig& cfg,
                                                                 const std::filesystem::path& sourceDir) const {
    std::vector<std::string> args;
    std::error_code ec;
    if (!cfg.pagebreakFilter.empty() && std::filesystem::is_regular_file(cfg.pagebreakFilter, ec))
        args.push_back("--lua-filter=" + cfg.pagebreakFilter.string());
    const bool hasBib = !cfg.bibliographyPath.empty() && std::filesystem::is_regular_file(cfg.bibliographyPath, ec);
    const bool hasCsl = !cfg.cslStyle.empty() && std::filesystem::is_regular_file(cfg.cslStyle, ec);
    if (hasBib || hasCsl) args.push_back("--citeproc");
    if (hasBib) args.push_back("--bibliography=" + cfg.bibliographyPath.string());
    if (hasCsl) args.push_back("--csl=" + cfg.cslStyle.string());
    if (!sourceDir.empty() && std::filesystem::is_directory(sourceDir, ec))
        args.push_back("--resource-path=" + sourceDir.string());
    return args;
}

std::vector<std::string> DocumentPipeline::resolvePdfEngines(PdfEngine preferred) const {
    std::vector<std::string> ordered;
    if (preferred == PdfEngine::Typst) ordered = {"typst"};
    else if (preferred == PdfEngine::XeLaTeX) ordered = {"xelatex"};
    else if (preferred == PdfEngine::PdfLaTeX) ordered = {"pdflatex"};
    else ordered = {"typst", "xelatex", "pdflatex"};

    std::vector<std::string> available;
    for (const auto& eng : ordered) {
        if (hasExecutable(eng)) available.push_back(eng);
    }
    return available;
}

ExportResult DocumentPipeline::exportDocument(const std::string& markdownContent,
                                              const std::filesystem::path& outputPath,
                                              ExportFormat format,
                                              const std::filesystem::path& sourceDir,
                                              const std::atomic<bool>* cancelFlag) const {
    ExportResult res;
    res.format = format;
    res.outputPath = outputPath;
    if (format == ExportFormat::Markdown) {
        std::string err;
        if (!saveNative(outputPath, markdownContent, err)) { res.errorDetail = err; return res; }
        res.success = true;
        res.statusMessage = "Saved " + outputPath.filename().string();
        return res;
    }
    if (!hasExecutable("pandoc")) { res.errorDetail = "Missing 'pandoc' in PATH."; return res; }

    const PipelineConfig cfg = config();
    std::error_code ec;

    if (format != ExportFormat::Pdf) {
        std::string targetFmt;
        bool standalone = false;
        switch (format) {
            case ExportFormat::Docx:      targetFmt = "docx";  break;
            case ExportFormat::Odt:       targetFmt = "odt";   break;
            case ExportFormat::Rtf:       targetFmt = "rtf";   standalone = true; break;
            case ExportFormat::Html:      targetFmt = "html5"; standalone = true; break;
            case ExportFormat::Epub:      targetFmt = "epub";  break;
            case ExportFormat::Latex:     targetFmt = "latex"; standalone = true; break;
            case ExportFormat::PlainText: targetFmt = "plain"; break;
            default:                      targetFmt = "docx";  break;
        }
        std::vector<std::string> argv = {"pandoc", "-f", "markdown", "-t", targetFmt};
        if (standalone) argv.push_back("-s");
        argv.push_back("-o");
        argv.push_back(outputPath.string());
        const auto common = buildCommonPandocArgs(cfg, sourceDir);
        argv.insert(argv.end(), common.begin(), common.end());
        if (format == ExportFormat::Docx || format == ExportFormat::Odt) {
            const auto& refDoc = (format == ExportFormat::Docx) ? cfg.referenceDocx : cfg.referenceOdt;
            if (!refDoc.empty() && std::filesystem::is_regular_file(refDoc, ec))
                argv.push_back("--reference-doc=" + refDoc.string());
        }

        ProcessResult pr = runProcess(argv, markdownContent, sourceDir, cfg.processTimeoutMs, cancelFlag);
        if (!pr.ok()) { res.errorDetail = trimStderr(pr.stderrData); return res; }
        res.success = true;
        res.engineUsed = "pandoc";
        res.statusMessage = "Exported " + outputPath.filename().string();
        return res;
    }

    const auto engines = resolvePdfEngines(cfg.preferredPdfEngine);
    if (engines.empty()) {
        res.errorDetail = "No PDF engine found (install typst, xelatex, or pdflatex).";
        return res;
    }

    std::string lastError;
    for (const auto& engine : engines) {
        const std::filesystem::path staged = outputPath.parent_path() / (".folio-pdf-" + outputPath.filename().string());
        std::vector<std::string> argv = {"pandoc", "-f", "markdown", "--pdf-engine=" + engine, "-o", staged.string()};
        const auto common = buildCommonPandocArgs(cfg, sourceDir);
        argv.insert(argv.end(), common.begin(), common.end());

        // Apply paper size, margins, and running headers/footers per PDF engine.
        const auto& pl = cfg.pageLayout;
        argv.push_back("-V");
        argv.push_back("papersize=" + pl.paperSize);

        std::filesystem::path hfIncludeFile;
        const bool hasHeader = !pl.headerLeft.empty() || !pl.headerCenter.empty() || !pl.headerRight.empty();
        const bool hasFooter = !pl.footerLeft.empty() || !pl.footerCenter.empty() || !pl.footerRight.empty();

        if (engine == "typst") {
            argv.push_back("-V"); argv.push_back("margin-top=" + pl.marginTop);
            argv.push_back("-V"); argv.push_back("margin-bottom=" + pl.marginBottom);
            argv.push_back("-V"); argv.push_back("margin-left=" + pl.marginLeft);
            argv.push_back("-V"); argv.push_back("margin-right=" + pl.marginRight);
            if (hasHeader || hasFooter) {
                hfIncludeFile = sessionDir_ / "page-hf.typ";
                std::ofstream hf(hfIncludeFile, std::ios::trunc);
                hf << "#set page(\\n";
                if (hasHeader) {
                    hf << "  header: context { if "
                       << (pl.suppressFirstPageHeader ? "counter(page).get().first() > 1" : "true")
                       << " { grid(columns: (1fr, 1fr, 1fr), align(left)[" << pl.headerLeft
                       << "], align(center)[" << pl.headerCenter
                       << "], align(right)[" << pl.headerRight << "]) } },\\n";
                }
                if (hasFooter) {
                    hf << "  footer: context { grid(columns: (1fr, 1fr, 1fr), align(left)["
                       << pl.footerLeft << "], align(center)[" << pl.footerCenter
                       << "], align(right)[Page #counter(page).display()]) },\\n";
                }
                hf << ")\\n";
                argv.push_back("-H");
                argv.push_back(hfIncludeFile.string());
            }
        } else {
            argv.push_back("-V");
            argv.push_back("geometry:top=" + pl.marginTop + ",bottom=" + pl.marginBottom +
                           ",left=" + pl.marginLeft + ",right=" + pl.marginRight);
            if (hasHeader || hasFooter) {
                hfIncludeFile = sessionDir_ / "page-hf.tex";
                std::ofstream hf(hfIncludeFile, std::ios::trunc);
                hf << "\\\\usepackage{fancyhdr}\\n\\\\pagestyle{fancy}\\n\\\\fancyhf{}\\n";
                if (!pl.headerLeft.empty())   hf << "\\\\lhead{" << pl.headerLeft << "}\\n";
                if (!pl.headerCenter.empty()) hf << "\\\\chead{" << pl.headerCenter << "}\\n";
                if (!pl.headerRight.empty())  hf << "\\\\rhead{" << pl.headerRight << "}\\n";
                if (!pl.footerLeft.empty())   hf << "\\\\lfoot{" << pl.footerLeft << "}\\n";
                if (!pl.footerCenter.empty()) hf << "\\\\cfoot{" << pl.footerCenter << "}\\n";
                if (!pl.footerRight.empty())  hf << "\\\\rfoot{\\\\thepage}\\n";
                argv.push_back("-H");
                argv.push_back(hfIncludeFile.string());
            }
        }

        ProcessResult pr = runProcess(argv, markdownContent, sourceDir, cfg.processTimeoutMs, cancelFlag);
        if (pr.cancelled) { std::filesystem::remove(staged, ec); res.errorDetail = "PDF compile cancelled."; return res; }
        if (pr.ok() && std::filesystem::is_regular_file(staged, ec)) {
            std::filesystem::rename(staged, outputPath, ec);
            if (!ec) {
                res.success = true;
                res.engineUsed = engine;
                res.statusMessage = "PDF compiled (" + engine + ")";
                return res;
            }
        }
        lastError = engine + ": " + trimStderr(pr.stderrData);
        std::filesystem::remove(staged, ec);
    }
    res.errorDetail = lastError;
    return res;
}

ExportResult DocumentPipeline::compilePreviewPdf(const std::string& markdownContent,
                                                 const std::filesystem::path& sourceDir,
                                                 const std::atomic<bool>* cancelFlag) const {
    return exportDocument(markdownContent, previewPdfPath(), ExportFormat::Pdf, sourceDir, cancelFlag);
}

void DocumentPipeline::joinFinishedWorkersLocked() {
    auto it = workers_.begin();
    while (it != workers_.end()) {
        if (it->finished->load(std::memory_order_acquire)) {
            if (it->thread.joinable()) it->thread.join();
            it = workers_.erase(it);
        } else {
            ++it;
        }
    }
}

void DocumentPipeline::launchWorker(std::shared_ptr<std::atomic<bool>> cancelFlag, std::function<void()> task) {
    auto finished = std::make_shared<std::atomic<bool>>(false);
    std::lock_guard<std::mutex> lock(workerMutex_);
    joinFinishedWorkersLocked();
    WorkerEntry entry;
    entry.cancelFlag = std::move(cancelFlag);
    entry.finished = finished;
    entry.thread = std::thread([fn = std::move(task), finished]() {
        fn();
        finished->store(true, std::memory_order_release);
    });
    workers_.push_back(std::move(entry));
}

void DocumentPipeline::importDocumentAsync(const std::filesystem::path& path, bool forceOcr,
                                           std::function<void(ImportResult)> onComplete) {
    auto cancelFlag = std::make_shared<std::atomic<bool>>(false);
    launchWorker(cancelFlag, [this, path, forceOcr, cancelFlag, cb = std::move(onComplete)]() {
        auto result = importDocument(path, forceOcr, cancelFlag.get());
        if (cb) cb(std::move(result));
    });
}

void DocumentPipeline::exportDocumentAsync(std::string markdownContent, std::filesystem::path outputPath,
                                           ExportFormat format, std::filesystem::path sourceDir,
                                           std::function<void(ExportResult)> onComplete) {
    auto cancelFlag = std::make_shared<std::atomic<bool>>(false);
    launchWorker(cancelFlag, [this, md = std::move(markdownContent), out = std::move(outputPath),
                              format, dir = std::move(sourceDir), cancelFlag, cb = std::move(onComplete)]() {
        auto result = exportDocument(md, out, format, dir, cancelFlag.get());
        if (cb) cb(std::move(result));
    });
}

void DocumentPipeline::compilePreviewPdfAsync(std::string markdownContent, std::filesystem::path sourceDir,
                                              std::function<void(ExportResult)> onComplete) {
    auto cancelFlag = std::make_shared<std::atomic<bool>>(false);
    {
        std::lock_guard<std::mutex> lock(workerMutex_);
        if (activePreviewCancel_) activePreviewCancel_->store(true, std::memory_order_relaxed);
        activePreviewCancel_ = cancelFlag;
    }
    launchWorker(cancelFlag, [this, md = std::move(markdownContent), dir = std::move(sourceDir),
                              cancelFlag, cb = std::move(onComplete)]() {
        auto result = compilePreviewPdf(md, dir, cancelFlag.get());
        if (cb) cb(std::move(result));
    });
}

void DocumentPipeline::cancelAll() {
    std::lock_guard<std::mutex> lock(workerMutex_);
    for (auto& w : workers_) {
        if (w.cancelFlag) w.cancelFlag->store(true, std::memory_order_relaxed);
    }
}

}  // namespace folio
`,
  },
  {
    path: 'src/EditorWidget.hpp',
    language: 'cpp',
    summary: 'Fl_Text_Editor subclass with Markdown style table, formatting macros, and Hunspell context menu.',
    content: `#pragma once

#include <FL/Fl_Text_Buffer.H>
#include <FL/Fl_Text_Editor.H>

#include <filesystem>
#include <functional>
#include <memory>
#include <string>
#include <vector>

class Hunspell;

namespace folio {

struct TextStats {
    std::size_t words = 0;
    std::size_t chars = 0;
    std::size_t lines = 0;
};

class EditorWidget : public Fl_Text_Editor {
public:
    EditorWidget(int x, int y, int w, int h, const char* label = nullptr);
    ~EditorWidget() override;

    EditorWidget(const EditorWidget&) = delete;
    EditorWidget& operator=(const EditorWidget&) = delete;

    void setText(const std::string& utf8Text);
    std::string getText() const;
    void clearText();
    TextStats computeStats() const;

    void jumpToOffset(int byteOffset);

    void wrapSelection(const std::string& prefix, const std::string& suffix,
                       const std::string& placeholder);
    void applyHeading(int level);
    void insertFootnote();
    void insertCitation();
    void insertMarkdownTable();
    void insertImage(const std::filesystem::path& documentDir = {});
    bool adjustImageWidth(int deltaPct);
    void insertPageBreak();

    bool loadDictionary(const std::filesystem::path& affPath,
                        const std::filesystem::path& dicPath);
    bool autoLoadSystemDictionary(const std::string& locale = "en_US");
    void setSpellcheckEnabled(bool enabled);
    bool spellcheckEnabled() const noexcept { return spellEnabled_; }
    std::string activeDictionaryName() const { return dictName_; }

    void setOnContentChanged(std::function<void()> cb);
    void restyleAll();

protected:
    int handle(int event) override;

private:
    static void onTextModified(int pos, int nInserted, int nDeleted,
                               int nRestyled, const char* deletedText, void* cbArg);
    void showContextMenu(int clickX, int clickY);
    void parseAndStyleBuffer();

    std::unique_ptr<Fl_Text_Buffer> textBuf_;
    std::unique_ptr<Fl_Text_Buffer> styleBuf_;
    std::unique_ptr<Hunspell> hunspell_;

    bool spellEnabled_ = true;
    bool suppressNotify_ = false;
    std::string dictName_;
    std::function<void()> onContentChanged_;

    static Fl_Text_Display::Style_Table_Entry styleTable_[];
    static constexpr int kStyleTableSize = 9;
};

}  // namespace folio
`,
  },
  {
    path: 'src/EditorWidget.cpp',
    language: 'cpp',
    summary: 'Single-pass Markdown/YAML/citation/footnote syntax highlighter, formatting macros, and live Hunspell suggestions.',
    content: `#include "EditorWidget.hpp"

#include <FL/Fl.H>
#include <FL/Fl_File_Chooser.H>
#include <FL/Fl_Menu_Item.H>
#include <FL/fl_ask.H>
#include <hunspell/hunspell.hxx>

#include <algorithm>
#include <cctype>
#include <cstdlib>
#include <cstring>
#include <memory>

namespace folio {

namespace {
struct FlMallocDeleter { void operator()(char* p) const noexcept { std::free(p); } };
using FlOwnedStr = std::unique_ptr<char, FlMallocDeleter>;

bool isWordChar(unsigned char c) { return std::isalpha(c) || c == '\\'' || c >= 0x80; }
bool isAllAsciiUpper(const std::string& w) {
    if (w.size() < 2) return false;
    for (unsigned char c : w) if (std::isalpha(c) && !std::isupper(c)) return false;
    return true;
}
}  // namespace

Fl_Text_Display::Style_Table_Entry EditorWidget::styleTable_[EditorWidget::kStyleTableSize] = {
#if defined(FL_MAJOR_VERSION) && (FL_MAJOR_VERSION > 1 || (FL_MAJOR_VERSION == 1 && FL_MINOR_VERSION >= 4))
    { FL_FOREGROUND_COLOR,        FL_COURIER,        14, 0, 0 }, // A: Plain
    { fl_rgb_color(24, 78, 138),  FL_COURIER_BOLD,   15, 0, 0 }, // B: Heading
    { fl_rgb_color(30, 30, 30),   FL_COURIER_BOLD,   14, 0, 0 }, // C: Bold
    { fl_rgb_color(70, 70, 85),   FL_COURIER_ITALIC, 14, 0, 0 }, // D: Italic
    { fl_rgb_color(105, 82, 48),  FL_COURIER,        14, 0, 0 }, // E: YAML
    { fl_rgb_color(124, 58, 152), FL_COURIER,        14, 0, 0 }, // F: Footnote
    { fl_rgb_color(20, 118, 86),  FL_COURIER_BOLD,   14, 0, 0 }, // G: Citation
    { fl_rgb_color(130, 62, 24),  FL_COURIER,        14, 0, 0 }, // H: Code/Math
    { fl_rgb_color(198, 32, 32),  FL_COURIER_ITALIC, 14, 0, 0 }  // I: Misspelled
#else
    { FL_FOREGROUND_COLOR,        FL_COURIER,        14, 0 },
    { fl_rgb_color(24, 78, 138),  FL_COURIER_BOLD,   15, 0 },
    { fl_rgb_color(30, 30, 30),   FL_COURIER_BOLD,   14, 0 },
    { fl_rgb_color(70, 70, 85),   FL_COURIER_ITALIC, 14, 0 },
    { fl_rgb_color(105, 82, 48),  FL_COURIER,        14, 0 },
    { fl_rgb_color(124, 58, 152), FL_COURIER,        14, 0 },
    { fl_rgb_color(20, 118, 86),  FL_COURIER_BOLD,   14, 0 },
    { fl_rgb_color(130, 62, 24),  FL_COURIER,        14, 0 },
    { fl_rgb_color(198, 32, 32),  FL_COURIER_ITALIC, 14, 0 }
#endif
};

EditorWidget::EditorWidget(int x, int y, int w, int h, const char* label)
    : Fl_Text_Editor(x, y, w, h, label),
      textBuf_(std::make_unique<Fl_Text_Buffer>()),
      styleBuf_(std::make_unique<Fl_Text_Buffer>()) {
    buffer(textBuf_.get());
    highlight_data(styleBuf_.get(), styleTable_, kStyleTableSize, 'A', nullptr, nullptr);
    wrap_mode(Fl_Text_Display::WRAP_AT_BOUNDS, 0);
    textfont(FL_COURIER);
    textsize(14);
    linenumber_width(44);
    linenumber_size(12);
    linenumber_fgcolor(fl_rgb_color(120, 125, 132));
    linenumber_bgcolor(fl_rgb_color(244, 245, 247));
    color(fl_rgb_color(252, 252, 250));
    textBuf_->add_modify_callback(&EditorWidget::onTextModified, this);
    autoLoadSystemDictionary("en_US");
}

EditorWidget::~EditorWidget() {
    textBuf_->remove_modify_callback(&EditorWidget::onTextModified, this);
    buffer(nullptr);
}

void EditorWidget::setText(const std::string& utf8Text) {
    suppressNotify_ = true;
    textBuf_->text(utf8Text.c_str());
    insert_position(0);
    show_insert_position();
    parseAndStyleBuffer();
    suppressNotify_ = false;
    if (onContentChanged_) onContentChanged_();
}

std::string EditorWidget::getText() const {
    FlOwnedStr raw(textBuf_->text());
    return raw ? std::string(raw.get()) : std::string();
}

void EditorWidget::clearText() { setText(""); }

TextStats EditorWidget::computeStats() const {
    TextStats stats;
    FlOwnedStr raw(textBuf_->text());
    if (!raw) return stats;
    bool inWord = false;
    stats.lines = 1;
    for (const char* p = raw.get(); *p != '\\0'; ++p) {
        const unsigned char c = static_cast<unsigned char>(*p);
        if ((c & 0xC0) != 0x80) ++stats.chars;
        if (c == '\\n') ++stats.lines;
        if (std::isspace(c)) inWord = false;
        else if (!inWord) { inWord = true; ++stats.words; }
    }
    return stats;
}

void EditorWidget::jumpToOffset(int byteOffset) {
    insert_position(std::clamp(byteOffset, 0, textBuf_->length()));
    show_insert_position();
    take_focus();
}

void EditorWidget::wrapSelection(const std::string& prefix, const std::string& suffix, const std::string& placeholder) {
    int start = 0, end = 0;
    if (textBuf_->selection_position(&start, &end) && end > start) {
        FlOwnedStr sel(textBuf_->text_range(start, end));
        std::string selected = sel ? std::string(sel.get()) : std::string();
        std::string wrapped = prefix + selected + suffix;
        textBuf_->replace(start, end, wrapped.c_str());
        insert_position(start + static_cast<int>(wrapped.size()));
    } else {
        const int pos = insert_position();
        const std::string insertion = prefix + placeholder + suffix;
        textBuf_->insert(pos, insertion.c_str());
        textBuf_->select(pos + static_cast<int>(prefix.size()),
                         pos + static_cast<int>(prefix.size() + placeholder.size()));
        insert_position(pos + static_cast<int>(prefix.size() + placeholder.size()));
    }
    take_focus();
}

void EditorWidget::applyHeading(int level) {
    level = std::clamp(level, 1, 6);
    const int pos = insert_position();
    const int ls = textBuf_->line_start(pos), le = textBuf_->line_end(pos);
    FlOwnedStr raw(textBuf_->text_range(ls, le));
    std::string line = raw ? std::string(raw.get()) : std::string();
    std::size_t idx = 0;
    while (idx < line.size() && line[idx] == '#') ++idx;
    if (idx > 0 && idx < line.size() && line[idx] == ' ') line.erase(0, idx + 1);
    const std::string updated = std::string(static_cast<std::size_t>(level), '#') + " " + line;
    textBuf_->replace(ls, le, updated.c_str());
    insert_position(ls + static_cast<int>(updated.size()));
    take_focus();
}

void EditorWidget::insertFootnote() {
    // Zero extra RAM: insert [^n] at cursor and place [^n]: at bottom of current page
    const std::string full = getText();
    int n = 1;
    while (full.find("[^" + std::to_string(n) + "]") != std::string::npos) ++n;
    const std::string label = std::to_string(n);
    const std::string refTok = "[^" + label + "]";

    const int pos = insert_position();
    textBuf_->insert(pos, refTok.c_str());

    const int afterRef = pos + static_cast<int>(refTok.size());
    const std::string updated = getText();
    std::size_t pbPos = updated.find("\\n\\\\newpage", static_cast<std::size_t>(afterRef));
    int insertDefAt = (pbPos == std::string::npos) ? textBuf_->length() : static_cast<int>(pbPos);
    const std::string defLine = "\\n\\n[^" + label + "]: ";
    textBuf_->insert(insertDefAt, defLine.c_str());
    insert_position(insertDefAt + static_cast<int>(defLine.size()));
    show_insert_position();
    take_focus();
}

void EditorWidget::insertCitation() {
    const char* key = fl_input("Insert Citation Key (without @):", "author2024");
    if (!key || key[0] == '\\0') return;
    const std::string token = "[@" + std::string(key[0] == '@' ? key + 1 : key) + "]";
    const int pos = insert_position();
    textBuf_->insert(pos, token.c_str());
    insert_position(pos + static_cast<int>(token.size()));
    take_focus();
}

void EditorWidget::insertMarkdownTable() {
    static constexpr const char* kTable =
        "\\n| Column 1 | Column 2 | Column 3 |\\n"
        "| -------- | -------- | -------- |\\n"
        "| Cell 1   | Cell 2   | Cell 3   |\\n";
    const int pos = insert_position();
    textBuf_->insert(pos, kTable);
    insert_position(pos + static_cast<int>(std::strlen(kTable)));
    take_focus();
}

void EditorWidget::insertImage(const std::filesystem::path& documentDir) {
    const char* chosen = fl_file_chooser(
        "Insert Image", "*.{png,jpg,jpeg,gif,bmp,tif,tiff,webp,svg,pdf}", nullptr);
    if (!chosen || chosen[0] == '\\0') return;

    const std::filesystem::path imgPath(chosen);
    std::string refPath = imgPath.generic_string();
    if (!documentDir.empty()) {
        std::error_code ec;
        const auto rel = std::filesystem::relative(imgPath, documentDir, ec);
        if (!ec && !rel.empty()) refPath = rel.generic_string();
    }

    std::string caption = imgPath.stem().string();
    for (char& ch : caption) {
        if (ch == '_' || ch == '-') ch = ' ';
    }
    if (caption.empty()) caption = "Figure";

    const std::string snippet = "\\n![" + caption + "](" + refPath + "){width=80%}\\n";
    const int pos = insert_position();
    textBuf_->insert(pos, snippet.c_str());
    insert_position(pos + static_cast<int>(snippet.size()));
    take_focus();
}

bool EditorWidget::adjustImageWidth(int deltaPct) {
    const int pos = insert_position();
    const int ls = textBuf_->line_start(pos);
    const int le = textBuf_->line_end(pos);
    FlOwnedStr raw(textBuf_->text_range(ls, le));
    std::string line = raw ? std::string(raw.get()) : std::string();
    if (line.find("![") == std::string::npos || line.find("](") == std::string::npos) {
        return false;
    }
    int pct = 80;
    const std::size_t wPos = line.find("width=");
    if (wPos != std::string::npos) {
        std::size_t numStart = wPos + 6;
        std::size_t numEnd = numStart;
        while (numEnd < line.size() && std::isdigit(static_cast<unsigned char>(line[numEnd]))) ++numEnd;
        if (numEnd > numStart) pct = std::atoi(line.substr(numStart, numEnd - numStart).c_str());
        pct = std::clamp(pct + deltaPct, 15, 100);
        std::size_t repEnd = (numEnd < line.size() && line[numEnd] == '%') ? numEnd + 1 : numEnd;
        line.replace(numStart, repEnd - numStart, std::to_string(pct) + "%");
    } else {
        pct = std::clamp(80 + deltaPct, 15, 100);
        const std::size_t cp = line.rfind(')');
        if (cp == std::string::npos) return false;
        line.insert(cp + 1, "{width=" + std::to_string(pct) + "%}");
    }
    textBuf_->replace(ls, le, line.c_str());
    insert_position(ls + static_cast<int>(line.size()));
    take_focus();
    return true;
}

void EditorWidget::insertPageBreak() {
    static constexpr const char* kBreak = "\\n\\\\newpage\\n\\n";
    const int pos = insert_position();
    textBuf_->insert(pos, kBreak);
    insert_position(pos + static_cast<int>(std::strlen(kBreak)));
    take_focus();
}

bool EditorWidget::loadDictionary(const std::filesystem::path& affPath, const std::filesystem::path& dicPath) {
    std::error_code ec;
    if (!std::filesystem::is_regular_file(affPath, ec) || !std::filesystem::is_regular_file(dicPath, ec))
        return false;
    hunspell_ = std::make_unique<Hunspell>(affPath.c_str(), dicPath.c_str());
    dictName_ = dicPath.stem().string();
    restyleAll();
    return true;
}

bool EditorWidget::autoLoadSystemDictionary(const std::string& locale) {
    const std::vector<std::filesystem::path> dirs = {
        "/usr/share/hunspell", "/usr/share/myspell/dicts", "/usr/share/myspell"
    };
    for (const auto& dir : dirs) {
        for (const auto& name : {locale, std::string("en_US"), std::string("en_GB")}) {
            if (loadDictionary(dir / (name + ".aff"), dir / (name + ".dic"))) return true;
        }
    }
    return false;
}

void EditorWidget::setSpellcheckEnabled(bool enabled) {
    if (spellEnabled_ != enabled) { spellEnabled_ = enabled; restyleAll(); }
}

void EditorWidget::setOnContentChanged(std::function<void()> cb) { onContentChanged_ = std::move(cb); }

int EditorWidget::handle(int event) {
    if (event == FL_PUSH && Fl::event_button() == FL_RIGHT_MOUSE) {
        take_focus();
        showContextMenu(Fl::event_x(), Fl::event_y());
        return 1;
    }
    return Fl_Text_Editor::handle(event);
}

void EditorWidget::showContextMenu(int clickX, int clickY) {
    const int pos = xy_to_position(clickX, clickY, Fl_Text_Display::CHARACTER_POS);
    FlOwnedStr raw(textBuf_->text());
    std::string fullText = raw ? std::string(raw.get()) : std::string();
    int wStart = std::clamp(pos, 0, static_cast<int>(fullText.size())), wEnd = wStart;
    while (wStart > 0 && isWordChar(static_cast<unsigned char>(fullText[wStart - 1]))) --wStart;
    while (wEnd < static_cast<int>(fullText.size()) && isWordChar(static_cast<unsigned char>(fullText[wEnd]))) ++wEnd;
    std::string word = (wEnd > wStart) ? fullText.substr(wStart, wEnd - wStart) : std::string();

    std::vector<std::string> suggestions;
    bool isMisspelled = false;
    if (spellEnabled_ && hunspell_ && !word.empty() && !isAllAsciiUpper(word) && !hunspell_->spell(word)) {
        isMisspelled = true;
        suggestions = hunspell_->suggest(word);
        if (suggestions.size() > 6) suggestions.resize(6);
    }

    std::vector<Fl_Menu_Item> items;
    if (isMisspelled) {
        if (suggestions.empty()) items.push_back({"(No suggestions)", 0, nullptr, nullptr, FL_MENU_INACTIVE});
        else for (const auto& s : suggestions) items.push_back({s.c_str(), 0, nullptr, nullptr, 0});
        items.push_back({"Add to Session Dictionary", 0, nullptr, nullptr, FL_MENU_DIVIDER});
    }
    const int cutIdx = static_cast<int>(items.size()); items.push_back({"Cut", 0, nullptr, nullptr, 0});
    const int copyIdx = static_cast<int>(items.size()); items.push_back({"Copy", 0, nullptr, nullptr, 0});
    const int pasteIdx = static_cast<int>(items.size()); items.push_back({"Paste", 0, nullptr, nullptr, 0});
    items.push_back({nullptr});

    const Fl_Menu_Item* picked = items.data()->popup(clickX, clickY, nullptr, nullptr, nullptr);
    if (!picked) return;
    const int idx = static_cast<int>(picked - items.data());

    if (isMisspelled) {
        if (!suggestions.empty() && idx < static_cast<int>(suggestions.size())) {
            textBuf_->replace(wStart, wEnd, suggestions[idx].c_str());
            return;
        }
        const int addIdx = suggestions.empty() ? 1 : static_cast<int>(suggestions.size());
        if (idx == addIdx && hunspell_) { hunspell_->add(word); restyleAll(); return; }
    }
    if (idx == cutIdx) Fl_Text_Editor::kf_cut(0, this);
    else if (idx == copyIdx) Fl_Text_Editor::kf_copy(0, this);
    else if (idx == pasteIdx) Fl_Text_Editor::kf_paste(0, this);
}

void EditorWidget::onTextModified(int, int nInserted, int nDeleted, int, const char*, void* cbArg) {
    auto* self = static_cast<EditorWidget*>(cbArg);
    if (!self || (nInserted == 0 && nDeleted == 0)) return;
    self->parseAndStyleBuffer();
    if (!self->suppressNotify_ && self->onContentChanged_) self->onContentChanged_();
}

void EditorWidget::restyleAll() { parseAndStyleBuffer(); }

void EditorWidget::parseAndStyleBuffer() {
    FlOwnedStr raw(textBuf_->text());
    const std::string text = raw ? std::string(raw.get()) : std::string();
    const std::size_t n = text.size();
    std::string styles(n, 'A');
    std::size_t i = 0;

    if (n >= 4 && text.compare(0, 3, "---") == 0 && (text[3] == '\\n' || text[3] == '\\r')) {
        std::size_t pos = text.find('\\n', 3);
        while (pos != std::string::npos && pos + 1 < n) {
            std::size_t ls = pos + 1, le = text.find('\\n', ls);
            if (le == std::string::npos) le = n;
            std::string_view line(text.data() + ls, le - ls);
            if (!line.empty() && line.back() == '\\r') line.remove_suffix(1);
            if (line == "---" || line == "...") {
                std::fill(styles.begin(), styles.begin() + static_cast<std::ptrdiff_t>(le), 'E');
                i = (le < n) ? le + 1 : n;
                break;
            }
            pos = (le < n) ? le : std::string::npos;
        }
    }

    bool inFence = false;
    char fenceChar = '\`';
    while (i < n) {
        std::size_t le = text.find('\\n', i);
        if (le == std::string::npos) le = n;
        if (le - i >= 3 && ((text[i] == '\`' && text[i+1] == '\`' && text[i+2] == '\`') ||
                            (text[i] == '~' && text[i+1] == '~' && text[i+2] == '~'))) {
            if (!inFence) { inFence = true; fenceChar = text[i]; }
            else if (text[i] == fenceChar) inFence = false;
            std::fill(styles.begin() + i, styles.begin() + le, 'H');
            i = (le < n) ? le + 1 : n;
            continue;
        }
        if (inFence) {
            std::fill(styles.begin() + i, styles.begin() + le, 'H');
            i = (le < n) ? le + 1 : n;
            continue;
        }
        bool isHeading = false;
        if (i < le && text[i] == '#') {
            std::size_t h = 0;
            while (i + h < le && text[i + h] == '#' && h < 6) ++h;
            if (i + h < le && text[i + h] == ' ') {
                std::fill(styles.begin() + i, styles.begin() + le, 'B');
                isHeading = true;
            }
        }
        if (!isHeading) {
            for (std::size_t j = i; j < le; ) {
                if (text[j] == '\`' || text[j] == '$') {
                    std::size_t c = text.find(text[j], j + 1);
                    if (c != std::string::npos && c < le) { std::fill(styles.begin()+j, styles.begin()+c+1, 'H'); j = c+1; continue; }
                } else if (text[j] == '^' && j+1 < le && text[j+1] == '[') {
                    std::size_t c = text.find(']', j+2);
                    if (c != std::string::npos && c < le) { std::fill(styles.begin()+j, styles.begin()+c+1, 'F'); j = c+1; continue; }
                } else if (text[j] == '!' && j+1 < le && text[j+1] == '[') {
                    std::size_t cb = text.find(']', j+2);
                    if (cb != std::string::npos && cb + 1 < le && text[cb+1] == '(') {
                        std::size_t cp = text.find(')', cb+2);
                        if (cp != std::string::npos && cp < le) {
                            std::size_t endIdx = cp;
                            if (cp + 1 < le && text[cp+1] == '{') {
                                std::size_t cbr = text.find('}', cp+2);
                                if (cbr != std::string::npos && cbr < le) endIdx = cbr;
                            }
                            std::fill(styles.begin()+j, styles.begin()+cb+1, 'F');
                            std::fill(styles.begin()+cb+1, styles.begin()+endIdx+1, 'G');
                            j = endIdx + 1;
                            continue;
                        }
                    }
                } else if (text[j] == '[' && j+1 < le && text[j+1] == '^') {
                    std::size_t c = text.find(']', j+2);
                    if (c != std::string::npos && c < le) { std::fill(styles.begin()+j, styles.begin()+c+1, 'F'); j = c+1; continue; }
                } else if (text[j] == '[') {
                    std::size_t c = text.find(']', j+1), at = text.find('@', j+1);
                    if (c != std::string::npos && c < le && at != std::string::npos && at < c) {
                        std::fill(styles.begin()+j, styles.begin()+c+1, 'G'); j = c+1; continue;
                    }
                } else if (j+1 < le && ((text[j]=='*'&&text[j+1]=='*')||(text[j]=='_'&&text[j+1]=='_'))) {
                    std::size_t c = text.find(text.substr(j,2), j+2);
                    if (c != std::string::npos && c < le) { std::fill(styles.begin()+j, styles.begin()+c+2, 'C'); j = c+2; continue; }
                } else if (text[j]=='*' || text[j]=='_') {
                    std::size_t c = text.find(text[j], j+1);
                    if (c != std::string::npos && c < le && c > j+1) { std::fill(styles.begin()+j, styles.begin()+c+1, 'D'); j = c+1; continue; }
                }
                ++j;
            }
        }
        if (spellEnabled_ && hunspell_) {
            for (std::size_t j = i; j < le; ) {
                if (!isWordChar(static_cast<unsigned char>(text[j]))) { ++j; continue; }
                std::size_t ws = j;
                while (j < le && isWordChar(static_cast<unsigned char>(text[j]))) ++j;
                if (styles[ws] == 'E' || styles[ws] == 'G' || styles[ws] == 'H') continue;
                std::string w = text.substr(ws, j - ws);
                if (w.size() >= 2 && !isAllAsciiUpper(w) && !hunspell_->spell(w)) {
                    std::fill(styles.begin() + ws, styles.begin() + j, 'I');
                }
            }
        }
        i = (le < n) ? le + 1 : n;
    }

    styleBuf_->text(styles.c_str());
    redisplay_range(0, static_cast<int>(n));
}

}  // namespace folio
`,
  },
  {
    path: 'src/PdfPreviewPane.hpp',
    language: 'cpp',
    summary: 'Fl_Group split-pane PDF preview header wrapping libmupdf and Fl_RGB_Image inside Fl_Scroll.',
    content: `#pragma once

#include <FL/Fl_Box.H>
#include <FL/Fl_Button.H>
#include <FL/Fl_Group.H>
#include <FL/Fl_RGB_Image.H>
#include <FL/Fl_Scroll.H>

#include <filesystem>
#include <memory>
#include <string>
#include <vector>

struct fz_context;
struct fz_document;

namespace folio {

class PdfPreviewPane : public Fl_Group {
public:
    PdfPreviewPane(int x, int y, int w, int h, const char* label = nullptr);
    ~PdfPreviewPane() override;

    PdfPreviewPane(const PdfPreviewPane&) = delete;
    PdfPreviewPane& operator=(const PdfPreviewPane&) = delete;

    bool loadPdf(const std::filesystem::path& pdfPath, std::string* errorOut = nullptr);
    void clear();
    void nextPage();
    void prevPage();
    void goToPage(int oneBasedPage);
    void zoomIn();
    void zoomOut();
    void fitWidth();

    int pageCount() const noexcept { return pageCount_; }
    int currentPage() const noexcept { return currentPage_ + 1; }
    float zoom() const noexcept { return zoom_; }
    void resize(int x, int y, int w, int h) override;

private:
    void closeDocument();
    void renderCurrentPage();
    void updateToolbarState();

    static void onPrevCb(Fl_Widget*, void* data);
    static void onNextCb(Fl_Widget*, void* data);
    static void onZoomOutCb(Fl_Widget*, void* data);
    static void onZoomInCb(Fl_Widget*, void* data);
    static void onFitWidthCb(Fl_Widget*, void* data);

    Fl_Group* controlsBar_ = nullptr;
    Fl_Button* prevBtn_ = nullptr;
    Fl_Box* pageLabel_ = nullptr;
    Fl_Button* nextBtn_ = nullptr;
    Fl_Button* zoomOutBtn_ = nullptr;
    Fl_Box* zoomLabel_ = nullptr;
    Fl_Button* zoomInBtn_ = nullptr;
    Fl_Button* fitBtn_ = nullptr;

    Fl_Scroll* scroll_ = nullptr;
    Fl_Box* pageBox_ = nullptr;

    fz_context* ctx_ = nullptr;
    fz_document* doc_ = nullptr;

    int pageCount_ = 0;
    int currentPage_ = 0;
    float zoom_ = 1.0f;

    std::vector<unsigned char> pixelBuf_;
    std::unique_ptr<Fl_RGB_Image> pageImage_;
    std::string pageLabelText_;
    std::string zoomLabelText_;
};

}  // namespace folio
`,
  },
  {
    path: 'src/PdfPreviewPane.cpp',
    language: 'cpp',
    summary: 'libmupdf page rasterizer with 4 MiB store cap, page navigation, zoom, and fit-width centering.',
    content: `#include "PdfPreviewPane.hpp"

#include <mupdf/fitz.h>

#include <algorithm>
#include <cmath>
#include <cstring>
#include <sstream>

namespace folio {

namespace {
constexpr int kToolbarH = 28;
constexpr int kPageMargin = 14;
constexpr float kBaseDpi = 96.0f;
constexpr std::size_t kMuPdfStoreLimitBytes = 4 * 1024 * 1024;
}

PdfPreviewPane::PdfPreviewPane(int x, int y, int w, int h, const char* label)
    : Fl_Group(x, y, w, h, label) {
    box(FL_FLAT_BOX);
    color(fl_rgb_color(228, 231, 235));

    controlsBar_ = new Fl_Group(x, y, w, kToolbarH);
    controlsBar_->box(FL_FLAT_BOX);
    controlsBar_->color(fl_rgb_color(238, 240, 243));

    int cx = x + 6;
    const int cy = y + 3, bh = kToolbarH - 6;

    prevBtn_ = new Fl_Button(cx, cy, 26, bh, "@<");
    prevBtn_->callback(&PdfPreviewPane::onPrevCb, this); cx += 28;
    pageLabel_ = new Fl_Box(cx, cy, 74, bh, "0 / 0");
    pageLabel_->labelsize(12); cx += 76;
    nextBtn_ = new Fl_Button(cx, cy, 26, bh, "@>");
    nextBtn_->callback(&PdfPreviewPane::onNextCb, this); cx += 34;

    zoomOutBtn_ = new Fl_Button(cx, cy, 24, bh, "-");
    zoomOutBtn_->callback(&PdfPreviewPane::onZoomOutCb, this); cx += 26;
    zoomLabel_ = new Fl_Box(cx, cy, 48, bh, "100%");
    zoomLabel_->labelsize(12); cx += 50;
    zoomInBtn_ = new Fl_Button(cx, cy, 24, bh, "+");
    zoomInBtn_->callback(&PdfPreviewPane::onZoomInCb, this); cx += 30;
    fitBtn_ = new Fl_Button(cx, cy, 42, bh, "Fit");
    fitBtn_->labelsize(11);
    fitBtn_->callback(&PdfPreviewPane::onFitWidthCb, this);

    controlsBar_->resizable(nullptr);
    controlsBar_->end();

    scroll_ = new Fl_Scroll(x, y + kToolbarH, w, std::max(1, h - kToolbarH));
    scroll_->box(FL_DOWN_BOX);
    scroll_->color(fl_rgb_color(214, 218, 224));
    scroll_->type(Fl_Scroll::BOTH);

    pageBox_ = new Fl_Box(x + kPageMargin, y + kToolbarH + kPageMargin,
                          std::max(100, w - 2 * kPageMargin), 60,
                          "Press Ctrl+S or F5 to compile PDF preview");
    pageBox_->box(FL_FLAT_BOX);
    pageBox_->color(fl_rgb_color(214, 218, 224));
    pageBox_->labelcolor(fl_rgb_color(95, 102, 112));
    pageBox_->labelsize(13);

    scroll_->end();
    resizable(scroll_);
    end();

    ctx_ = fz_new_context(nullptr, nullptr, kMuPdfStoreLimitBytes);
    if (ctx_) {
        fz_try(ctx_) { fz_register_document_handlers(ctx_); }
        fz_catch(ctx_) { fz_drop_context(ctx_); ctx_ = nullptr; }
    }
    updateToolbarState();
}

PdfPreviewPane::~PdfPreviewPane() {
    closeDocument();
    if (ctx_) { fz_drop_context(ctx_); ctx_ = nullptr; }
}

void PdfPreviewPane::closeDocument() {
    pageBox_->image(nullptr);
    pageImage_.reset();
    pixelBuf_.clear();
    pixelBuf_.shrink_to_fit();
    if (ctx_ && doc_) {
        fz_drop_document(ctx_, doc_);
        doc_ = nullptr;
        fz_empty_store(ctx_);
    }
    pageCount_ = 0;
}

bool PdfPreviewPane::loadPdf(const std::filesystem::path& pdfPath, std::string* errorOut) {
    if (!ctx_) { if (errorOut) *errorOut = "MuPDF context unavailable."; return false; }
    const int prevPage = currentPage_;
    closeDocument();

    fz_document* opened = nullptr;
    int count = 0;
    std::string errMsg;
    fz_try(ctx_) {
        opened = fz_open_document(ctx_, pdfPath.c_str());
        count = fz_count_pages(ctx_, opened);
    }
    fz_catch(ctx_) {
        errMsg = fz_caught_message(ctx_);
        if (opened) { fz_drop_document(ctx_, opened); opened = nullptr; }
    }

    if (!opened || count <= 0) {
        if (errorOut) *errorOut = errMsg.empty() ? "No renderable pages." : errMsg;
        updateToolbarState();
        return false;
    }

    doc_ = opened;
    pageCount_ = count;
    currentPage_ = std::clamp(prevPage, 0, pageCount_ - 1);
    renderCurrentPage();
    updateToolbarState();
    return true;
}

void PdfPreviewPane::clear() {
    closeDocument();
    currentPage_ = 0;
    pageBox_->label("Press Ctrl+S or F5 to compile PDF preview");
    updateToolbarState();
    redraw();
}

void PdfPreviewPane::renderCurrentPage() {
    if (!ctx_ || !doc_ || pageCount_ <= 0) return;
    fz_pixmap* pix = nullptr;
    const float scale = zoom_ * (kBaseDpi / 72.0f);
    fz_try(ctx_) {
        pix = fz_new_pixmap_from_page_number(ctx_, doc_, currentPage_, fz_scale(scale, scale),
                                             fz_device_rgb(ctx_), 0);
    }
    fz_catch(ctx_) { pix = nullptr; }
    if (!pix) return;

    const int pw = fz_pixmap_width(ctx_, pix);
    const int ph = fz_pixmap_height(ctx_, pix);
    const int stride = fz_pixmap_stride(ctx_, pix);
    const unsigned char* samples = fz_pixmap_samples(ctx_, pix);

    if (pw > 0 && ph > 0 && samples) {
        pixelBuf_.resize(static_cast<std::size_t>(pw) * static_cast<std::size_t>(ph) * 3U);
        const std::size_t dstRowBytes = static_cast<std::size_t>(pw) * 3U;
        for (int row = 0; row < ph; ++row) {
            std::memcpy(pixelBuf_.data() + row * dstRowBytes, samples + row * stride, dstRowBytes);
        }
        pageImage_ = std::make_unique<Fl_RGB_Image>(pixelBuf_.data(), pw, ph, 3);
        pageBox_->label(nullptr);
        pageBox_->box(FL_BORDER_BOX);
        pageBox_->color(FL_WHITE);
        pageBox_->image(pageImage_.get());

        const int availW = std::max(1, scroll_->w() - 20);
        const int offsetX = (availW > pw) ? ((availW - pw) / 2) : kPageMargin;
        pageBox_->resize(scroll_->x() + offsetX, scroll_->y() + kPageMargin, pw, ph);
    }

    fz_drop_pixmap(ctx_, pix);
    fz_empty_store(ctx_);
    scroll_->scroll_to(0, 0);
    scroll_->redraw();
}

void PdfPreviewPane::nextPage() { if (currentPage_ + 1 < pageCount_) { ++currentPage_; renderCurrentPage(); updateToolbarState(); } }
void PdfPreviewPane::prevPage() { if (currentPage_ > 0) { --currentPage_; renderCurrentPage(); updateToolbarState(); } }
void PdfPreviewPane::goToPage(int p) {
    if (pageCount_ <= 0) return;
    currentPage_ = std::clamp(p - 1, 0, pageCount_ - 1);
    renderCurrentPage();
    updateToolbarState();
}
void PdfPreviewPane::zoomIn()  { zoom_ = std::min(3.0f, zoom_ + 0.15f); renderCurrentPage(); updateToolbarState(); }
void PdfPreviewPane::zoomOut() { zoom_ = std::max(0.4f, zoom_ - 0.15f); renderCurrentPage(); updateToolbarState(); }

void PdfPreviewPane::fitWidth() {
    if (!ctx_ || !doc_ || pageCount_ <= 0) return;
    fz_rect bounds = fz_empty_rect;
    fz_try(ctx_) {
        fz_page* page = fz_load_page(ctx_, doc_, currentPage_);
        bounds = fz_bound_page(ctx_, page);
        fz_drop_page(ctx_, page);
    }
    fz_catch(ctx_) { return; }

    const float pagePtW = bounds.x1 - bounds.x0;
    if (pagePtW > 1.0f) {
        const float targetPx = static_cast<float>(std::max(120, scroll_->w() - 2 * kPageMargin - 20));
        zoom_ = std::clamp(targetPx / (pagePtW * (kBaseDpi / 72.0f)), 0.4f, 3.0f);
        renderCurrentPage();
        updateToolbarState();
    }
}

void PdfPreviewPane::resize(int x, int y, int w, int h) {
    Fl_Group::resize(x, y, w, h);
    if (pageImage_) {
        const int availW = std::max(1, scroll_->w() - 20);
        const int offsetX = (availW > pageImage_->w()) ? ((availW - pageImage_->w()) / 2) : kPageMargin;
        pageBox_->resize(scroll_->x() + offsetX, scroll_->y() + kPageMargin, pageImage_->w(), pageImage_->h());
    }
}

void PdfPreviewPane::updateToolbarState() {
    pageLabelText_ = pageCount_ > 0 ? (std::to_string(currentPage_ + 1) + " / " + std::to_string(pageCount_)) : "0 / 0";
    pageLabel_->label(pageLabelText_.c_str());
    zoomLabelText_ = std::to_string(static_cast<int>(std::lround(zoom_ * 100.0f))) + "%";
    zoomLabel_->label(zoomLabelText_.c_str());
    if (currentPage_ > 0) prevBtn_->activate(); else prevBtn_->deactivate();
    if (currentPage_ + 1 < pageCount_) nextBtn_->activate(); else nextBtn_->deactivate();
}

void PdfPreviewPane::onPrevCb(Fl_Widget*, void* d)     { static_cast<PdfPreviewPane*>(d)->prevPage(); }
void PdfPreviewPane::onNextCb(Fl_Widget*, void* d)     { static_cast<PdfPreviewPane*>(d)->nextPage(); }
void PdfPreviewPane::onZoomOutCb(Fl_Widget*, void* d)  { static_cast<PdfPreviewPane*>(d)->zoomOut(); }
void PdfPreviewPane::onZoomInCb(Fl_Widget*, void* d)   { static_cast<PdfPreviewPane*>(d)->zoomIn(); }
void PdfPreviewPane::onFitWidthCb(Fl_Widget*, void* d) { static_cast<PdfPreviewPane*>(d)->fitWidth(); }

}  // namespace folio
`,
  },
  {
    path: 'src/OutlineSidebar.hpp',
    language: 'cpp',
    summary: 'Fl_Hold_Browser-backed live Markdown heading outline sidebar.',
    content: `#pragma once

#include <FL/Fl_Box.H>
#include <FL/Fl_Group.H>
#include <FL/Fl_Hold_Browser.H>

#include <functional>
#include <string>
#include <vector>

namespace folio {

struct HeadingItem {
    int level = 1;
    int byteOffset = 0;
    std::string title;
};

class OutlineSidebar : public Fl_Group {
public:
    OutlineSidebar(int x, int y, int w, int h, const char* label = nullptr);

    void updateFromMarkdown(const std::string& markdown);
    void setOnNavigate(std::function<void(int byteOffset)> cb);
    std::size_t headingCount() const noexcept { return items_.size(); }

private:
    static void onBrowserSelect(Fl_Widget* widget, void* data);

    Fl_Box* header_ = nullptr;
    Fl_Hold_Browser* browser_ = nullptr;
    std::vector<HeadingItem> items_;
    std::function<void(int)> onNavigate_;
};

}  // namespace folio
`,
  },
  {
    path: 'src/OutlineSidebar.cpp',
    language: 'cpp',
    summary: 'ATX heading parser skipping YAML frontmatter and fenced code blocks with jump-to-offset navigation.',
    content: `#include "OutlineSidebar.hpp"

#include <algorithm>
#include <string_view>

namespace folio {

namespace { constexpr int kHeaderH = 26; }

OutlineSidebar::OutlineSidebar(int x, int y, int w, int h, const char* label)
    : Fl_Group(x, y, w, h, label) {
    box(FL_FLAT_BOX);
    color(fl_rgb_color(240, 242, 245));

    header_ = new Fl_Box(x, y, w, kHeaderH, "  OUTLINE");
    header_->box(FL_FLAT_BOX);
    header_->color(fl_rgb_color(230, 233, 238));
    header_->labelcolor(fl_rgb_color(72, 78, 88));
    header_->labelfont(FL_HELVETICA_BOLD);
    header_->labelsize(11);
    header_->align(FL_ALIGN_LEFT | FL_ALIGN_INSIDE);

    browser_ = new Fl_Hold_Browser(x, y + kHeaderH, w, std::max(1, h - kHeaderH));
    browser_->box(FL_DOWN_BOX);
    browser_->color(fl_rgb_color(248, 249, 250));
    browser_->selection_color(fl_rgb_color(44, 102, 168));
    browser_->textfont(FL_HELVETICA);
    browser_->textsize(13);
    browser_->callback(&OutlineSidebar::onBrowserSelect, this);

    resizable(browser_);
    end();
}

void OutlineSidebar::setOnNavigate(std::function<void(int byteOffset)> cb) {
    onNavigate_ = std::move(cb);
}

void OutlineSidebar::updateFromMarkdown(const std::string& markdown) {
    std::vector<HeadingItem> parsed;
    const std::size_t n = markdown.size();
    std::size_t i = 0;

    if (n >= 4 && markdown.compare(0, 3, "---") == 0 && (markdown[3] == '\\n' || markdown[3] == '\\r')) {
        std::size_t pos = markdown.find('\\n', 3);
        while (pos != std::string::npos && pos + 1 < n) {
            std::size_t ls = pos + 1, le = markdown.find('\\n', ls);
            if (le == std::string::npos) le = n;
            std::string_view line(markdown.data() + ls, le - ls);
            if (!line.empty() && line.back() == '\\r') line.remove_suffix(1);
            if (line == "---" || line == "...") { i = (le < n) ? le + 1 : n; break; }
            pos = (le < n) ? le : std::string::npos;
        }
    }

    bool inFence = false;
    char fenceChar = '\`';
    while (i < n) {
        std::size_t le = markdown.find('\\n', i);
        if (le == std::string::npos) le = n;
        if (le - i >= 3 && ((markdown[i] == '\`' && markdown[i+1] == '\`' && markdown[i+2] == '\`') ||
                            (markdown[i] == '~' && markdown[i+1] == '~' && markdown[i+2] == '~'))) {
            if (!inFence) { inFence = true; fenceChar = markdown[i]; }
            else if (markdown[i] == fenceChar) inFence = false;
            i = (le < n) ? le + 1 : n;
            continue;
        }
        if (!inFence && i < le && markdown[i] == '#') {
            int level = 0;
            while (i + level < le && markdown[i + level] == '#' && level < 6) ++level;
            if (i + level < le && markdown[i + level] == ' ') {
                std::size_t ts = i + level + 1, te = le;
                while (te > ts && (markdown[te-1] == '\\r' || markdown[te-1] == ' ' || markdown[te-1] == '#')) --te;
                if (te > ts) parsed.push_back({level, static_cast<int>(i), markdown.substr(ts, te - ts)});
            }
        }
        i = (le < n) ? le + 1 : n;
    }

    items_ = std::move(parsed);
    browser_->clear();
    for (const auto& item : items_) {
        std::string row = (item.level == 1) ? ("@b" + item.title)
                                            : (std::string((item.level - 1) * 2, ' ') + item.title);
        browser_->add(row.c_str());
    }
}

void OutlineSidebar::onBrowserSelect(Fl_Widget* widget, void* data) {
    auto* self = static_cast<OutlineSidebar*>(data);
    const int idx = static_cast<Fl_Hold_Browser*>(widget)->value();
    if (idx > 0 && static_cast<std::size_t>(idx) <= self->items_.size() && self->onNavigate_) {
        self->onNavigate_(self->items_[static_cast<std::size_t>(idx - 1)].byteOffset);
    }
}

}  // namespace folio
`,
  },
  {
    path: 'src/main.cpp',
    language: 'cpp',
    summary: 'FLTK Fl_Double_Window layout, menu bar, toolbar, Fl_Tile 3-pane split, status bar, and Fl::awake() dispatch.',
    content: `#include "DocumentPipeline.hpp"
#include "EditorWidget.hpp"
#include "OutlineSidebar.hpp"
#include "PdfPreviewPane.hpp"

#include <FL/Fl.H>
#include <FL/Fl_Box.H>
#include <FL/Fl_Button.H>
#include <FL/Fl_Double_Window.H>
#include <FL/Fl_File_Chooser.H>
#include <FL/Fl_Group.H>
#include <FL/Fl_Menu_Bar.H>
#include <FL/Fl_Menu_Button.H>
#include <FL/Fl_Tile.H>
#include <FL/fl_ask.H>

#include <algorithm>
#include <filesystem>
#include <memory>
#include <optional>
#include <sstream>
#include <string>

namespace folio {

namespace {
constexpr int kMenuBarH = 26, kToolbarH = 32, kStatusBarH = 24;
constexpr int kDefaultOutlineW = 210, kDefaultPreviewW = 420;
constexpr double kDebounceSec = 0.15;

class FolioApp {
public:
    FolioApp();
    ~FolioApp();
    void show(int argc, char** argv) { window_->show(argc, argv); }
    void openPath(const std::filesystem::path& path, bool forceOcr = false);

private:
    struct ImportAwakePayload { FolioApp* app; ImportResult result; };
    struct ExportAwakePayload { FolioApp* app; ExportResult result; bool isPreview; };

    static void onImportCompleteAwake(void* data);
    static void onExportCompleteAwake(void* data);
    static void onDebounceTimer(void* data);

    void buildUi();
    void updateWindowTitle();
    void updateStatusBar();
    void setCompileStatus(const std::string& msg);
    void scheduleAnalysisRefresh();
    void refreshOutlineAndStats();

    void actionNew();
    void actionOpen(bool forceOcr);
    void actionSave(bool saveAs);
    void actionExport(ExportFormat fmt, const char* title, const char* pattern, const char* ext);
    void actionCompilePreview();

    std::unique_ptr<DocumentPipeline> pipeline_;
    std::unique_ptr<Fl_Double_Window> window_;
    Fl_Menu_Bar* menuBar_ = nullptr;
    Fl_Group* toolbar_ = nullptr;
    Fl_Tile* workspaceTile_ = nullptr;
    OutlineSidebar* outline_ = nullptr;
    EditorWidget* editor_ = nullptr;
    PdfPreviewPane* preview_ = nullptr;
    Fl_Group* statusBar_ = nullptr;
    Fl_Box* statsBox_ = nullptr;
    Fl_Box* templateBox_ = nullptr;
    Fl_Box* compileStatusBox_ = nullptr;

    std::filesystem::path currentFile_;
    bool isDirty_ = false;
    std::string windowTitleBuf_, statsText_, templateText_, compileStatusText_ = "Ready";
};

FolioApp::FolioApp() : pipeline_(std::make_unique<DocumentPipeline>()) {
    buildUi();
    updateWindowTitle();
    refreshOutlineAndStats();
}

FolioApp::~FolioApp() {
    Fl::remove_timeout(&FolioApp::onDebounceTimer, this);
    pipeline_->cancelAll();
}

void FolioApp::buildUi() {
    constexpr int W = 1200, H = 760;
    window_ = std::make_unique<Fl_Double_Window>(W, H, "Folio");
    window_->size_range(640, 420);

    menuBar_ = new Fl_Menu_Bar(0, 0, W, kMenuBarH);
    menuBar_->add("&File/&New", FL_CTRL + 'n', [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionNew(); }, this);
    menuBar_->add("&File/&Open / Import...", FL_CTRL + 'o', [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionOpen(false); }, this);
    menuBar_->add("&File/OCR Import...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionOpen(true); }, this, FL_MENU_DIVIDER);
    menuBar_->add("&File/&Save", FL_CTRL + 's', [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionSave(false); }, this);
    menuBar_->add("&File/Export As/Word Document (.docx)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Docx, "Export Word Document", "*.docx", ".docx"); }, this);
    menuBar_->add("&File/Export As/OpenDocument (.odt)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Odt, "Export OpenDocument", "*.odt", ".odt"); }, this);
    menuBar_->add("&File/Export As/Rich Text Format (.rtf)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Rtf, "Export Rich Text", "*.rtf", ".rtf"); }, this);
    menuBar_->add("&File/Export As/HTML Document (.html)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Html, "Export HTML", "*.html", ".html"); }, this);
    menuBar_->add("&File/Export As/EPUB E-Book (.epub)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Epub, "Export EPUB", "*.epub", ".epub"); }, this);
    menuBar_->add("&File/Export As/LaTeX Source (.tex)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Latex, "Export LaTeX", "*.tex", ".tex"); }, this);
    menuBar_->add("&File/Export As/Plain Text (.txt)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::PlainText, "Export Plain Text", "*.txt", ".txt"); }, this, FL_MENU_DIVIDER);
    menuBar_->add("&File/Export As/PDF Document (.pdf)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Pdf, "Export PDF", "*.pdf", ".pdf"); }, this);
    menuBar_->add("&File/&Quit", FL_CTRL + 'q', [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->window_->hide(); }, this);
    menuBar_->add("&Insert/&Footnote", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->editor_->insertFootnote(); }, this);
    menuBar_->add("&Insert/&Citation...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->editor_->insertCitation(); }, this);
    menuBar_->add("&Insert/Markdown &Table", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->editor_->insertMarkdownTable(); }, this);
    menuBar_->add("&Insert/Insert &Image...", FL_CTRL + FL_SHIFT + 'i', [](Fl_Widget*, void* d) {
        auto* app = static_cast<FolioApp*>(d);
        app->editor_->insertImage(app->currentFile_.empty() ? std::filesystem::path{} : app->currentFile_.parent_path());
    }, this);
    menuBar_->add("&Insert/Grow Image (+10%)", FL_CTRL + ']', [](Fl_Widget*, void* d) {
        auto* app = static_cast<FolioApp*>(d);
        if (app->editor_->adjustImageWidth(10)) app->actionCompilePreview();
    }, this);
    menuBar_->add("&Insert/Shrink Image (-10%)", FL_CTRL + '[', [](Fl_Widget*, void* d) {
        auto* app = static_cast<FolioApp*>(d);
        if (app->editor_->adjustImageWidth(-10)) app->actionCompilePreview();
    }, this, FL_MENU_DIVIDER);
    menuBar_->add("&Insert/&Page Break", FL_CTRL + FL_Enter, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->editor_->insertPageBreak(); }, this);
    menuBar_->add("&Tools/&Compile PDF Preview", FL_F + 5, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionCompilePreview(); }, this);

    toolbar_ = new Fl_Group(0, kMenuBarH, W, kToolbarH);
    toolbar_->box(FL_FLAT_BOX);
    toolbar_->color(fl_rgb_color(236, 238, 242));
    {
        int tx = 6;
        const int ty = kMenuBarH + 4, bh = kToolbarH - 8;
        auto* openBtn = new Fl_Button(tx, ty, 52, bh, "Open");
        openBtn->labelsize(12);
        openBtn->callback([](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionOpen(false); }, this);
        tx += 56;

        auto* saveBtn = new Fl_Button(tx, ty, 52, bh, "Save");
        saveBtn->labelsize(12);
        saveBtn->callback([](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionSave(false); }, this);
        tx += 56;

        auto* exportBtn = new Fl_Menu_Button(tx, ty, 92, bh, "Export As");
        exportBtn->labelsize(12);
        exportBtn->add("Word Document (.docx)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Docx, "Export Word Document", "*.docx", ".docx"); }, this);
        exportBtn->add("OpenDocument (.odt)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Odt, "Export OpenDocument", "*.odt", ".odt"); }, this);
        exportBtn->add("Rich Text Format (.rtf)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Rtf, "Export Rich Text", "*.rtf", ".rtf"); }, this);
        exportBtn->add("HTML Document (.html)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Html, "Export HTML", "*.html", ".html"); }, this);
        exportBtn->add("EPUB E-Book (.epub)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Epub, "Export EPUB", "*.epub", ".epub"); }, this);
        exportBtn->add("LaTeX Source (.tex)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Latex, "Export LaTeX", "*.tex", ".tex"); }, this);
        exportBtn->add("Plain Text (.txt)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::PlainText, "Export Plain Text", "*.txt", ".txt"); }, this, FL_MENU_DIVIDER);
        exportBtn->add("PDF Document (.pdf)...", 0, [](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionExport(ExportFormat::Pdf, "Export PDF", "*.pdf", ".pdf"); }, this);
        tx += 100;

        auto* imgBtn = new Fl_Button(tx, ty, 58, bh, "Image");
        imgBtn->labelsize(12);
        imgBtn->callback([](Fl_Widget*, void* d) {
            auto* app = static_cast<FolioApp*>(d);
            app->editor_->insertImage(app->currentFile_.empty() ? std::filesystem::path{} : app->currentFile_.parent_path());
        }, this);
        tx += 64;

        auto* compileBtn = new Fl_Button(W - 108, ty, 100, bh, "Compile PDF");
        compileBtn->labelsize(12);
        compileBtn->color(fl_rgb_color(44, 102, 168));
        compileBtn->labelcolor(FL_WHITE);
        compileBtn->callback([](Fl_Widget*, void* d) { static_cast<FolioApp*>(d)->actionCompilePreview(); }, this);
    }
    toolbar_->resizable(nullptr);
    toolbar_->end();

    const int workY = kMenuBarH + kToolbarH;
    const int workH = H - workY - kStatusBarH;
    const int editorW = W - kDefaultOutlineW - kDefaultPreviewW;

    workspaceTile_ = new Fl_Tile(0, workY, W, workH);
    outline_ = new OutlineSidebar(0, workY, kDefaultOutlineW, workH);
    editor_  = new EditorWidget(kDefaultOutlineW, workY, editorW, workH);
    preview_ = new PdfPreviewPane(kDefaultOutlineW + editorW, workY, kDefaultPreviewW, workH);
    workspaceTile_->end();

    outline_->setOnNavigate([this](int offset) { editor_->jumpToOffset(offset); });
    editor_->setOnContentChanged([this]() {
        if (!isDirty_) { isDirty_ = true; updateWindowTitle(); }
        scheduleAnalysisRefresh();
    });

    statusBar_ = new Fl_Group(0, H - kStatusBarH, W, kStatusBarH);
    statsBox_ = new Fl_Box(8, H - kStatusBarH, 250, kStatusBarH, "Words: 0 | Chars: 0");
    templateBox_ = new Fl_Box(262, H - kStatusBarH, 560, kStatusBarH, "Ref: None");
    compileStatusBox_ = new Fl_Box(W - 360, H - kStatusBarH, 352, kStatusBarH, "Ready");
    statusBar_->resizable(templateBox_);
    statusBar_->end();

    window_->resizable(workspaceTile_);
    window_->end();
}

void FolioApp::updateWindowTitle() {
    windowTitleBuf_ = "Folio — " + (currentFile_.empty() ? "Untitled.md" : currentFile_.filename().string());
    if (isDirty_) windowTitleBuf_ += " *";
    window_->label(windowTitleBuf_.c_str());
}

void FolioApp::updateStatusBar() {
    const TextStats st = editor_->computeStats();
    statsText_ = "Words: " + std::to_string(st.words) + " | Chars: " + std::to_string(st.chars);
    statsBox_->label(statsText_.c_str());
    statusBar_->redraw();
}

void FolioApp::setCompileStatus(const std::string& msg) {
    compileStatusText_ = msg;
    compileStatusBox_->label(compileStatusText_.c_str());
    compileStatusBox_->redraw();
}

void FolioApp::scheduleAnalysisRefresh() {
    Fl::remove_timeout(&FolioApp::onDebounceTimer, this);
    Fl::add_timeout(kDebounceSec, &FolioApp::onDebounceTimer, this);
}

void FolioApp::onDebounceTimer(void* d) { static_cast<FolioApp*>(d)->refreshOutlineAndStats(); }
void FolioApp::refreshOutlineAndStats() { outline_->updateFromMarkdown(editor_->getText()); updateStatusBar(); }

void FolioApp::actionNew() { currentFile_.clear(); editor_->clearText(); preview_->clear(); isDirty_ = false; updateWindowTitle(); }

void FolioApp::actionOpen(bool forceOcr) {
    const char* chosen = fl_file_chooser("Open / Import", "*", nullptr);
    if (chosen) openPath(std::filesystem::path(chosen), forceOcr);
}

void FolioApp::openPath(const std::filesystem::path& path, bool forceOcr) {
    setCompileStatus("Importing " + path.filename().string() + "...");
    pipeline_->importDocumentAsync(path, forceOcr, [this](ImportResult res) {
        Fl::awake(&FolioApp::onImportCompleteAwake, new ImportAwakePayload{this, std::move(res)});
    });
}

void FolioApp::onImportCompleteAwake(void* data) {
    std::unique_ptr<ImportAwakePayload> p(static_cast<ImportAwakePayload*>(data));
    if (!p->result.success) { fl_alert("Import failed:\\n%s", p->result.errorDetail.c_str()); return; }
    p->app->currentFile_ = p->result.sourcePath;
    p->app->editor_->setText(p->result.markdown);
    p->app->setCompileStatus(p->result.statusMessage);
}

void FolioApp::actionSave(bool saveAs) {
    std::filesystem::path target = currentFile_;
    if (saveAs || target.empty()) {
        const char* chosen = fl_file_chooser("Save", "*.md", "document.md");
        if (!chosen) return;
        target = chosen;
    }
    std::string err;
    if (!pipeline_->saveNative(target, editor_->getText(), err)) { fl_alert("%s", err.c_str()); return; }
    currentFile_ = target;
    isDirty_ = false;
    updateWindowTitle();
    actionCompilePreview();
}

void FolioApp::actionExport(ExportFormat fmt, const char* title, const char* pattern, const char* ext) {
    const char* chosen = fl_file_chooser(title, pattern, (std::string("document") + ext).c_str());
    if (!chosen) return;
    const auto srcDir = currentFile_.empty() ? std::filesystem::path{} : currentFile_.parent_path();
    pipeline_->exportDocumentAsync(editor_->getText(), chosen, fmt, srcDir, [this](ExportResult res) {
        Fl::awake(&FolioApp::onExportCompleteAwake, new ExportAwakePayload{this, std::move(res), false});
    });
}

void FolioApp::actionCompilePreview() {
    setCompileStatus("Compiling PDF preview...");
    const auto srcDir = currentFile_.empty() ? std::filesystem::path{} : currentFile_.parent_path();
    pipeline_->compilePreviewPdfAsync(editor_->getText(), srcDir, [this](ExportResult res) {
        Fl::awake(&FolioApp::onExportCompleteAwake, new ExportAwakePayload{this, std::move(res), true});
    });
}

void FolioApp::onExportCompleteAwake(void* data) {
    std::unique_ptr<ExportAwakePayload> p(static_cast<ExportAwakePayload*>(data));
    if (!p->result.success) { p->app->setCompileStatus("Compile failed"); return; }
    if (p->isPreview) p->app->preview_->loadPdf(p->result.outputPath);
    p->app->setCompileStatus(p->result.statusMessage);
}

}  // namespace folio

int main(int argc, char** argv) {
    Fl::lock();
    Fl::visual(FL_RGB);
    folio::FolioApp app;
    app.show(1, argv);
    if (argc > 1) app.openPath(std::filesystem::path(argv[1]), false);
    return Fl::run();
}
`,
  },
];

export const CPP_SOURCE_FILES: ProjectSourceFile[] =
  RAW_SOURCE_FILES.map(applyGplHeader);

