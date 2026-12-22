@echo off
REM Folio (Win32 Edition) — Windows Compiler Script (MinGW-w64 & Visual Studio Community 2026)
REM Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
REM SPDX-License-Identifier: GPL-3.0-or-later
REM
REM Usage:
REM   compile.bat          (auto-detects cached/system MinGW-w64 i686 or Visual Studio Community 2026)
REM   compile.bat mingw    (compile with 32-bit MinGW-w64 i686 targeting Windows 95-11 PE 4.0)
REM   compile.bat msvc     (compile with Visual Studio Community 2026 / 2022 / 2019 cl.exe)
REM   compile.bat vs2026   (alias for msvc)

setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

set "MODE=%~1"
if "%MODE%"=="" set "MODE=auto"

if not exist "build" mkdir "build"
if not exist "dist"  mkdir "dist"

if /I "%MODE%"=="vs2026" set "MODE=msvc"
if /I "%MODE%"=="vs"     set "MODE=msvc"

if /I "%MODE%"=="mingw" goto :BUILD_MINGW
if /I "%MODE%"=="msvc"  goto :BUILD_MSVC

REM ============================================================================
REM Auto-Detect Compiler (MinGW-w64 i686 first for Win95 PE 4.0, then VS 2026)
REM ============================================================================
call :FIND_MINGW
if defined MINGW_GCC goto :DO_MINGW

call :FIND_MSVC
if defined MSVC_VCVARS goto :DO_MSVC
where cl.exe >nul 2>nul
if not errorlevel 1 goto :DO_MSVC_READY

echo [ERROR] No supported C compiler found.
echo         Install Visual Studio Community 2026 (Desktop development with C++),
echo         or run: powershell -ExecutionPolicy Bypass -File build-installer.ps1
exit /b 1

REM ============================================================================
REM MinGW-w64 i686 Build Path (Windows 95 RTM through Windows 11, PE 4.0)
REM ============================================================================
:BUILD_MINGW
call :FIND_MINGW
if not defined MINGW_GCC (
    echo [ERROR] 32-bit MinGW-w64 ^(gcc.exe + windres.exe^) not found.
    echo         Run build-installer.ps1 first to pull portable MinGW-w64 i686 into .cache\mingw32.
    exit /b 1
)

:DO_MINGW
echo [Folio] Compiling with MinGW-w64 i686: "%MINGW_GCC%"
if defined MINGW_BIN set "PATH=%MINGW_BIN%;%PATH%"

"%MINGW_WINDRES%" -O coff folio.rc -o build\folio_res.o
if errorlevel 1 exit /b 1

"%MINGW_GCC%" -std=c99 -Os -march=i486 -Wall -Wextra -Wno-unused-parameter ^
  -DWIN32_LEAN_AND_MEAN -DWINVER=0x0400 -D_WIN32_WINDOWS=0x0400 ^
  -fno-exceptions -ffunction-sections -fdata-sections ^
  -c main.c -o build\main.o
if errorlevel 1 exit /b 1

"%MINGW_GCC%" -std=c99 -Os -march=i486 -Wall -Wextra -Wno-unused-parameter ^
  -DWIN32_LEAN_AND_MEAN -DWINVER=0x0400 -D_WIN32_WINDOWS=0x0400 ^
  -fno-exceptions -ffunction-sections -fdata-sections ^
  -c pipeline_win32.c -o build\pipeline_win32.o
if errorlevel 1 exit /b 1

"%MINGW_GCC%" -mwindows -static-libgcc -Wl,--subsystem,windows:4.0 -Wl,--gc-sections -s ^
  -o dist\folio.exe build\main.o build\pipeline_win32.o build\folio_res.o ^
  -luser32 -lgdi32 -lcomdlg32 -lcomctl32 -lshell32 -ladvapi32
if errorlevel 1 exit /b 1

copy /Y dist\folio.exe folio.exe >nul
echo [Folio] Built dist\folio.exe successfully ^(MinGW i486 / PE Subsystem 4.0^).
goto :DONE

REM ============================================================================
REM Visual Studio Community 2026 / MSVC Build Path (x86 static CRT /MT)
REM ============================================================================
:BUILD_MSVC
where cl.exe >nul 2>nul
if not errorlevel 1 goto :DO_MSVC_READY
call :FIND_MSVC
if not defined MSVC_VCVARS (
    echo [ERROR] Visual Studio Community 2026 ^(or 2022/2019^) C++ Build Tools not found.
    echo         Ensure the "Desktop development with C++" workload is installed.
    exit /b 1
)

:DO_MSVC
echo [Folio] Initializing Visual Studio Build Environment: "%MSVC_VCVARS%"
call "%MSVC_VCVARS%"
if errorlevel 1 exit /b 1

:DO_MSVC_READY
echo [Folio] Compiling with MSVC cl.exe ^(Visual Studio Community 2026 / C++ Toolset^)...

rc /nologo /fo build\folio.res folio.rc
if errorlevel 1 exit /b 1

cl /nologo /O1 /MT /W3 /TC ^
  /DWIN32_LEAN_AND_MEAN /DWINVER=0x0400 /D_WIN32_WINDOWS=0x0400 /D_CRT_SECURE_NO_WARNINGS ^
  /Fo"build\\" main.c pipeline_win32.c build\folio.res ^
  user32.lib gdi32.lib comdlg32.lib comctl32.lib shell32.lib advapi32.lib ^
  /link /SUBSYSTEM:WINDOWS /OPT:REF /OPT:ICF /OUT:dist\folio.exe
if errorlevel 1 exit /b 1

copy /Y dist\folio.exe folio.exe >nul
echo [Folio] Built dist\folio.exe successfully ^(MSVC /MT standalone^).
goto :DONE

REM ============================================================================
REM Subroutines: Locate MinGW-w64 i686 and Visual Studio Community 2026
REM ============================================================================
:FIND_MINGW
set "MINGW_GCC="
set "MINGW_WINDRES="
set "MINGW_BIN="

REM 1. Check portable MinGW-w64 i686 pulled by build-installer.ps1
if exist ".cache\mingw32" (
    for /f "delims=" %%F in ('dir /b /s ".cache\mingw32\gcc.exe" 2^>nul') do (
        if not defined MINGW_GCC (
            if exist "%%~dpFwindres.exe" (
                set "MINGW_GCC=%%F"
                set "MINGW_WINDRES=%%~dpFwindres.exe"
                set "MINGW_BIN=%%~dpF"
            )
        )
    )
)
if defined MINGW_GCC exit /b 0

REM 2. Check i686-w64-mingw32-gcc in PATH
for /f "delims=" %%F in ('where i686-w64-mingw32-gcc.exe 2^>nul') do (
    if not defined MINGW_GCC (
        set "MINGW_GCC=%%F"
        set "MINGW_WINDRES=%%~dpFi686-w64-mingw32-windres.exe"
        set "MINGW_BIN=%%~dpF"
    )
)
if defined MINGW_GCC exit /b 0

REM 3. Check standard MSYS2 mingw32
if exist "C:\msys64\mingw32\bin\gcc.exe" if exist "C:\msys64\mingw32\bin\windres.exe" (
    set "MINGW_GCC=C:\msys64\mingw32\bin\gcc.exe"
    set "MINGW_WINDRES=C:\msys64\mingw32\bin\windres.exe"
    set "MINGW_BIN=C:\msys64\mingw32\bin"
    exit /b 0
)

REM 4. Check generic gcc.exe + windres.exe in PATH
for /f "delims=" %%F in ('where gcc.exe 2^>nul') do (
    if not defined MINGW_GCC (
        if exist "%%~dpFwindres.exe" (
            set "MINGW_GCC=%%F"
            set "MINGW_WINDRES=%%~dpFwindres.exe"
            set "MINGW_BIN=%%~dpF"
        )
    )
)
exit /b 0

:FIND_MSVC
set "MSVC_VCVARS="
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" set "VSWHERE=%ProgramFiles%\Microsoft Visual Studio\Installer\vswhere.exe"

if exist "%VSWHERE%" (
    for /f "usebackq delims=" %%I in (`"%VSWHERE%" -latest -prerelease -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2^>nul`) do (
        if exist "%%I\VC\Auxiliary\Build\vcvars32.bat" set "MSVC_VCVARS=%%I\VC\Auxiliary\Build\vcvars32.bat"
        if not defined MSVC_VCVARS if exist "%%I\VC\Auxiliary\Build\vcvars64.bat" set "MSVC_VCVARS=%%I\VC\Auxiliary\Build\vcvars64.bat"
    )
)
if defined MSVC_VCVARS exit /b 0

REM Fallback direct paths for Visual Studio Community 2026 (v18), 2022, and 2019
for %%P in (
    "%ProgramFiles%\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvars32.bat"
    "%ProgramFiles%\Microsoft Visual Studio\2026\Community\VC\Auxiliary\Build\vcvars32.bat"
    "%ProgramFiles%\Microsoft Visual Studio\18\BuildTools\VC\Auxiliary\Build\vcvars32.bat"
    "%ProgramFiles%\Microsoft Visual Studio\2026\BuildTools\VC\Auxiliary\Build\vcvars32.bat"
    "%ProgramFiles%\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat"
    "%ProgramFiles%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars32.bat"
    "%ProgramFiles(x86)%\Microsoft Visual Studio\2019\Community\VC\Auxiliary\Build\vcvars32.bat"
) do (
    if not defined MSVC_VCVARS if exist %%~P set "MSVC_VCVARS=%%~P"
)
exit /b 0

:DONE
echo [Folio] Output ready: %CD%\dist\folio.exe
exit /b 0
