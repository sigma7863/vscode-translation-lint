import * as vscode from "vscode";
import { GlossaryTerm } from "./types";

interface GlossaryFile {
  terms: Array<Partial<GlossaryTerm>>;
}

export const GLOSSARY_PATH_SEGMENTS = [".vscode", "translation-glossary.json"] as const;

function toGlossaryTerm(raw: Partial<GlossaryTerm>): GlossaryTerm | null {
  if (typeof raw.source !== "string" || typeof raw.preferred !== "string") {
    return null;
  }

  const source = raw.source.trim();
  const preferred = raw.preferred.trim();

  if (!source || !preferred) {
    return null;
  }

  return {
    source,
    preferred,
    caseSensitive: Boolean(raw.caseSensitive)
  };
}

export function getGlossaryUri(workspaceFolder: vscode.WorkspaceFolder): vscode.Uri {
  return vscode.Uri.joinPath(workspaceFolder.uri, ...GLOSSARY_PATH_SEGMENTS);
}

async function readJsonFile(uri: vscode.Uri): Promise<unknown> {
  const bytes = await vscode.workspace.fs.readFile(uri);
  return JSON.parse(Buffer.from(bytes).toString("utf8"));
}

export async function loadGlossaryTerms(workspaceFolder: vscode.WorkspaceFolder): Promise<GlossaryTerm[]> {
  const uri = getGlossaryUri(workspaceFolder);

  try {
    const json = await readJsonFile(uri);
    const file = json as GlossaryFile;
    if (!file || !Array.isArray(file.terms)) {
      throw new Error("Missing `terms` array.");
    }
    return file.terms.map(toGlossaryTerm).filter((term): term is GlossaryTerm => term !== null);
  } catch (error) {
    const typedError = error as Error;
    if ((typedError as { code?: string }).code === "FileNotFound") {
      return [];
    }

    if (typedError.message.includes("ENOENT")) {
      return [];
    }

    vscode.window.showErrorMessage(
      `Translation Lint: Failed to load ${uri.fsPath}: ${typedError.message}`
    );
    return [];
  }
}
