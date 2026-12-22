// Folio (Win32 Edition) — Windows 95 through Windows 11
// Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
// SPDX-License-Identifier: GPL-3.0-or-later

#ifndef FOLIO_PIPELINE_WIN32_H
#define FOLIO_PIPELINE_WIN32_H

#include <windows.h>

typedef struct FolioPageSetup {
    /* Margins in thousandths of an inch (matches Win32 PAGESETUPDLG rtMargin) */
    LONG marginLeft;
    LONG marginTop;
    LONG marginRight;
    LONG marginBottom;

    char headerLeft[128];
    char headerCenter[128];
    char headerRight[128];
    char footerLeft[128];
    char footerCenter[128];
    char footerRight[128];
    BOOL suppressFirstHeader;
} FolioPageSetup;

typedef enum FolioAsyncKind {
    FOLIO_JOB_IMPORT = 1,
    FOLIO_JOB_EXPORT = 2,
    FOLIO_JOB_PREVIEW_PDF = 3
} FolioAsyncKind;

typedef struct FolioPipeResult {
    FolioAsyncKind kind;
    BOOL success;
    char sourcePath[MAX_PATH];
    char outputPath[MAX_PATH];
    char statusMsg[256];
    char* textBuffer; /* HeapAlloc'd UTF-8/ANSI text for imports; caller frees */
} FolioPipeResult;

void folio_init_default_page_setup(FolioPageSetup* ps);

/* Synchronous native file I/O (Windows 95+ safe) */
BOOL folio_is_native_text_ext(const char* path);
BOOL folio_read_text_file(const char* path, char** outBuf, DWORD* outLen, char* errBuf, size_t errCap);
BOOL folio_write_text_file_safe(const char* path, const char* data, DWORD len, char* errBuf, size_t errCap);

/* Non-blocking CreateProcessA + CreatePipe background jobs posting WM_FOLIO_PIPE_DONE */
BOOL folio_import_async(HWND notifyHwnd, const char* sourcePath);
BOOL folio_export_async(HWND notifyHwnd, const char* markdownText, const char* outputPath,
                        const char* formatExt, const char* sourceDir,
                        const FolioPageSetup* ps, BOOL openAfter);

void folio_free_pipe_result(FolioPipeResult* res);

/* Native Windows 95+ GDI Printer (works with zero external tools installed) */
BOOL folio_print_gdi(HWND ownerHwnd, const char* docTitle, const char* sourceDir,
                     const char* text, const FolioPageSetup* ps);

/* Live in-window GDI page preview (zero PDFs, zero persistent bitmap RAM, Win95-11) */
int folio_render_preview_gdi(HDC hdc, const RECT* clientRc, int scrollY,
                             const char* docTitle, const char* sourceDir,
                             const char* text, const FolioPageSetup* ps,
                             int* outPageCount);

#endif /* FOLIO_PIPELINE_WIN32_H */
