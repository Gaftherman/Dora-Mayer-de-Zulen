param(
    [uri]$Url = 'http://localhost:4200/',
    [ValidateRange(1, 20)][int]$Runs = 5,
    [string]$OutputDirectory = (Join-Path ([IO.Path]::GetTempPath()) ('dora-lighthouse-' + (Get-Date -Format 'yyyyMMdd-HHmmss')))
)

$ErrorActionPreference = 'Stop'
if (!$Url.IsLoopback -or $Url.Scheme -notin 'http', 'https') {
    throw 'Use a loopback HTTP or HTTPS URL.'
}

$lighthouseVersion = '13.7.0'
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$OutputDirectory = (Resolve-Path -LiteralPath $OutputDirectory).Path
$records = foreach ($run in 1..$Runs) {
    $report = Join-Path $OutputDirectory "mobile-$run.json"
    $lighthouseArgs = @(
        '--yes', "lighthouse@$lighthouseVersion", $Url.AbsoluteUri,
        '--quiet', '--only-categories=performance,accessibility',
        '--throttling-method=simulate', '--output=json', "--output-path=$report",
        '--chrome-flags=--headless=new'
    )
    & npx.cmd @lighthouseArgs | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "Lighthouse failed on run $run." }

    $audit = Get-Content -LiteralPath $report -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($audit.runtimeError -or $null -eq $audit.categories.performance.score) {
        throw "Lighthouse did not collect navigational metrics on run $run. See $report."
    }
    [pscustomobject]@{
        Run = $run
        Performance = [math]::Round(100 * $audit.categories.performance.score)
        Accessibility = [math]::Round(100 * $audit.categories.accessibility.score)
        FCP_ms = [math]::Round($audit.audits.'first-contentful-paint'.numericValue)
        LCP_ms = [math]::Round($audit.audits.'largest-contentful-paint'.numericValue)
        TBT_ms = [math]::Round($audit.audits.'total-blocking-time'.numericValue)
        CLS = [math]::Round($audit.audits.'cumulative-layout-shift'.numericValue, 4)
        SI_ms = [math]::Round($audit.audits.'speed-index'.numericValue)
    }
}
$records | Export-Csv -LiteralPath (Join-Path $OutputDirectory 'summary.csv') -NoTypeInformation
$records | Format-Table -AutoSize
Write-Host "Raw Lighthouse reports: $OutputDirectory"
