# Translation Lint Helper

VS Code extension for translation contributors.  
It checks terminology consistency in `Markdown` and `PO` files using `.vscode/translation-glossary.json`, then provides Quick Fix actions.

Japanese README: `README.ja.md`

## Features

- Workspace scan (`Translation Lint: Scan Workspace`)
- Current file scan (`Translation Lint: Scan Current File`)
- Glossary reload (`Translation Lint: Reload Glossary`)
- Diagnostics in the Problems panel
- One-click Quick Fix replacement per finding

## Glossary Format

`.vscode/translation-glossary.json`:

```json
{
  "terms": [
    {
      "source": "ログイン",
      "preferred": "サインイン",
      "caseSensitive": false
    }
  ]
}
```

## Configuration

- `translationLint.enabled`: Enable/disable diagnostics
- `translationLint.includeGlobs`: Target file globs
- `translationLint.severity`: `error | warning | information | hint`

## Development

```bash
npm install
npm run compile
npm run test
```
