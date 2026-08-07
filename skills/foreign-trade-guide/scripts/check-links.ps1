param(
    [string]$CatalogPath = (Join-Path $PSScriptRoot '..\references\resource-catalog.md'),
    [int]$TimeoutSeconds = 20
)

$resolvedCatalog = (Resolve-Path -LiteralPath $CatalogPath -ErrorAction Stop).Path
$content = Get-Content -LiteralPath $resolvedCatalog -Raw -Encoding UTF8
$matches = [regex]::Matches($content, 'https?://[^\s)>|]+')
$urls = @($matches | ForEach-Object { $_.Value } | Sort-Object -Unique)

if ($urls.Count -eq 0) {
    Write-Error "No URLs found in catalog: $resolvedCatalog"
    exit 1
}

$failed = 0
foreach ($url in $urls) {
    $status = [string](& curl.exe -L --max-time $TimeoutSeconds -o NUL -s -w '%{http_code}' $url)
    $ok = $status -match '^[23][0-9][0-9]$'
    if ($ok) {
        $label = 'OK'
    } else {
        $label = 'CHECK'
        $failed++
    }
    $row = New-Object PSObject -Property ([ordered]@{
        Status = $label
        Code = $status
        Url = $url
    })
    Write-Output $row
}

if ($failed -gt 0) {
    Write-Warning "$failed link(s) need manual review. Keep failed entries in the catalog."
    exit 1
}

Write-Host "All $($urls.Count) links returned 2xx/3xx."
