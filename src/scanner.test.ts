import { describe, expect, it } from "vitest";
import { scanMarkdownText, scanPoText } from "./scanner";
import { GlossaryTerm } from "./types";

const terms: GlossaryTerm[] = [
  { source: "ログイン", preferred: "サインイン", caseSensitive: false },
  { source: "デプロイ", preferred: "デプロイメント", caseSensitive: false }
];

describe("scanMarkdownText", () => {
  it("finds terms in markdown body", () => {
    const text = "このページではログインを説明します。";
    const matches = scanMarkdownText(text, terms);
    expect(matches).toHaveLength(1);
    expect(matches[0].preferred).toBe("サインイン");
  });

  it("ignores inline code and fenced code blocks", () => {
    const text = [
      "通常文でログインが必要です。",
      "`ログイン` は除外されます。",
      "```ts",
      "const a = 'ログイン';",
      "```"
    ].join("\n");

    const matches = scanMarkdownText(text, terms);
    expect(matches).toHaveLength(1);
    expect(matches[0].source).toBe("ログイン");
  });
});

describe("scanPoText", () => {
  it("scans only msgstr entries", () => {
    const text = [
      'msgid "ログインしてください"',
      'msgstr "ログインしてください"',
      "",
      'msgid "デプロイ"',
      'msgstr "デプロイを実行する"'
    ].join("\n");

    const matches = scanPoText(text, terms);
    expect(matches).toHaveLength(2);
    expect(matches.map((item) => item.preferred)).toEqual(["サインイン", "デプロイメント"]);
  });

  it("supports multiline msgstr", () => {
    const text = [
      'msgid ""',
      '"header"',
      'msgstr ""',
      '"ログイン"',
      '"して続行"'
    ].join("\n");

    const matches = scanPoText(text, terms);
    expect(matches).toHaveLength(1);
    expect(matches[0].preferred).toBe("サインイン");
  });
});
