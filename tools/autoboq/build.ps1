<# AutoBOQ: PDF Takeoff with the BOQ in the house format, as a Windows app in one folder that runs with no internet.

     powershell -ExecutionPolicy Bypass -File tools\autoboq\build.ps1 [-Out D:\AutoBOQ] [-FromGitHub] [-NoExe]

   Writes into -Out (D:\AutoBOQ):
     AutoBOQ.exe            the app (AutoBOQ.cs, built with Windows' own C# compiler; the WebView2 libraries inside)
     app\                   the takeoff's files — from this checkout, or with -FromGitHub from the main branch on GitHub — with every
                            library they load from the internet (pdf.js, ExcelJS, pdf-lib, the DWG / DXF readers, OCR) copied into
                            app\takeoff\lib and the code pointed at those copies; app\zameen-developments\index.html for the rate library
     tools\                 this script and AutoBOQ.cs, for Update AutoBOQ
     Update AutoBOQ.cmd     the latest from GitHub's main branch (needs the internet once)
     How to use AutoBOQ.txt
   data\ (the projects, the app's own storage) and Output\ (the Excel files) are never touched. The libraries are kept in .build\ for
   the next run. Run it with AutoBOQ closed. #>
param([string]$Out = "D:\AutoBOQ", [switch]$FromGitHub, [switch]$NoExe)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Repo = "sajjadsj44-max/ZD-Dashboard"; $Branch = "main"
$Out = [IO.Path]::GetFullPath($Out.TrimEnd('\', '.'))
$cache = Join-Path $Out ".build"; New-Item -ItemType Directory -Force $cache | Out-Null
try { (Get-Item -Force $cache).Attributes = "Directory, Hidden" } catch {}   # (the libraries kept for the next run: out of sight)
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Say($m) { Write-Host $m }
function Get-Url($url, $file) {   # a download, retried
  New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
  for ($i = 1; ; $i++) {
    try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$file.part" -Headers @{"User-Agent" = "AutoBOQ-build"}; Move-Item -Force "$file.part" $file; return }
    catch { if ($i -ge 3) { throw "Could not download $url — $($_.Exception.Message)" }; Start-Sleep -Seconds (2 * $i) }
  }
}
function Get-Json($url) { Invoke-RestMethod -UseBasicParsing -Uri $url -Headers @{"User-Agent" = "AutoBOQ-build"} }

if (Get-Process -Name AutoBOQ -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Out, [StringComparison]::OrdinalIgnoreCase) }) {
  throw "AutoBOQ is open — close it, then run this again."
}

# ---------------------------------------------------------------- the source: this checkout, or GitHub's main branch
if ($FromGitHub) {
  $sha = (Get-Json "https://api.github.com/repos/$Repo/commits/$Branch").sha
  $tree = (Get-Json "https://api.github.com/repos/$Repo/git/trees/${sha}?recursive=1").tree
  $want = $tree | Where-Object { $_.type -eq "blob" -and ($_.path -like "takeoff/*" -or $_.path -eq "zameen-developments/index.html" -or $_.path -like "tools/autoboq/*") }
  if (-not ($want | Where-Object { $_.path -eq "takeoff/boq.js" })) { throw "AutoBOQ is not on GitHub's $Branch branch yet (no takeoff/boq.js) — nothing was changed." }
  $src = Join-Path $cache "src"; if (Test-Path $src) { Remove-Item -Recurse -Force $src }
  Say "Downloading $($want.Count) files of $Repo@$($sha.Substring(0, 7)) ..."
  foreach ($f in $want) {
    $u = "https://raw.githubusercontent.com/$Repo/$sha/" + (($f.path -split "/" | ForEach-Object { [uri]::EscapeDataString($_) }) -join "/")
    Get-Url $u (Join-Path $src ($f.path -replace "/", "\"))
  }
  $source = "github $Repo@$($sha.Substring(0, 12))"
} else {
  $src = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
  $rev = ""; try { $rev = (& git -C $src rev-parse --short=12 HEAD 2>$null); $br = (& git -C $src rev-parse --abbrev-ref HEAD 2>$null); $rev = "$br@$rev" } catch {}
  $source = "local $rev"
}
$tk = Join-Path $src "takeoff"
if (-not (Test-Path (Join-Path $tk "boq.js"))) { throw "No takeoff\boq.js in $src — not a checkout with the BOQ." }
$js = [IO.File]::ReadAllText((Join-Path $tk "takeoff.js"), $utf8)
if ($js -notmatch "abqDraw") { throw "This takeoff has no AutoBOQ start screen yet — nothing was changed." }

# ---------------------------------------------------------------- the stage: app\ built aside, swapped in at the end
$stage = Join-Path $cache "stage"; if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
$app = Join-Path $stage "app"; $atk = Join-Path $app "takeoff"
New-Item -ItemType Directory -Force $atk | Out-Null
Copy-Item -Recurse -Force (Join-Path $tk "*") $atk
$zd = Join-Path $src "zameen-developments\index.html"
if (Test-Path $zd) { New-Item -ItemType Directory -Force (Join-Path $app "zameen-developments") | Out-Null; Copy-Item -Force $zd (Join-Path $app "zameen-developments\index.html") }
else { Say "  (no zameen-developments\index.html: the rate library will not be there)" }

# ---------------------------------------------------------------- the libraries: every jsDelivr file the code loads, and what those load
$CDN = "https://cdn.jsdelivr.net/npm/"
$files = [ordered]@{}   # "pkg@ver" -> list of paths in the package
function Need($pv, $p) { if (-not $files.Contains($pv)) { $files[$pv] = New-Object System.Collections.ArrayList }; if (-not $files[$pv].Contains($p)) { [void]$files[$pv].Add($p) } }
$codeFiles = @("takeoff.js", "cad.js")
$rx = [regex]'https://cdn\.jsdelivr\.net/npm/((?:@[^/@"]+/)?[^/@"]+)@([^/"]+)/([^"]*)"'
foreach ($cf in $codeFiles) {
  foreach ($m in $rx.Matches([IO.File]::ReadAllText((Join-Path $atk $cf), $utf8))) {
    $pkg = $m.Groups[1].Value; $ver = $m.Groups[2].Value; $p = $m.Groups[3].Value; $pv = "$pkg@$ver"
    if ($pkg -eq "@anthropic-ai/sdk") { continue }   # Claude's own library: only of use online
    switch -Wildcard ($pkg) {
      "pdfjs-dist" { Need $pv "build/pdf.min.mjs"; Need $pv "build/pdf.worker.min.mjs" }
      "@mlightcad/libredwg-web" { Need $pv $p; Need $pv "wasm/*" }
      "tesseract.js" { Need $pv $p; Need $pv "dist/worker.min.js"; $tessV = $ver }
      default { Need $pv $p }
    }
  }
}
if ($tessV) {   # OCR: its worker, its core (the LSTM builds the takeoff uses) and English
  $tp = Get-Json "${CDN}tesseract.js@$tessV/package.json"
  $coreV = ($tp.dependencies."tesseract.js-core") -replace "^[\^~v]", ""
  Need "tesseract.js-core@$coreV" "tesseract-core-simd-lstm.wasm.js"; Need "tesseract.js-core@$coreV" "tesseract-core-lstm.wasm.js"
  Need "@tesseract.js-data/eng@1.0.0" "4.0.0_best_int/eng.traineddata.gz"
}
$lib = Join-Path $atk "lib\npm"
foreach ($pv in $files.Keys) {
  $list = $null
  foreach ($p in @($files[$pv])) {
    $paths = @($p)
    if ($p.EndsWith("/*")) {   # a whole folder: its files from jsDelivr's listing
      if (-not $list) { $list = (Get-Json "https://data.jsdelivr.com/v1/packages/npm/${pv}?structure=flat").files }
      $dir = "/" + $p.Substring(0, $p.Length - 1); $paths = @($list | Where-Object { $_.name.StartsWith($dir) } | ForEach-Object { $_.name.Substring(1) })
      if (-not $paths.Count) { throw "$pv has no $p" }
    }
    foreach ($q in $paths) {
      $c = Join-Path $cache ("npm\" + ($pv -replace "/", "\") + "\" + ($q -replace "/", "\"))
      if (-not (Test-Path $c) -or (Get-Item $c).Length -eq 0) { Say "  library $pv/$q"; Get-Url "$CDN$pv/$q" $c }
      $d = Join-Path $lib (($pv -replace "/", "\") + "\" + ($q -replace "/", "\"))
      New-Item -ItemType Directory -Force (Split-Path $d) | Out-Null; Copy-Item -Force $c $d
    }
  }
}

# ---------------------------------------------------------------- the code pointed at the copies (absolute, from the module's own address:
# right in a worker, a frame or a Blob too). Each change is counted, so a takeoff that loads its libraries differently stops the build.
function Patch($file, $pairs) {
  $path = Join-Path $atk $file; $t = [IO.File]::ReadAllText($path, $utf8)
  foreach ($pr in $pairs) {
    $n = ([regex]::Matches($t, [regex]::Escape($pr[0]))).Count
    if ($n -ne $pr[2]) { throw "$file — expected $($pr[2]) x '$($pr[0])', found $($n) — the takeoff changed how it loads its libraries; update tools\autoboq\build.ps1" }
    $t = $t.Replace($pr[0], $pr[1])
  }
  [IO.File]::WriteAllText($path, $t, $utf8)
}
$loc = 'new URL("lib/npm/", import.meta.url).href + "'
foreach ($cf in $codeFiles) {
  $t = [IO.File]::ReadAllText((Join-Path $atk $cf), $utf8)
  $n = ([regex]::Matches($t, [regex]::Escape('"' + $CDN))).Count - ([regex]::Matches($t, [regex]::Escape('"' + $CDN + '@anthropic-ai/'))).Count
  $t = [regex]::Replace($t, '"' + [regex]::Escape($CDN) + '(?!@anthropic-ai/)', $loc.Replace('$', '$$'))
  [IO.File]::WriteAllText((Join-Path $atk $cf), $t, $utf8)
  Say "  $cf — $n library address(es) pointed at app\takeoff\lib"
}
if ($tessV) {
  $o = "workerPath: new URL(""lib/npm/tesseract.js@$tessV/dist/worker.min.js"", import.meta.url).href, corePath: new URL(""lib/npm/tesseract.js-core@$coreV/"", import.meta.url).href, langPath: new URL(""lib/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int/"", import.meta.url).href, "
  Patch "takeoff.js" @(, @('Tz.createWorker("eng", 1, {', ('Tz.createWorker("eng", 1, {' + $o), 1))
}
$left = Select-String -Path (Join-Path $atk "*.js") -Pattern 'cdn\.jsdelivr\.net/npm/(?!@anthropic-ai/)' -SimpleMatch:$false
if ($left) { throw "A library address is still on the internet: $($left[0].Filename):$($left[0].LineNumber)" }
foreach ($pv in $files.Keys) { foreach ($p in @($files[$pv])) { if ($p.EndsWith("/*")) { continue }
  if (-not (Test-Path (Join-Path $lib (($pv -replace "/", "\") + "\" + ($p -replace "/", "\"))))) { throw "Missing library file $pv/$p" } } }

$stamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ss"
$info = [ordered]@{ app = "AutoBOQ"; built = $stamp; source = $source; libraries = @($files.Keys) }
[IO.File]::WriteAllText((Join-Path $app "autoboq.json"), ($info | ConvertTo-Json), $utf8)

# ---------------------------------------------------------------- AutoBOQ.exe (only when AutoBOQ.cs changed, or there is none)
$cs = if ($FromGitHub) { Join-Path $src "tools\autoboq\AutoBOQ.cs" } else { Join-Path $PSScriptRoot "AutoBOQ.cs" }
$bs = if ($FromGitHub) { Join-Path $src "tools\autoboq\build.ps1" } else { $PSCommandPath }
$exe = Join-Path $Out "AutoBOQ.exe"; $oldCs = Join-Path $Out "tools\AutoBOQ.cs"
$same = (Test-Path $exe) -and (Test-Path $oldCs) -and ((Get-FileHash $cs).Hash -eq (Get-FileHash $oldCs).Hash)
if (-not $NoExe -and -not $same) {
  $wv = "1.0.4314.35"; $pkg = Join-Path $cache "wv2-$wv"
  if (-not (Test-Path "$pkg\lib\net462\Microsoft.Web.WebView2.Core.dll")) {
    Get-Url "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$wv/microsoft.web.webview2.$wv.nupkg" "$cache\wv2.zip"
    Expand-Archive -Force "$cache\wv2.zip" $pkg
  }
  $core = "$pkg\lib\net462\Microsoft.Web.WebView2.Core.dll"; $wf = "$pkg\lib\net462\Microsoft.Web.WebView2.WinForms.dll"; $ld = "$pkg\runtimes\win-x64\native\WebView2Loader.dll"
  # the icon: "BOQ" in white on the takeoff's navy, a gold rule — 256 / 48 / 32 / 16 px PNGs in one .ico
  Add-Type -AssemblyName System.Drawing
  $imgs = @()
  foreach ($s in 256, 48, 32, 16) {
    $b = New-Object System.Drawing.Bitmap $s, $s; $g = [System.Drawing.Graphics]::FromImage($b)
    $g.SmoothingMode = "AntiAlias"; $g.TextRenderingHint = "AntiAliasGridFit"; $g.Clear([System.Drawing.Color]::Transparent)
    $r = [math]::Max(2, [int]($s * 0.18)); $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc(0, 0, 2 * $r, 2 * $r, 180, 90); $path.AddArc($s - 2 * $r - 1, 0, 2 * $r, 2 * $r, 270, 90); $path.AddArc($s - 2 * $r - 1, $s - 2 * $r - 1, 2 * $r, 2 * $r, 0, 90); $path.AddArc(0, $s - 2 * $r - 1, 2 * $r, 2 * $r, 90, 90); $path.CloseFigure()
    $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(15, 41, 66))), $path)
    $f = New-Object System.Drawing.Font("Segoe UI", [single]($s * 0.30), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $sf = New-Object System.Drawing.StringFormat; $sf.Alignment = "Center"; $sf.LineAlignment = "Center"
    $g.DrawString("BOQ", $f, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF(0, [single](-$s * 0.06), $s, $s)), $sf)
    $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 197, 49))), [single]($s * 0.2), [single]($s * 0.7), [single]($s * 0.6), [single]([math]::Max(1, $s * 0.07)))
    $g.Dispose(); $m = New-Object System.IO.MemoryStream; $b.Save($m, [System.Drawing.Imaging.ImageFormat]::Png); $imgs += , @($s, $m.ToArray()); $b.Dispose()
  }
  $ico = New-Object System.IO.MemoryStream; $w = New-Object System.IO.BinaryWriter $ico
  $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$imgs.Count); $off = 6 + 16 * $imgs.Count
  foreach ($i in $imgs) { $s = $i[0]; $w.Write([byte]($s % 256)); $w.Write([byte]($s % 256)); $w.Write([byte]0); $w.Write([byte]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$i[1].Length); $w.Write([uint32]$off); $off += $i[1].Length }
  foreach ($i in $imgs) { $w.Write($i[1]) }
  [IO.File]::WriteAllBytes("$cache\autoboq.ico", $ico.ToArray())
  $csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
  & $csc /nologo /target:winexe /platform:x64 /optimize+ "/out:$cache\AutoBOQ.exe" "/win32icon:$cache\autoboq.ico" `
    "/r:$core" "/r:$wf" /r:System.Windows.Forms.dll /r:System.Drawing.dll `
    "/resource:$core,Microsoft.Web.WebView2.Core.dll" "/resource:$wf,Microsoft.Web.WebView2.WinForms.dll" "/resource:$ld,WebView2Loader.dll" $cs
  if ($LASTEXITCODE) { throw "The C# compiler could not build AutoBOQ.exe" }
}

# ---------------------------------------------------------------- swapped in: app\, the exe, tools\, the two files beside them
$old = Join-Path $Out "app"
if (Test-Path $old) { Remove-Item -Recurse -Force $old }
Move-Item $app $old
if (Test-Path "$cache\AutoBOQ.exe") { Move-Item -Force "$cache\AutoBOQ.exe" $exe }
New-Item -ItemType Directory -Force (Join-Path $Out "tools"), (Join-Path $Out "Output") | Out-Null
Copy-Item -Force $cs $oldCs
if ([IO.Path]::GetFullPath($bs) -ne [IO.Path]::GetFullPath((Join-Path $Out "tools\build.ps1"))) { Copy-Item -Force $bs (Join-Path $Out "tools\build.ps1") }
$upd = @"
@echo off
title Update AutoBOQ
echo Updating AutoBOQ to the latest version on GitHub (main branch) ...
echo Your projects (data folder) and Excel files (Output folder) are kept.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "`$ErrorActionPreference='Stop'; `$t=Join-Path '%~dp0tools' 'build-latest.ps1'; try { Invoke-WebRequest -UseBasicParsing 'https://raw.githubusercontent.com/$Repo/$Branch/tools/autoboq/build.ps1' -OutFile `$t } catch { `$t=Join-Path '%~dp0tools' 'build.ps1' }; & `$t -FromGitHub -Out '%~dp0.'"
echo.
pause
"@
[IO.File]::WriteAllText((Join-Path $Out "Update AutoBOQ.cmd"), ($upd -replace "`r?`n", "`r`n"), (New-Object System.Text.ASCIIEncoding))
$howto = @"
AutoBOQ — drawings and your calculation in, the BOQ in the house format out (Excel)
====================================================================================

Open:  AutoBOQ.exe (a shortcut is put on the Desktop the first time). Password: as the ZD dashboards (asked each time).
       Runs with no internet: every file it needs is in the app folder. Projects are kept in the data folder here.

1. New BOQ from drawings   PDF, DWG or DXF (big files too: PDFs up to about 1 GB, AutoCAD drawings of 100 MB and more).
                           Measure on the drawing (areas, lengths, counts, walls), then Costing > BOQ (house format).
2. New BOQ from my calculation
                           Your Excel (.xlsx) or CSV calculation. Each row goes to the BOQ item its own sheet names:
                           - a "BOQ item" column (the Calculation template's pick list, a key, or the item's number), or
                           - the office Measurement sheet (a block for each item, its title row starting with the item number), or
                           - a sheet for each item, named by its number (e.g. "4.2.4 a) Slab").
                           You see where every group of rows goes before anything is added; what is not named exactly is
                           left for you to choose. Nothing is linked by guesswork.
3. Calculation template    An Excel sheet to fill: BOQ item (pick list of the standard items), Floor, Location, Description,
                           Floors (x), Nos, Length, Breadth, Height / Depth (feet: 12.5 or 12'-6"), Less (Y) for deductions.

In the BOQ:  Standard items (BOQ No. 1 Grey Structure, BOQ No. 2 Finishing, the office's own wording) - Floors (typical x N)
             - BOQ settings (title, client, quantity factor, closing sentence, one Measurement sheet or a sheet per item)
             - Check - Export Excel.
The Excel:   Main BOQ (BOQ No. 1 / No. 2, items, floor rows i- ii-, totals), Measurement (one block per item in BOQ order,
             floor-wise sub-totals, deductions as their own rows), BOQ Summary, Parameters & Notes. Every Main BOQ quantity is
             a formula on its Measurement total. Saved where you choose (the Output folder at first).

A drawing the app cannot read: the takeoff's AutoCAD helper opens it in AutoCAD on this computer, or run the AutoCAD routines
and import their CSV as your calculation.

Update AutoBOQ.cmd   the latest version from GitHub (needs the internet once; projects and Excel files are kept).
Trusted computer     AutoBOQ.exe --trust=<your trust key> once (the key of the Zameen Developments #trust= link): not asked again
                     on this computer. AutoBOQ.exe --untrust asks again.

This build: $stamp, from $source.
"@
[IO.File]::WriteAllText((Join-Path $Out "How to use AutoBOQ.txt"), ($howto -replace "`r?`n", "`r`n"), $utf8)
Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue
$mb = [math]::Round(((Get-ChildItem -Recurse -File $old | Measure-Object Length -Sum).Sum) / 1MB, 1)
Say "AutoBOQ is ready in $Out  (app $mb MB, from $source$(if ($same) { '; AutoBOQ.exe unchanged' }))"
