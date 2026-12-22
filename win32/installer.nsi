; Folio (Win32 Edition) — Windows 95 through Windows 11 Installer
; Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
; SPDX-License-Identifier: GPL-3.0-or-later
;
; Build via PowerShell (pulls toolchain, Pandoc, Typst, GPLv3 text & compiles):
;   powershell -ExecutionPolicy Bypass -File win32\build-installer.ps1
;
; Manual NSIS build (from win32\):
;   makensis /DAPP_VERSION=1.0.0 /DDIST_DIR=dist /DINCLUDE_TOOLS=1 installer.nsi

; ANSI mode ensures the installer runs natively on Windows 95 RTM through Windows 11
Unicode false

!ifndef APP_VERSION
  !define APP_VERSION "1.0.0"
!endif

!ifndef DIST_DIR
  !define DIST_DIR "dist"
!endif

!ifndef LICENSE_FILE
  !define LICENSE_FILE "${DIST_DIR}\LICENSE_AGREEMENT.txt"
!endif

!ifndef DEPS_LICENSE_FILE
  !define DEPS_LICENSE_FILE "${DIST_DIR}\DEPENDENCIES_LICENSE.txt"
!endif

!ifndef OUT_FILE
  !ifdef INCLUDE_TOOLS
    !define OUT_FILE "${DIST_DIR}\Folio-Setup-Win32-${APP_VERSION}.exe"
  !else
    !define OUT_FILE "${DIST_DIR}\Folio-Setup-Win32-${APP_VERSION}-Lite.exe"
  !endif
!endif

!define APP_NAME       "Folio"
!define APP_FULL_NAME  "Folio Word Processor (Win32 Edition)"
!define APP_PUBLISHER  "Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini"
!define APP_LICENSE    "GPL-3.0-or-later"
!define APP_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Folio"

Name "${APP_FULL_NAME} ${APP_VERSION}"
OutFile "${OUT_FILE}"
Icon "folio.ico"
UninstallIcon "folio.ico"
InstallDir "$PROGRAMFILES\Folio"
InstallDirRegKey HKLM "Software\Folio" "InstallDir"

; Fast, low-RAM compression (works cleanly on 16-32 MB Windows 95 and builds in seconds)
SetCompressor zlib
XPStyle on
ShowInstDetails show
ShowUninstDetails show

; Works seamlessly on Win95/98/ME (ignores manifest) and prompts UAC on Vista-11
RequestExecutionLevel highest

; PE Version Resource metadata embedded into the setup executable
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName"     "${APP_NAME}"
VIAddVersionKey "FileDescription" "${APP_FULL_NAME} Installer"
VIAddVersionKey "CompanyName"     "${APP_PUBLISHER}"
VIAddVersionKey "LegalCopyright"  "Copyright (C) 2026 ${APP_PUBLISHER} (${APP_LICENSE})"
VIAddVersionKey "FileVersion"     "${APP_VERSION}.0"
VIAddVersionKey "ProductVersion"  "${APP_VERSION}"

; ============================================================================
; Installer & Uninstaller Pages (Win95 RTM compatible classic NSIS wizard)
; ============================================================================

PageEx license
  Caption ": Folio License Agreement (GPL-3.0)"
  LicenseText "Folio is free software licensed under GNU GPL-3.0-or-later. Please review the license agreement before installing." "Next >"
  LicenseData "${LICENSE_FILE}"
  LicenseForceSelection checkbox "I accept the terms of the GNU General Public License v3.0 (GPL-3.0-or-later)"
PageExEnd

!ifdef INCLUDE_TOOLS
PageEx license
  Caption ": Bundled Dependencies Licenses"
  LicenseText "Do you accept the open-source licenses for the bundled dependencies (Pandoc: GPL-2.0, Typst: Apache-2.0)?" "Next >"
  LicenseData "${DEPS_LICENSE_FILE}"
  LicenseForceSelection radiobuttons "Yes, I accept the licenses for the bundled dependencies" "No, I do not accept the dependency licenses"
PageExEnd
!endif

Page components
Page directory
Page instfiles

UninstPage uninstConfirm
UninstPage instfiles

; ============================================================================
; Installation Sections
; ============================================================================

Section "Folio Word Processor (Required)" SecCore
  SectionIn RO

  SetOutPath "$INSTDIR"
  File "${DIST_DIR}\folio.exe"
  File "folio.ico"
  File "${DIST_DIR}\LICENSE_AGREEMENT.txt"
  File "${DIST_DIR}\README.md"

  ; Cross-format Pandoc Lua pagebreak filter
  SetOutPath "$INSTDIR\filters"
  File "${DIST_DIR}\filters\pagebreak.lua"

  ; Write uninstaller
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Start Menu shortcuts
  CreateDirectory "$SMPROGRAMS\Folio"
  CreateShortcut "$SMPROGRAMS\Folio\Folio.lnk" "$INSTDIR\folio.exe" "" "$INSTDIR\folio.exe" 0
  CreateShortcut "$SMPROGRAMS\Folio\License Agreement (GPL-3.0).lnk" "notepad.exe" '"$INSTDIR\LICENSE_AGREEMENT.txt"'
  CreateShortcut "$SMPROGRAMS\Folio\Uninstall Folio.lnk" "$INSTDIR\Uninstall.exe"

  ; Registry entries (InstallDir + Add/Remove Programs)
  WriteRegStr HKLM "Software\Folio" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "${APP_UNINST_KEY}" "DisplayName" "${APP_FULL_NAME}"
  WriteRegStr HKLM "${APP_UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKLM "${APP_UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKLM "${APP_UNINST_KEY}" "Comments" "Licensed under GNU GPL-3.0-or-later"
  WriteRegStr HKLM "${APP_UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKLM "${APP_UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegStr HKLM "${APP_UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${APP_UNINST_KEY}" "DisplayIcon" "$INSTDIR\folio.exe,0"
  WriteRegDWORD HKLM "${APP_UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKLM "${APP_UNINST_KEY}" "NoRepair" 1
SectionEnd

!ifdef INCLUDE_TOOLS
Section "Bundled Conversion Suite (Pandoc + Typst - Required)" SecTools
  SectionIn RO
  DetailPrint "Installing bundled Pandoc and Typst converters..."
  SetOutPath "$INSTDIR"
  File "${DEPS_LICENSE_FILE}"
  SetOutPath "$INSTDIR\tools"
  !if /FileExists "${DIST_DIR}\tools\pandoc.exe"
    File "${DIST_DIR}\tools\pandoc.exe"
  !else
    !error "Missing required bundled binary: ${DIST_DIR}\tools\pandoc.exe"
  !endif
  !if /FileExists "${DIST_DIR}\tools\typst.exe"
    File "${DIST_DIR}\tools\typst.exe"
  !else
    !error "Missing required bundled binary: ${DIST_DIR}\tools\typst.exe"
  !endif
  !if /FileExists "${DIST_DIR}\tools\antiword.exe"
    File "${DIST_DIR}\tools\antiword.exe"
  !endif
  SetOutPath "$INSTDIR"
SectionEnd
!endif

Section "Desktop Shortcut" SecDesktop
  CreateShortcut "$DESKTOP\Folio.lnk" "$INSTDIR\folio.exe" "" "$INSTDIR\folio.exe" 0
SectionEnd

Section /o "Associate .md files with Folio" SecAssocMd
  WriteRegStr HKCR ".md" "" "Folio.Markdown"
  WriteRegStr HKCR "Folio.Markdown" "" "Pandoc Markdown Document"
  WriteRegStr HKCR "Folio.Markdown\DefaultIcon" "" "$INSTDIR\folio.exe,0"
  WriteRegStr HKCR "Folio.Markdown\shell\open\command" "" '"$INSTDIR\folio.exe" "%1"'
SectionEnd

; ============================================================================
; Uninstaller Section
; ============================================================================

Section "Uninstall"
  ; Remove core application files
  Delete "$INSTDIR\folio.exe"
  Delete "$INSTDIR\folio.ico"
  Delete "$INSTDIR\LICENSE_AGREEMENT.txt"
  Delete "$INSTDIR\DEPENDENCIES_LICENSE.txt"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\Uninstall.exe"

  ; Remove filters
  Delete "$INSTDIR\filters\pagebreak.lua"
  RMDir "$INSTDIR\filters"

  ; Remove bundled conversion tools
  Delete "$INSTDIR\tools\pandoc.exe"
  Delete "$INSTDIR\tools\typst.exe"
  Delete "$INSTDIR\tools\antiword.exe"
  RMDir "$INSTDIR\tools"

  ; Remove installation directory if empty
  RMDir "$INSTDIR"

  ; Remove shortcuts
  Delete "$DESKTOP\Folio.lnk"
  Delete "$SMPROGRAMS\Folio\Folio.lnk"
  Delete "$SMPROGRAMS\Folio\License Agreement (GPL-3.0).lnk"
  Delete "$SMPROGRAMS\Folio\Uninstall Folio.lnk"
  RMDir "$SMPROGRAMS\Folio"

  ; Clean up optional .md association only if owned by Folio
  ReadRegStr $0 HKCR ".md" ""
  StrCmp $0 "Folio.Markdown" 0 +2
    DeleteRegKey HKCR ".md"
  DeleteRegKey HKCR "Folio.Markdown"

  ; Remove uninstall & app registry keys
  DeleteRegKey HKLM "${APP_UNINST_KEY}"
  DeleteRegKey HKLM "Software\Folio"
SectionEnd
