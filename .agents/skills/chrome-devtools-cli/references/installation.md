# Installation

Run the CLI through `npx` in PowerShell from the project root. Load the project environment and start an isolated browser before using the skill's examples. Session and profile files use `.artifacts/`.

PowerShell:

```powershell
. ./.codex/project-env.ps1
$env:CHROME_DEVTOOLS_MCP_SESSION_ID = 'threadline-store'
function chrome-devtools { npx.cmd -y --package chrome-devtools-mcp@latest chrome-devtools @args }
chrome-devtools --help
chrome-devtools start --isolated
```

## Troubleshooting

- **Command not found:** Verify that Node.js and `npx` are on `PATH`, then define the function in the current shell.
- **Old daemon running:** Use `chrome-devtools stop` before starting the newly resolved version.
