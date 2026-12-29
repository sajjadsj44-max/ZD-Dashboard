<# ZD Estimate: Estimate & Control as a Windows app in one folder that runs with no internet.

     powershell -ExecutionPolicy Bypass -File tools\estimate-app\build.ps1 [-Out "D:\ZD Estimate"] [-FromGitHub]

   Writes into -Out:
     ZD Estimate.exe          the app. Its window is AutoBOQ's (tools\autoboq\AutoBOQ.cs) with this app's name, address and start page,
                              so there is one host to keep; built with Windows' own C# compiler, the WebView2 libraries inside
     app\estimate\            the page's files, with ExcelJS copied beside them (app\estimate\lib) and the code pointed at that copy
     tools\, Update ZD Estimate.cmd, How to use ZD Estimate.txt
   data\ (the jobs, the app's own storage) and Output\ are never touched. Downloads are kept in .build\ for the next run. Run it with
   the app closed. #>
param([string]$Out = "D:\ZD Estimate", [switch]$FromGitHub)
$ErrorActionPreference = "Stop"; $ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Repo = "sajjadsj44-max/ZD-Dashboard"; $Branch = "main"; $Name = "ZD Estimate"; $utf8 = New-Object System.Text.UTF8Encoding($false)
$Out = [IO.Path]::GetFullPath($Out.TrimEnd('\', '.')); $cache = Join-Path $Out ".build"; New-Item -ItemType Directory -Force $cache | Out-Null
try { (Get-Item -Force $cache).Attributes = "Directory, Hidden" } catch {}
function Get-Url($url, $file) {
  New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
  for ($i = 1; ; $i++) { try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$file.part" -Headers @{"User-Agent" = "ZD-Estimate-build"}; Move-Item -Force "$file.part" $file; return } catch { if ($i -ge 3) { throw "Could not download $url - $($_.Exception.Message)" }; Start-Sleep -Seconds (2 * $i) } }
}
function Swap($t, $pairs, $what) {   # each change is counted: a source that has moved on stops the build instead of making a broken app
  foreach ($p in $pairs) { $n = ([regex]::Matches($t, [regex]::Escape($p[0]))).Count; if ($n -ne $p[2]) { throw "$what - expected $($p[2]) x '$($p[0])', found $n : update tools\estimate-app\build.ps1" }; $t = $t.Replace($p[0], $p[1]) }; return $t
}
if (Get-Process -Name $Name -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Out, [StringComparison]::OrdinalIgnoreCase) }) { throw "$Name is open: close it, then run this again." }

$need = @("estimate/index.html", "estimate/engine.js", "estimate/books.js", "estimate/files.js", "estimate/ui.js", "estimate/app.js", "estimate/control.js", "estimate/more.js", "estimate/link.js", "estimate/sample.js", "estimate/demo.js", "estimate/demo-data.js", "estimate/demo.jpg", "estimate/demo.mp4", "tools/autoboq/AutoBOQ.cs", "tools/estimate-app/build.ps1")
if ($FromGitHub) {
  $sha = (Invoke-RestMethod -UseBasicParsing -Uri "https://api.github.com/repos/$Repo/commits/$Branch" -Headers @{"User-Agent" = "ZD-Estimate-build"}).sha
  $src = Join-Path $cache "src"; if (Test-Path $src) { Remove-Item -Recurse -Force $src }
  foreach ($f in $need) { Get-Url "https://raw.githubusercontent.com/$Repo/$sha/$f" (Join-Path $src ($f -replace "/", "\")) }
  $source = "GitHub $Branch@$($sha.Substring(0, 7))"
} else {
  $src = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\..")); $rev = ""; try { $rev = (& git -C $src rev-parse --short HEAD 2>$null) } catch {}; $source = "this checkout $rev"
  foreach ($f in $need) { if (-not (Test-Path (Join-Path $src $f))) { throw "$f is missing in $src" } }
}

# ---------------------------------------------------------------- app\: the page, its Excel library beside it, its links to the online pages
$stage = Join-Path $cache "stage"; if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
$app = Join-Path $stage "app"; $es = Join-Path $app "estimate"; New-Item -ItemType Directory -Force (Join-Path $es "lib") | Out-Null
foreach ($f in $need | Where-Object { $_ -like "estimate/*" }) { Copy-Item -Force (Join-Path $src $f) $es }
$xl = "exceljs@4.4.0"; $xf = Join-Path $cache "$xl.min.js"; if (-not (Test-Path $xf)) { Get-Url "https://cdn.jsdelivr.net/npm/$xl/dist/exceljs.min.js" $xf }; Copy-Item -Force $xf (Join-Path $es "lib\exceljs.min.js")
$web = "https://sajjadsj44-max.github.io/ZD-Dashboard"
foreach ($p in @(@("ui.js", @(, @("https://cdn.jsdelivr.net/npm/$xl/dist/exceljs.min.js", "lib/exceljs.min.js", 1))), @("app.js", @(, @("'../takeoff/'", "'$web/takeoff/'", 1))), @("index.html", @(, @('href="../dashboards/"', "href=""$web/dashboards/""", 1))))) {
  $file = Join-Path $es $p[0]; [IO.File]::WriteAllText($file, (Swap ([IO.File]::ReadAllText($file, $utf8)) $p[1] $p[0]), $utf8)
}
$left = Get-ChildItem $es -File | Where-Object { ".html", ".js" -contains $_.Extension } | Select-String -Pattern 'src="https?:|cdn\.jsdelivr'; if ($left) { throw "Still loads from the internet: $($left[0].Filename):$($left[0].LineNumber)" }
$stamp = Get-Date -Format "dd-MMM-yyyy HH:mm"
[IO.File]::WriteAllText((Join-Path $app "estimate.json"), (@{app = $Name; built = $stamp; source = $source} | ConvertTo-Json), $utf8)

# ---------------------------------------------------------------- the .exe: AutoBOQ's window under this app's name
$cs = Swap ([IO.File]::ReadAllText((Join-Path $src "tools\autoboq\AutoBOQ.cs"), $utf8)) @(
  @('Name = "AutoBOQ", Host = "autoboq.example"', "Name = ""$Name"", Host = ""zd-estimate.example""", 1), @('"takeoff/index.html?autoboq"', '"estimate/index.html"', 1), @('Path.Combine(AppDir, "takeoff", "index.html")', 'Path.Combine(AppDir, "estimate", "index.html")', 1),
  @('Path.Combine(AppDir, "autoboq.json")', 'Path.Combine(AppDir, "estimate.json")', 1), @('drawings and calculations to the BOQ in the house format")]', 'estimating, programme and site control")]', 1), @('drawings and calculations to the BOQ" }', 'estimating, programme and site control" }', 1)) "AutoBOQ.cs"
$cs = $cs.Replace("AutoBOQ", $Name); $csf = Join-Path $cache "Estimate.cs"; $exe = Join-Path $Out "$Name.exe"
if (-not (Test-Path $exe) -or -not (Test-Path $csf) -or [IO.File]::ReadAllText($csf, $utf8) -ne $cs) {
  $wv = "1.0.4314.35"; $pkg = Join-Path $cache "wv2-$wv"
  if (-not (Test-Path "$pkg\lib\net462\Microsoft.Web.WebView2.Core.dll")) { Get-Url "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$wv/microsoft.web.webview2.$wv.nupkg" "$cache\wv2.zip"; Expand-Archive -Force "$cache\wv2.zip" $pkg }
  $core = "$pkg\lib\net462\Microsoft.Web.WebView2.Core.dll"; $wf = "$pkg\lib\net462\Microsoft.Web.WebView2.WinForms.dll"; $ld = "$pkg\runtimes\win-x64\native\WebView2Loader.dll"
  Add-Type -AssemblyName System.Drawing; $imgs = @()   # the icon: three bars of a programme on navy, the last one gold
  foreach ($s in 256, 48, 32, 16) {
    $b = New-Object System.Drawing.Bitmap $s, $s; $g = [System.Drawing.Graphics]::FromImage($b); $g.SmoothingMode = "AntiAlias"; $g.Clear([System.Drawing.Color]::Transparent)
    $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(15, 41, 66))), 0, 0, $s, $s); $k = 0
    foreach ($r in @(@(0.16, 0.44, 255, 255, 255), @(0.34, 0.40, 255, 255, 255), @(0.52, 0.32, 255, 197, 49))) { $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb($r[2], $r[3], $r[4]))), [single]($s * $r[0]), [single]($s * (0.22 + 0.21 * $k)), [single]($s * $r[1]), [single]([math]::Max(2, $s * 0.13))); $k++ }
    $g.Dispose(); $m = New-Object System.IO.MemoryStream; $b.Save($m, [System.Drawing.Imaging.ImageFormat]::Png); $imgs += , @($s, $m.ToArray()); $b.Dispose()
  }
  $ico = New-Object System.IO.MemoryStream; $w = New-Object System.IO.BinaryWriter $ico; $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$imgs.Count); $off = 6 + 16 * $imgs.Count
  foreach ($i in $imgs) { $s = $i[0]; $w.Write([byte]($s % 256)); $w.Write([byte]($s % 256)); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$i[1].Length); $w.Write([uint32]$off); $off += $i[1].Length }
  foreach ($i in $imgs) { $w.Write($i[1]) }; [IO.File]::WriteAllBytes("$cache\app.ico", $ico.ToArray()); [IO.File]::WriteAllText($csf, $cs, (New-Object System.Text.UTF8Encoding($true)))
  & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ "/out:$cache\app.exe" "/win32icon:$cache\app.ico" "/r:$core" "/r:$wf" /r:System.Windows.Forms.dll /r:System.Drawing.dll `
    "/resource:$core,Microsoft.Web.WebView2.Core.dll" "/resource:$wf,Microsoft.Web.WebView2.WinForms.dll" "/resource:$ld,WebView2Loader.dll" $csf
  if ($LASTEXITCODE) { Remove-Item -Force $csf; throw "The C# compiler could not build $Name.exe" }
}

# ---------------------------------------------------------------- swapped in at the end
$old = Join-Path $Out "app"; if (Test-Path $old) { Remove-Item -Recurse -Force $old }; Move-Item $app $old
if (Test-Path "$cache\app.exe") { Move-Item -Force "$cache\app.exe" $exe }
New-Item -ItemType Directory -Force (Join-Path $Out "tools"), (Join-Path $Out "Output") | Out-Null
$me = Join-Path $src "tools\estimate-app\build.ps1"; $to = Join-Path $Out "tools\build.ps1"; if ([IO.Path]::GetFullPath($me) -ne [IO.Path]::GetFullPath($to)) { Copy-Item -Force $me $to }
$upd = @"
@echo off
title Update $Name
echo Getting the latest $Name from GitHub. Your jobs (data folder) and files (Output folder) are kept.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\build.ps1" -Out "%~dp0." -FromGitHub
pause
"@
[IO.File]::WriteAllText((Join-Path $Out "Update $Name.cmd"), ($upd -replace "`r?`n", "`r`n"), (New-Object System.Text.ASCIIEncoding))
$how = @"
${Name}: price a job, plan it, and follow it on site
==================================================

Open:   $Name.exe (a shortcut is put on the Desktop the first time). No password.
        It runs with no internet. Jobs are kept in the data folder here; they are not the same store as the web page's.
        To move a job between the two, or to back it up: Save file, then Open job file on the other side.

First:  the demo opens at the start: a 5-minute video of the whole program, with chapters. Close it, and untick
        "Show this at the start" when you have seen it. Demo, at the top, opens it again.
        "Open the sample job" shows every screen filled in. Its rates are made up, for practice only.

A job, in order
  1. Bill of quantities   type it, paste it from Excel, or Import. Pick an item and build its rate in the worksheet below it.
  2. Resources            one rate for each material, labour, plant. Give each its source and date. Every worksheet follows.
  3. Preliminaries, Trades & mark-up, Quotes, Alternatives, then Checks.
  4. Activities           days, and what each follows (3, 3SS+2). Then Bill on programme: which activity does which item.
  5. Forecast, Cash flow  worked out from the two above.
  6. Job won: Overview > "Award this job". Then Valuations, Variations, Subcontracts, Costs, Material used,
     Cost & allowable, Earned value.
  7. Reports              look, print, or take to Excel (one report, or all in one file).

Keys:   Enter or F2 edit, Tab next, Ctrl+Z / Ctrl+Y undo / redo, Ctrl+C / Ctrl+V to and from Excel, Ctrl+D fill down.
        Any figure can be a formula: 12'6"*3, 600+10%, SLAB.A*2.

Update $Name.cmd   the latest version (needs the internet once).
This build: $stamp, from $source.
"@
[IO.File]::WriteAllText((Join-Path $Out "How to use $Name.txt"), ($how -replace "`r?`n", "`r`n"), (New-Object System.Text.UTF8Encoding($true)))
Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue
Write-Host "$Name is ready in $Out (from $source)"
