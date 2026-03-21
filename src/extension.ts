import * as path from "path";
import * as vscode from "vscode";
import { getSettings } from "./config";
import { getGlossaryUri, loadGlossaryTerms } from "./glossary";
import { scanFileContent } from "./scanner";
import { GlossaryTerm, TermMatch } from "./types";

const DIAGNOSTIC_SOURCE = "translation-lint";
const DIAGNOSTIC_CODE = "translation-lint-term";

interface DiagnosticData {
  preferred: string;
}

type DiagnosticWithData = vscode.Diagnostic & { data?: DiagnosticData };

function buildLineStarts(text: string): number[] {
  const lineStarts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\n") {
      lineStarts.push(index + 1);
    }
  }
  return lineStarts;
}

function offsetToPosition(offset: number, lineStarts: number[]): vscode.Position {
  let low = 0;
  let high = lineStarts.length - 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const lineStart = lineStarts[middle];
    const nextLineStart = middle + 1 < lineStarts.length ? lineStarts[middle + 1] : Number.MAX_SAFE_INTEGER;

    if (offset < lineStart) {
      high = middle - 1;
    } else if (offset >= nextLineStart) {
      low = middle + 1;
    } else {
      return new vscode.Position(middle, Math.max(0, offset - lineStart));
    }
  }

  const lastLine = lineStarts.length - 1;
  return new vscode.Position(lastLine, Math.max(0, offset - lineStarts[lastLine]));
}

function asDiagnostic(match: TermMatch, text: string, severity: vscode.DiagnosticSeverity): DiagnosticWithData {
  const lineStarts = buildLineStarts(text);
  const range = new vscode.Range(
    offsetToPosition(match.start, lineStarts),
    offsetToPosition(match.end, lineStarts)
  );

  const diagnostic = new vscode.Diagnostic(
    range,
    `用語「${match.source}」は「${match.preferred}」へ統一してください。`,
    severity
  ) as DiagnosticWithData;

  diagnostic.source = DIAGNOSTIC_SOURCE;
  diagnostic.code = DIAGNOSTIC_CODE;
  diagnostic.data = { preferred: match.preferred };

  return diagnostic;
}

async function getFolderTerms(): Promise<Map<string, GlossaryTerm[]>> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  const map = new Map<string, GlossaryTerm[]>();
  for (const folder of folders) {
    const terms = await loadGlossaryTerms(folder);
    map.set(folder.uri.toString(), terms);
  }
  return map;
}

async function readFileText(uri: vscode.Uri): Promise<string> {
  const bytes = await vscode.workspace.fs.readFile(uri);
  return Buffer.from(bytes).toString("utf8");
}

async function scanUri(
  uri: vscode.Uri,
  terms: GlossaryTerm[],
  severity: vscode.DiagnosticSeverity,
  diagnosticCollection: vscode.DiagnosticCollection
): Promise<void> {
  if (!terms.length) {
    diagnosticCollection.delete(uri);
    return;
  }

  const text = await readFileText(uri);
  const matches = scanFileContent(uri.fsPath, text, terms);
  if (!matches.length) {
    diagnosticCollection.delete(uri);
    return;
  }

  diagnosticCollection.set(
    uri,
    matches.map((match) => asDiagnostic(match, text, severity))
  );
}

async function scanWorkspace(diagnosticCollection: vscode.DiagnosticCollection): Promise<void> {
  const settings = getSettings();
  if (!settings.enabled) {
    diagnosticCollection.clear();
    return;
  }

  const folders = vscode.workspace.workspaceFolders ?? [];
  const folderTerms = await getFolderTerms();

  diagnosticCollection.clear();

  for (const folder of folders) {
    const terms = folderTerms.get(folder.uri.toString()) ?? [];
    if (!terms.length) {
      continue;
    }

    const candidates = new Set<string>();
    for (const includeGlob of settings.includeGlobs) {
      const uris = await vscode.workspace.findFiles(new vscode.RelativePattern(folder, includeGlob));
      for (const uri of uris) {
        candidates.add(uri.toString());
      }
    }

    await Promise.all(
      Array.from(candidates).map(async (uriAsString) => {
        await scanUri(vscode.Uri.parse(uriAsString), terms, settings.severity, diagnosticCollection);
      })
    );
  }
}

async function scanCurrentFile(diagnosticCollection: vscode.DiagnosticCollection): Promise<void> {
  const settings = getSettings();
  if (!settings.enabled) {
    diagnosticCollection.clear();
    return;
  }

  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    return;
  }

  const uri = editor.document.uri;
  const workspaceFolder = vscode.workspace.getWorkspaceFolder(uri);
  if (!workspaceFolder) {
    return;
  }

  const terms = await loadGlossaryTerms(workspaceFolder);
  await scanUri(uri, terms, settings.severity, diagnosticCollection);
}

function createCodeActionProvider(): vscode.CodeActionProvider {
  return {
    provideCodeActions(document, _, context) {
      const actions: vscode.CodeAction[] = [];

      for (const diagnostic of context.diagnostics) {
        const typedDiagnostic = diagnostic as DiagnosticWithData;
        if (
          typedDiagnostic.source !== DIAGNOSTIC_SOURCE ||
          typedDiagnostic.code !== DIAGNOSTIC_CODE ||
          !typedDiagnostic.data?.preferred
        ) {
          continue;
        }

        const action = new vscode.CodeAction("用語を推奨表現へ置換", vscode.CodeActionKind.QuickFix);
        action.diagnostics = [typedDiagnostic];
        action.isPreferred = true;
        action.edit = new vscode.WorkspaceEdit();
        action.edit.replace(document.uri, typedDiagnostic.range, typedDiagnostic.data.preferred);
        actions.push(action);
      }

      return actions;
    }
  };
}

async function handleGlossaryReload(diagnosticCollection: vscode.DiagnosticCollection): Promise<void> {
  await scanWorkspace(diagnosticCollection);
  vscode.window.showInformationMessage("Translation Lint: 用語集を再読込しました。");
}

function shouldScanDocument(uri: vscode.Uri): boolean {
  const extension = path.extname(uri.fsPath).toLocaleLowerCase();
  return extension === ".md" || extension === ".markdown" || extension === ".po";
}

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = vscode.languages.createDiagnosticCollection(DIAGNOSTIC_SOURCE);
  context.subscriptions.push(diagnostics);

  context.subscriptions.push(
    vscode.commands.registerCommand("translationLint.scanWorkspace", async () => {
      await scanWorkspace(diagnostics);
      vscode.window.showInformationMessage("Translation Lint: ワークスペーススキャンを完了しました。");
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("translationLint.scanCurrentFile", async () => {
      await scanCurrentFile(diagnostics);
      vscode.window.showInformationMessage("Translation Lint: 現在のファイルをスキャンしました。");
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("translationLint.reloadGlossary", async () => {
      await handleGlossaryReload(diagnostics);
    })
  );

  const provider = createCodeActionProvider();
  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(
      [
        { scheme: "file", language: "markdown" },
        { scheme: "file", pattern: "**/*.po" }
      ],
      provider
    )
  );

  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(async (document) => {
      if (!shouldScanDocument(document.uri)) {
        return;
      }
      await scanCurrentFile(diagnostics);
    })
  );

  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(async (document) => {
      if (!shouldScanDocument(document.uri)) {
        return;
      }
      await scanCurrentFile(diagnostics);
    })
  );

  const glossaryWatcher = vscode.workspace.createFileSystemWatcher("**/.vscode/translation-glossary.json");
  context.subscriptions.push(glossaryWatcher);

  context.subscriptions.push(
    glossaryWatcher.onDidChange(async () => {
      await scanWorkspace(diagnostics);
    })
  );
  context.subscriptions.push(
    glossaryWatcher.onDidCreate(async () => {
      await scanWorkspace(diagnostics);
    })
  );
  context.subscriptions.push(
    glossaryWatcher.onDidDelete(async () => {
      await scanWorkspace(diagnostics);
    })
  );

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration(async (event) => {
      if (event.affectsConfiguration("translationLint")) {
        await scanWorkspace(diagnostics);
      }
    })
  );

  void scanWorkspace(diagnostics);
}

export function deactivate(): void {}
