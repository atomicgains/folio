param([string]$Python = 'python', [switch]$QA)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
New-Item -ItemType Directory -Force -Path 'build' | Out-Null
$package = 'build\webview.zip'
if (-not (Test-Path -LiteralPath $package)) {
    Invoke-WebRequest -Uri 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4370.26/microsoft.web.webview2.1.0.4370.26.nupkg' -OutFile $package
}
if ((Get-FileHash -LiteralPath $package).Hash -ne '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4') { throw 'Unexpected WebView2 SDK checksum.' }
Expand-Archive -LiteralPath $package -DestinationPath 'build\sdk' -Force
npm.cmd ci --ignore-scripts --no-fund --no-audit
if ($LASTEXITCODE) { throw 'npm ci failed.' }
& $Python 'src\assets.py'
if ($LASTEXITCODE) { throw 'Could not create templates.' }
if ($QA) { node 'build.cjs' --qa } else { node 'build.cjs' }
if ($LASTEXITCODE) { throw 'Build failed.' }
