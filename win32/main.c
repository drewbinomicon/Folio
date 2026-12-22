// Folio (Win32 Edition) — Windows 95 through Windows 11
// Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
// SPDX-License-Identifier: GPL-3.0-or-later

#include <windows.h>
#include <commctrl.h>
#include <commdlg.h>
#include <richedit.h>
#include <string.h>
#include <ctype.h>

#include "resource.h"
#include "pipeline_win32.h"

#define OUTLINE_WIDTH       180
#define TOOLBAR_HEIGHT      28
#define MAX_OUTLINE_ITEMS   512
#define TIMER_REFRESH_ID    1

#ifndef WM_MOUSEWHEEL
#define WM_MOUSEWHEEL       0x020A
#endif
#ifndef GET_WHEEL_DELTA_WPARAM
#define GET_WHEEL_DELTA_WPARAM(wParam) ((short)HIWORD(wParam))
#endif

#if defined(_MSC_VER) && _MSC_VER >= 1300
typedef INT_PTR FOLIO_DLGRET;
#else
typedef BOOL FOLIO_DLGRET;
#endif

typedef struct FolioAppState {
    HWND hwndMain;
    HWND hwndBtnOpen;
    HWND hwndBtnSave;
    HWND hwndBtnExport;
    HWND hwndBtnPrint;
    HWND hwndBtnImage;
    HWND hwndBtnPreview;
    HWND hwndOutline;
    HWND hwndEditor;
    HWND hwndPreview;
    HWND hwndStatus;
    HFONT hEditorFont;
    HFONT hUiFont;
    HICON hSmallIcon;
    HMODULE hRichEditDll;

    BOOL showOutline;
    BOOL showPreview;
    BOOL isDirty;
    int previewScrollY;
    int previewTotalH;
    int previewPages;
    char currentFile[MAX_PATH];
    char statusMsg[160];

    FolioPageSetup pageSetup;

    int outlineOffsets[MAX_OUTLINE_ITEMS];
    int outlineCount;
} FolioAppState;

static FolioAppState g_app;

static const char* kStarterDoc =
    "---\r\n"
    "title: Untitled Document\r\n"
    "author: Andrew D. Harris with the help of Gemini\r\n"
    "---\r\n\r\n"
    "# Introduction\r\n\r\n"
    "Welcome to **Folio (Win32 Edition)**, a barebones Markdown word processor "
    "engineered to run on every version of Windows from Windows 95 through Windows 11.\r\n\r\n"
    "## Highlights\r\n\r\n"
    "- Pure Win32 ANSI APIs with zero modern runtime dependencies\r\n"
    "- Live built-in GDI Page Preview without creating a PDF (Press F8 or click Preview)\r\n"
    "- Native GDI printing with configurable margins, headers, and footers (File -> Page Setup)\r\n"
    "- Bundled Pandoc/Typst export on modern systems (Press F5 to compile PDF)\r\n\r\n"
    "\\newpage\r\n\r\n"
    "# Page Two\r\n\r\n"
    "Use the Insert menu or keyboard shortcuts to add headings, footnotes^[Like this one], "
    "citations [@knuth1984], and tables.\r\n";

static const char* basename_of(const char* path) {
    const char* s1 = strrchr(path, '\\');
    const char* s2 = strrchr(path, '/');
    const char* p = (s1 > s2) ? s1 : s2;
    return p ? (p + 1) : path;
}

static char* get_editor_text_alloc(DWORD* outLen) {
    int len = GetWindowTextLengthA(g_app.hwndEditor);
    char* buf = (char*)HeapAlloc(GetProcessHeap(), 0, (SIZE_T)len + 2);
    if (!buf) return NULL;
    if (len > 0) {
        GetWindowTextA(g_app.hwndEditor, buf, len + 1);
    } else {
        buf[0] = '\0';
    }
    if (outLen) *outLen = (DWORD)len;
    return buf;
}

static void update_window_title(void) {
    char title[MAX_PATH + 32];
    const char* name = g_app.currentFile[0] ? basename_of(g_app.currentFile) : "Untitled.md";
    wsprintfA(title, "Folio - %s%s", name, g_app.isDirty ? " *" : "");
    SetWindowTextA(g_app.hwndMain, title);
}

static void update_status_bar(const char* text) {
    DWORD words = 0, chars = 0;
    BOOL inWord = FALSE;
    const char* p = text ? text : "";
    char part0[96];
    char part1[96];
    int mt = (int)(g_app.pageSetup.marginTop / 10);
    int ml = (int)(g_app.pageSetup.marginLeft / 10);

    while (*p) {
        unsigned char c = (unsigned char)*p;
        if (c != '\r') ++chars;
        if (isspace(c)) {
            inWord = FALSE;
        } else if (!inWord) {
            inWord = TRUE;
            ++words;
        }
        ++p;
    }

    wsprintfA(part0, " Words: %lu  |  Chars: %lu", (unsigned long)words, (unsigned long)chars);
    if (g_app.previewPages > 0) {
        wsprintfA(part1, " Margins: %d.%02d/%d.%02d in | Pages: %d",
                  mt / 100, mt % 100, ml / 100, ml % 100, g_app.previewPages);
    } else {
        wsprintfA(part1, " Margins: %d.%02d / %d.%02d in", mt / 100, mt % 100, ml / 100, ml % 100);
    }

    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 0, (LPARAM)part0);
    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 1, (LPARAM)part1);
    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
}

static void refresh_outline_and_stats(void) {
    DWORD len = 0;
    char* text = get_editor_text_alloc(&len);
    const char* p;
    BOOL inFrontmatter = FALSE;
    BOOL inFence = FALSE;

    if (!text) return;

    SendMessageA(g_app.hwndOutline, WM_SETREDRAW, FALSE, 0);
    SendMessageA(g_app.hwndOutline, LB_RESETCONTENT, 0, 0);
    g_app.outlineCount = 0;

    p = text;
    if (strncmp(p, "---\r\n", 5) == 0 || strncmp(p, "---\n", 4) == 0) {
        inFrontmatter = TRUE;
        p = strchr(p, '\n');
        if (p) ++p;
    }

    while (p && *p) {
        const char* lineStart = p;
        const char* lineEnd = strchr(p, '\n');
        size_t lineLen = lineEnd ? (size_t)(lineEnd - lineStart) : strlen(lineStart);
        while (lineLen > 0 && lineStart[lineLen - 1] == '\r') --lineLen;

        if (inFrontmatter) {
            if ((lineLen == 3 && strncmp(lineStart, "---", 3) == 0) ||
                (lineLen == 3 && strncmp(lineStart, "...", 3) == 0)) {
                inFrontmatter = FALSE;
            }
        } else if (lineLen >= 3 && (strncmp(lineStart, "```", 3) == 0 || strncmp(lineStart, "~~~", 3) == 0)) {
            inFence = !inFence;
        } else if (!inFence && lineLen > 2 && lineStart[0] == '#') {
            int level = 0;
            while (level < 6 && (size_t)level < lineLen && lineStart[level] == '#') {
                ++level;
            }
            if ((size_t)level < lineLen && lineStart[level] == ' ' &&
                g_app.outlineCount < MAX_OUTLINE_ITEMS) {
                char row[140];
                int indent = (level - 1) * 2;
                size_t copyLen = lineLen - (size_t)level - 1;
                if (indent > 10) indent = 10;
                if (copyLen > sizeof(row) - (size_t)indent - 1) {
                    copyLen = sizeof(row) - (size_t)indent - 1;
                }
                memset(row, ' ', (size_t)indent);
                CopyMemory(row + indent, lineStart + level + 1, copyLen);
                row[indent + copyLen] = '\0';

                SendMessageA(g_app.hwndOutline, LB_ADDSTRING, 0, (LPARAM)row);
                g_app.outlineOffsets[g_app.outlineCount++] = (int)(lineStart - text);
            }
        }

        p = lineEnd ? (lineEnd + 1) : NULL;
    }

    SendMessageA(g_app.hwndOutline, WM_SETREDRAW, TRUE, 0);
    InvalidateRect(g_app.hwndOutline, NULL, TRUE);

    update_status_bar(text);
    HeapFree(GetProcessHeap(), 0, text);

    if (g_app.showPreview && g_app.hwndPreview) {
        InvalidateRect(g_app.hwndPreview, NULL, FALSE);
    }
}

static void layout_children(int clientW, int clientH) {
    RECT rcStatus;
    int statusH;
    int workH;
    int outlineW = g_app.showOutline ? OUTLINE_WIDTH : 0;
    int remW = (clientW > outlineW) ? (clientW - outlineW) : 1;
    int parts[3];

    SendMessageA(g_app.hwndStatus, WM_SIZE, 0, 0);
    GetWindowRect(g_app.hwndStatus, &rcStatus);
    statusH = rcStatus.bottom - rcStatus.top;
    workH = clientH - TOOLBAR_HEIGHT - statusH;
    if (workH < 1) workH = 1;

    parts[0] = 200;
    parts[1] = 435;
    parts[2] = -1;
    SendMessageA(g_app.hwndStatus, SB_SETPARTS, 3, (LPARAM)parts);

    if (g_app.showOutline) {
        ShowWindow(g_app.hwndOutline, SW_SHOW);
        MoveWindow(g_app.hwndOutline, 0, TOOLBAR_HEIGHT, outlineW, workH, TRUE);
    } else {
        ShowWindow(g_app.hwndOutline, SW_HIDE);
    }

    if (g_app.showPreview && g_app.hwndPreview && remW >= 320) {
        int editorW = (remW * 52) / 100;
        int previewW = remW - editorW - 3;
        if (previewW < 140) previewW = 140;
        MoveWindow(g_app.hwndEditor, outlineW, TOOLBAR_HEIGHT, editorW, workH, TRUE);
        ShowWindow(g_app.hwndPreview, SW_SHOW);
        MoveWindow(g_app.hwndPreview, outlineW + editorW + 3, TOOLBAR_HEIGHT, previewW, workH, TRUE);
        InvalidateRect(g_app.hwndPreview, NULL, FALSE);
    } else {
        if (g_app.hwndPreview) ShowWindow(g_app.hwndPreview, SW_HIDE);
        MoveWindow(g_app.hwndEditor, outlineW, TOOLBAR_HEIGHT, remW, workH, TRUE);
    }
}

/* ============================================================================
 * Formatting Macros
 * ============================================================================ */

static void editor_wrap_selection(const char* prefix, const char* suffix, const char* placeholder) {
    DWORD selStart = 0, selEnd = 0;
    char* fullText;
    DWORD fullLen = 0;
    size_t pLen = strlen(prefix);
    size_t sLen = strlen(suffix);
    size_t midLen;
    char* combined;

    SendMessageA(g_app.hwndEditor, EM_GETSEL, (WPARAM)&selStart, (LPARAM)&selEnd);
    fullText = get_editor_text_alloc(&fullLen);
    if (!fullText) return;

    if (selEnd > selStart && selEnd <= fullLen) {
        midLen = (size_t)(selEnd - selStart);
        combined = (char*)HeapAlloc(GetProcessHeap(), 0, pLen + midLen + sLen + 1);
        if (combined) {
            CopyMemory(combined, prefix, pLen);
            CopyMemory(combined + pLen, fullText + selStart, midLen);
            CopyMemory(combined + pLen + midLen, suffix, sLen);
            combined[pLen + midLen + sLen] = '\0';
            SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)combined);
            HeapFree(GetProcessHeap(), 0, combined);
        }
    } else {
        midLen = strlen(placeholder);
        combined = (char*)HeapAlloc(GetProcessHeap(), 0, pLen + midLen + sLen + 1);
        if (combined) {
            CopyMemory(combined, prefix, pLen);
            CopyMemory(combined + pLen, placeholder, midLen);
            CopyMemory(combined + pLen + midLen, suffix, sLen);
            combined[pLen + midLen + sLen] = '\0';
            SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)combined);
            SendMessageA(g_app.hwndEditor, EM_SETSEL,
                         (WPARAM)(selStart + pLen), (LPARAM)(selStart + pLen + midLen));
            HeapFree(GetProcessHeap(), 0, combined);
        }
    }
    HeapFree(GetProcessHeap(), 0, fullText);
    SetFocus(g_app.hwndEditor);
}

static void editor_apply_heading(int level) {
    char prefix[12];
    int i;
    DWORD selStart = 0, selEnd = 0;
    int lineIdx, lineStart;

    if (level < 1) level = 1;
    if (level > 6) level = 6;
    for (i = 0; i < level; ++i) prefix[i] = '#';
    prefix[level] = ' ';
    prefix[level + 1] = '\0';

    SendMessageA(g_app.hwndEditor, EM_GETSEL, (WPARAM)&selStart, (LPARAM)&selEnd);
    lineIdx = (int)SendMessageA(g_app.hwndEditor, EM_LINEFROMCHAR, (WPARAM)selStart, 0);
    lineStart = (int)SendMessageA(g_app.hwndEditor, EM_LINEINDEX, (WPARAM)lineIdx, 0);
    SendMessageA(g_app.hwndEditor, EM_SETSEL, (WPARAM)lineStart, (LPARAM)lineStart);
    SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)prefix);
    SetFocus(g_app.hwndEditor);
}

/* ============================================================================
 * Dialog Procedures (Windows 95+ Modal Dialogs)
 * ============================================================================ */

static FOLIO_DLGRET CALLBACK headers_dlg_proc(HWND hDlg, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_INITDIALOG:
            SetDlgItemTextA(hDlg, IDC_HF_HEAD_LEFT,   g_app.pageSetup.headerLeft);
            SetDlgItemTextA(hDlg, IDC_HF_HEAD_CENTER, g_app.pageSetup.headerCenter);
            SetDlgItemTextA(hDlg, IDC_HF_HEAD_RIGHT,  g_app.pageSetup.headerRight);
            SetDlgItemTextA(hDlg, IDC_HF_FOOT_LEFT,   g_app.pageSetup.footerLeft);
            SetDlgItemTextA(hDlg, IDC_HF_FOOT_CENTER, g_app.pageSetup.footerCenter);
            SetDlgItemTextA(hDlg, IDC_HF_FOOT_RIGHT,  g_app.pageSetup.footerRight);
            CheckDlgButton(hDlg, IDC_HF_SUPPRESS_FIRST,
                           g_app.pageSetup.suppressFirstHeader ? BST_CHECKED : BST_UNCHECKED);
            return TRUE;

        case WM_COMMAND:
            if (LOWORD(wParam) == IDOK) {
                GetDlgItemTextA(hDlg, IDC_HF_HEAD_LEFT,   g_app.pageSetup.headerLeft,   sizeof(g_app.pageSetup.headerLeft));
                GetDlgItemTextA(hDlg, IDC_HF_HEAD_CENTER, g_app.pageSetup.headerCenter, sizeof(g_app.pageSetup.headerCenter));
                GetDlgItemTextA(hDlg, IDC_HF_HEAD_RIGHT,  g_app.pageSetup.headerRight,  sizeof(g_app.pageSetup.headerRight));
                GetDlgItemTextA(hDlg, IDC_HF_FOOT_LEFT,   g_app.pageSetup.footerLeft,   sizeof(g_app.pageSetup.footerLeft));
                GetDlgItemTextA(hDlg, IDC_HF_FOOT_CENTER, g_app.pageSetup.footerCenter, sizeof(g_app.pageSetup.footerCenter));
                GetDlgItemTextA(hDlg, IDC_HF_FOOT_RIGHT,  g_app.pageSetup.footerRight,  sizeof(g_app.pageSetup.footerRight));
                g_app.pageSetup.suppressFirstHeader =
                    (IsDlgButtonChecked(hDlg, IDC_HF_SUPPRESS_FIRST) == BST_CHECKED);
                EndDialog(hDlg, IDOK);
                return TRUE;
            }
            if (LOWORD(wParam) == IDCANCEL) {
                EndDialog(hDlg, IDCANCEL);
                return TRUE;
            }
            break;
    }
    return FALSE;
}

static FOLIO_DLGRET CALLBACK citation_dlg_proc(HWND hDlg, UINT msg, WPARAM wParam, LPARAM lParam) {
    static char* s_outKey = NULL;
    switch (msg) {
        case WM_INITDIALOG:
            s_outKey = (char*)lParam;
            SetDlgItemTextA(hDlg, IDC_CITE_KEY, "author2026");
            return TRUE;
        case WM_COMMAND:
            if (LOWORD(wParam) == IDOK) {
                if (s_outKey) GetDlgItemTextA(hDlg, IDC_CITE_KEY, s_outKey, 96);
                EndDialog(hDlg, IDOK);
                return TRUE;
            }
            if (LOWORD(wParam) == IDCANCEL) {
                EndDialog(hDlg, IDCANCEL);
                return TRUE;
            }
            break;
    }
    return FALSE;
}

static FOLIO_DLGRET CALLBACK about_dlg_proc(HWND hDlg, UINT msg, WPARAM wParam, LPARAM lParam) {
    if (msg == WM_INITDIALOG) return TRUE;
    if (msg == WM_COMMAND && (LOWORD(wParam) == IDOK || LOWORD(wParam) == IDCANCEL)) {
        EndDialog(hDlg, IDOK);
        return TRUE;
    }
    return FALSE;
}

/* ============================================================================
 * File, Page Setup, Print & Export Commands
 * ============================================================================ */

static BOOL confirm_discard_if_dirty(void) {
    if (!g_app.isDirty) return TRUE;
    return (MessageBoxA(g_app.hwndMain, "Discard unsaved changes?", "Folio",
                        MB_YESNO | MB_ICONQUESTION) == IDYES);
}

static void cmd_open_file(void) {
    OPENFILENAMEA ofn;
    char path[MAX_PATH] = "";
    char err[160];

    if (!confirm_discard_if_dirty()) return;

    ZeroMemory(&ofn, sizeof(ofn));
    ofn.lStructSize = sizeof(ofn);
    ofn.hwndOwner = g_app.hwndMain;
    ofn.lpstrFilter =
        "Markdown & Text (*.md;*.txt;*.tex;*.bib;*.ris)\0*.md;*.markdown;*.txt;*.tex;*.bib;*.ris\0"
        "Office & Legacy (*.docx;*.odt;*.rtf;*.html;*.doc)\0*.docx;*.odt;*.rtf;*.html;*.doc\0"
        "All Files (*.*)\0*.*\0";
    ofn.lpstrFile = path;
    ofn.nMaxFile = sizeof(path);
    ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST;

    if (!GetOpenFileNameA(&ofn)) return;

    if (folio_is_native_text_ext(path)) {
        char* content = NULL;
        DWORD len = 0;
        if (folio_read_text_file(path, &content, &len, err, sizeof(err))) {
            SetWindowTextA(g_app.hwndEditor, content);
            HeapFree(GetProcessHeap(), 0, content);
            lstrcpynA(g_app.currentFile, path, sizeof(g_app.currentFile));
            g_app.isDirty = FALSE;
            lstrcpynA(g_app.statusMsg, "Loaded native file", sizeof(g_app.statusMsg));
            update_window_title();
            refresh_outline_and_stats();
        } else {
            MessageBoxA(g_app.hwndMain, err, "Open Failed", MB_OK | MB_ICONERROR);
        }
    } else {
        lstrcpynA(g_app.statusMsg, "Importing via external CLI...", sizeof(g_app.statusMsg));
        SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
        folio_import_async(g_app.hwndMain, path);
    }
}

static BOOL cmd_save_file(BOOL saveAs) {
    char path[MAX_PATH];
    char err[160];
    DWORD len = 0;
    char* text;

    lstrcpynA(path, g_app.currentFile, sizeof(path));
    if (saveAs || path[0] == '\0') {
        OPENFILENAMEA ofn;
        ZeroMemory(&ofn, sizeof(ofn));
        if (path[0] == '\0') lstrcpyA(path, "document.md");
        ofn.lStructSize = sizeof(ofn);
        ofn.hwndOwner = g_app.hwndMain;
        ofn.lpstrFilter = "Markdown (*.md)\0*.md\0Text (*.txt)\0*.txt\0All Files (*.*)\0*.*\0";
        ofn.lpstrDefExt = "md";
        ofn.lpstrFile = path;
        ofn.nMaxFile = sizeof(path);
        ofn.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST;
        if (!GetSaveFileNameA(&ofn)) return FALSE;
    }

    text = get_editor_text_alloc(&len);
    if (!text) return FALSE;
    if (!folio_write_text_file_safe(path, text, len, err, sizeof(err))) {
        HeapFree(GetProcessHeap(), 0, text);
        MessageBoxA(g_app.hwndMain, err, "Save Failed", MB_OK | MB_ICONERROR);
        return FALSE;
    }
    HeapFree(GetProcessHeap(), 0, text);

    lstrcpynA(g_app.currentFile, path, sizeof(g_app.currentFile));
    g_app.isDirty = FALSE;
    lstrcpynA(g_app.statusMsg, "Saved", sizeof(g_app.statusMsg));
    update_window_title();
    refresh_outline_and_stats();
    return TRUE;
}

static void cmd_page_setup(void) {
    PAGESETUPDLGA psd;
    ZeroMemory(&psd, sizeof(psd));
    psd.lStructSize = sizeof(psd);
    psd.hwndOwner = g_app.hwndMain;
    psd.Flags = PSD_MARGINS | PSD_INTHOUSANDTHSOFINCHES;
    psd.rtMargin.left   = g_app.pageSetup.marginLeft;
    psd.rtMargin.top    = g_app.pageSetup.marginTop;
    psd.rtMargin.right  = g_app.pageSetup.marginRight;
    psd.rtMargin.bottom = g_app.pageSetup.marginBottom;

    if (PageSetupDlgA(&psd)) {
        g_app.pageSetup.marginLeft   = psd.rtMargin.left;
        g_app.pageSetup.marginTop    = psd.rtMargin.top;
        g_app.pageSetup.marginRight  = psd.rtMargin.right;
        g_app.pageSetup.marginBottom = psd.rtMargin.bottom;
        lstrcpynA(g_app.statusMsg, "Page margins updated", sizeof(g_app.statusMsg));
        refresh_outline_and_stats();
    }
}

static void get_parent_dir(const char* path, char* outDir, size_t cap) {
    const char* s1 = strrchr(path, '\\');
    const char* s2 = strrchr(path, '/');
    const char* p = (s1 > s2) ? s1 : s2;
    size_t n;
    if (!p || cap == 0) {
        if (cap > 0) outDir[0] = '\0';
        return;
    }
    n = (size_t)(p - path);
    if (n >= cap) n = cap - 1;
    CopyMemory(outDir, path, n);
    outDir[n] = '\0';
}

static void cmd_insert_image(void) {
    OPENFILENAMEA ofn;
    char imgPath[MAX_PATH] = "";
    char docDir[MAX_PATH] = "";
    char relPath[MAX_PATH];
    char caption[128];
    char snippet[MAX_PATH + 180];
    const char* base;
    const char* dot;
    size_t i, capLen;

    ZeroMemory(&ofn, sizeof(ofn));
    ofn.lStructSize = sizeof(ofn);
    ofn.hwndOwner = g_app.hwndMain;
    ofn.lpstrFilter =
        "Images (*.png;*.jpg;*.jpeg;*.gif;*.bmp;*.tif;*.tiff;*.wmf;*.emf;*.svg;*.webp)\0"
        "*.png;*.jpg;*.jpeg;*.gif;*.bmp;*.tif;*.tiff;*.wmf;*.emf;*.svg;*.webp\0"
        "All Files (*.*)\0*.*\0";
    ofn.lpstrFile = imgPath;
    ofn.nMaxFile = sizeof(imgPath);
    ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST;

    if (!GetOpenFileNameA(&ofn)) return;

    /* Prefer relative path when image resides under the saved document's folder */
    if (g_app.currentFile[0]) {
        get_parent_dir(g_app.currentFile, docDir, sizeof(docDir));
    }
    if (docDir[0]) {
        size_t dLen = strlen(docDir);
        BOOL samePrefix = TRUE;
        for (i = 0; i < dLen; ++i) {
            if (tolower((unsigned char)docDir[i]) != tolower((unsigned char)imgPath[i])) {
                samePrefix = FALSE;
                break;
            }
        }
        if (samePrefix && (imgPath[dLen] == '\\' || imgPath[dLen] == '/')) {
            lstrcpynA(relPath, imgPath + dLen + 1, sizeof(relPath));
        } else {
            lstrcpynA(relPath, imgPath, sizeof(relPath));
        }
    } else {
        lstrcpynA(relPath, imgPath, sizeof(relPath));
    }

    /* Pandoc/LaTeX/Typst expect forward slashes in Markdown image paths */
    for (i = 0; relPath[i] != '\0'; ++i) {
        if (relPath[i] == '\\') relPath[i] = '/';
    }

    base = basename_of(imgPath);
    dot = strrchr(base, '.');
    capLen = dot ? (size_t)(dot - base) : strlen(base);
    if (capLen >= sizeof(caption)) capLen = sizeof(caption) - 1;
    for (i = 0; i < capLen; ++i) {
        char c = base[i];
        caption[i] = (c == '_' || c == '-') ? ' ' : c;
    }
    caption[capLen] = '\0';
    if (!caption[0]) lstrcpynA(caption, "Figure", sizeof(caption));

    wsprintfA(snippet, "\r\n![%s](%s){width=80%%}\r\n", caption, relPath);
    SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)snippet);
    SetFocus(g_app.hwndEditor);
    lstrcpynA(g_app.statusMsg, "Inserted image link", sizeof(g_app.statusMsg));
    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
}

static void cmd_insert_footnote(void) {
    /* Zero extra persistent RAM: insert [^n] at caret and [^n]: at bottom of current page */
    DWORD selStart = 0, selEnd = 0, fullLen = 0;
    char* text;
    int n = 1;
    char probe[16];
    char refTok[16];
    char defTok[32];
    const char* pb;
    int defPos;

    SendMessageA(g_app.hwndEditor, EM_GETSEL, (WPARAM)&selStart, (LPARAM)&selEnd);
    text = get_editor_text_alloc(&fullLen);
    if (!text) return;

    while (n < 999) {
        wsprintfA(probe, "[^%d]", n);
        if (!strstr(text, probe)) break;
        ++n;
    }
    HeapFree(GetProcessHeap(), 0, text);

    wsprintfA(refTok, "[^%d]", n);
    SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)refTok);

    text = get_editor_text_alloc(&fullLen);
    if (!text) return;
    pb = strstr(text + ((selStart + strlen(refTok) <= fullLen) ? (selStart + strlen(refTok)) : fullLen), "\\newpage");
    defPos = pb ? (int)(pb - text) : (int)fullLen;
    HeapFree(GetProcessHeap(), 0, text);

    wsprintfA(defTok, "\r\n\r\n[^%d]: ", n);
    SendMessageA(g_app.hwndEditor, EM_SETSEL, (WPARAM)defPos, (LPARAM)defPos);
    SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)defTok);
    SendMessageA(g_app.hwndEditor, EM_SCROLLCARET, 0, 0);
    SetFocus(g_app.hwndEditor);
    wsprintfA(g_app.statusMsg, "Inserted bottom-of-page footnote [^%d]", n);
    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
}

static void cmd_adjust_image_width(int deltaPct) {
    DWORD selStart = 0, selEnd = 0, fullLen = 0;
    int lineIdx, lineStart, lineLen;
    char* text;
    char line[MAX_PATH + 256];
    char updated[MAX_PATH + 280];
    char* wPos;
    int pct = 80;

    SendMessageA(g_app.hwndEditor, EM_GETSEL, (WPARAM)&selStart, (LPARAM)&selEnd);
    lineIdx = (int)SendMessageA(g_app.hwndEditor, EM_LINEFROMCHAR, (WPARAM)selStart, 0);
    lineStart = (int)SendMessageA(g_app.hwndEditor, EM_LINEINDEX, (WPARAM)lineIdx, 0);
    text = get_editor_text_alloc(&fullLen);
    if (!text || lineStart < 0 || (DWORD)lineStart >= fullLen) {
        if (text) HeapFree(GetProcessHeap(), 0, text);
        return;
    }

    lineLen = 0;
    while (text[lineStart + lineLen] && text[lineStart + lineLen] != '\r' &&
           text[lineStart + lineLen] != '\n' && lineLen < (int)sizeof(line) - 1) {
        line[lineLen] = text[lineStart + lineLen];
        ++lineLen;
    }
    line[lineLen] = '\0';
    HeapFree(GetProcessHeap(), 0, text);

    if (!strstr(line, "![") || !strstr(line, "](")) {
        lstrcpynA(g_app.statusMsg, "Place cursor on a ![Caption](path) line to resize", sizeof(g_app.statusMsg));
        SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
        return;
    }

    wPos = strstr(line, "width=");
    if (wPos) {
        char* numP = wPos + 6;
        char* endP = numP;
        int val = 0;
        while (*endP >= '0' && *endP <= '9') {
            val = val * 10 + (*endP - '0');
            ++endP;
        }
        if (val > 0) pct = val;
        if (*endP == '%') ++endP;
        pct += deltaPct;
        if (pct < 15) pct = 15;
        if (pct > 100) pct = 100;
        *numP = '\0';
        wsprintfA(updated, "%s%d%%%s", line, pct, endP);
    } else {
        char* closeP = strrchr(line, ')');
        if (!closeP) return;
        pct = 80 + deltaPct;
        if (pct < 15) pct = 15;
        if (pct > 100) pct = 100;
        *(closeP + 1) = '\0';
        wsprintfA(updated, "%s{width=%d%%}", line, pct);
    }

    SendMessageA(g_app.hwndEditor, EM_SETSEL, (WPARAM)lineStart, (LPARAM)(lineStart + lineLen));
    SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)updated);
    wsprintfA(g_app.statusMsg, "Image width set to %d%%", pct);
    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
    SetFocus(g_app.hwndEditor);
}

static void cmd_export_format(const char* ext, const char* filter, BOOL previewTemp) {
    char outPath[MAX_PATH] = "";
    char srcDir[MAX_PATH] = "";
    DWORD len = 0;
    char* text;

    if (previewTemp) {
        char tempDir[MAX_PATH];
        GetTempPathA(sizeof(tempDir), tempDir);
        wsprintfA(outPath, "%sfolio_preview.pdf", tempDir);
    } else {
        OPENFILENAMEA ofn;
        ZeroMemory(&ofn, sizeof(ofn));
        wsprintfA(outPath, "document.%s", ext);
        ofn.lStructSize = sizeof(ofn);
        ofn.hwndOwner = g_app.hwndMain;
        ofn.lpstrFilter = filter;
        ofn.lpstrDefExt = ext;
        ofn.lpstrFile = outPath;
        ofn.nMaxFile = sizeof(outPath);
        ofn.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST;
        if (!GetSaveFileNameA(&ofn)) return;
    }

    if (g_app.currentFile[0]) {
        get_parent_dir(g_app.currentFile, srcDir, sizeof(srcDir));
    }

    text = get_editor_text_alloc(&len);
    if (!text) return;

    lstrcpynA(g_app.statusMsg, previewTemp ? "Compiling PDF..." : "Exporting...",
              sizeof(g_app.statusMsg));
    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
    folio_export_async(g_app.hwndMain, text, outPath, ext, srcDir, &g_app.pageSetup, previewTemp);
    HeapFree(GetProcessHeap(), 0, text);
}

static void show_export_popup_menu(HWND hwnd) {
    HMENU hPopup = CreatePopupMenu();
    RECT rcBtn;
    if (!hPopup) return;
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_DOCX, "Word Document (.docx)...");
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_ODT,  "OpenDocument (.odt)...");
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_RTF,  "Rich Text Format (.rtf)...");
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_HTML, "HTML Document (.html)...");
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_EPUB, "EPUB E-Book (.epub)...");
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_TEX,  "LaTeX Source (.tex)...");
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_TXT,  "Plain Text (.txt)...");
    AppendMenuA(hPopup, MF_SEPARATOR, 0, NULL);
    AppendMenuA(hPopup, MF_STRING, IDM_FILE_EXPORT_PDF,  "PDF Document (.pdf)...");

    GetWindowRect(g_app.hwndBtnExport, &rcBtn);
    TrackPopupMenu(hPopup, TPM_LEFTALIGN | TPM_TOPALIGN, rcBtn.left, rcBtn.bottom, 0, hwnd, NULL);
    DestroyMenu(hPopup);
}

/* ============================================================================
 * Built-In Native GDI Page Preview Pane (Zero PDFs, Zero Persistent RAM)
 * ============================================================================ */

static void preview_sync_scrollbar(HWND hwnd, int viewH) {
    SCROLLINFO si;
    int maxScroll = g_app.previewTotalH - viewH;
    if (maxScroll < 0) maxScroll = 0;
    if (g_app.previewScrollY > maxScroll) g_app.previewScrollY = maxScroll;
    if (g_app.previewScrollY < 0) g_app.previewScrollY = 0;

    ZeroMemory(&si, sizeof(si));
    si.cbSize = sizeof(si);
    si.fMask = SIF_RANGE | SIF_PAGE | SIF_POS;
    si.nMin = 0;
    si.nMax = (g_app.previewTotalH > 0) ? (g_app.previewTotalH - 1) : 0;
    si.nPage = (UINT)((viewH > 0) ? viewH : 1);
    si.nPos = g_app.previewScrollY;
    SetScrollInfo(hwnd, SB_VERT, &si, TRUE);
}

static void preview_scroll_to(HWND hwnd, int nextY) {
    RECT rc;
    int viewH, maxScroll;
    GetClientRect(hwnd, &rc);
    viewH = rc.bottom - rc.top;
    maxScroll = g_app.previewTotalH - viewH;
    if (maxScroll < 0) maxScroll = 0;
    if (nextY < 0) nextY = 0;
    if (nextY > maxScroll) nextY = maxScroll;
    if (nextY != g_app.previewScrollY) {
        g_app.previewScrollY = nextY;
        preview_sync_scrollbar(hwnd, viewH);
        InvalidateRect(hwnd, NULL, FALSE);
    }
}

static LRESULT CALLBACK preview_wnd_proc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_ERASEBKGND:
            return 1;

        case WM_LBUTTONDOWN:
            SetFocus(hwnd);
            return 0;

        case WM_SIZE: {
            RECT rc;
            GetClientRect(hwnd, &rc);
            preview_sync_scrollbar(hwnd, rc.bottom - rc.top);
            InvalidateRect(hwnd, NULL, FALSE);
            return 0;
        }

        case WM_VSCROLL: {
            RECT rc;
            int viewH;
            SCROLLINFO si;
            GetClientRect(hwnd, &rc);
            viewH = rc.bottom - rc.top;
            if (viewH < 32) viewH = 32;

            ZeroMemory(&si, sizeof(si));
            si.cbSize = sizeof(si);
            si.fMask = SIF_TRACKPOS;
            GetScrollInfo(hwnd, SB_VERT, &si);

            switch (LOWORD(wParam)) {
                case SB_LINEUP:        preview_scroll_to(hwnd, g_app.previewScrollY - 36); break;
                case SB_LINEDOWN:      preview_scroll_to(hwnd, g_app.previewScrollY + 36); break;
                case SB_PAGEUP:        preview_scroll_to(hwnd, g_app.previewScrollY - (viewH - 24)); break;
                case SB_PAGEDOWN:      preview_scroll_to(hwnd, g_app.previewScrollY + (viewH - 24)); break;
                case SB_TOP:           preview_scroll_to(hwnd, 0); break;
                case SB_BOTTOM:        preview_scroll_to(hwnd, g_app.previewTotalH); break;
                case SB_THUMBTRACK:
                case SB_THUMBPOSITION: preview_scroll_to(hwnd, si.nTrackPos); break;
            }
            return 0;
        }

        case WM_MOUSEWHEEL: {
            int delta = GET_WHEEL_DELTA_WPARAM(wParam);
            preview_scroll_to(hwnd, g_app.previewScrollY - (delta * 48) / 120);
            return 0;
        }

        case WM_KEYDOWN: {
            RECT rc;
            int viewH;
            GetClientRect(hwnd, &rc);
            viewH = rc.bottom - rc.top;
            switch (wParam) {
                case VK_UP:    preview_scroll_to(hwnd, g_app.previewScrollY - 36); return 0;
                case VK_DOWN:  preview_scroll_to(hwnd, g_app.previewScrollY + 36); return 0;
                case VK_PRIOR: preview_scroll_to(hwnd, g_app.previewScrollY - (viewH - 24)); return 0;
                case VK_NEXT:  preview_scroll_to(hwnd, g_app.previewScrollY + (viewH - 24)); return 0;
                case VK_HOME:  preview_scroll_to(hwnd, 0); return 0;
                case VK_END:   preview_scroll_to(hwnd, g_app.previewTotalH); return 0;
            }
            break;
        }

        case WM_PAINT: {
            PAINTSTRUCT ps;
            HDC hdc = BeginPaint(hwnd, &ps);
            RECT rc;
            int w, h;
            GetClientRect(hwnd, &rc);
            w = rc.right - rc.left;
            h = rc.bottom - rc.top;
            if (w > 0 && h > 0) {
                DWORD len = 0;
                char* text = get_editor_text_alloc(&len);
                char srcDir[MAX_PATH] = "";
                const char* docTitle = g_app.currentFile[0] ? basename_of(g_app.currentFile) : "Untitled";
                int prevPages = g_app.previewPages;
                int pages = 1;
                int totalH;
                HDC hMemDc = CreateCompatibleDC(hdc);
                HBITMAP hBmp = hMemDc ? CreateCompatibleBitmap(hdc, w, h) : NULL;

                if (g_app.currentFile[0]) {
                    get_parent_dir(g_app.currentFile, srcDir, sizeof(srcDir));
                }

                if (hMemDc && hBmp) {
                    HBITMAP hOldBmp = (HBITMAP)SelectObject(hMemDc, hBmp);
                    totalH = folio_render_preview_gdi(hMemDc, &rc, g_app.previewScrollY,
                                                      docTitle, srcDir, text ? text : "",
                                                      &g_app.pageSetup, &pages);
                    BitBlt(hdc, 0, 0, w, h, hMemDc, 0, 0, SRCCOPY);
                    SelectObject(hMemDc, hOldBmp);
                    DeleteObject(hBmp);
                    DeleteDC(hMemDc);
                } else {
                    if (hBmp) DeleteObject(hBmp);
                    if (hMemDc) DeleteDC(hMemDc);
                    totalH = folio_render_preview_gdi(hdc, &rc, g_app.previewScrollY,
                                                      docTitle, srcDir, text ? text : "",
                                                      &g_app.pageSetup, &pages);
                }

                if (text) HeapFree(GetProcessHeap(), 0, text);
                g_app.previewTotalH = totalH;
                g_app.previewPages = pages;
                preview_sync_scrollbar(hwnd, h);

                if (pages != prevPages) {
                    DWORD slen = 0;
                    char* stext = get_editor_text_alloc(&slen);
                    if (stext) {
                        update_status_bar(stext);
                        HeapFree(GetProcessHeap(), 0, stext);
                    }
                }
            }
            EndPaint(hwnd, &ps);
            return 0;
        }
    }
    return DefWindowProcA(hwnd, msg, wParam, lParam);
}

/* ============================================================================
 * Main Window Procedure
 * ============================================================================ */

static LRESULT CALLBACK main_wnd_proc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_CREATE: {
            const char* editorClass = "EDIT";
            RECT rc;

            g_app.hwndMain = hwnd;
            g_app.showOutline = TRUE;
            g_app.showPreview = TRUE;
            g_app.previewScrollY = 0;
            g_app.previewTotalH = 0;
            g_app.previewPages = 1;
            folio_init_default_page_setup(&g_app.pageSetup);
            lstrcpynA(g_app.statusMsg, "Ready", sizeof(g_app.statusMsg));

            /* Load RICHED32.DLL (shipped with Windows 95 RTM) to bypass 64KB EDIT limit */
            g_app.hRichEditDll = LoadLibraryA("RICHED32.DLL");
            if (g_app.hRichEditDll) {
                editorClass = "RichEdit";
            }

            g_app.hUiFont = (HFONT)GetStockObject(DEFAULT_GUI_FONT);
            g_app.hEditorFont = CreateFontA(-15, 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                                            ANSI_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS,
                                            DEFAULT_QUALITY, FIXED_PITCH | FF_MODERN, "Courier New");

            /* Compact Win95-native button strip */
            g_app.hwndBtnOpen = CreateWindowExA(
                0, "BUTTON", "Open", WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON,
                4, 3, 52, 22, hwnd, (HMENU)IDC_BTN_OPEN, GetModuleHandleA(NULL), NULL);
            g_app.hwndBtnSave = CreateWindowExA(
                0, "BUTTON", "Save", WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON,
                60, 3, 52, 22, hwnd, (HMENU)IDC_BTN_SAVE, GetModuleHandleA(NULL), NULL);
            g_app.hwndBtnExport = CreateWindowExA(
                0, "BUTTON", "Export As...", WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON,
                116, 3, 78, 22, hwnd, (HMENU)IDC_BTN_EXPORT, GetModuleHandleA(NULL), NULL);
            g_app.hwndBtnPrint = CreateWindowExA(
                0, "BUTTON", "Print", WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON,
                198, 3, 52, 22, hwnd, (HMENU)IDC_BTN_PRINT, GetModuleHandleA(NULL), NULL);
            g_app.hwndBtnImage = CreateWindowExA(
                0, "BUTTON", "Image", WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON,
                254, 3, 54, 22, hwnd, (HMENU)IDC_BTN_IMAGE, GetModuleHandleA(NULL), NULL);
            g_app.hwndBtnPreview = CreateWindowExA(
                0, "BUTTON", "Preview", WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON,
                312, 3, 62, 22, hwnd, (HMENU)IDC_BTN_PREVIEW, GetModuleHandleA(NULL), NULL);

            SendMessageA(g_app.hwndBtnOpen,    WM_SETFONT, (WPARAM)g_app.hUiFont, FALSE);
            SendMessageA(g_app.hwndBtnSave,    WM_SETFONT, (WPARAM)g_app.hUiFont, FALSE);
            SendMessageA(g_app.hwndBtnExport,  WM_SETFONT, (WPARAM)g_app.hUiFont, FALSE);
            SendMessageA(g_app.hwndBtnPrint,   WM_SETFONT, (WPARAM)g_app.hUiFont, FALSE);
            SendMessageA(g_app.hwndBtnImage,   WM_SETFONT, (WPARAM)g_app.hUiFont, FALSE);
            SendMessageA(g_app.hwndBtnPreview, WM_SETFONT, (WPARAM)g_app.hUiFont, FALSE);

            g_app.hwndOutline = CreateWindowExA(
                WS_EX_CLIENTEDGE, "LISTBOX", "",
                WS_CHILD | WS_VISIBLE | WS_VSCROLL | LBS_NOTIFY | LBS_NOINTEGRALHEIGHT,
                0, TOOLBAR_HEIGHT, OUTLINE_WIDTH, 100, hwnd, (HMENU)IDC_OUTLINE_LIST,
                GetModuleHandleA(NULL), NULL);
            SendMessageA(g_app.hwndOutline, WM_SETFONT, (WPARAM)g_app.hUiFont, FALSE);

            g_app.hwndEditor = CreateWindowExA(
                WS_EX_CLIENTEDGE, editorClass, "",
                WS_CHILD | WS_VISIBLE | WS_VSCROLL | ES_MULTILINE | ES_AUTOVSCROLL |
                ES_NOHIDESEL | ES_WANTRETURN,
                OUTLINE_WIDTH, TOOLBAR_HEIGHT, 400, 100, hwnd, (HMENU)IDC_EDITOR_CTRL,
                GetModuleHandleA(NULL), NULL);
            SendMessageA(g_app.hwndEditor, WM_SETFONT, (WPARAM)g_app.hEditorFont, FALSE);

            if (g_app.hRichEditDll) {
                SendMessageA(g_app.hwndEditor, EM_EXLIMITTEXT, 0, (LPARAM)(4 * 1024 * 1024));
                SendMessageA(g_app.hwndEditor, EM_SETEVENTMASK, 0, ENM_CHANGE);
            }

            g_app.hwndPreview = CreateWindowExA(
                WS_EX_CLIENTEDGE, "FolioPreviewWnd", "",
                WS_CHILD | WS_VISIBLE | WS_VSCROLL,
                OUTLINE_WIDTH + 403, TOOLBAR_HEIGHT, 360, 100, hwnd, (HMENU)IDC_PREVIEW_PANE,
                GetModuleHandleA(NULL), NULL);

            g_app.hwndStatus = CreateWindowExA(
                0, STATUSCLASSNAMEA, "",
                WS_CHILD | WS_VISIBLE | SBARS_SIZEGRIP,
                0, 0, 0, 0, hwnd, (HMENU)IDC_STATUS_BAR,
                GetModuleHandleA(NULL), NULL);

            GetClientRect(hwnd, &rc);
            layout_children(rc.right, rc.bottom);

            SetWindowTextA(g_app.hwndEditor, kStarterDoc);
            g_app.isDirty = FALSE;
            update_window_title();
            refresh_outline_and_stats();
            SetFocus(g_app.hwndEditor);
            return 0;
        }

        case WM_SIZE:
            layout_children(LOWORD(lParam), HIWORD(lParam));
            return 0;

        case WM_TIMER:
            if (wParam == TIMER_REFRESH_ID) {
                KillTimer(hwnd, TIMER_REFRESH_ID);
                refresh_outline_and_stats();
            }
            return 0;

        case WM_FOLIO_PIPE_DONE: {
            FolioPipeResult* res = (FolioPipeResult*)lParam;
            if (res) {
                lstrcpynA(g_app.statusMsg, res->statusMsg, sizeof(g_app.statusMsg));
                if (res->kind == FOLIO_JOB_IMPORT && res->success && res->textBuffer) {
                    SetWindowTextA(g_app.hwndEditor, res->textBuffer);
                    g_app.currentFile[0] = '\0';
                    g_app.isDirty = TRUE;
                    update_window_title();
                    refresh_outline_and_stats();
                } else {
                    SendMessageA(g_app.hwndStatus, SB_SETTEXTA, 2, (LPARAM)g_app.statusMsg);
                    if (!res->success) {
                        MessageBoxA(hwnd, res->statusMsg, "Folio Pipeline", MB_OK | MB_ICONWARNING);
                    }
                }
                folio_free_pipe_result(res);
            }
            return 0;
        }

        case WM_COMMAND: {
            int id = LOWORD(wParam);
            int code = HIWORD(wParam);

            if (id == IDC_EDITOR_CTRL && code == EN_CHANGE) {
                if (!g_app.isDirty) {
                    g_app.isDirty = TRUE;
                    update_window_title();
                }
                SetTimer(hwnd, TIMER_REFRESH_ID, 180, NULL);
                return 0;
            }

            if (id == IDC_OUTLINE_LIST && code == LBN_SELCHANGE) {
                int sel = (int)SendMessageA(g_app.hwndOutline, LB_GETCURSEL, 0, 0);
                if (sel >= 0 && sel < g_app.outlineCount) {
                    int off = g_app.outlineOffsets[sel];
                    SendMessageA(g_app.hwndEditor, EM_SETSEL, (WPARAM)off, (LPARAM)off);
                    SendMessageA(g_app.hwndEditor, EM_SCROLLCARET, 0, 0);
                    SetFocus(g_app.hwndEditor);
                }
                return 0;
            }

            switch (id) {
                case IDM_FILE_NEW:
                    if (confirm_discard_if_dirty()) {
                        SetWindowTextA(g_app.hwndEditor, "");
                        g_app.currentFile[0] = '\0';
                        g_app.isDirty = FALSE;
                        lstrcpynA(g_app.statusMsg, "New document", sizeof(g_app.statusMsg));
                        update_window_title();
                        refresh_outline_and_stats();
                    }
                    break;
                case IDC_BTN_OPEN:
                case IDM_FILE_OPEN:      cmd_open_file(); break;
                case IDC_BTN_SAVE:
                case IDM_FILE_SAVE:      cmd_save_file(FALSE); break;
                case IDM_FILE_SAVEAS:    cmd_save_file(TRUE); break;
                case IDC_BTN_EXPORT:     show_export_popup_menu(hwnd); break;
                case IDM_FILE_PAGESETUP: cmd_page_setup(); break;
                case IDM_FILE_HEADERS:
                    if (DialogBoxParamA(GetModuleHandleA(NULL), MAKEINTRESOURCEA(IDD_HEADERS_FOOTERS),
                                        hwnd, headers_dlg_proc, 0) == IDOK &&
                        g_app.showPreview && g_app.hwndPreview) {
                        InvalidateRect(g_app.hwndPreview, NULL, FALSE);
                    }
                    break;
                case IDC_BTN_PRINT:
                case IDM_FILE_PRINT: {
                    DWORD len = 0;
                    char srcDir[MAX_PATH] = "";
                    char* text = get_editor_text_alloc(&len);
                    if (g_app.currentFile[0]) {
                        get_parent_dir(g_app.currentFile, srcDir, sizeof(srcDir));
                    }
                    if (text) {
                        folio_print_gdi(hwnd, g_app.currentFile[0] ? basename_of(g_app.currentFile) : "Untitled",
                                        srcDir, text, &g_app.pageSetup);
                        HeapFree(GetProcessHeap(), 0, text);
                    }
                    break;
                }
                case IDM_FILE_EXPORT_DOCX:
                    cmd_export_format("docx", "Word Document (*.docx)\0*.docx\0", FALSE);
                    break;
                case IDM_FILE_EXPORT_ODT:
                    cmd_export_format("odt", "OpenDocument (*.odt)\0*.odt\0", FALSE);
                    break;
                case IDM_FILE_EXPORT_RTF:
                    cmd_export_format("rtf", "Rich Text Format (*.rtf)\0*.rtf\0", FALSE);
                    break;
                case IDM_FILE_EXPORT_HTML:
                    cmd_export_format("html", "HTML Document (*.html)\0*.html\0", FALSE);
                    break;
                case IDM_FILE_EXPORT_EPUB:
                    cmd_export_format("epub", "EPUB E-Book (*.epub)\0*.epub\0", FALSE);
                    break;
                case IDM_FILE_EXPORT_TEX:
                    cmd_export_format("tex", "LaTeX Source (*.tex)\0*.tex\0", FALSE);
                    break;
                case IDM_FILE_EXPORT_TXT:
                    cmd_export_format("txt", "Plain Text (*.txt)\0*.txt\0", FALSE);
                    break;
                case IDM_FILE_EXPORT_PDF:
                    cmd_export_format("pdf", "PDF Document (*.pdf)\0*.pdf\0", FALSE);
                    break;
                case IDM_TOOLS_PREVIEW_PDF:
                    cmd_export_format("pdf", "", TRUE);
                    break;
                case IDM_FILE_EXIT:
                    PostMessageA(hwnd, WM_CLOSE, 0, 0);
                    break;

                case IDM_EDIT_UNDO:      SendMessageA(g_app.hwndEditor, WM_UNDO, 0, 0); break;
                case IDM_EDIT_CUT:       SendMessageA(g_app.hwndEditor, WM_CUT, 0, 0); break;
                case IDM_EDIT_COPY:      SendMessageA(g_app.hwndEditor, WM_COPY, 0, 0); break;
                case IDM_EDIT_PASTE:     SendMessageA(g_app.hwndEditor, WM_PASTE, 0, 0); break;
                case IDM_EDIT_SELECTALL: SendMessageA(g_app.hwndEditor, EM_SETSEL, 0, -1); break;

                case IDM_INS_BOLD:       editor_wrap_selection("**", "**", "bold text"); break;
                case IDM_INS_ITALIC:     editor_wrap_selection("*", "*", "italic text"); break;
                case IDM_INS_H1:         editor_apply_heading(1); break;
                case IDM_INS_H2:         editor_apply_heading(2); break;
                case IDM_INS_H3:         editor_apply_heading(3); break;
                case IDM_INS_FOOTNOTE:   cmd_insert_footnote(); break;
                case IDM_INS_CITATION: {
                    char key[96] = "";
                    if (DialogBoxParamA(GetModuleHandleA(NULL), MAKEINTRESOURCEA(IDD_CITATION),
                                        hwnd, citation_dlg_proc, (LPARAM)key) == IDOK && key[0]) {
                        char token[112];
                        wsprintfA(token, "[@%s]", (key[0] == '@') ? (key + 1) : key);
                        SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)token);
                    }
                    break;
                }
                case IDM_INS_TABLE:
                    SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE,
                                 (LPARAM)"\r\n| Column 1 | Column 2 | Column 3 |\r\n"
                                         "| -------- | -------- | -------- |\r\n"
                                         "| Cell 1   | Cell 2   | Cell 3   |\r\n");
                    break;
                case IDC_BTN_IMAGE:
                case IDM_INS_IMAGE:
                    cmd_insert_image();
                    break;
                case IDM_INS_IMG_GROW:
                    cmd_adjust_image_width(10);
                    break;
                case IDM_INS_IMG_SHRINK:
                    cmd_adjust_image_width(-10);
                    break;
                case IDM_INS_PAGEBREAK:
                    SendMessageA(g_app.hwndEditor, EM_REPLACESEL, TRUE, (LPARAM)"\r\n\\newpage\r\n\r\n");
                    break;

                case IDM_VIEW_OUTLINE: {
                    RECT rc;
                    g_app.showOutline = !g_app.showOutline;
                    CheckMenuItem(GetMenu(hwnd), IDM_VIEW_OUTLINE,
                                  MF_BYCOMMAND | (g_app.showOutline ? MF_CHECKED : MF_UNCHECKED));
                    GetClientRect(hwnd, &rc);
                    layout_children(rc.right, rc.bottom);
                    break;
                }
                case IDC_BTN_PREVIEW:
                case IDM_VIEW_PREVIEW: {
                    RECT rc;
                    g_app.showPreview = !g_app.showPreview;
                    CheckMenuItem(GetMenu(hwnd), IDM_VIEW_PREVIEW,
                                  MF_BYCOMMAND | (g_app.showPreview ? MF_CHECKED : MF_UNCHECKED));
                    GetClientRect(hwnd, &rc);
                    layout_children(rc.right, rc.bottom);
                    break;
                }
                case IDM_HELP_ABOUT:
                    DialogBoxParamA(GetModuleHandleA(NULL), MAKEINTRESOURCEA(IDD_ABOUT),
                                    hwnd, about_dlg_proc, 0);
                    break;
            }
            return 0;
        }

        case WM_CLOSE:
            if (!confirm_discard_if_dirty()) return 0;
            DestroyWindow(hwnd);
            return 0;

        case WM_DESTROY:
            if (g_app.hEditorFont) DeleteObject(g_app.hEditorFont);
            if (g_app.hSmallIcon) DestroyIcon(g_app.hSmallIcon);
            if (g_app.hRichEditDll) FreeLibrary(g_app.hRichEditDll);
            PostQuitMessage(0);
            return 0;
    }
    return DefWindowProcA(hwnd, msg, wParam, lParam);
}

int WINAPI WinMain(HINSTANCE hInst, HINSTANCE hPrev, LPSTR lpCmdLine, int nCmdShow) {
    WNDCLASSA wc;
    HWND hwnd;
    HACCEL hAccel;
    MSG msg;

    /* Win95 RTM compatible common controls init (no IE3+ InitCommonControlsEx required) */
    InitCommonControls();

    ZeroMemory(&wc, sizeof(wc));
    wc.lpfnWndProc = main_wnd_proc;
    wc.hInstance = hInst;
    wc.hIcon = LoadIconA(hInst, MAKEINTRESOURCEA(IDI_APPICON));
    if (!wc.hIcon) wc.hIcon = LoadIconA(NULL, IDI_APPLICATION);
    wc.hCursor = LoadCursorA(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszMenuName = MAKEINTRESOURCEA(IDR_MAINMENU);
    wc.lpszClassName = "FolioWin32Wnd";

    if (!RegisterClassA(&wc)) return 1;

    /* Register child window class for the built-in GDI live page preview pane */
    {
        WNDCLASSA pwc;
        ZeroMemory(&pwc, sizeof(pwc));
        pwc.style = CS_HREDRAW | CS_VREDRAW;
        pwc.lpfnWndProc = preview_wnd_proc;
        pwc.hInstance = hInst;
        pwc.hCursor = LoadCursorA(NULL, IDC_ARROW);
        pwc.hbrBackground = NULL;
        pwc.lpszClassName = "FolioPreviewWnd";
        if (!RegisterClassA(&pwc)) return 1;
    }

    hwnd = CreateWindowExA(
        0, "FolioWin32Wnd", "Folio",
        WS_OVERLAPPEDWINDOW,
        CW_USEDEFAULT, CW_USEDEFAULT, 1040, 620,
        NULL, NULL, hInst, NULL);
    if (!hwnd) return 1;

    g_app.hSmallIcon = (HICON)LoadImageA(hInst, MAKEINTRESOURCEA(IDI_APPICON),
                                         IMAGE_ICON, 16, 16, LR_DEFAULTCOLOR);
    if (g_app.hSmallIcon) {
        SendMessageA(hwnd, WM_SETICON, ICON_SMALL, (LPARAM)g_app.hSmallIcon);
    }

    hAccel = LoadAcceleratorsA(hInst, MAKEINTRESOURCEA(IDR_ACCEL));
    ShowWindow(hwnd, nCmdShow);
    UpdateWindow(hwnd);

    /* Open file passed on command line (strip surrounding quotes if present) */
    if (lpCmdLine && lpCmdLine[0]) {
        char argPath[MAX_PATH];
        const char* s = lpCmdLine;
        size_t i = 0;
        while (*s == ' ' || *s == '"') ++s;
        while (*s && *s != '"' && i + 1 < sizeof(argPath)) argPath[i++] = *s++;
        argPath[i] = '\0';
        if (argPath[0] && folio_is_native_text_ext(argPath)) {
            char* content = NULL;
            DWORD len = 0;
            char err[128];
            if (folio_read_text_file(argPath, &content, &len, err, sizeof(err))) {
                SetWindowTextA(g_app.hwndEditor, content);
                HeapFree(GetProcessHeap(), 0, content);
                lstrcpynA(g_app.currentFile, argPath, sizeof(g_app.currentFile));
                g_app.isDirty = FALSE;
                update_window_title();
                refresh_outline_and_stats();
            }
        }
    }

    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        if (!hAccel || !TranslateAcceleratorA(hwnd, hAccel, &msg)) {
            TranslateMessage(&msg);
            DispatchMessageA(&msg);
        }
    }
    return (int)msg.wParam;
}
