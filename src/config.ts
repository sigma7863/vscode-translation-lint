import * as vscode from "vscode";

export interface ExtensionSettings {
  enabled: boolean;
  includeGlobs: string[];
  severity: vscode.DiagnosticSeverity;
}

function toSeverity(input: string): vscode.DiagnosticSeverity {
  switch (input) {
    case "error":
      return vscode.DiagnosticSeverity.Error;
    case "information":
      return vscode.DiagnosticSeverity.Information;
    case "hint":
      return vscode.DiagnosticSeverity.Hint;
    case "warning":
    default:
      return vscode.DiagnosticSeverity.Warning;
  }
}

export function getSettings(): ExtensionSettings {
  const config = vscode.workspace.getConfiguration("translationLint");
  const includeGlobs = config.get<string[]>("includeGlobs", ["**/*.md", "**/*.po"]);

  return {
    enabled: config.get<boolean>("enabled", true),
    includeGlobs: includeGlobs.filter((item) => item.trim().length > 0),
    severity: toSeverity(config.get<string>("severity", "warning"))
  };
}
