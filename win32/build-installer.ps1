# Folio (Win32 Edition) — Automated Windows Build & Installer Packaging Script
# Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
# SPDX-License-Identifier: GPL-3.0-or-later
#
# Pulls all build & runtime prerequisites automatically into win32\.cache\:
#   1. 32-bit MinGW-w64 i686 MSVCRT toolchain (gcc + windres) for Win95-11 PE 4.0 output
#   2. NSIS 3.x (makensis.exe) for building the ANSI Win95-11 installer
#   3. Pandoc (pandoc.exe) & Typst (typst.exe) to bake directly into the installer
#   4. Canonical GNU GPL-3.0 license text (appended to LICENSE_AGREEMENT.txt)
#
# Usage:
#   powershell -ExecutionPolicy Bypass -File win32\build-installer.ps1
#   powershell -ExecutionPolicy Bypass -File win32\build-installer.ps1 -LiteOnly
#   powershell -ExecutionPolicy Bypass -File win32\build-installer.ps1 -Clean

[CmdletBinding()]
param(
    [string]$Version = "1.0.0",
    [switch]$LiteOnly,
    [switch]$SkipDownloads,
    [switch]$Clean
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# Ensure TLS 1.2 for GitHub Releases, SourceForge, and gnu.org downloads on Windows PowerShell 5.1
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {
    # PowerShell 7+ manages TLS automatically
}

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = Split-Path -Parent $ScriptDir
$CacheDir  = Join-Path $ScriptDir ".cache"
$BuildDir  = Join-Path $ScriptDir "build"
$DistDir   = Join-Path $ScriptDir "dist"
$ToolsDir  = Join-Path $DistDir "tools"
$FilterDir = Join-Path $DistDir "filters"

$UserAgent = "Folio-Win32-Builder/$Version (GPL-3.0-or-later)"

function Write-Step {
    param([string]$Message)
    Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Invoke-SafeDownload {
    param(
        [Parameter(Mandatory)][string]$Url,
        [Parameter(Mandatory)][string]$OutFile
    )
    if ($SkipDownloads -and (Test-Path $OutFile)) {
        Write-Host "    [cache] Using existing $(Split-Path -Leaf $OutFile)"
        return
    }
    if (Test-Path $OutFile) {
        Write-Host "    [cache] Reusing $(Split-Path -Leaf $OutFile)"
        return
    }
    Write-Host "    [fetch] $Url"
    $parent = Split-Path -Parent $OutFile
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
    $tmp = "$OutFile.part"
    if (Test-Path $tmp) { Remove-Item -Force $tmp }
    $prevProgress = $ProgressPreference
    $ProgressPreference = "SilentlyContinue"
    try {
        Invoke-WebRequest -Uri $Url -OutFile $tmp -UseBasicParsing -Headers @{ "User-Agent" = $UserAgent }
        Move-Item -Path $tmp -Destination $OutFile -Force
    } finally {
        $ProgressPreference = $prevProgress
        if (Test-Path $tmp) { Remove-Item -Force $tmp -ErrorAction SilentlyContinue }
    }
}

function Get-GitHubReleaseAssetUrl {
    param(
        [Parameter(Mandatory)][string]$Repo,
        [Parameter(Mandatory)][string]$Pattern,
        [string]$FallbackUrl = ""
    )
    $apiUrl = "https://api.github.com/repos/$Repo/releases/latest"
    try {
        $release = Invoke-RestMethod -Uri $apiUrl -Headers @{ "User-Agent" = $UserAgent }
        foreach ($asset in $release.assets) {
            if ($asset.name -match $Pattern) {
                return [string]$asset.browser_download_url
            }
        }
    } catch {
        Write-Warning "GitHub API lookup failed for $Repo ($($_.Exception.Message))."
    }
    if ($FallbackUrl) {
        Write-Host "    [fallback] Using pinned release URL for $Repo"
        return $FallbackUrl
    }
    throw "Unable to locate release asset matching '$Pattern' in $Repo."
}

function Expand-ZipSafe {
    param(
        [Parameter(Mandatory)][string]$ZipPath,
        [Parameter(Mandatory)][string]$Destination
    )
    if (Test-Path $Destination) { Remove-Item -Recurse -Force $Destination }
    New-Item -ItemType Directory -Path $Destination -Force | Out-Null
    Expand-Archive -Path $ZipPath -DestinationPath $Destination -Force
}

# ============================================================================
# 0. Clean & Workspace Setup
# ============================================================================

if ($Clean) {
    Write-Step "Cleaning previous build artifacts and cache"
    foreach ($dir in @($BuildDir, $DistDir, $CacheDir)) {
        if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    }
}

foreach ($dir in @($CacheDir, $BuildDir, $DistDir, $ToolsDir, $FilterDir)) {
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
}

# ============================================================================
# 1. Resolve or Pull 32-bit MinGW-w64 i686 MSVCRT Compiler (gcc + windres)
# ============================================================================

Write-Step "Checking 32-bit MinGW-w64 (i686 MSVCRT) compiler toolchain"

$GccExe     = $null
$WindresExe = $null

function Find-MinGwToolchain {
    $candidates = @(
        @{ Gcc = "i686-w64-mingw32-gcc.exe"; Windres = "i686-w64-mingw32-windres.exe" },
        @{ Gcc = "gcc.exe";                  Windres = "windres.exe" }
    )

    # Check cached portable WinLibs i686 MSVCRT first
    $cachedBin = Get-ChildItem -Path (Join-Path $CacheDir "mingw32") -Filter "gcc.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cachedBin) {
        $binDir = $cachedBin.Directory.FullName
        $wr = Join-Path $binDir "windres.exe"
        if (Test-Path $wr) {
            return @{ Gcc = $cachedBin.FullName; Windres = $wr; BinDir = $binDir }
        }
    }

    # Check PATH for 32-bit capable MinGW GCC
    foreach ($c in $candidates) {
        $g = Get-Command $c.Gcc -ErrorAction SilentlyContinue
        $w = Get-Command $c.Windres -ErrorAction SilentlyContinue
        if ($g -and $w) {
            $machine = & $g.Source -dumpmachine 2>$null
            if ($machine -match "i686|i386|mingw32") {
                return @{ Gcc = $g.Source; Windres = $w.Source; BinDir = (Split-Path -Parent $g.Source) }
            }
        }
    }

    # Check standard MSYS2 mingw32 path
    if ((Test-Path "C:\msys64\mingw32\bin\gcc.exe") -and (Test-Path "C:\msys64\mingw32\bin\windres.exe")) {
        return @{ Gcc = "C:\msys64\mingw32\bin\gcc.exe"; Windres = "C:\msys64\mingw32\bin\windres.exe"; BinDir = "C:\msys64\mingw32\bin" }
    }
    return $null
}

$toolchain = Find-MinGwToolchain
if (-not $toolchain) {
    Write-Host "    No 32-bit MinGW-w64 MSVCRT compiler found in PATH; downloading portable WinLibs i686 MSVCRT..."
    $mingwZip = Join-Path $CacheDir "winlibs-i686-msvcrt.zip"
    $mingwUrl = Get-GitHubReleaseAssetUrl `
        -Repo "brechtsanders/winlibs_mingw" `
        -Pattern "^winlibs-i686-posix-dwarf-gcc-.*-mingw-w64msvcrt-.*\.zip$" `
        -FallbackUrl "https://github.com/brechtsanders/winlibs_mingw/releases/download/14.2.0posix-19.1.1-12.0.0-msvcrt-r2/winlibs-i686-posix-dwarf-gcc-14.2.0-mingw-w64msvcrt-12.0.0-r2.zip"
    Invoke-SafeDownload -Url $mingwUrl -OutFile $mingwZip
    Write-Host "    [extract] Extracting portable MinGW-w64 i686 toolchain..."
    Expand-ZipSafe -ZipPath $mingwZip -Destination (Join-Path $CacheDir "mingw32")
    $toolchain = Find-MinGwToolchain
}

if (-not $toolchain) {
    throw "Could not locate or bootstrap a 32-bit MinGW-w64 (i686) compiler."
}

$GccExe     = $toolchain.Gcc
$WindresExe = $toolchain.Windres
$env:PATH   = "$($toolchain.BinDir);$env:PATH"
Write-Host "    [ok] GCC:     $GccExe"
Write-Host "    [ok] Windres: $WindresExe"

# ============================================================================
# 2. Resolve or Pull NSIS 3.x (makensis.exe)
# ============================================================================

Write-Step "Checking NSIS 3.x (makensis.exe) installer compiler"

function Find-MakeNsis {
    $cached = Get-ChildItem -Path (Join-Path $CacheDir "nsis") -Filter "makensis.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cached) { return $cached.FullName }

    $cmd = Get-Command "makensis.exe" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    foreach ($p in @("${env:ProgramFiles(x86)}\NSIS\makensis.exe", "${env:ProgramFiles}\NSIS\makensis.exe")) {
        if ($p -and (Test-Path $p)) { return $p }
    }
    return $null
}

$MakeNsisExe = Find-MakeNsis
if (-not $MakeNsisExe) {
    Write-Host "    NSIS not found; downloading portable NSIS 3.10..."
    $nsisZip = Join-Path $CacheDir "nsis-3.10.zip"
    $nsisUrl = "https://sourceforge.net/projects/nsis/files/NSIS%203/3.10/nsis-3.10.zip/download"
    try {
        Invoke-SafeDownload -Url $nsisUrl -OutFile $nsisZip
        Expand-ZipSafe -ZipPath $nsisZip -Destination (Join-Path $CacheDir "nsis")
        $MakeNsisExe = Find-MakeNsis
    } catch {
        Write-Warning "Portable NSIS zip download failed; attempting winget install NSIS.NSIS..."
        if (Get-Command "winget" -ErrorAction SilentlyContinue) {
            & winget install --id NSIS.NSIS -e --accept-source-agreements --accept-package-agreements
            $MakeNsisExe = Find-MakeNsis
        }
    }
}

if (-not $MakeNsisExe) {
    throw "Could not locate or install makensis.exe (NSIS 3.x)."
}
Write-Host "    [ok] NSIS:    $MakeNsisExe"

# ============================================================================
# 3. Assemble Complete GNU GPL-3.0 License Agreement for Installer
# ============================================================================

Write-Step "Preparing GNU GPL-3.0-or-later license agreement"

$BaseLicensePath = Join-Path $ScriptDir "LICENSE_AGREEMENT.txt"
$GplCachePath    = Join-Path $CacheDir "gpl-3.0.txt"
$DistLicensePath = Join-Path $DistDir "LICENSE_AGREEMENT.txt"

$headerText = Get-Content -Path $BaseLicensePath -Raw
$gplFullText = ""
try {
    Invoke-SafeDownload -Url "https://www.gnu.org/licenses/gpl-3.0.txt" -OutFile $GplCachePath
    if (Test-Path $GplCachePath) {
        $gplFullText = "`r`n`r`n" + (Get-Content -Path $GplCachePath -Raw)
    }
} catch {
    Write-Warning "Could not fetch full GPL-3.0 text from gnu.org; embedding offline GPL-3.0 notice."
}

$combinedLicense = ($headerText + $gplFullText) -replace "(?<!`r)`n", "`r`n"
[System.IO.File]::WriteAllText($DistLicensePath, $combinedLicense, [System.Text.Encoding]::ASCII)
Write-Host "    [ok] Staged $DistLicensePath"

# ============================================================================
# 4. Pull Runtime Conversion Prerequisites to Bake into Installer (Pandoc + Typst)
# ============================================================================

if (-not $LiteOnly) {
    Write-Step "Pulling runtime conversion prerequisites to bake into installer (Pandoc + Typst)"

    # 4a. Pandoc
    $pandocZip = Join-Path $CacheDir "pandoc-windows.zip"
    $pandocUrl = Get-GitHubReleaseAssetUrl `
        -Repo "jgm/pandoc" `
        -Pattern "^pandoc-.*-windows-x86_64\.zip$" `
        -FallbackUrl "https://github.com/jgm/pandoc/releases/download/3.6.4/pandoc-3.6.4-windows-x86_64.zip"
    Invoke-SafeDownload -Url $pandocUrl -OutFile $pandocZip
    $pandocExtract = Join-Path $CacheDir "pandoc-extract"
    Expand-ZipSafe -ZipPath $pandocZip -Destination $pandocExtract
    $pandocExe = Get-ChildItem -Path $pandocExtract -Filter "pandoc.exe" -Recurse | Select-Object -First 1
    if (-not $pandocExe) { throw "pandoc.exe not found inside $pandocZip" }
    Copy-Item -Path $pandocExe.FullName -Destination (Join-Path $ToolsDir "pandoc.exe") -Force
    Write-Host "    [ok] Baked tools\pandoc.exe"

    # 4b. Typst
    $typstZip = Join-Path $CacheDir "typst-windows.zip"
    $typstUrl = Get-GitHubReleaseAssetUrl `
        -Repo "typst/typst" `
        -Pattern "^typst-x86_64-pc-windows-msvc\.zip$" `
        -FallbackUrl "https://github.com/typst/typst/releases/download/v0.13.1/typst-x86_64-pc-windows-msvc.zip"
    Invoke-SafeDownload -Url $typstUrl -OutFile $typstZip
    $typstExtract = Join-Path $CacheDir "typst-extract"
    Expand-ZipSafe -ZipPath $typstZip -Destination $typstExtract
    $typstExe = Get-ChildItem -Path $typstExtract -Filter "typst.exe" -Recurse | Select-Object -First 1
    if (-not $typstExe) { throw "typst.exe not found inside $typstZip" }
    Copy-Item -Path $typstExe.FullName -Destination (Join-Path $ToolsDir "typst.exe") -Force
    Write-Host "    [ok] Baked tools\typst.exe"
} else {
    Write-Step "Skipping Pandoc & Typst bundle (-LiteOnly mode: native Win95 RTF/HTML/TXT/GDI Print)"
}

# ============================================================================
# 5. Stage Documentation & Cross-Format Lua Filter
# ============================================================================

Write-Step "Staging README and Pandoc Lua pagebreak filter"

Copy-Item -Path (Join-Path $ScriptDir "README.md") -Destination (Join-Path $DistDir "README.md") -Force

$RepoLuaFilter = Join-Path $RepoRoot "filters\pagebreak.lua"
$DistLuaFilter = Join-Path $FilterDir "pagebreak.lua"
if (Test-Path $RepoLuaFilter) {
    Copy-Item -Path $RepoLuaFilter -Destination $DistLuaFilter -Force
} else {
    @'
-- Folio — Cross-format Pandoc Lua pagebreak filter
-- Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
-- SPDX-License-Identifier: GPL-3.0-or-later

local pagebreak_raw = {
  docx  = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
  odt   = '<text:p text:style-name="Pagebreak"/>',
  typst = '#pagebreak()',
  latex = '\\newpage{}',
  html  = '<div style="page-break-after: always;"></div>',
  epub  = '<div style="page-break-after: always;"></div>'
}

local function make_pagebreak()
  if FORMAT:match('docx') then return pandoc.RawBlock('openxml', pagebreak_raw.docx)
  elseif FORMAT:match('odt') then return pandoc.RawBlock('opendocument', pagebreak_raw.odt)
  elseif FORMAT:match('typst') then return pandoc.RawBlock('typst', pagebreak_raw.typst)
  elseif FORMAT:match('latex') then return pandoc.RawBlock('latex', pagebreak_raw.latex)
  elseif FORMAT:match('html') or FORMAT:match('epub') then return pandoc.RawBlock('html', pagebreak_raw.html)
  end
  return pandoc.HorizontalRule()
end

function RawBlock(el)
  if el.text:match('^%s*\\newpage%s*$') or el.text:match('^%s*\\pagebreak%s*$') then
    return make_pagebreak()
  end
end

function Para(el)
  if #el.content == 1 and el.content[1].t == 'Str' and
     (el.content[1].text == '\\newpage' or el.content[1].text == '\\pagebreak') then
    return make_pagebreak()
  end
end
'@ | Set-Content -Path $DistLuaFilter -Encoding UTF8
}
Write-Host "    [ok] Staged filters\pagebreak.lua"

# ============================================================================
# 6. Compile folio.exe (i486, ANSI Win32, PE Subsystem 4.0: Windows 95 -> 11)
# ============================================================================

Write-Step "Compiling win32/folio.exe (i486 + PE Subsystem 4.0)"

$ResObj      = Join-Path $BuildDir "folio_res.o"
$MainObj     = Join-Path $BuildDir "main.o"
$PipelineObj = Join-Path $BuildDir "pipeline_win32.o"
$FolioExe    = Join-Path $DistDir  "folio.exe"

$CFlags = @(
    "-std=c99", "-Os", "-march=i486",
    "-Wall", "-Wextra", "-Wno-unused-parameter",
    "-DWIN32_LEAN_AND_MEAN", "-DWINVER=0x0400", "-D_WIN32_WINDOWS=0x0400",
    "-fno-exceptions", "-ffunction-sections", "-fdata-sections"
)

& $WindresExe -O coff (Join-Path $ScriptDir "folio.rc") -o $ResObj
if ($LASTEXITCODE -ne 0) { throw "windres failed with exit code $LASTEXITCODE" }

& $GccExe @CFlags -c (Join-Path $ScriptDir "main.c") -o $MainObj
if ($LASTEXITCODE -ne 0) { throw "gcc main.c failed with exit code $LASTEXITCODE" }

& $GccExe @CFlags -c (Join-Path $ScriptDir "pipeline_win32.c") -o $PipelineObj
if ($LASTEXITCODE -ne 0) { throw "gcc pipeline_win32.c failed with exit code $LASTEXITCODE" }

& $GccExe -mwindows -static-libgcc "-Wl,--subsystem,windows:4.0" "-Wl,--gc-sections" -s `
    -o $FolioExe $MainObj $PipelineObj $ResObj `
    -luser32 -lgdi32 -lcomdlg32 -lcomctl32 -lshell32
if ($LASTEXITCODE -ne 0) { throw "gcc link failed with exit code $LASTEXITCODE" }

$exeSizeKb = [Math]::Round((Get-Item $FolioExe).Length / 1KB, 1)
Write-Host "    [ok] Compiled $FolioExe ($exeSizeKb KB)"

# ============================================================================
# 7. Bake Installer Executable via NSIS (Folio-Setup-Win32.exe)
# ============================================================================

Write-Step "Building NSIS installer package"

$NsisArgs = @(
    "/V2",
    "/DAPP_VERSION=$Version",
    "/DDIST_DIR=$DistDir",
    "/DLICENSE_FILE=$DistLicensePath"
)
if (-not $LiteOnly) {
    $NsisArgs += "/DINCLUDE_TOOLS=1"
}
$NsisArgs += (Join-Path $ScriptDir "installer.nsi")

& $MakeNsisExe @NsisArgs
if ($LASTEXITCODE -ne 0) { throw "makensis failed with exit code $LASTEXITCODE" }

$InstallerName = if ($LiteOnly) { "Folio-Setup-Win32-$Version-Lite.exe" } else { "Folio-Setup-Win32-$Version.exe" }
$InstallerPath = Join-Path $DistDir $InstallerName
$InstallerItem = Get-Item $InstallerPath
$InstallerSizeMb = [Math]::Round($InstallerItem.Length / 1MB, 2)
$Sha256 = (Get-FileHash -Path $InstallerPath -Algorithm SHA256).Hash

Write-Host "`n======================================================================" -ForegroundColor Green
Write-Host "Folio Win32 Installer Built Successfully!" -ForegroundColor Green
Write-Host "  Output:  $InstallerPath"
Write-Host "  Size:    $InstallerSizeMb MB"
Write-Host "  SHA-256: $Sha256"
Write-Host "  License: GNU GPL-3.0-or-later (Andrew D. Harris with the help of Gemini)"
Write-Host "======================================================================" -ForegroundColor Green
