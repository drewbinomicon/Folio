// Folio (Win32 Edition) — Windows 95 through Windows 11
// Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
// SPDX-License-Identifier: GPL-3.0-or-later

#include "pipeline_win32.h"
#include "resource.h"

#include <commdlg.h>
#include <shellapi.h>
#include <string.h>
#include <ctype.h>

static void safe_copy(char* dst, size_t cap, const char* src) {
    size_t i;
    if (cap == 0) return;
    if (!src) { dst[0] = '\0'; return; }
    for (i = 0; i + 1 < cap && src[i] != '\0'; ++i) {
        dst[i] = src[i];
    }
    dst[i] = '\0';
}

static void safe_append(char* dst, size_t cap, const char* src) {
    size_t len = strlen(dst);
    if (len + 1 >= cap) return;
    safe_copy(dst + len, cap - len, src);
}

static void get_lower_ext(const char* path, char* out, size_t cap) {
    const char* dot = strrchr(path, '.');
    size_t i = 0;
    if (!dot) {
        if (cap > 0) out[0] = '\0';
        return;
    }
    while (dot[i] != '\0' && i + 1 < cap) {
        out[i] = (char)tolower((unsigned char)dot[i]);
        ++i;
    }
    out[i] = '\0';
}

void folio_init_default_page_setup(FolioPageSetup* ps) {
    ZeroMemory(ps, sizeof(*ps));
    ps->marginLeft   = 1000; /* 1.00 inch */
    ps->marginTop    = 1000;
    ps->marginRight  = 1000;
    ps->marginBottom = 1000;
    safe_copy(ps->headerLeft, sizeof(ps->headerLeft), "{title}");
    safe_copy(ps->footerRight, sizeof(ps->footerRight), "Page {page} of {pages}");
    ps->suppressFirstHeader = TRUE;
}

BOOL folio_is_native_text_ext(const char* path) {
    char ext[16];
    get_lower_ext(path, ext, sizeof(ext));
    return (strcmp(ext, ".md") == 0 ||
            strcmp(ext, ".markdown") == 0 ||
            strcmp(ext, ".txt") == 0 ||
            strcmp(ext, ".tex") == 0 ||
            strcmp(ext, ".bib") == 0 ||
            strcmp(ext, ".ris") == 0);
}

/* Convert LF to CRLF for Win32 RichEdit/Edit display */
static char* normalize_crlf(const char* src, DWORD len, DWORD* outLen) {
    DWORD extra = 0;
    DWORD i;
    char* dst;
    DWORD w = 0;

    for (i = 0; i < len; ++i) {
        if (src[i] == '\n' && (i == 0 || src[i - 1] != '\r')) {
            ++extra;
        }
    }
    dst = (char*)HeapAlloc(GetProcessHeap(), 0, (SIZE_T)(len + extra + 1));
    if (!dst) return NULL;

    for (i = 0; i < len; ++i) {
        if (src[i] == '\n' && (i == 0 || src[i - 1] != '\r')) {
            dst[w++] = '\r';
        }
        dst[w++] = src[i];
    }
    dst[w] = '\0';
    if (outLen) *outLen = w;
    return dst;
}

BOOL folio_read_text_file(const char* path, char** outBuf, DWORD* outLen,
                          char* errBuf, size_t errCap) {
    HANDLE hFile;
    DWORD fileSize;
    char* raw;
    DWORD bytesRead = 0;
    char* normalized;

    hFile = CreateFileA(path, GENERIC_READ, FILE_SHARE_READ, NULL,
                        OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (hFile == INVALID_HANDLE_VALUE) {
        safe_copy(errBuf, errCap, "Unable to open file for reading.");
        return FALSE;
    }

    fileSize = GetFileSize(hFile, NULL);
    if (fileSize == INVALID_FILE_SIZE) {
        CloseHandle(hFile);
        safe_copy(errBuf, errCap, "Unable to determine file size.");
        return FALSE;
    }

    raw = (char*)HeapAlloc(GetProcessHeap(), 0, (SIZE_T)fileSize + 1);
    if (!raw) {
        CloseHandle(hFile);
        safe_copy(errBuf, errCap, "Out of memory reading file.");
        return FALSE;
    }

    if (fileSize > 0 && !ReadFile(hFile, raw, fileSize, &bytesRead, NULL)) {
        HeapFree(GetProcessHeap(), 0, raw);
        CloseHandle(hFile);
        safe_copy(errBuf, errCap, "Read error.");
        return FALSE;
    }
    raw[bytesRead] = '\0';
    CloseHandle(hFile);

    normalized = normalize_crlf(raw, bytesRead, outLen);
    HeapFree(GetProcessHeap(), 0, raw);
    if (!normalized) {
        safe_copy(errBuf, errCap, "Out of memory normalizing line endings.");
        return FALSE;
    }

    *outBuf = normalized;
    return TRUE;
}

BOOL folio_write_text_file_safe(const char* path, const char* data, DWORD len,
                                char* errBuf, size_t errCap) {
    /* Write to a sibling temp file first, then swap using Win95-safe DeleteFileA + MoveFileA */
    char tmpPath[MAX_PATH];
    HANDLE hFile;
    DWORD written = 0;

    safe_copy(tmpPath, sizeof(tmpPath), path);
    safe_append(tmpPath, sizeof(tmpPath), ".ftmp");

    hFile = CreateFileA(tmpPath, GENERIC_WRITE, 0, NULL,
                        CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (hFile == INVALID_HANDLE_VALUE) {
        /* Fallback: write directly to target if sibling creation fails */
        hFile = CreateFileA(path, GENERIC_WRITE, 0, NULL,
                            CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
        if (hFile == INVALID_HANDLE_VALUE) {
            safe_copy(errBuf, errCap, "Unable to open file for writing.");
            return FALSE;
        }
        if (len > 0 && (!WriteFile(hFile, data, len, &written, NULL) || written != len)) {
            CloseHandle(hFile);
            safe_copy(errBuf, errCap, "Failed writing document data.");
            return FALSE;
        }
        CloseHandle(hFile);
        return TRUE;
    }

    if (len > 0 && (!WriteFile(hFile, data, len, &written, NULL) || written != len)) {
        CloseHandle(hFile);
        DeleteFileA(tmpPath);
        safe_copy(errBuf, errCap, "Failed writing temporary save file.");
        return FALSE;
    }
    CloseHandle(hFile);

    DeleteFileA(path);
    if (!MoveFileA(tmpPath, path)) {
        DeleteFileA(tmpPath);
        safe_copy(errBuf, errCap, "Failed committing saved file.");
        return FALSE;
    }
    return TRUE;
}

/* ============================================================================
 * Asynchronous Win32 Subprocess Runner (CreateProcessA + CreatePipe)
 * ============================================================================ */

static BOOL run_cli_capture(char* cmdLine, char** outStdout, DWORD* outExitCode) {
    SECURITY_ATTRIBUTES sa;
    HANDLE hReadOut = NULL, hWriteOut = NULL;
    STARTUPINFOA si;
    PROCESS_INFORMATION pi;
    char* buf = NULL;
    DWORD cap = 8192;
    DWORD used = 0;
    DWORD chunkRead = 0;
    DWORD exitCode = 1;

    sa.nLength = sizeof(sa);
    sa.lpSecurityDescriptor = NULL;
    sa.bInheritHandle = TRUE;

    if (!CreatePipe(&hReadOut, &hWriteOut, &sa, 0)) {
        return FALSE;
    }

    ZeroMemory(&si, sizeof(si));
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESTDHANDLES | STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_HIDE;
    si.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
    si.hStdOutput = hWriteOut;
    si.hStdError = hWriteOut;

    ZeroMemory(&pi, sizeof(pi));
    if (!CreateProcessA(NULL, cmdLine, NULL, NULL, TRUE, 0, NULL, NULL, &si, &pi)) {
        CloseHandle(hReadOut);
        CloseHandle(hWriteOut);
        return FALSE;
    }

    /* Parent closes write end so ReadFile returns EOF when child exits */
    CloseHandle(hWriteOut);

    if (outStdout) {
        buf = (char*)HeapAlloc(GetProcessHeap(), 0, cap);
    }

    for (;;) {
        char tmp[2048];
        if (!ReadFile(hReadOut, tmp, sizeof(tmp), &chunkRead, NULL) || chunkRead == 0) {
            break;
        }
        if (outStdout && buf) {
            if (used + chunkRead + 1 > cap) {
                DWORD newCap = cap * 2 + chunkRead;
                char* grown = (char*)HeapReAlloc(GetProcessHeap(), 0, buf, newCap);
                if (!grown) break;
                buf = grown;
                cap = newCap;
            }
            CopyMemory(buf + used, tmp, chunkRead);
            used += chunkRead;
        }
    }

    WaitForSingleObject(pi.hProcess, 45000);
    GetExitCodeProcess(pi.hProcess, &exitCode);

    CloseHandle(hReadOut);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);

    if (outStdout && buf) {
        buf[used] = '\0';
        *outStdout = buf;
    }
    if (outExitCode) *outExitCode = exitCode;
    return TRUE;
}

typedef struct AsyncJobParams {
    HWND notifyHwnd;
    FolioAsyncKind kind;
    char sourcePath[MAX_PATH];
    char outputPath[MAX_PATH];
    char formatExt[16];
    char* markdownCopy;
    FolioPageSetup pageSetup;
    BOOL openAfter;
} AsyncJobParams;

/* ============================================================================
 * Built-in Zero-Dependency Win95 Native Exporters (.rtf, .html, .txt)
 * Used automatically when pandoc.exe is not installed on the system.
 * ============================================================================ */

typedef struct DynBuf {
    char* data;
    DWORD len;
    DWORD cap;
} DynBuf;

static BOOL dyn_append(DynBuf* b, const char* s, DWORD n) {
    if (b->len + n + 1 > b->cap) {
        DWORD nextCap = (b->cap == 0) ? 4096 : b->cap * 2;
        char* grown;
        while (nextCap < b->len + n + 1) nextCap *= 2;
        if (!b->data) grown = (char*)HeapAlloc(GetProcessHeap(), 0, nextCap);
        else grown = (char*)HeapReAlloc(GetProcessHeap(), 0, b->data, nextCap);
        if (!grown) return FALSE;
        b->data = grown;
        b->cap = nextCap;
    }
    if (n > 0) CopyMemory(b->data + b->len, s, n);
    b->len += n;
    b->data[b->len] = '\0';
    return TRUE;
}

static BOOL dyn_puts(DynBuf* b, const char* s) {
    return dyn_append(b, s, (DWORD)strlen(s));
}

static BOOL export_native_rtf(const char* md, const char* outPath,
                              const FolioPageSetup* ps, char* err, size_t errCap) {
    DynBuf b;
    char hdr[256];
    const char* p = md ? md : "";
    int ml = (int)((ps->marginLeft   * 1440L) / 1000L);
    int mr = (int)((ps->marginRight  * 1440L) / 1000L);
    int mt = (int)((ps->marginTop    * 1440L) / 1000L);
    int mb = (int)((ps->marginBottom * 1440L) / 1000L);
    BOOL ok;

    ZeroMemory(&b, sizeof(b));
    wsprintfA(hdr,
              "{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\froman Times New Roman;}}"
              "\\margl%d\\margr%d\\margt%d\\margb%d\\fs22\r\n",
              ml, mr, mt, mb);
    dyn_puts(&b, hdr);

    while (*p) {
        const char* ls = p;
        size_t ll = 0;
        int hLevel = 0;
        size_t i;
        while (*p && *p != '\r' && *p != '\n') { ++p; ++ll; }
        if (*p == '\r') ++p;
        if (*p == '\n') ++p;

        if (ll == 8 && strncmp(ls, "\\newpage", 8) == 0) {
            dyn_puts(&b, "\\page\r\n");
            continue;
        }
        while (hLevel < 3 && (size_t)hLevel < ll && ls[hLevel] == '#') ++hLevel;
        if (hLevel > 0 && (size_t)hLevel < ll && ls[hLevel] == ' ') {
            ls += hLevel + 1;
            ll -= (size_t)(hLevel + 1);
            dyn_puts(&b, hLevel == 1 ? "\\pard\\sb200\\sa100\\b\\fs32 "
                                     : (hLevel == 2 ? "\\pard\\sb160\\sa80\\b\\fs26 "
                                                    : "\\pard\\sb120\\sa60\\b\\fs24 "));
        } else {
            dyn_puts(&b, "\\pard\\sa120\\b0\\fs22 ");
        }

        for (i = 0; i < ll; ++i) {
            char c = ls[i];
            if (c == '\\' || c == '{' || c == '}') {
                char esc[2];
                esc[0] = '\\';
                esc[1] = c;
                dyn_append(&b, esc, 2);
            } else {
                dyn_append(&b, &c, 1);
            }
        }
        dyn_puts(&b, "\\par\r\n");
    }
    dyn_puts(&b, "}\r\n");

    ok = b.data && folio_write_text_file_safe(outPath, b.data, b.len, err, errCap);
    if (b.data) HeapFree(GetProcessHeap(), 0, b.data);
    return ok;
}

static BOOL export_native_html(const char* md, const char* outPath,
                               const FolioPageSetup* ps, char* err, size_t errCap) {
    DynBuf b;
    char head[384];
    const char* p = md ? md : "";
    int mt = (int)(ps->marginTop / 10);
    int ml = (int)(ps->marginLeft / 10);
    BOOL ok;

    ZeroMemory(&b, sizeof(b));
    wsprintfA(head,
              "<!doctype html>\r\n<html><head><meta charset=\"utf-8\">"
              "<title>Folio Document</title>"
              "<style>body{font-family:Georgia,serif;max-width:44em;margin:%d.%02din auto;padding:0 %d.%02din;line-height:1.55;}"
              "hr.pb{page-break-after:always;border:0;border-top:1px dashed #ccc;margin:2em 0;}</style>"
              "</head><body>\r\n",
              mt / 100, mt % 100, ml / 100, ml % 100);
    dyn_puts(&b, head);

    while (*p) {
        const char* ls = p;
        size_t ll = 0;
        int hLevel = 0;
        size_t i;
        while (*p && *p != '\r' && *p != '\n') { ++p; ++ll; }
        if (*p == '\r') ++p;
        if (*p == '\n') ++p;

        if (ll == 0) continue;
        if (ll == 8 && strncmp(ls, "\\newpage", 8) == 0) {
            dyn_puts(&b, "<hr class=\"pb\">\r\n");
            continue;
        }
        while (hLevel < 3 && (size_t)hLevel < ll && ls[hLevel] == '#') ++hLevel;
        if (hLevel > 0 && (size_t)hLevel < ll && ls[hLevel] == ' ') {
            ls += hLevel + 1;
            ll -= (size_t)(hLevel + 1);
            dyn_puts(&b, hLevel == 1 ? "<h1>" : (hLevel == 2 ? "<h2>" : "<h3>"));
        } else {
            hLevel = 0;
            dyn_puts(&b, "<p>");
        }
        for (i = 0; i < ll; ++i) {
            char c = ls[i];
            if (c == '&') dyn_puts(&b, "&amp;");
            else if (c == '<') dyn_puts(&b, "&lt;");
            else if (c == '>') dyn_puts(&b, "&gt;");
            else dyn_append(&b, &c, 1);
        }
        dyn_puts(&b, hLevel == 1 ? "</h1>\r\n" : (hLevel == 2 ? "</h2>\r\n" : (hLevel == 3 ? "</h3>\r\n" : "</p>\r\n")));
    }
    dyn_puts(&b, "</body></html>\r\n");

    ok = b.data && folio_write_text_file_safe(outPath, b.data, b.len, err, errCap);
    if (b.data) HeapFree(GetProcessHeap(), 0, b.data);
    return ok;
}

static void resolve_bundled_tool(const char* exeName, char* outBuf, size_t cap) {
    char exeDir[MAX_PATH];
    char candidate[MAX_PATH];
    char* slash;
    DWORD attrs;

    if (GetModuleFileNameA(NULL, exeDir, sizeof(exeDir)) > 0) {
        slash = strrchr(exeDir, '\\');
        if (slash) {
            *(slash + 1) = '\0';
            safe_copy(candidate, sizeof(candidate), exeDir);
            safe_append(candidate, sizeof(candidate), "tools\\");
            safe_append(candidate, sizeof(candidate), exeName);
            attrs = GetFileAttributesA(candidate);
            if (attrs != 0xFFFFFFFF && !(attrs & FILE_ATTRIBUTE_DIRECTORY)) {
                safe_copy(outBuf, cap, candidate);
                return;
            }
        }
    }
    safe_copy(outBuf, cap, exeName);
}

static BOOL resolve_bundled_lua_filter(char* outBuf, size_t cap) {
    char exeDir[MAX_PATH];
    char candidate[MAX_PATH];
    char* slash;
    DWORD attrs;

    if (GetModuleFileNameA(NULL, exeDir, sizeof(exeDir)) > 0) {
        slash = strrchr(exeDir, '\\');
        if (slash) {
            *(slash + 1) = '\0';
            safe_copy(candidate, sizeof(candidate), exeDir);
            safe_append(candidate, sizeof(candidate), "filters\\pagebreak.lua");
            attrs = GetFileAttributesA(candidate);
            if (attrs != 0xFFFFFFFF && !(attrs & FILE_ATTRIBUTE_DIRECTORY)) {
                safe_copy(outBuf, cap, candidate);
                return TRUE;
            }
        }
    }
    if (cap > 0) outBuf[0] = '\0';
    return FALSE;
}

static DWORD WINAPI async_worker_thread(LPVOID lpParam) {
    AsyncJobParams* job = (AsyncJobParams*)lpParam;
    FolioPipeResult* res = (FolioPipeResult*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(FolioPipeResult));
    char pandocBin[MAX_PATH];
    char typstBin[MAX_PATH];
    char antiwordBin[MAX_PATH];
    char luaFilter[MAX_PATH];
    BOOL hasLuaFilter;

    if (!res) {
        if (job->markdownCopy) HeapFree(GetProcessHeap(), 0, job->markdownCopy);
        HeapFree(GetProcessHeap(), 0, job);
        return 1;
    }

    resolve_bundled_tool("pandoc.exe", pandocBin, sizeof(pandocBin));
    resolve_bundled_tool("typst.exe", typstBin, sizeof(typstBin));
    resolve_bundled_tool("antiword.exe", antiwordBin, sizeof(antiwordBin));
    hasLuaFilter = resolve_bundled_lua_filter(luaFilter, sizeof(luaFilter));

    res->kind = job->kind;
    safe_copy(res->sourcePath, sizeof(res->sourcePath), job->sourcePath);
    safe_copy(res->outputPath, sizeof(res->outputPath), job->outputPath);

    if (job->kind == FOLIO_JOB_IMPORT) {
        char ext[16];
        char cmd[2048];
        char* captured = NULL;
        DWORD exitCode = 1;
        get_lower_ext(job->sourcePath, ext, sizeof(ext));

        cmd[0] = '\0';
        if (strcmp(ext, ".doc") == 0) {
            safe_append(cmd, sizeof(cmd), "\"");
            safe_append(cmd, sizeof(cmd), antiwordBin);
            safe_append(cmd, sizeof(cmd), "\" \"");
            safe_append(cmd, sizeof(cmd), job->sourcePath);
            safe_append(cmd, sizeof(cmd), "\"");
        } else {
            safe_append(cmd, sizeof(cmd), "\"");
            safe_append(cmd, sizeof(cmd), pandocBin);
            safe_append(cmd, sizeof(cmd), "\" -t markdown --wrap=none \"");
            safe_append(cmd, sizeof(cmd), job->sourcePath);
            safe_append(cmd, sizeof(cmd), "\"");
        }

        if (run_cli_capture(cmd, &captured, &exitCode) && exitCode == 0 && captured) {
            DWORD normLen = 0;
            res->textBuffer = normalize_crlf(captured, (DWORD)strlen(captured), &normLen);
            HeapFree(GetProcessHeap(), 0, captured);
            res->success = (res->textBuffer != NULL);
            safe_copy(res->statusMsg, sizeof(res->statusMsg),
                      res->success ? "Imported document via CLI filter" : "Out of memory");
        } else {
            if (captured) HeapFree(GetProcessHeap(), 0, captured);
            res->success = FALSE;
            safe_copy(res->statusMsg, sizeof(res->statusMsg),
                      "Import requires bundled tools\\pandoc.exe (or antiword.exe for .doc).");
        }
    } else {
        /* Export or PDF Preview via bundled or PATH pandoc.exe (with native Win95 fallbacks) */
        char tempDir[MAX_PATH];
        char tempMd[MAX_PATH];
        char err[128];

        GetTempPathA(sizeof(tempDir), tempDir);
        GetTempFileNameA(tempDir, "flm", 0, tempMd);

        if (!folio_write_text_file_safe(tempMd, job->markdownCopy ? job->markdownCopy : "",
                                        job->markdownCopy ? (DWORD)strlen(job->markdownCopy) : 0,
                                        err, sizeof(err))) {
            res->success = FALSE;
            safe_copy(res->statusMsg, sizeof(res->statusMsg), err);
        } else {
            char cmd[2048];
            char marginArgs[256];
            DWORD exitCode = 1;
            int mt = (int)(job->pageSetup.marginTop / 10);
            int mb = (int)(job->pageSetup.marginBottom / 10);
            int ml = (int)(job->pageSetup.marginLeft / 10);
            int mr = (int)(job->pageSetup.marginRight / 10);

            if (strcmp(job->formatExt, "pdf") == 0) {
                /* Try bundled or PATH typst first, then pdflatex */
                wsprintfA(marginArgs,
                          "-V margin-top=%d.%02din -V margin-bottom=%d.%02din "
                          "-V margin-left=%d.%02din -V margin-right=%d.%02din ",
                          mt / 100, mt % 100, mb / 100, mb % 100,
                          ml / 100, ml % 100, mr / 100, mr % 100);
                cmd[0] = '\0';
                safe_append(cmd, sizeof(cmd), "\"");
                safe_append(cmd, sizeof(cmd), pandocBin);
                safe_append(cmd, sizeof(cmd), "\" -f markdown \"--pdf-engine=");
                safe_append(cmd, sizeof(cmd), typstBin);
                safe_append(cmd, sizeof(cmd), "\" ");
                if (hasLuaFilter) {
                    safe_append(cmd, sizeof(cmd), "\"--lua-filter=");
                    safe_append(cmd, sizeof(cmd), luaFilter);
                    safe_append(cmd, sizeof(cmd), "\" ");
                }
                safe_append(cmd, sizeof(cmd), marginArgs);
                safe_append(cmd, sizeof(cmd), "-o \"");
                safe_append(cmd, sizeof(cmd), job->outputPath);
                safe_append(cmd, sizeof(cmd), "\" \"");
                safe_append(cmd, sizeof(cmd), tempMd);
                safe_append(cmd, sizeof(cmd), "\"");

                if (!run_cli_capture(cmd, NULL, &exitCode) || exitCode != 0) {
                    wsprintfA(marginArgs,
                              "-V geometry:top=%d.%02din,bottom=%d.%02din,left=%d.%02din,right=%d.%02din ",
                              mt / 100, mt % 100, mb / 100, mb % 100,
                              ml / 100, ml % 100, mr / 100, mr % 100);
                    cmd[0] = '\0';
                    safe_append(cmd, sizeof(cmd), "\"");
                    safe_append(cmd, sizeof(cmd), pandocBin);
                    safe_append(cmd, sizeof(cmd), "\" -f markdown --pdf-engine=pdflatex ");
                    if (hasLuaFilter) {
                        safe_append(cmd, sizeof(cmd), "\"--lua-filter=");
                        safe_append(cmd, sizeof(cmd), luaFilter);
                        safe_append(cmd, sizeof(cmd), "\" ");
                    }
                    safe_append(cmd, sizeof(cmd), marginArgs);
                    safe_append(cmd, sizeof(cmd), "-o \"");
                    safe_append(cmd, sizeof(cmd), job->outputPath);
                    safe_append(cmd, sizeof(cmd), "\" \"");
                    safe_append(cmd, sizeof(cmd), tempMd);
                    safe_append(cmd, sizeof(cmd), "\"");
                    run_cli_capture(cmd, NULL, &exitCode);
                }
            } else {
                const char* writer = job->formatExt;
                const char* standaloneFlag = "";
                if (strcmp(job->formatExt, "html") == 0) { writer = "html5"; standaloneFlag = "-s "; }
                else if (strcmp(job->formatExt, "rtf") == 0) { writer = "rtf"; standaloneFlag = "-s "; }
                else if (strcmp(job->formatExt, "tex") == 0) { writer = "latex"; standaloneFlag = "-s "; }
                else if (strcmp(job->formatExt, "txt") == 0) { writer = "plain"; }

                cmd[0] = '\0';
                safe_append(cmd, sizeof(cmd), "\"");
                safe_append(cmd, sizeof(cmd), pandocBin);
                safe_append(cmd, sizeof(cmd), "\" -f markdown -t ");
                safe_append(cmd, sizeof(cmd), writer);
                safe_append(cmd, sizeof(cmd), " ");
                safe_append(cmd, sizeof(cmd), standaloneFlag);
                if (hasLuaFilter) {
                    safe_append(cmd, sizeof(cmd), "\"--lua-filter=");
                    safe_append(cmd, sizeof(cmd), luaFilter);
                    safe_append(cmd, sizeof(cmd), "\" ");
                }
                safe_append(cmd, sizeof(cmd), "-o \"");
                safe_append(cmd, sizeof(cmd), job->outputPath);
                safe_append(cmd, sizeof(cmd), "\" \"");
                safe_append(cmd, sizeof(cmd), tempMd);
                safe_append(cmd, sizeof(cmd), "\"");
                run_cli_capture(cmd, NULL, &exitCode);
            }

            DeleteFileA(tempMd);
            if (exitCode == 0) {
                res->success = TRUE;
                safe_copy(res->statusMsg, sizeof(res->statusMsg),
                          job->openAfter ? "PDF compiled — opening viewer" : "Export completed via Pandoc");
                if (job->openAfter) {
                    ShellExecuteA(NULL, "open", job->outputPath, NULL, NULL, SW_SHOWNORMAL);
                }
            } else if (strcmp(job->formatExt, "rtf") == 0 &&
                       export_native_rtf(job->markdownCopy, job->outputPath, &job->pageSetup, err, sizeof(err))) {
                res->success = TRUE;
                safe_copy(res->statusMsg, sizeof(res->statusMsg), "Exported .rtf (native Win32 writer)");
            } else if (strcmp(job->formatExt, "html") == 0 &&
                       export_native_html(job->markdownCopy, job->outputPath, &job->pageSetup, err, sizeof(err))) {
                res->success = TRUE;
                safe_copy(res->statusMsg, sizeof(res->statusMsg), "Exported .html (native Win32 writer)");
            } else if (strcmp(job->formatExt, "txt") == 0 &&
                       folio_write_text_file_safe(job->outputPath,
                                                  job->markdownCopy ? job->markdownCopy : "",
                                                  job->markdownCopy ? (DWORD)strlen(job->markdownCopy) : 0,
                                                  err, sizeof(err))) {
                res->success = TRUE;
                safe_copy(res->statusMsg, sizeof(res->statusMsg), "Exported .txt (native Win32 writer)");
            } else {
                res->success = FALSE;
                safe_copy(res->statusMsg, sizeof(res->statusMsg),
                          "Format requires pandoc.exe in PATH (RTF, HTML, TXT, and GDI Print work without Pandoc).");
            }
        }
    }

    if (job->markdownCopy) HeapFree(GetProcessHeap(), 0, job->markdownCopy);
    PostMessageA(job->notifyHwnd, WM_FOLIO_PIPE_DONE, 0, (LPARAM)res);
    HeapFree(GetProcessHeap(), 0, job);
    return 0;
}

BOOL folio_import_async(HWND notifyHwnd, const char* sourcePath) {
    AsyncJobParams* job = (AsyncJobParams*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(AsyncJobParams));
    HANDLE hThread;
    DWORD tid = 0;
    if (!job) return FALSE;
    job->notifyHwnd = notifyHwnd;
    job->kind = FOLIO_JOB_IMPORT;
    safe_copy(job->sourcePath, sizeof(job->sourcePath), sourcePath);
    hThread = CreateThread(NULL, 0, async_worker_thread, job, 0, &tid);
    if (!hThread) {
        HeapFree(GetProcessHeap(), 0, job);
        return FALSE;
    }
    CloseHandle(hThread);
    return TRUE;
}

BOOL folio_export_async(HWND notifyHwnd, const char* markdownText, const char* outputPath,
                        const char* formatExt, const FolioPageSetup* ps, BOOL openAfter) {
    AsyncJobParams* job = (AsyncJobParams*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(AsyncJobParams));
    size_t len;
    HANDLE hThread;
    DWORD tid = 0;
    if (!job) return FALSE;

    job->notifyHwnd = notifyHwnd;
    job->kind = openAfter ? FOLIO_JOB_PREVIEW_PDF : FOLIO_JOB_EXPORT;
    safe_copy(job->outputPath, sizeof(job->outputPath), outputPath);
    safe_copy(job->formatExt, sizeof(job->formatExt), formatExt);
    if (ps) job->pageSetup = *ps;
    else folio_init_default_page_setup(&job->pageSetup);
    job->openAfter = openAfter;

    len = markdownText ? strlen(markdownText) : 0;
    job->markdownCopy = (char*)HeapAlloc(GetProcessHeap(), 0, len + 1);
    if (!job->markdownCopy) {
        HeapFree(GetProcessHeap(), 0, job);
        return FALSE;
    }
    if (len > 0) CopyMemory(job->markdownCopy, markdownText, len);
    job->markdownCopy[len] = '\0';

    hThread = CreateThread(NULL, 0, async_worker_thread, job, 0, &tid);
    if (!hThread) {
        HeapFree(GetProcessHeap(), 0, job->markdownCopy);
        HeapFree(GetProcessHeap(), 0, job);
        return FALSE;
    }
    CloseHandle(hThread);
    return TRUE;
}

void folio_free_pipe_result(FolioPipeResult* res) {
    if (!res) return;
    if (res->textBuffer) HeapFree(GetProcessHeap(), 0, res->textBuffer);
    HeapFree(GetProcessHeap(), 0, res);
}

/* ============================================================================
 * Native Windows 95–11 GDI Printing with Margins, Running Headers & Footers
 * ============================================================================ */

static void expand_hf_token(const char* tmpl, const char* title, int pageNum,
                            char* out, size_t cap) {
    size_t w = 0;
    const char* p = tmpl;
    char numBuf[32];
    if (!tmpl || cap == 0) {
        if (cap > 0) out[0] = '\0';
        return;
    }
    while (*p && w + 1 < cap) {
        if (strncmp(p, "{title}", 7) == 0) {
            safe_copy(out + w, cap - w, title ? title : "Untitled");
            w = strlen(out);
            p += 7;
        } else if (strncmp(p, "{page}", 6) == 0) {
            wsprintfA(numBuf, "%d", pageNum);
            safe_copy(out + w, cap - w, numBuf);
            w = strlen(out);
            p += 6;
        } else if (strncmp(p, "{pages}", 7) == 0) {
            safe_copy(out + w, cap - w, "*");
            w = strlen(out);
            p += 7;
        } else {
            out[w++] = *p++;
            out[w] = '\0';
        }
    }
    out[w] = '\0';
}

BOOL folio_print_gdi(HWND ownerHwnd, const char* docTitle, const char* text,
                     const FolioPageSetup* ps) {
    PRINTDLGA pd;
    DOCINFOA di;
    HDC hdc;
    int dpiX, dpiY, pageW, pageH;
    int mLeft, mTop, mRight, mBottom;
    HFONT hBodyFont, hMetaFont, hOldFont;
    TEXTMETRICA tm;
    int lineHeight;
    int pageNum = 1;
    const char* p = text ? text : "";

    ZeroMemory(&pd, sizeof(pd));
    pd.lStructSize = sizeof(pd);
    pd.hwndOwner = ownerHwnd;
    pd.Flags = PD_RETURNDC | PD_NOPAGENUMS | PD_NOSELECTION;

    if (!PrintDlgA(&pd) || !pd.hDC) {
        return FALSE;
    }

    hdc = pd.hDC;
    dpiX = GetDeviceCaps(hdc, LOGPIXELSX);
    dpiY = GetDeviceCaps(hdc, LOGPIXELSY);
    pageW = GetDeviceCaps(hdc, HORZRES);
    pageH = GetDeviceCaps(hdc, VERTRES);

    mLeft   = (int)((ps->marginLeft   * dpiX) / 1000);
    mRight  = (int)((ps->marginRight  * dpiX) / 1000);
    mTop    = (int)((ps->marginTop    * dpiY) / 1000);
    mBottom = (int)((ps->marginBottom * dpiY) / 1000);

    hBodyFont = CreateFontA(-MulDiv(11, dpiY, 72), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                            ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                            DEFAULT_QUALITY, DEFAULT_PITCH | FF_ROMAN, "Times New Roman");
    hMetaFont = CreateFontA(-MulDiv(9, dpiY, 72), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                            ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                            DEFAULT_QUALITY, DEFAULT_PITCH | FF_SWISS, "Arial");

    ZeroMemory(&di, sizeof(di));
    di.cbSize = sizeof(di);
    di.lpszDocName = docTitle ? docTitle : "Folio Document";

    if (StartDocA(hdc, &di) <= 0) {
        DeleteObject(hBodyFont);
        DeleteObject(hMetaFont);
        DeleteDC(hdc);
        return FALSE;
    }

    hOldFont = (HFONT)SelectObject(hdc, hBodyFont);
    GetTextMetricsA(hdc, &tm);
    lineHeight = tm.tmHeight + tm.tmExternalLeading + 2;

    while (*p) {
        int y = mTop;
        int maxY = pageH - mBottom;
        char hdr[160];
        RECT rc;

        StartPage(hdc);
        SetBkMode(hdc, TRANSPARENT);

        /* Running Header */
        if (!(ps->suppressFirstHeader && pageNum == 1)) {
            SelectObject(hdc, hMetaFont);
            rc.left = mLeft;
            rc.right = pageW - mRight;
            rc.top = mTop / 2;
            rc.bottom = mTop - 4;

            if (ps->headerLeft[0]) {
                expand_hf_token(ps->headerLeft, docTitle, pageNum, hdr, sizeof(hdr));
                DrawTextA(hdc, hdr, -1, &rc, DT_LEFT | DT_SINGLELINE);
            }
            if (ps->headerCenter[0]) {
                expand_hf_token(ps->headerCenter, docTitle, pageNum, hdr, sizeof(hdr));
                DrawTextA(hdc, hdr, -1, &rc, DT_CENTER | DT_SINGLELINE);
            }
            if (ps->headerRight[0]) {
                expand_hf_token(ps->headerRight, docTitle, pageNum, hdr, sizeof(hdr));
                DrawTextA(hdc, hdr, -1, &rc, DT_RIGHT | DT_SINGLELINE);
            }
        }

        /* Body lines */
        SelectObject(hdc, hBodyFont);
        while (*p && y + lineHeight <= maxY) {
            const char* lineStart = p;
            int lineLen = 0;
            while (*p && *p != '\r' && *p != '\n') {
                ++p;
                ++lineLen;
            }
            if (*p == '\r') ++p;
            if (*p == '\n') ++p;

            /* Honor explicit \newpage directive */
            if (lineLen == 8 && strncmp(lineStart, "\\newpage", 8) == 0) {
                break;
            }

            rc.left = mLeft;
            rc.right = pageW - mRight;
            rc.top = y;
            rc.bottom = maxY;
            if (lineLen > 0) {
                int drawnH = DrawTextA(hdc, lineStart, lineLen, &rc, DT_LEFT | DT_WORDBREAK);
                y += (drawnH > lineHeight) ? drawnH : lineHeight;
            } else {
                y += lineHeight;
            }
        }

        /* Running Footer */
        SelectObject(hdc, hMetaFont);
        rc.left = mLeft;
        rc.right = pageW - mRight;
        rc.top = pageH - mBottom + 6;
        rc.bottom = pageH - (mBottom / 3);

        if (ps->footerLeft[0]) {
            expand_hf_token(ps->footerLeft, docTitle, pageNum, hdr, sizeof(hdr));
            DrawTextA(hdc, hdr, -1, &rc, DT_LEFT | DT_SINGLELINE);
        }
        if (ps->footerCenter[0]) {
            expand_hf_token(ps->footerCenter, docTitle, pageNum, hdr, sizeof(hdr));
            DrawTextA(hdc, hdr, -1, &rc, DT_CENTER | DT_SINGLELINE);
        }
        if (ps->footerRight[0]) {
            expand_hf_token(ps->footerRight, docTitle, pageNum, hdr, sizeof(hdr));
            DrawTextA(hdc, hdr, -1, &rc, DT_RIGHT | DT_SINGLELINE);
        }

        EndPage(hdc);
        ++pageNum;
    }

    SelectObject(hdc, hOldFont);
    EndDoc(hdc);
    DeleteObject(hBodyFont);
    DeleteObject(hMetaFont);
    DeleteDC(hdc);
    return TRUE;
}
