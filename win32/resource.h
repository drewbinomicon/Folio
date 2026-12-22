// Folio (Win32 Edition) — Windows 95 through Windows 11
// Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
// SPDX-License-Identifier: GPL-3.0-or-later

#ifndef FOLIO_WIN32_RESOURCE_H
#define FOLIO_WIN32_RESOURCE_H

#define IDI_APPICON            100
#define IDR_MAINMENU           101
#define IDR_ACCEL              102
#define IDD_HEADERS_FOOTERS    103
#define IDD_CITATION           104
#define IDD_ABOUT              105

/* Child control IDs */
#define IDC_OUTLINE_LIST       201
#define IDC_EDITOR_CTRL        202
#define IDC_STATUS_BAR         203
#define IDC_BTN_OPEN           204
#define IDC_BTN_SAVE           205
#define IDC_BTN_EXPORT         206
#define IDC_BTN_PRINT          207
#define IDC_BTN_IMAGE          208
#define IDC_BTN_PREVIEW        209
#define IDC_PREVIEW_PANE       210

/* File menu */
#define IDM_FILE_NEW           1001
#define IDM_FILE_OPEN          1002
#define IDM_FILE_SAVE          1003
#define IDM_FILE_SAVEAS        1004
#define IDM_FILE_PAGESETUP     1005
#define IDM_FILE_HEADERS       1006
#define IDM_FILE_PRINT         1007
#define IDM_FILE_EXPORT_DOCX   1008
#define IDM_FILE_EXPORT_ODT    1009
#define IDM_FILE_EXPORT_PDF    1010
#define IDM_FILE_EXIT          1011
#define IDM_FILE_EXPORT_RTF    1012
#define IDM_FILE_EXPORT_HTML   1013
#define IDM_FILE_EXPORT_EPUB   1014
#define IDM_FILE_EXPORT_TEX    1015
#define IDM_FILE_EXPORT_TXT    1016

/* Edit menu */
#define IDM_EDIT_UNDO          2001
#define IDM_EDIT_CUT           2002
#define IDM_EDIT_COPY          2003
#define IDM_EDIT_PASTE         2004
#define IDM_EDIT_SELECTALL     2005

/* Insert menu */
#define IDM_INS_BOLD           3001
#define IDM_INS_ITALIC         3002
#define IDM_INS_H1             3003
#define IDM_INS_H2             3004
#define IDM_INS_H3             3005
#define IDM_INS_FOOTNOTE       3006
#define IDM_INS_CITATION       3007
#define IDM_INS_TABLE          3008
#define IDM_INS_PAGEBREAK      3009
#define IDM_INS_IMAGE          3010
#define IDM_INS_IMG_GROW       3011
#define IDM_INS_IMG_SHRINK     3012

/* Tools & View menu */
#define IDM_TOOLS_PREVIEW_PDF  4001
#define IDM_VIEW_OUTLINE       4002
#define IDM_VIEW_WORDWRAP      4003
#define IDM_VIEW_PREVIEW       4004
#define IDM_HELP_ABOUT         5001

/* Dialog controls: Headers & Footers */
#define IDC_HF_HEAD_LEFT       6001
#define IDC_HF_HEAD_CENTER     6002
#define IDC_HF_HEAD_RIGHT      6003
#define IDC_HF_FOOT_LEFT       6004
#define IDC_HF_FOOT_CENTER     6005
#define IDC_HF_FOOT_RIGHT      6006
#define IDC_HF_SUPPRESS_FIRST  6007

/* Dialog controls: Citation key */
#define IDC_CITE_KEY           6101

/* Custom async IPC completion message */
#define WM_FOLIO_PIPE_DONE     (WM_APP + 10)

#endif /* FOLIO_WIN32_RESOURCE_H */
