# Translation Lint Helper

翻訳コントリビューター向けのVSCode拡張です。  
`.vscode/translation-glossary.json` を参照して、`Markdown` と `PO` ファイルの用語統一を診断し、Quick Fixで置換できます。

## 主な機能

- ワークスペース全体スキャン (`Translation Lint: Scan Workspace`)
- 現在ファイルスキャン (`Translation Lint: Scan Current File`)
- 用語集再読込 (`Translation Lint: Reload Glossary`)
- Problemsパネルへの診断表示
- Quick Fixによる単件置換

## 用語集フォーマット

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

## 設定項目

- `translationLint.enabled`: 有効/無効
- `translationLint.includeGlobs`: スキャン対象グロブ
- `translationLint.severity`: `error | warning | information | hint`

## 開発

```bash
npm install
npm run compile
npm run test
```
