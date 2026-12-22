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
    char sourceDir[MAX_PATH];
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

static BOOL parse_md_image_line(const char* ls, size_t ll,
                                char* altOut, size_t altCap,
                                char* srcOut, size_t srcCap,
                                int* widthPctOut) {
    size_t i, closeB = 0, closeP = 0;
    size_t altLen, srcLen;
    int pct = 80;
    if (ll < 5 || ls[0] != '!' || ls[1] != '[') return FALSE;
    for (i = 2; i < ll; ++i) {
        if (ls[i] == ']') { closeB = i; break; }
    }
    if (closeB == 0 || closeB + 2 >= ll || ls[closeB + 1] != '(') return FALSE;
    for (i = closeB + 2; i < ll; ++i) {
        if (ls[i] == ')') { closeP = i; break; }
    }
    if (closeP <= closeB + 2) return FALSE;

    altLen = closeB - 2;
    if (altCap > 0) {
        if (altLen >= altCap) altLen = altCap - 1;
        if (altLen > 0) CopyMemory(altOut, ls + 2, altLen);
        altOut[altLen] = '\0';
    }
    srcLen = closeP - (closeB + 2);
    if (srcCap > 0) {
        if (srcLen >= srcCap) srcLen = srcCap - 1;
        if (srcLen > 0) CopyMemory(srcOut, ls + closeB + 2, srcLen);
        srcOut[srcLen] = '\0';
    }
    if (closeP + 8 < ll && ls[closeP + 1] == '{') {
        for (i = closeP + 2; i + 6 < ll; ++i) {
            if (strncmp(ls + i, "width=", 6) == 0) {
                size_t k = i + 6;
                int v = 0;
                while (k < ll && ls[k] >= '0' && ls[k] <= '9') {
                    v = v * 10 + (ls[k] - '0');
                    ++k;
                }
                if (v >= 15 && v <= 100) pct = v;
                break;
            }
        }
    }
    if (widthPctOut) *widthPctOut = pct;
    return TRUE;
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
        {
            char imgAlt[160], imgSrc[MAX_PATH];
            int imgPct = 80;
            if (parse_md_image_line(ls, ll, imgAlt, sizeof(imgAlt), imgSrc, sizeof(imgSrc), &imgPct)) {
                char note[MAX_PATH + 180];
                size_t k;
                wsprintfA(note, "[Image: %s (%s)]", imgAlt[0] ? imgAlt : "Figure", imgSrc);
                dyn_puts(&b, "\\pard\\qc\\sa120\\i ");
                for (k = 0; note[k] != '\0'; ++k) {
                    char c = note[k];
                    if (c == '\\' || c == '{' || c == '}') {
                        char esc[2];
                        esc[0] = '\\';
                        esc[1] = c;
                        dyn_append(&b, esc, 2);
                    } else {
                        dyn_append(&b, &c, 1);
                    }
                }
                dyn_puts(&b, "\\i0\\par\r\n");
                continue;
            }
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
        {
            char imgAlt[160], imgSrc[MAX_PATH];
            int imgPct = 80;
            if (parse_md_image_line(ls, ll, imgAlt, sizeof(imgAlt), imgSrc, sizeof(imgSrc), &imgPct)) {
                size_t k;
                char styleAttr[96];
                dyn_puts(&b, "<figure style=\"text-align:center;margin:1.2em 0\"><img src=\"");
                for (k = 0; imgSrc[k] != '\0'; ++k) {
                    char c = imgSrc[k];
                    if (c == '&') dyn_puts(&b, "&amp;");
                    else if (c == '"') dyn_puts(&b, "&quot;");
                    else if (c == '<') dyn_puts(&b, "&lt;");
                    else if (c == '>') dyn_puts(&b, "&gt;");
                    else dyn_append(&b, &c, 1);
                }
                dyn_puts(&b, "\" alt=\"");
                for (k = 0; imgAlt[k] != '\0'; ++k) {
                    char c = imgAlt[k];
                    if (c == '&') dyn_puts(&b, "&amp;");
                    else if (c == '"') dyn_puts(&b, "&quot;");
                    else if (c == '<') dyn_puts(&b, "&lt;");
                    else if (c == '>') dyn_puts(&b, "&gt;");
                    else dyn_append(&b, &c, 1);
                }
                wsprintfA(styleAttr, "\" style=\"width:%d%%;max-width:100%%;height:auto\">", imgPct);
                dyn_puts(&b, styleAttr);
                if (imgAlt[0]) {
                    dyn_puts(&b, "<figcaption style=\"font-size:0.9em;font-style:italic;color:#555\">");
                    for (k = 0; imgAlt[k] != '\0'; ++k) {
                        char c = imgAlt[k];
                        if (c == '&') dyn_puts(&b, "&amp;");
                        else if (c == '<') dyn_puts(&b, "&lt;");
                        else if (c == '>') dyn_puts(&b, "&gt;");
                        else dyn_append(&b, &c, 1);
                    }
                    dyn_puts(&b, "</figcaption>");
                }
                dyn_puts(&b, "</figure>\r\n");
                continue;
            }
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

static BOOL file_exists_regular(const char* path) {
    DWORD attrs = GetFileAttributesA(path);
    return (attrs != 0xFFFFFFFF && !(attrs & FILE_ATTRIBUTE_DIRECTORY));
}

static BOOL read_install_dir_from_registry(char* outDir, size_t cap) {
    HKEY hKey = NULL;
    DWORD type = 0;
    DWORD cb = (DWORD)cap;
    LONG rc;

    if (!outDir || cap == 0) return FALSE;
    outDir[0] = '\0';

    rc = RegOpenKeyExA(HKEY_LOCAL_MACHINE, "Software\\Folio", 0, KEY_READ, &hKey);
    if (rc != ERROR_SUCCESS) {
        rc = RegOpenKeyExA(HKEY_CURRENT_USER, "Software\\Folio", 0, KEY_READ, &hKey);
    }
    if (rc != ERROR_SUCCESS || !hKey) return FALSE;

    rc = RegQueryValueExA(hKey, "InstallDir", NULL, &type, (LPBYTE)outDir, &cb);
    RegCloseKey(hKey);
    if (rc != ERROR_SUCCESS || type != REG_SZ || outDir[0] == '\0') {
        outDir[0] = '\0';
        return FALSE;
    }
    outDir[cap - 1] = '\0';
    return TRUE;
}

static BOOL resolve_bundled_tool(const char* exeName, char* outBuf, size_t cap) {
    char baseDir[MAX_PATH];
    char candidate[MAX_PATH];
    char* slash;

    if (GetModuleFileNameA(NULL, baseDir, sizeof(baseDir)) > 0) {
        slash = strrchr(baseDir, '\\');
        if (slash) {
            *(slash + 1) = '\0';

            /* 1. <exeDir>\tools\<exeName> (installed & portable layout) */
            safe_copy(candidate, sizeof(candidate), baseDir);
            safe_append(candidate, sizeof(candidate), "tools\\");
            safe_append(candidate, sizeof(candidate), exeName);
            if (file_exists_regular(candidate)) {
                safe_copy(outBuf, cap, candidate);
                return TRUE;
            }

            /* 2. <exeDir>\dist\tools\<exeName> (build folder root folio.exe) */
            safe_copy(candidate, sizeof(candidate), baseDir);
            safe_append(candidate, sizeof(candidate), "dist\\tools\\");
            safe_append(candidate, sizeof(candidate), exeName);
            if (file_exists_regular(candidate)) {
                safe_copy(outBuf, cap, candidate);
                return TRUE;
            }

            /* 3. <exeDir>\<exeName> (flat portable layout) */
            safe_copy(candidate, sizeof(candidate), baseDir);
            safe_append(candidate, sizeof(candidate), exeName);
            if (file_exists_regular(candidate)) {
                safe_copy(outBuf, cap, candidate);
                return TRUE;
            }
        }
    }

    /* 4. Installed directory from registry (HKLM/HKCU Software\Folio\InstallDir) */
    if (read_install_dir_from_registry(baseDir, sizeof(baseDir))) {
        size_t len = strlen(baseDir);
        safe_copy(candidate, sizeof(candidate), baseDir);
        if (len > 0 && baseDir[len - 1] != '\\') safe_append(candidate, sizeof(candidate), "\\");
        safe_append(candidate, sizeof(candidate), "tools\\");
        safe_append(candidate, sizeof(candidate), exeName);
        if (file_exists_regular(candidate)) {
            safe_copy(outBuf, cap, candidate);
            return TRUE;
        }
    }

    /* 5. Fallback: resolve via system PATH */
    safe_copy(outBuf, cap, exeName);
    return FALSE;
}

static BOOL resolve_bundled_lua_filter(char* outBuf, size_t cap) {
    char baseDir[MAX_PATH];
    char candidate[MAX_PATH];
    char* slash;

    if (GetModuleFileNameA(NULL, baseDir, sizeof(baseDir)) > 0) {
        slash = strrchr(baseDir, '\\');
        if (slash) {
            *(slash + 1) = '\0';

            safe_copy(candidate, sizeof(candidate), baseDir);
            safe_append(candidate, sizeof(candidate), "filters\\pagebreak.lua");
            if (file_exists_regular(candidate)) {
                safe_copy(outBuf, cap, candidate);
                return TRUE;
            }

            safe_copy(candidate, sizeof(candidate), baseDir);
            safe_append(candidate, sizeof(candidate), "dist\\filters\\pagebreak.lua");
            if (file_exists_regular(candidate)) {
                safe_copy(outBuf, cap, candidate);
                return TRUE;
            }
        }
    }

    if (read_install_dir_from_registry(baseDir, sizeof(baseDir))) {
        size_t len = strlen(baseDir);
        safe_copy(candidate, sizeof(candidate), baseDir);
        if (len > 0 && baseDir[len - 1] != '\\') safe_append(candidate, sizeof(candidate), "\\");
        safe_append(candidate, sizeof(candidate), "filters\\pagebreak.lua");
        if (file_exists_regular(candidate)) {
            safe_copy(outBuf, cap, candidate);
            return TRUE;
        }
    }

    if (cap > 0) outBuf[0] = '\0';
    return FALSE;
}

/* Prepend the bundled tools directory to the process PATH so pandoc.exe can
 * reliably invoke bundled typst.exe via --pdf-engine=typst even when installed
 * under paths containing spaces like C:\Program Files (x86)\Folio\tools. */
static void ensure_tool_dir_in_path(const char* toolPath) {
    char dir[MAX_PATH];
    char* slash;
    DWORD curLen;
    char* curPath;
    char* newPath;
    size_t dirLen;

    if (!toolPath || !toolPath[0]) return;
    safe_copy(dir, sizeof(dir), toolPath);
    slash = strrchr(dir, '\\');
    if (!slash) return;
    *slash = '\0';
    dirLen = strlen(dir);
    if (dirLen == 0) return;

    curLen = GetEnvironmentVariableA("PATH", NULL, 0);
    curPath = (char*)HeapAlloc(GetProcessHeap(), 0, (SIZE_T)curLen + 2);
    if (!curPath) return;
    if (curLen > 0) {
        GetEnvironmentVariableA("PATH", curPath, curLen + 1);
    } else {
        curPath[0] = '\0';
    }

    if (strstr(curPath, dir) != NULL) {
        HeapFree(GetProcessHeap(), 0, curPath);
        return;
    }

    newPath = (char*)HeapAlloc(GetProcessHeap(), 0, dirLen + strlen(curPath) + 4);
    if (newPath) {
        safe_copy(newPath, dirLen + strlen(curPath) + 4, dir);
        if (curPath[0] != '\0') {
            safe_append(newPath, dirLen + strlen(curPath) + 4, ";");
            safe_append(newPath, dirLen + strlen(curPath) + 4, curPath);
        }
        SetEnvironmentVariableA("PATH", newPath);
        HeapFree(GetProcessHeap(), 0, newPath);
    }
    HeapFree(GetProcessHeap(), 0, curPath);
}

static void format_cli_error_snippet(const char* prefix, const char* cliOut,
                                     char* dst, size_t dstCap) {
    size_t w;
    const char* p = cliOut;
    safe_copy(dst, dstCap, prefix);
    if (!p || !*p) return;

    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') ++p;
    if (!*p) return;

    w = strlen(dst);
    while (*p && w + 1 < dstCap) {
        char c = *p++;
        if (c == '\r' || c == '\n' || c == '\t') c = ' ';
        if (c == ' ' && w > 0 && dst[w - 1] == ' ') continue;
        dst[w++] = c;
    }
    dst[w] = '\0';
}

static DWORD WINAPI async_worker_thread(LPVOID lpParam) {
    AsyncJobParams* job = (AsyncJobParams*)lpParam;
    FolioPipeResult* res = (FolioPipeResult*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(FolioPipeResult));
    char pandocBin[MAX_PATH];
    char typstBin[MAX_PATH];
    char antiwordBin[MAX_PATH];
    char luaFilter[MAX_PATH];
    BOOL hasBundledPandoc;
    BOOL hasBundledTypst;
    BOOL hasLuaFilter;

    if (!res) {
        if (job->markdownCopy) HeapFree(GetProcessHeap(), 0, job->markdownCopy);
        HeapFree(GetProcessHeap(), 0, job);
        return 1;
    }

    hasBundledPandoc = resolve_bundled_tool("pandoc.exe", pandocBin, sizeof(pandocBin));
    hasBundledTypst  = resolve_bundled_tool("typst.exe", typstBin, sizeof(typstBin));
    resolve_bundled_tool("antiword.exe", antiwordBin, sizeof(antiwordBin));
    hasLuaFilter = resolve_bundled_lua_filter(luaFilter, sizeof(luaFilter));

    if (hasBundledPandoc) ensure_tool_dir_in_path(pandocBin);
    if (hasBundledTypst)  ensure_tool_dir_in_path(typstBin);

    res->kind = job->kind;
    safe_copy(res->sourcePath, sizeof(res->sourcePath), job->sourcePath);
    safe_copy(res->outputPath, sizeof(res->outputPath), job->outputPath);

    if (job->kind == FOLIO_JOB_IMPORT) {
        char ext[16];
        char cmd[2048];
        char* captured = NULL;
        DWORD exitCode = 1;
        BOOL launched = FALSE;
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

        launched = run_cli_capture(cmd, &captured, &exitCode);
        if (launched && exitCode == 0 && captured) {
            DWORD normLen = 0;
            res->textBuffer = normalize_crlf(captured, (DWORD)strlen(captured), &normLen);
            HeapFree(GetProcessHeap(), 0, captured);
            res->success = (res->textBuffer != NULL);
            safe_copy(res->statusMsg, sizeof(res->statusMsg),
                      res->success ? "Imported document via CLI filter" : "Out of memory");
        } else {
            res->success = FALSE;
            if (launched && captured && captured[0]) {
                format_cli_error_snippet("Import failed: ", captured, res->statusMsg, sizeof(res->statusMsg));
            } else {
                safe_copy(res->statusMsg, sizeof(res->statusMsg),
                          "Import requires bundled tools\\pandoc.exe (or antiword.exe for .doc).");
            }
            if (captured) HeapFree(GetProcessHeap(), 0, captured);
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
            char* cliOut = NULL;
            DWORD exitCode = 1;
            BOOL launched = FALSE;
            int mt = (int)(job->pageSetup.marginTop / 10);
            int mb = (int)(job->pageSetup.marginBottom / 10);
            int ml = (int)(job->pageSetup.marginLeft / 10);
            int mr = (int)(job->pageSetup.marginRight / 10);

            if (strcmp(job->formatExt, "pdf") == 0) {
                /* Try bundled or PATH typst first (tools\ is prepended to PATH), then pdflatex */
                wsprintfA(marginArgs,
                          "-V margin.top=%d.%02din -V margin.bottom=%d.%02din "
                          "-V margin.left=%d.%02din -V margin.right=%d.%02din ",
                          mt / 100, mt % 100, mb / 100, mb % 100,
                          ml / 100, ml % 100, mr / 100, mr % 100);
                cmd[0] = '\0';
                safe_append(cmd, sizeof(cmd), "\"");
                safe_append(cmd, sizeof(cmd), pandocBin);
                safe_append(cmd, sizeof(cmd), "\" -f markdown --pdf-engine=typst ");
                if (hasLuaFilter) {
                    safe_append(cmd, sizeof(cmd), "\"--lua-filter=");
                    safe_append(cmd, sizeof(cmd), luaFilter);
                    safe_append(cmd, sizeof(cmd), "\" ");
                }
                if (job->sourceDir[0]) {
                    safe_append(cmd, sizeof(cmd), "\"--resource-path=");
                    safe_append(cmd, sizeof(cmd), job->sourceDir);
                    safe_append(cmd, sizeof(cmd), "\" ");
                }
                safe_append(cmd, sizeof(cmd), marginArgs);
                safe_append(cmd, sizeof(cmd), "-o \"");
                safe_append(cmd, sizeof(cmd), job->outputPath);
                safe_append(cmd, sizeof(cmd), "\" \"");
                safe_append(cmd, sizeof(cmd), tempMd);
                safe_append(cmd, sizeof(cmd), "\"");

                launched = run_cli_capture(cmd, &cliOut, &exitCode);
                if (!launched || exitCode != 0) {
                    char* latexOut = NULL;
                    DWORD latexExit = 1;
                    BOOL latexLaunched = FALSE;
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
                    if (job->sourceDir[0]) {
                        safe_append(cmd, sizeof(cmd), "\"--resource-path=");
                        safe_append(cmd, sizeof(cmd), job->sourceDir);
                        safe_append(cmd, sizeof(cmd), "\" ");
                    }
                    safe_append(cmd, sizeof(cmd), marginArgs);
                    safe_append(cmd, sizeof(cmd), "-o \"");
                    safe_append(cmd, sizeof(cmd), job->outputPath);
                    safe_append(cmd, sizeof(cmd), "\" \"");
                    safe_append(cmd, sizeof(cmd), tempMd);
                    safe_append(cmd, sizeof(cmd), "\"");

                    latexLaunched = run_cli_capture(cmd, &latexOut, &latexExit);
                    if (latexLaunched && latexExit == 0) {
                        launched = TRUE;
                        exitCode = 0;
                    } else if (!cliOut || !cliOut[0]) {
                        if (cliOut) HeapFree(GetProcessHeap(), 0, cliOut);
                        cliOut = latexOut;
                        latexOut = NULL;
                        launched = launched || latexLaunched;
                    }
                    if (latexOut) HeapFree(GetProcessHeap(), 0, latexOut);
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
                if (job->sourceDir[0]) {
                    safe_append(cmd, sizeof(cmd), "\"--resource-path=");
                    safe_append(cmd, sizeof(cmd), job->sourceDir);
                    safe_append(cmd, sizeof(cmd), "\" ");
                }
                safe_append(cmd, sizeof(cmd), "-o \"");
                safe_append(cmd, sizeof(cmd), job->outputPath);
                safe_append(cmd, sizeof(cmd), "\" \"");
                safe_append(cmd, sizeof(cmd), tempMd);
                safe_append(cmd, sizeof(cmd), "\"");
                launched = run_cli_capture(cmd, &cliOut, &exitCode);
            }

            DeleteFileA(tempMd);
            if (launched && exitCode == 0) {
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
                if (launched && cliOut && cliOut[0]) {
                    format_cli_error_snippet("Pandoc/Typst error: ", cliOut, res->statusMsg, sizeof(res->statusMsg));
                } else {
                    safe_copy(res->statusMsg, sizeof(res->statusMsg),
                              "Bundled tools\\pandoc.exe not found (also checked PATH). RTF, HTML, TXT, and GDI Print work without Pandoc.");
                }
            }
            if (cliOut) HeapFree(GetProcessHeap(), 0, cliOut);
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
                        const char* formatExt, const char* sourceDir,
                        const FolioPageSetup* ps, BOOL openAfter) {
    AsyncJobParams* job = (AsyncJobParams*)HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(AsyncJobParams));
    size_t len;
    HANDLE hThread;
    DWORD tid = 0;
    if (!job) return FALSE;

    job->notifyHwnd = notifyHwnd;
    job->kind = openAfter ? FOLIO_JOB_PREVIEW_PDF : FOLIO_JOB_EXPORT;
    safe_copy(job->outputPath, sizeof(job->outputPath), outputPath);
    safe_copy(job->formatExt, sizeof(job->formatExt), formatExt);
    if (sourceDir && sourceDir[0]) {
        safe_copy(job->sourceDir, sizeof(job->sourceDir), sourceDir);
    }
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

/* Dynamic GDI+ Flat C API (zero static dependency so Win95 RTM still launches cleanly;
 * natively decodes PNG, JPEG, GIF, TIFF, BMP, WMF, EMF, ICO on Win98–Win11 with 0 persistent RAM) */
typedef struct FolioGdiplusStartupInput {
    UINT32 GdiplusVersion;
    void*  DebugEventCallback;
    BOOL   SuppressBackgroundThread;
    BOOL   SuppressExternalCodecs;
} FolioGdiplusStartupInput;

typedef int  (WINAPI *PFN_GdiplusStartup)(size_t*, const FolioGdiplusStartupInput*, void*);
typedef void (WINAPI *PFN_GdiplusShutdown)(size_t);
typedef int  (WINAPI *PFN_GdipCreateFromHDC)(HDC, void**);
typedef int  (WINAPI *PFN_GdipDeleteGraphics)(void*);
typedef int  (WINAPI *PFN_GdipSetPageUnit)(void*, int);
typedef int  (WINAPI *PFN_GdipSetInterpolationMode)(void*, int);
typedef int  (WINAPI *PFN_GdipLoadImageFromFile)(const WCHAR*, void**);
typedef int  (WINAPI *PFN_GdipDisposeImage)(void*);
typedef int  (WINAPI *PFN_GdipGetImageWidth)(void*, UINT*);
typedef int  (WINAPI *PFN_GdipGetImageHeight)(void*, UINT*);
typedef int  (WINAPI *PFN_GdipDrawImageRectI)(void*, void*, INT, INT, INT, INT);

typedef struct FolioGdiPlusCtx {
    HMODULE hDll;
    size_t  token;
    BOOL    attempted;
    BOOL    ready;
    PFN_GdiplusShutdown         pShutdown;
    PFN_GdipCreateFromHDC       pCreateFromHDC;
    PFN_GdipDeleteGraphics      pDeleteGraphics;
    PFN_GdipSetPageUnit         pSetPageUnit;
    PFN_GdipSetInterpolationMode pSetInterp;
    PFN_GdipLoadImageFromFile   pLoadImageFromFile;
    PFN_GdipDisposeImage        pDisposeImage;
    PFN_GdipGetImageWidth       pGetImageWidth;
    PFN_GdipGetImageHeight      pGetImageHeight;
    PFN_GdipDrawImageRectI      pDrawImageRectI;
} FolioGdiPlusCtx;

static BOOL gdiplus_ensure_init(FolioGdiPlusCtx* gp) {
    PFN_GdiplusStartup pStartup;
    FolioGdiplusStartupInput inp;
    if (gp->attempted) return gp->ready;
    gp->attempted = TRUE;
    gp->hDll = LoadLibraryA("gdiplus.dll");
    if (!gp->hDll) return FALSE;

    pStartup               = (PFN_GdiplusStartup)GetProcAddress(gp->hDll, "GdiplusStartup");
    gp->pShutdown          = (PFN_GdiplusShutdown)GetProcAddress(gp->hDll, "GdiplusShutdown");
    gp->pCreateFromHDC     = (PFN_GdipCreateFromHDC)GetProcAddress(gp->hDll, "GdipCreateFromHDC");
    gp->pDeleteGraphics    = (PFN_GdipDeleteGraphics)GetProcAddress(gp->hDll, "GdipDeleteGraphics");
    gp->pSetPageUnit       = (PFN_GdipSetPageUnit)GetProcAddress(gp->hDll, "GdipSetPageUnit");
    gp->pSetInterp         = (PFN_GdipSetInterpolationMode)GetProcAddress(gp->hDll, "GdipSetInterpolationMode");
    gp->pLoadImageFromFile = (PFN_GdipLoadImageFromFile)GetProcAddress(gp->hDll, "GdipLoadImageFromFile");
    gp->pDisposeImage      = (PFN_GdipDisposeImage)GetProcAddress(gp->hDll, "GdipDisposeImage");
    gp->pGetImageWidth     = (PFN_GdipGetImageWidth)GetProcAddress(gp->hDll, "GdipGetImageWidth");
    gp->pGetImageHeight    = (PFN_GdipGetImageHeight)GetProcAddress(gp->hDll, "GdipGetImageHeight");
    gp->pDrawImageRectI    = (PFN_GdipDrawImageRectI)GetProcAddress(gp->hDll, "GdipDrawImageRectI");

    if (!pStartup || !gp->pShutdown || !gp->pCreateFromHDC || !gp->pDeleteGraphics ||
        !gp->pLoadImageFromFile || !gp->pDisposeImage || !gp->pGetImageWidth ||
        !gp->pGetImageHeight || !gp->pDrawImageRectI) {
        FreeLibrary(gp->hDll);
        gp->hDll = NULL;
        return FALSE;
    }

    ZeroMemory(&inp, sizeof(inp));
    inp.GdiplusVersion = 1;
    if (pStartup(&gp->token, &inp, NULL) != 0) {
        FreeLibrary(gp->hDll);
        gp->hDll = NULL;
        return FALSE;
    }
    gp->ready = TRUE;
    return TRUE;
}

static void gdiplus_shutdown_and_free(FolioGdiPlusCtx* gp) {
    if (gp->ready && gp->pShutdown) {
        gp->pShutdown(gp->token);
    }
    if (gp->hDll) {
        FreeLibrary(gp->hDll);
    }
    ZeroMemory(gp, sizeof(*gp));
}

static BOOL draw_image_gdiplus(FolioGdiPlusCtx* gp, HDC hdc, const char* path,
                               int mLeft, int y, int availW, int maxY, int imgPct,
                               int* outDrawnH) {
    WCHAR wPath[MAX_PATH];
    void* img = NULL;
    void* gfx = NULL;
    UINT w = 0, h = 0;
    int drawW, drawH, drawX;
    BOOL ok = FALSE;

    if (!gdiplus_ensure_init(gp)) return FALSE;
    if (MultiByteToWideChar(CP_ACP, 0, path, -1, wPath, MAX_PATH) <= 0) return FALSE;
    if (gp->pLoadImageFromFile(wPath, &img) != 0 || !img) return FALSE;

    if (gp->pGetImageWidth(img, &w) == 0 && gp->pGetImageHeight(img, &h) == 0 &&
        w > 0 && h > 0 && gp->pCreateFromHDC(hdc, &gfx) == 0 && gfx) {
        if (gp->pSetPageUnit) gp->pSetPageUnit(gfx, 2); /* UnitPixel */
        if (gp->pSetInterp) gp->pSetInterp(gfx, 7);     /* HighQualityBicubic */

        drawW = (availW * imgPct) / 100;
        drawH = (int)(((double)drawW * (double)h) / (double)w);
        if (y + drawH > maxY && maxY > y) {
            drawH = maxY - y;
            drawW = (int)(((double)drawH * (double)w) / (double)h);
        }
        drawX = mLeft + (availW - drawW) / 2;
        if (drawW > 0 && drawH > 0 && gp->pDrawImageRectI(gfx, img, drawX, y, drawW, drawH) == 0) {
            if (outDrawnH) *outDrawnH = drawH;
            ok = TRUE;
        }
        gp->pDeleteGraphics(gfx);
    }
    gp->pDisposeImage(img);
    return ok;
}

static void resolve_print_image_path(const char* imgSrc, const char* sourceDir,
                                     char* outPath, size_t cap) {
    char norm[MAX_PATH];
    size_t k;
    BOOL isAbs;
    for (k = 0; imgSrc[k] && k + 1 < sizeof(norm); ++k) {
        norm[k] = (imgSrc[k] == '/') ? '\\' : imgSrc[k];
    }
    norm[k] = '\0';
    isAbs = (norm[0] == '\\' || (norm[0] != '\0' && norm[1] == ':'));
    if (!isAbs && sourceDir && sourceDir[0]) {
        safe_copy(outPath, cap, sourceDir);
        safe_append(outPath, cap, "\\");
        safe_append(outPath, cap, norm);
    } else {
        safe_copy(outPath, cap, norm);
    }
}

BOOL folio_print_gdi(HWND ownerHwnd, const char* docTitle, const char* sourceDir,
                     const char* text, const FolioPageSetup* ps) {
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
    FolioGdiPlusCtx gp;

    ZeroMemory(&gp, sizeof(gp));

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

        /* Body lines (collect [^n]: footnotes for bottom-of-page printing) */
        {
            char pageNotes[16][180];
            int pageNoteCount = 0;
            int fnIdx;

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

                /* Collect [^n]: footnote definitions to draw at bottom of this printed page */
                if (lineLen > 4 && lineStart[0] == '[' && lineStart[1] == '^') {
                    const char* colon = (const char*)memchr(lineStart, ':', (size_t)lineLen);
                    if (colon && colon > lineStart + 2 && *(colon - 1) == ']') {
                        if (pageNoteCount < 16) {
                            int copyN = (lineLen < 179) ? lineLen : 179;
                            CopyMemory(pageNotes[pageNoteCount], lineStart, (size_t)copyN);
                            pageNotes[pageNoteCount][copyN] = '\0';
                            ++pageNoteCount;
                        }
                        continue;
                    }
                }

                rc.left = mLeft;
                rc.right = pageW - mRight;
                rc.top = y;
                rc.bottom = maxY;
                if (lineLen > 0) {
                    char imgAlt[160], imgSrc[MAX_PATH];
                    int imgPct = 80;
                    if (parse_md_image_line(lineStart, (size_t)lineLen,
                                            imgAlt, sizeof(imgAlt), imgSrc, sizeof(imgSrc), &imgPct)) {
                        char resolvedPath[MAX_PATH];
                        int availW = (pageW - mLeft - mRight);
                        int drawnImgH = 0;
                        resolve_print_image_path(imgSrc, sourceDir, resolvedPath, sizeof(resolvedPath));

                        if (draw_image_gdiplus(&gp, hdc, resolvedPath, mLeft, y, availW, maxY, imgPct, &drawnImgH)) {
                            y += drawnImgH + lineHeight / 2;
                        } else {
                            /* Win95 RTM fallback without GDI+: native LoadImageA for .bmp */
                            HBITMAP hBmp = (HBITMAP)LoadImageA(NULL, resolvedPath, IMAGE_BITMAP, 0, 0, LR_LOADFROMFILE);
                            if (hBmp) {
                                BITMAP bm;
                                HDC hMemDc = CreateCompatibleDC(hdc);
                                if (hMemDc && GetObjectA(hBmp, sizeof(bm), &bm) && bm.bmWidth > 0 && bm.bmHeight > 0) {
                                    int drawW = (availW * imgPct) / 100;
                                    int drawH = (drawW * bm.bmHeight) / bm.bmWidth;
                                    int drawX = mLeft + (availW - drawW) / 2;
                                    HBITMAP hOldBmp = (HBITMAP)SelectObject(hMemDc, hBmp);
                                    if (y + drawH > maxY && maxY > y) {
                                        drawH = maxY - y;
                                        drawW = (drawH * bm.bmWidth) / bm.bmHeight;
                                        drawX = mLeft + (availW - drawW) / 2;
                                    }
                                    if (drawW > 0 && drawH > 0) {
                                        SetStretchBltMode(hdc, COLORONCOLOR);
                                        StretchBlt(hdc, drawX, y, drawW, drawH, hMemDc, 0, 0, bm.bmWidth, bm.bmHeight, SRCCOPY);
                                        y += drawH + lineHeight / 2;
                                    }
                                    SelectObject(hMemDc, hOldBmp);
                                }
                                if (hMemDc) DeleteDC(hMemDc);
                                DeleteObject(hBmp);
                            } else {
                                char note[MAX_PATH + 180];
                                int drawnH;
                                wsprintfA(note, "[Image: %s (%s, %d%%)]", imgAlt[0] ? imgAlt : "Figure", imgSrc, imgPct);
                                drawnH = DrawTextA(hdc, note, -1, &rc, DT_LEFT | DT_WORDBREAK);
                                y += (drawnH > lineHeight) ? drawnH : lineHeight;
                            }
                        }
                    } else {
                        int drawnH = DrawTextA(hdc, lineStart, lineLen, &rc, DT_LEFT | DT_WORDBREAK);
                        y += (drawnH > lineHeight) ? drawnH : lineHeight;
                    }
                } else {
                    y += lineHeight;
                }
            }

            /* Render collected footnotes cleanly at bottom of page above footer */
            if (pageNoteCount > 0) {
                int fnLineH = (lineHeight * 4) / 5;
                int fnTop = maxY - (pageNoteCount * fnLineH) - 6;
                if (fnTop < y + 4) fnTop = y + 4;
                MoveToEx(hdc, mLeft, fnTop - 4, NULL);
                LineTo(hdc, mLeft + (pageW - mLeft - mRight) / 3, fnTop - 4);
                SelectObject(hdc, hMetaFont);
                for (fnIdx = 0; fnIdx < pageNoteCount; ++fnIdx) {
                    rc.left = mLeft;
                    rc.right = pageW - mRight;
                    rc.top = fnTop + fnIdx * fnLineH;
                    rc.bottom = rc.top + fnLineH;
                    DrawTextA(hdc, pageNotes[fnIdx], -1, &rc, DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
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

    gdiplus_shutdown_and_free(&gp);
    SelectObject(hdc, hOldFont);
    EndDoc(hdc);
    DeleteObject(hBodyFont);
    DeleteObject(hMetaFont);
    DeleteDC(hdc);
    return TRUE;
}

/* ============================================================================
 * Built-In Live GDI Page Preview Renderer (Windows 95 through Windows 11)
 * Zero PDFs, zero external tools, zero persistent offscreen bitmap RAM.
 * ============================================================================ */

static void expand_hf_token_total(const char* tmpl, const char* title,
                                  int pageNum, int totalPages,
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
            if (totalPages > 0) wsprintfA(numBuf, "%d", totalPages);
            else safe_copy(numBuf, sizeof(numBuf), "*");
            safe_copy(out + w, cap - w, numBuf);
            w = strlen(out);
            p += 7;
        } else {
            out[w++] = *p++;
            out[w] = '\0';
        }
    }
    out[w] = '\0';
}

typedef struct PreviewMeta {
    char title[160];
    char author[160];
    char date[96];
    BOOL hasFrontmatter;
} PreviewMeta;

static const char* parse_yaml_frontmatter(const char* text, PreviewMeta* meta) {
    const char* p = text ? text : "";
    ZeroMemory(meta, sizeof(*meta));

    if (strncmp(p, "---\r\n", 5) != 0 && strncmp(p, "---\n", 4) != 0) {
        return p;
    }
    p = strchr(p, '\n');
    if (!p) return text ? text : "";
    ++p;

    while (*p) {
        const char* ls = p;
        size_t ll = 0;
        while (*p && *p != '\r' && *p != '\n') { ++p; ++ll; }
        if (*p == '\r') ++p;
        if (*p == '\n') ++p;

        if ((ll == 3 && strncmp(ls, "---", 3) == 0) ||
            (ll == 3 && strncmp(ls, "...", 3) == 0)) {
            meta->hasFrontmatter = TRUE;
            return p;
        }

        {
            const char* colon = (const char*)memchr(ls, ':', ll);
            if (colon && colon > ls) {
                size_t keyLen = (size_t)(colon - ls);
                const char* val = colon + 1;
                size_t valLen = ll - keyLen - 1;
                char tmpVal[160];
                while (valLen > 0 && (*val == ' ' || *val == '\t')) { ++val; --valLen; }
                while (valLen > 0 && (val[valLen - 1] == ' ' || val[valLen - 1] == '\t')) --valLen;
                if (valLen >= 2 && ((val[0] == '"' && val[valLen - 1] == '"') ||
                                    (val[0] == '\'' && val[valLen - 1] == '\''))) {
                    ++val;
                    valLen -= 2;
                }
                if (valLen >= sizeof(tmpVal)) valLen = sizeof(tmpVal) - 1;
                if (valLen > 0) CopyMemory(tmpVal, val, valLen);
                tmpVal[valLen] = '\0';

                if (keyLen == 5 && strncmp(ls, "title", 5) == 0) {
                    safe_copy(meta->title, sizeof(meta->title), tmpVal);
                } else if (keyLen == 6 && strncmp(ls, "author", 6) == 0) {
                    safe_copy(meta->author, sizeof(meta->author), tmpVal);
                } else if (keyLen == 4 && strncmp(ls, "date", 4) == 0) {
                    safe_copy(meta->date, sizeof(meta->date), tmpVal);
                }
            }
        }
    }
    /* Unclosed frontmatter: fall back to raw text */
    ZeroMemory(meta, sizeof(*meta));
    return text ? text : "";
}

/* Strip basic inline Markdown markers for crisp GDI prose rendering and capture ^[inline] notes */
static void clean_inline_md(const char* src, size_t len, char* dst, size_t cap,
                            char pageNotes[16][180], int* pageNoteCount, int* inlineFnSeq) {
    size_t i = 0, w = 0;
    if (cap == 0) return;
    while (i < len && w + 1 < cap) {
        /* Inline Pandoc footnote: ^[note text] */
        if (src[i] == '^' && i + 1 < len && src[i + 1] == '[') {
            size_t j = i + 2;
            while (j < len && src[j] != ']') ++j;
            if (j < len && src[j] == ']') {
                char tag[16];
                int num = ++(*inlineFnSeq);
                wsprintfA(tag, "[%d]", num);
                if (pageNotes && pageNoteCount && *pageNoteCount < 16) {
                    char noteBuf[180];
                    size_t noteLen = j - (i + 2);
                    size_t prefixLen;
                    wsprintfA(noteBuf, "%d. ", num);
                    prefixLen = strlen(noteBuf);
                    if (noteLen > sizeof(noteBuf) - prefixLen - 1) {
                        noteLen = sizeof(noteBuf) - prefixLen - 1;
                    }
                    if (noteLen > 0) CopyMemory(noteBuf + prefixLen, src + i + 2, noteLen);
                    noteBuf[prefixLen + noteLen] = '\0';
                    safe_copy(pageNotes[*pageNoteCount], 180, noteBuf);
                    ++(*pageNoteCount);
                }
                {
                    size_t k;
                    for (k = 0; tag[k] && w + 1 < cap; ++k) dst[w++] = tag[k];
                }
                i = j + 1;
                continue;
            }
        }
        /* Bold / Italic / Code delimiters */
        if (i + 1 < len && ((src[i] == '*' && src[i + 1] == '*') || (src[i] == '_' && src[i + 1] == '_'))) {
            i += 2;
            continue;
        }
        if (src[i] == '*' || src[i] == '`') {
            ++i;
            continue;
        }
        /* Markdown link [label](url) -> label */
        if (src[i] == '[' && (i + 1 >= len || (src[i + 1] != '^' && src[i + 1] != '@'))) {
            size_t cb = i + 1;
            while (cb < len && src[cb] != ']') ++cb;
            if (cb < len && cb + 2 < len && src[cb + 1] == '(') {
                size_t cp = cb + 2;
                while (cp < len && src[cp] != ')') ++cp;
                if (cp < len) {
                    size_t k;
                    for (k = i + 1; k < cb && w + 1 < cap; ++k) dst[w++] = src[k];
                    i = cp + 1;
                    continue;
                }
            }
        }
        dst[w++] = src[i++];
    }
    dst[w] = '\0';
}

typedef struct PreviewFonts {
    HFONT hTitle;
    HFONT hH1;
    HFONT hH2;
    HFONT hH3;
    HFONT hBody;
    HFONT hItalic;
    HFONT hCode;
    HFONT hMeta;
} PreviewFonts;

static void create_preview_fonts(PreviewFonts* f, int pageW) {
    int szTitle = (pageW * 18) / 460;
    int szH1    = (pageW * 15) / 460;
    int szH2    = (pageW * 13) / 460;
    int szH3    = (pageW * 11) / 460;
    int szBody  = (pageW * 10) / 460;
    int szCode  = (pageW * 9)  / 460;
    int szMeta  = (pageW * 8)  / 460;

    if (szTitle < 13) szTitle = 13;
    if (szH1 < 12)    szH1 = 12;
    if (szH2 < 11)    szH2 = 11;
    if (szH3 < 10)    szH3 = 10;
    if (szBody < 9)   szBody = 9;
    if (szCode < 8)   szCode = 8;
    if (szMeta < 8)   szMeta = 8;

    f->hTitle  = CreateFontA(-szTitle, 0, 0, 0, FW_BOLD,   FALSE, FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, DEFAULT_PITCH | FF_ROMAN, "Times New Roman");
    f->hH1     = CreateFontA(-szH1,    0, 0, 0, FW_BOLD,   FALSE, FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, DEFAULT_PITCH | FF_ROMAN, "Times New Roman");
    f->hH2     = CreateFontA(-szH2,    0, 0, 0, FW_BOLD,   FALSE, FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, DEFAULT_PITCH | FF_ROMAN, "Times New Roman");
    f->hH3     = CreateFontA(-szH3,    0, 0, 0, FW_BOLD,   FALSE, FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, DEFAULT_PITCH | FF_ROMAN, "Times New Roman");
    f->hBody   = CreateFontA(-szBody,  0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, DEFAULT_PITCH | FF_ROMAN, "Times New Roman");
    f->hItalic = CreateFontA(-szBody,  0, 0, 0, FW_NORMAL, TRUE,  FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, DEFAULT_PITCH | FF_ROMAN, "Times New Roman");
    f->hCode   = CreateFontA(-szCode,  0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, FIXED_PITCH   | FF_MODERN,"Courier New");
    f->hMeta   = CreateFontA(-szMeta,  0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE, ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, DEFAULT_PITCH | FF_SWISS, "Arial");
}

static void destroy_preview_fonts(PreviewFonts* f) {
    if (f->hTitle)  DeleteObject(f->hTitle);
    if (f->hH1)     DeleteObject(f->hH1);
    if (f->hH2)     DeleteObject(f->hH2);
    if (f->hH3)     DeleteObject(f->hH3);
    if (f->hBody)   DeleteObject(f->hBody);
    if (f->hItalic) DeleteObject(f->hItalic);
    if (f->hCode)   DeleteObject(f->hCode);
    if (f->hMeta)   DeleteObject(f->hMeta);
}

static BOOL get_image_aspect_size(FolioGdiPlusCtx* gp, const char* resolvedPath,
                                  int availW, int imgPct, int maxH,
                                  int* outW, int* outH) {
    int drawW = (availW * imgPct) / 100;
    int drawH = (drawW * 55) / 100; /* sensible default aspect if file missing */
    BOOL found = FALSE;

    if (drawW < 24) drawW = 24;
    if (drawH < 24) drawH = 24;

    if (gp && gdiplus_ensure_init(gp)) {
        WCHAR wPath[MAX_PATH];
        void* img = NULL;
        UINT w = 0, h = 0;
        if (MultiByteToWideChar(CP_ACP, 0, resolvedPath, -1, wPath, MAX_PATH) > 0 &&
            gp->pLoadImageFromFile(wPath, &img) == 0 && img) {
            if (gp->pGetImageWidth(img, &w) == 0 && gp->pGetImageHeight(img, &h) == 0 && w > 0 && h > 0) {
                drawH = (int)(((double)drawW * (double)h) / (double)w);
                found = TRUE;
            }
            gp->pDisposeImage(img);
        }
    }

    if (!found) {
        HBITMAP hBmp = (HBITMAP)LoadImageA(NULL, resolvedPath, IMAGE_BITMAP, 0, 0, LR_LOADFROMFILE);
        if (hBmp) {
            BITMAP bm;
            if (GetObjectA(hBmp, sizeof(bm), &bm) && bm.bmWidth > 0 && bm.bmHeight > 0) {
                drawH = (drawW * bm.bmHeight) / bm.bmWidth;
                found = TRUE;
            }
            DeleteObject(hBmp);
        }
    }

    if (maxH > 24 && drawH > maxH) {
        drawW = (drawW * maxH) / drawH;
        drawH = maxH;
    }
    if (outW) *outW = drawW;
    if (outH) *outH = drawH;
    return found;
}

static int run_preview_pass(HDC hdc, const RECT* clientRc, int scrollY,
                            const char* docTitle, const char* sourceDir,
                            const char* bodyStart, const PreviewMeta* meta,
                            const FolioPageSetup* ps, const PreviewFonts* fonts,
                            FolioGdiPlusCtx* gp, BOOL drawPass,
                            int knownTotalPages, int* outPageCount) {
    int paneW = clientRc->right - clientRc->left;
    int deskPad = 14;
    int pageGap = 16;
    int pageW = paneW - deskPad * 2;
    int pageH, pageX;
    int mLeft, mRight, mTop, mBottom;
    int bodyLineH, metaLineH;
    TEXTMETRICA tm;
    const char* p = bodyStart ? bodyStart : "";
    const char* effectiveTitle = (meta && meta->title[0]) ? meta->title : (docTitle ? docTitle : "Untitled");
    int pageNum = 1;
    int inlineFnSeq = 0;
    BOOL inCodeFence = FALSE;
    BOOL drewTitleBlock = FALSE;
    HBRUSH hWhiteBrush = NULL, hShadowBrush = NULL, hCodeBrush = NULL, hQuoteBrush = NULL;
    HPEN hBorderPen = NULL, hRulePen = NULL, hAccentPen = NULL;

    if (pageW < 180) pageW = 180;
    if (pageW > 560) pageW = 560;
    pageH = (pageW * 110) / 85;
    pageX = clientRc->left + (paneW - pageW) / 2;
    if (pageX < clientRc->left + 6) pageX = clientRc->left + 6;

    mLeft   = (int)((ps->marginLeft   * pageW) / 8500);
    mRight  = (int)((ps->marginRight  * pageW) / 8500);
    mTop    = (int)((ps->marginTop    * pageH) / 11000);
    mBottom = (int)((ps->marginBottom * pageH) / 11000);

    if (mLeft < 12)   mLeft = 12;
    if (mRight < 12)  mRight = 12;
    if (mTop < 20)    mTop = 20;
    if (mBottom < 20) mBottom = 20;
    if (mLeft > pageW / 3)   mLeft = pageW / 3;
    if (mRight > pageW / 3)  mRight = pageW / 3;
    if (mTop > pageH / 4)    mTop = pageH / 4;
    if (mBottom > pageH / 4) mBottom = pageH / 4;

    SelectObject(hdc, fonts->hBody);
    GetTextMetricsA(hdc, &tm);
    bodyLineH = tm.tmHeight + tm.tmExternalLeading + 2;
    if (bodyLineH < 10) bodyLineH = 10;

    SelectObject(hdc, fonts->hMeta);
    GetTextMetricsA(hdc, &tm);
    metaLineH = tm.tmHeight + tm.tmExternalLeading + 1;
    if (metaLineH < 9) metaLineH = 9;

    if (drawPass) {
        hWhiteBrush  = CreateSolidBrush(RGB(255, 255, 255));
        hShadowBrush = CreateSolidBrush(RGB(180, 187, 198));
        hCodeBrush   = CreateSolidBrush(RGB(244, 246, 250));
        hQuoteBrush  = CreateSolidBrush(RGB(245, 248, 253));
        hBorderPen   = CreatePen(PS_SOLID, 1, RGB(158, 167, 180));
        hRulePen     = CreatePen(PS_SOLID, 1, RGB(205, 212, 222));
        hAccentPen   = CreatePen(PS_SOLID, 2, RGB(44, 102, 168));
    }

    do {
        int pageDocTop = deskPad + (pageNum - 1) * (pageH + pageGap);
        int pageTopY = clientRc->top + pageDocTop - scrollY;
        int contentLeft = pageX + mLeft;
        int contentRight = pageX + pageW - mRight;
        int availW = contentRight - contentLeft;
        int y = pageTopY + mTop;
        int maxY = pageTopY + pageH - mBottom;
        BOOL pageVisible = drawPass && (pageTopY + pageH >= clientRc->top - 4) && (pageTopY <= clientRc->bottom + 4);
        char pageNotes[16][180];
        int pageNoteCount = 0;

        if (availW < 40) availW = 40;

        /* Paint white paper sheet + drop shadow + running header */
        if (pageVisible) {
            RECT rSheet, rShadow, rHdr;
            char hdr[160];
            HPEN hOldPen;
            HBRUSH hOldBrush;

            rShadow.left = pageX + 3;
            rShadow.top = pageTopY + 3;
            rShadow.right = pageX + pageW + 3;
            rShadow.bottom = pageTopY + pageH + 3;
            FillRect(hdc, &rShadow, hShadowBrush);

            rSheet.left = pageX;
            rSheet.top = pageTopY;
            rSheet.right = pageX + pageW;
            rSheet.bottom = pageTopY + pageH;
            hOldPen = (HPEN)SelectObject(hdc, hBorderPen);
            hOldBrush = (HBRUSH)SelectObject(hdc, hWhiteBrush);
            Rectangle(hdc, rSheet.left, rSheet.top, rSheet.right, rSheet.bottom);
            SelectObject(hdc, hOldBrush);
            SelectObject(hdc, hOldPen);

            SetBkMode(hdc, TRANSPARENT);
            if (!(ps->suppressFirstHeader && pageNum == 1)) {
                SelectObject(hdc, fonts->hMeta);
                SetTextColor(hdc, RGB(105, 114, 128));
                rHdr.left = contentLeft;
                rHdr.right = contentRight;
                rHdr.top = pageTopY + (mTop / 2) - (metaLineH / 2);
                if (rHdr.top < pageTopY + 4) rHdr.top = pageTopY + 4;
                rHdr.bottom = rHdr.top + metaLineH + 2;

                if (ps->headerLeft[0]) {
                    expand_hf_token_total(ps->headerLeft, effectiveTitle, pageNum, knownTotalPages, hdr, sizeof(hdr));
                    DrawTextA(hdc, hdr, -1, &rHdr, DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
                if (ps->headerCenter[0]) {
                    expand_hf_token_total(ps->headerCenter, effectiveTitle, pageNum, knownTotalPages, hdr, sizeof(hdr));
                    DrawTextA(hdc, hdr, -1, &rHdr, DT_CENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
                if (ps->headerRight[0]) {
                    expand_hf_token_total(ps->headerRight, effectiveTitle, pageNum, knownTotalPages, hdr, sizeof(hdr));
                    DrawTextA(hdc, hdr, -1, &rHdr, DT_RIGHT | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
            }
        }

        /* YAML Frontmatter Title Block on Page 1 */
        if (!drewTitleBlock && pageNum == 1 && meta && meta->hasFrontmatter && (meta->title[0] || meta->author[0])) {
            RECT rBlock;
            drewTitleBlock = TRUE;
            if (meta->title[0]) {
                int h;
                SelectObject(hdc, fonts->hTitle);
                SetTextColor(hdc, RGB(18, 24, 38));
                rBlock.left = contentLeft; rBlock.right = contentRight;
                rBlock.top = y; rBlock.bottom = maxY;
                h = DrawTextA(hdc, meta->title, -1, &rBlock,
                              (pageVisible ? 0 : DT_CALCRECT) | DT_CENTER | DT_WORDBREAK);
                y += h + 4;
            }
            if (meta->author[0] || meta->date[0]) {
                char sub[280];
                int h;
                sub[0] = '\0';
                if (meta->author[0]) safe_copy(sub, sizeof(sub), meta->author);
                if (meta->author[0] && meta->date[0]) safe_append(sub, sizeof(sub), "  |  ");
                if (meta->date[0]) safe_append(sub, sizeof(sub), meta->date);
                SelectObject(hdc, fonts->hItalic);
                SetTextColor(hdc, RGB(82, 92, 108));
                rBlock.left = contentLeft; rBlock.right = contentRight;
                rBlock.top = y; rBlock.bottom = maxY;
                h = DrawTextA(hdc, sub, -1, &rBlock,
                              (pageVisible ? 0 : DT_CALCRECT) | DT_CENTER | DT_WORDBREAK);
                y += h + 6;
            }
            if (pageVisible) {
                HPEN hOldPen = (HPEN)SelectObject(hdc, hRulePen);
                MoveToEx(hdc, contentLeft, y, NULL);
                LineTo(hdc, contentRight, y);
                SelectObject(hdc, hOldPen);
            }
            y += 10;
        }

        /* Body content loop for this page */
        while (*p && y + bodyLineH <= maxY) {
            const char* lineStart = p;
            size_t lineLen = 0;
            const char* nextP;

            while (*p && *p != '\r' && *p != '\n') { ++p; ++lineLen; }
            if (*p == '\r') ++p;
            if (*p == '\n') ++p;
            nextP = p;

            /* Explicit page break */
            if (!inCodeFence &&
                ((lineLen == 8 && strncmp(lineStart, "\\newpage", 8) == 0) ||
                 (lineLen == 10 && strncmp(lineStart, "\\pagebreak", 10) == 0) ||
                 (lineLen == 18 && strncmp(lineStart, "<!-- pagebreak -->", 18) == 0))) {
                break;
            }

            /* Code fence toggle */
            if (lineLen >= 3 && (strncmp(lineStart, "```", 3) == 0 || strncmp(lineStart, "~~~", 3) == 0)) {
                inCodeFence = !inCodeFence;
                y += 3;
                continue;
            }

            /* Bottom-of-page footnote definitions [^n]: ... */
            if (!inCodeFence && lineLen > 4 && lineStart[0] == '[' && lineStart[1] == '^') {
                const char* colon = (const char*)memchr(lineStart, ':', lineLen);
                if (colon && colon > lineStart + 2 && *(colon - 1) == ']') {
                    if (pageNoteCount < 16) {
                        size_t copyN = (lineLen < 179) ? lineLen : 179;
                        CopyMemory(pageNotes[pageNoteCount], lineStart, copyN);
                        pageNotes[pageNoteCount][copyN] = '\0';
                        ++pageNoteCount;
                    }
                    continue;
                }
            }

            /* Empty line = paragraph spacing */
            if (lineLen == 0) {
                y += (bodyLineH * 2) / 3;
                continue;
            }

            /* Fenced code line */
            if (inCodeFence) {
                RECT rCode;
                int h;
                SelectObject(hdc, fonts->hCode);
                SetTextColor(hdc, RGB(35, 45, 62));
                rCode.left = contentLeft + 6;
                rCode.right = contentRight - 6;
                rCode.top = y;
                rCode.bottom = maxY;
                h = DrawTextA(hdc, lineStart, (int)lineLen, &rCode, DT_CALCRECT | DT_LEFT | DT_WORDBREAK);
                if (h < bodyLineH - 1) h = bodyLineH - 1;
                if (y + h > maxY && y > pageTopY + mTop + 4) {
                    p = lineStart;
                    break;
                }
                if (pageVisible) {
                    RECT rBg;
                    rBg.left = contentLeft;
                    rBg.right = contentRight;
                    rBg.top = y - 1;
                    rBg.bottom = y + h + 1;
                    FillRect(hdc, &rBg, hCodeBrush);
                    rCode.left = contentLeft + 6;
                    rCode.right = contentRight - 6;
                    rCode.top = y;
                    rCode.bottom = y + h + 2;
                    DrawTextA(hdc, lineStart, (int)lineLen, &rCode, DT_LEFT | DT_WORDBREAK);
                }
                y += h + 1;
                continue;
            }

            /* Horizontal rule */
            if (lineLen >= 3 && (strncmp(lineStart, "---", 3) == 0 || strncmp(lineStart, "***", 3) == 0)) {
                size_t k;
                BOOL allRule = TRUE;
                for (k = 0; k < lineLen; ++k) {
                    if (lineStart[k] != '-' && lineStart[k] != '*' && lineStart[k] != ' ') {
                        allRule = FALSE;
                        break;
                    }
                }
                if (allRule) {
                    if (pageVisible) {
                        HPEN hOldPen = (HPEN)SelectObject(hdc, hRulePen);
                        MoveToEx(hdc, contentLeft, y + 4, NULL);
                        LineTo(hdc, contentRight, y + 4);
                        SelectObject(hdc, hOldPen);
                    }
                    y += 10;
                    continue;
                }
            }

            /* Inline image ![Caption](path){width=NN%} */
            {
                char imgAlt[160], imgSrc[MAX_PATH];
                int imgPct = 80;
                if (parse_md_image_line(lineStart, lineLen, imgAlt, sizeof(imgAlt), imgSrc, sizeof(imgSrc), &imgPct)) {
                    char resolvedPath[MAX_PATH];
                    int drawW = 0, drawH = 0, totalH;
                    int capH = imgAlt[0] ? (metaLineH + 4) : 0;
                    resolve_print_image_path(imgSrc, sourceDir, resolvedPath, sizeof(resolvedPath));
                    get_image_aspect_size(gp, resolvedPath, availW, imgPct, (maxY - (pageTopY + mTop)) - capH - 12, &drawW, &drawH);
                    totalH = drawH + capH + 8;

                    if (y + totalH > maxY && y > pageTopY + mTop + 4) {
                        p = lineStart;
                        break;
                    }

                    if (pageVisible) {
                        int drawnH = 0;
                        int drawX = contentLeft + (availW - drawW) / 2;
                        BOOL painted = draw_image_gdiplus(gp, hdc, resolvedPath, contentLeft, y, availW, maxY - capH, imgPct, &drawnH);
                        if (!painted) {
                            HBITMAP hBmp = (HBITMAP)LoadImageA(NULL, resolvedPath, IMAGE_BITMAP, 0, 0, LR_LOADFROMFILE);
                            if (hBmp) {
                                BITMAP bm;
                                HDC hMemDc = CreateCompatibleDC(hdc);
                                if (hMemDc && GetObjectA(hBmp, sizeof(bm), &bm) && bm.bmWidth > 0 && bm.bmHeight > 0) {
                                    HBITMAP hOldBmp = (HBITMAP)SelectObject(hMemDc, hBmp);
                                    SetStretchBltMode(hdc, COLORONCOLOR);
                                    StretchBlt(hdc, drawX, y, drawW, drawH, hMemDc, 0, 0, bm.bmWidth, bm.bmHeight, SRCCOPY);
                                    SelectObject(hMemDc, hOldBmp);
                                    drawnH = drawH;
                                    painted = TRUE;
                                }
                                if (hMemDc) DeleteDC(hMemDc);
                                DeleteObject(hBmp);
                            }
                        }
                        if (!painted) {
                            /* Crisp placeholder frame if image path isn't on disk */
                            RECT rPh;
                            char note[220];
                            HPEN hOldPen = (HPEN)SelectObject(hdc, hBorderPen);
                            HBRUSH hOldBrush = (HBRUSH)SelectObject(hdc, hCodeBrush);
                            rPh.left = drawX; rPh.top = y;
                            rPh.right = drawX + drawW; rPh.bottom = y + drawH;
                            Rectangle(hdc, rPh.left, rPh.top, rPh.right, rPh.bottom);
                            SelectObject(hdc, hOldBrush);
                            SelectObject(hdc, hOldPen);

                            SelectObject(hdc, fonts->hMeta);
                            SetTextColor(hdc, RGB(88, 98, 114));
                            wsprintfA(note, "[Image: %s (%d%%)]", imgAlt[0] ? imgAlt : imgSrc, imgPct);
                            DrawTextA(hdc, note, -1, &rPh, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
                            drawnH = drawH;
                        }
                        if (imgAlt[0]) {
                            RECT rCap;
                            SelectObject(hdc, fonts->hItalic);
                            SetTextColor(hdc, RGB(90, 100, 115));
                            rCap.left = contentLeft;
                            rCap.right = contentRight;
                            rCap.top = y + drawnH + 2;
                            rCap.bottom = rCap.top + metaLineH + 4;
                            DrawTextA(hdc, imgAlt, -1, &rCap, DT_CENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
                        }
                        y += drawnH + capH + 8;
                    } else {
                        y += totalH;
                    }
                    continue;
                }
            }

            /* Headings (#, ##, ###) */
            {
                int hLevel = 0;
                while (hLevel < 3 && (size_t)hLevel < lineLen && lineStart[hLevel] == '#') ++hLevel;
                if (hLevel > 0 && (size_t)hLevel < lineLen && lineStart[hLevel] == ' ') {
                    char clean[512];
                    RECT rHead;
                    int h, padTop = (hLevel == 1) ? 8 : 6;
                    clean_inline_md(lineStart + hLevel + 1, lineLen - (size_t)(hLevel + 1),
                                    clean, sizeof(clean), pageNotes, &pageNoteCount, &inlineFnSeq);
                    SelectObject(hdc, hLevel == 1 ? fonts->hH1 : (hLevel == 2 ? fonts->hH2 : fonts->hH3));
                    SetTextColor(hdc, RGB(18, 30, 50));
                    rHead.left = contentLeft; rHead.right = contentRight;
                    rHead.top = y + padTop; rHead.bottom = maxY;
                    h = DrawTextA(hdc, clean, -1, &rHead, DT_CALCRECT | DT_LEFT | DT_WORDBREAK);
                    if (y + padTop + h > maxY && y > pageTopY + mTop + 4) {
                        p = lineStart;
                        break;
                    }
                    y += padTop;
                    if (pageVisible) {
                        rHead.left = contentLeft; rHead.right = contentRight;
                        rHead.top = y; rHead.bottom = y + h + 2;
                        DrawTextA(hdc, clean, -1, &rHead, DT_LEFT | DT_WORDBREAK);
                        if (hLevel == 1) {
                            HPEN hOldPen = (HPEN)SelectObject(hdc, hRulePen);
                            MoveToEx(hdc, contentLeft, y + h + 2, NULL);
                            LineTo(hdc, contentRight, y + h + 2);
                            SelectObject(hdc, hOldPen);
                        }
                    }
                    y += h + (hLevel == 1 ? 6 : 4);
                    continue;
                }
            }

            /* Markdown table row (| col | col |) */
            if (lineLen >= 3 && lineStart[0] == '|') {
                /* Skip separator rows like | --- | --- | */
                BOOL isSep = TRUE;
                size_t k;
                for (k = 0; k < lineLen; ++k) {
                    char c = lineStart[k];
                    if (c != '|' && c != '-' && c != ':' && c != ' ' && c != '\t') {
                        isSep = FALSE;
                        break;
                    }
                }
                if (isSep) continue;

                {
                    char cells[8][96];
                    int colCount = 0;
                    const char* s = lineStart + 1;
                    const char* end = lineStart + lineLen;
                    int rowH = bodyLineH + 6;
                    if (y + rowH > maxY && y > pageTopY + mTop + 4) {
                        p = lineStart;
                        break;
                    }
                    while (s < end && colCount < 8) {
                        const char* bar = (const char*)memchr(s, '|', (size_t)(end - s));
                        const char* cEnd = bar ? bar : end;
                        while (s < cEnd && (*s == ' ' || *s == '\t')) ++s;
                        while (cEnd > s && (cEnd[-1] == ' ' || cEnd[-1] == '\t')) --cEnd;
                        if (bar || cEnd > s) {
                            clean_inline_md(s, (size_t)(cEnd - s), cells[colCount], sizeof(cells[colCount]),
                                            pageNotes, &pageNoteCount, &inlineFnSeq);
                            ++colCount;
                        }
                        if (!bar) break;
                        s = bar + 1;
                    }
                    if (pageVisible && colCount > 0) {
                        int colW = availW / colCount;
                        int ci;
                        HPEN hOldPen = (HPEN)SelectObject(hdc, hRulePen);
                        SelectObject(hdc, fonts->hBody);
                        SetTextColor(hdc, RGB(28, 34, 46));
                        for (ci = 0; ci < colCount; ++ci) {
                            RECT rCell;
                            rCell.left = contentLeft + ci * colW;
                            rCell.right = (ci == colCount - 1) ? contentRight : (rCell.left + colW);
                            rCell.top = y;
                            rCell.bottom = y + rowH;
                            Rectangle(hdc, rCell.left, rCell.top, rCell.right, rCell.bottom);
                            rCell.left += 4; rCell.right -= 4;
                            DrawTextA(hdc, cells[ci], -1, &rCell, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
                        }
                        SelectObject(hdc, hOldPen);
                    }
                    y += rowH - 1;
                    continue;
                }
            }

            /* Blockquote (> text) */
            if (lineLen >= 2 && lineStart[0] == '>' && (lineStart[1] == ' ' || lineStart[1] == '\t')) {
                char clean[1024];
                RECT rQ;
                int h;
                clean_inline_md(lineStart + 2, lineLen - 2, clean, sizeof(clean),
                                pageNotes, &pageNoteCount, &inlineFnSeq);
                SelectObject(hdc, fonts->hItalic);
                SetTextColor(hdc, RGB(65, 76, 94));
                rQ.left = contentLeft + 12;
                rQ.right = contentRight - 4;
                rQ.top = y; rQ.bottom = maxY;
                h = DrawTextA(hdc, clean, -1, &rQ, DT_CALCRECT | DT_LEFT | DT_WORDBREAK);
                if (h < bodyLineH) h = bodyLineH;
                if (y + h + 4 > maxY && y > pageTopY + mTop + 4) {
                    p = lineStart;
                    break;
                }
                if (pageVisible) {
                    RECT rBg;
                    HPEN hOldPen;
                    rBg.left = contentLeft + 2; rBg.right = contentRight;
                    rBg.top = y - 1; rBg.bottom = y + h + 2;
                    FillRect(hdc, &rBg, hQuoteBrush);
                    hOldPen = (HPEN)SelectObject(hdc, hAccentPen);
                    MoveToEx(hdc, contentLeft + 3, y - 1, NULL);
                    LineTo(hdc, contentLeft + 3, y + h + 2);
                    SelectObject(hdc, hOldPen);
                    rQ.left = contentLeft + 12; rQ.right = contentRight - 4;
                    rQ.top = y; rQ.bottom = y + h + 2;
                    DrawTextA(hdc, clean, -1, &rQ, DT_LEFT | DT_WORDBREAK);
                }
                y += h + 3;
                continue;
            }

            /* Bullet list item (- or * ) */
            if (lineLen >= 2 && (lineStart[0] == '-' || lineStart[0] == '*') && lineStart[1] == ' ') {
                char clean[1024];
                RECT rItem;
                int h;
                clean_inline_md(lineStart + 2, lineLen - 2, clean, sizeof(clean),
                                pageNotes, &pageNoteCount, &inlineFnSeq);
                SelectObject(hdc, fonts->hBody);
                SetTextColor(hdc, RGB(26, 32, 44));
                rItem.left = contentLeft + 14;
                rItem.right = contentRight;
                rItem.top = y; rItem.bottom = maxY;
                h = DrawTextA(hdc, clean, -1, &rItem, DT_CALCRECT | DT_LEFT | DT_WORDBREAK);
                if (h < bodyLineH) h = bodyLineH;
                if (y + h > maxY && y > pageTopY + mTop + 4) {
                    p = lineStart;
                    break;
                }
                if (pageVisible) {
                    RECT rBul;
                    rBul.left = contentLeft + 4; rBul.right = contentLeft + 14;
                    rBul.top = y; rBul.bottom = y + bodyLineH;
                    DrawTextA(hdc, "\x95", 1, &rBul, DT_LEFT | DT_SINGLELINE);
                    rItem.left = contentLeft + 14; rItem.right = contentRight;
                    rItem.top = y; rItem.bottom = y + h + 2;
                    DrawTextA(hdc, clean, -1, &rItem, DT_LEFT | DT_WORDBREAK);
                }
                y += h + 2;
                continue;
            }

            /* Regular body paragraph line */
            {
                char clean[1024];
                RECT rPara;
                int h;
                clean_inline_md(lineStart, lineLen, clean, sizeof(clean),
                                pageNotes, &pageNoteCount, &inlineFnSeq);
                SelectObject(hdc, fonts->hBody);
                SetTextColor(hdc, RGB(26, 32, 44));
                rPara.left = contentLeft;
                rPara.right = contentRight;
                rPara.top = y; rPara.bottom = maxY;
                h = DrawTextA(hdc, clean, -1, &rPara, DT_CALCRECT | DT_LEFT | DT_WORDBREAK);
                if (h < bodyLineH) h = bodyLineH;
                if (y + h > maxY && y > pageTopY + mTop + 4) {
                    p = lineStart;
                    break;
                }
                if (pageVisible) {
                    rPara.left = contentLeft; rPara.right = contentRight;
                    rPara.top = y; rPara.bottom = y + h + 2;
                    DrawTextA(hdc, clean, -1, &rPara, DT_LEFT | DT_WORDBREAK);
                }
                y += h + 2;
            }
            (void)nextP;
        }

        /* Bottom-of-page footnotes & running footer */
        if (pageVisible) {
            if (pageNoteCount > 0) {
                int fnLineH = metaLineH + 1;
                int fnTop = maxY - (pageNoteCount * fnLineH) - 4;
                int fi;
                HPEN hOldPen;
                if (fnTop < y + 4) fnTop = y + 4;
                hOldPen = (HPEN)SelectObject(hdc, hRulePen);
                MoveToEx(hdc, contentLeft, fnTop - 3, NULL);
                LineTo(hdc, contentLeft + availW / 3, fnTop - 3);
                SelectObject(hdc, hOldPen);
                SelectObject(hdc, fonts->hMeta);
                SetTextColor(hdc, RGB(65, 75, 90));
                for (fi = 0; fi < pageNoteCount; ++fi) {
                    RECT rFn;
                    rFn.left = contentLeft;
                    rFn.right = contentRight;
                    rFn.top = fnTop + fi * fnLineH;
                    rFn.bottom = rFn.top + fnLineH;
                    DrawTextA(hdc, pageNotes[fi], -1, &rFn, DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
            }

            {
                RECT rFtr;
                char ftr[160];
                SelectObject(hdc, fonts->hMeta);
                SetTextColor(hdc, RGB(105, 114, 128));
                rFtr.left = contentLeft;
                rFtr.right = contentRight;
                rFtr.top = pageTopY + pageH - (mBottom / 2) - (metaLineH / 2);
                if (rFtr.top < maxY + 3) rFtr.top = maxY + 3;
                rFtr.bottom = pageTopY + pageH - 4;

                if (ps->footerLeft[0]) {
                    expand_hf_token_total(ps->footerLeft, effectiveTitle, pageNum, knownTotalPages, ftr, sizeof(ftr));
                    DrawTextA(hdc, ftr, -1, &rFtr, DT_LEFT | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
                if (ps->footerCenter[0]) {
                    expand_hf_token_total(ps->footerCenter, effectiveTitle, pageNum, knownTotalPages, ftr, sizeof(ftr));
                    DrawTextA(hdc, ftr, -1, &rFtr, DT_CENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
                if (ps->footerRight[0]) {
                    expand_hf_token_total(ps->footerRight, effectiveTitle, pageNum, knownTotalPages, ftr, sizeof(ftr));
                    DrawTextA(hdc, ftr, -1, &rFtr, DT_RIGHT | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
            }
        }

        if (*p) ++pageNum;
    } while (*p && pageNum <= 250);

    if (drawPass) {
        DeleteObject(hWhiteBrush);
        DeleteObject(hShadowBrush);
        DeleteObject(hCodeBrush);
        DeleteObject(hQuoteBrush);
        DeleteObject(hBorderPen);
        DeleteObject(hRulePen);
        DeleteObject(hAccentPen);
    }

    if (outPageCount) *outPageCount = pageNum;
    return deskPad * 2 + pageNum * pageH + (pageNum - 1) * pageGap;
}

int folio_render_preview_gdi(HDC hdc, const RECT* clientRc, int scrollY,
                             const char* docTitle, const char* sourceDir,
                             const char* text, const FolioPageSetup* ps,
                             int* outPageCount) {
    PreviewMeta meta;
    PreviewFonts fonts;
    FolioGdiPlusCtx gp;
    const char* bodyStart;
    int paneW = clientRc->right - clientRc->left;
    int pageW = paneW - 28;
    int totalPages = 1;
    int totalH;
    HFONT hOldFont;
    HBRUSH hDeskBrush;

    if (pageW < 180) pageW = 180;
    if (pageW > 560) pageW = 560;

    ZeroMemory(&fonts, sizeof(fonts));
    ZeroMemory(&gp, sizeof(gp));
    bodyStart = parse_yaml_frontmatter(text, &meta);
    create_preview_fonts(&fonts, pageW);
    hOldFont = (HFONT)SelectObject(hdc, fonts.hBody);

    /* Fill desk background */
    hDeskBrush = CreateSolidBrush(RGB(216, 221, 228));
    FillRect(hdc, clientRc, hDeskBrush);
    DeleteObject(hDeskBrush);

    /* Pass 1: fast dry-run to compute exact page count for {pages} header/footer token */
    run_preview_pass(hdc, clientRc, scrollY, docTitle, sourceDir, bodyStart, &meta,
                     ps, &fonts, NULL, FALSE, 0, &totalPages);

    /* Pass 2: draw visible paper sheets only (zero persistent bitmap RAM) */
    totalH = run_preview_pass(hdc, clientRc, scrollY, docTitle, sourceDir, bodyStart, &meta,
                              ps, &fonts, &gp, TRUE, totalPages, &totalPages);

    gdiplus_shutdown_and_free(&gp);
    SelectObject(hdc, hOldFont);
    destroy_preview_fonts(&fonts);
    if (outPageCount) *outPageCount = totalPages;
    return totalH;
}

