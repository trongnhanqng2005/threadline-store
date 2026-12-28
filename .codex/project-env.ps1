# Dot-source in the current PowerShell session before running project tools.
$threadlineArtifacts = Join-Path (Split-Path -Parent $PSScriptRoot) '.artifacts'
New-Item -ItemType Directory -Path $threadlineArtifacts -Force | Out-Null

$env:npm_config_cache = Join-Path $threadlineArtifacts 'npm'
$env:npm_config_update_notifier = 'false'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $threadlineArtifacts 'playwright-browsers'
$env:TEMP = $threadlineArtifacts
$env:TMP = $threadlineArtifacts
$env:CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS = '1'
$env:CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS = '1'
$env:CHROME_DEVTOOLS_MCP_NO_CONFIG_DISCOVERY = '1'
