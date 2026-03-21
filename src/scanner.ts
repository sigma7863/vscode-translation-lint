import * as path from "path";
import { GlossaryTerm, TermMatch } from "./types";

interface TextRange {
  start: number;
  end: number;
}

function normalizeTerms(terms: GlossaryTerm[]): GlossaryTerm[] {
  return terms.filter((term) => term.source.trim().length > 0 && term.preferred.trim().length > 0);
}

function findOffsets(haystack: string, needle: string, caseSensitive: boolean): number[] {
  if (!needle.length) {
    return [];
  }

  const result: number[] = [];
  const source = caseSensitive ? haystack : haystack.toLocaleLowerCase();
  const target = caseSensitive ? needle : needle.toLocaleLowerCase();

  let index = 0;
  while (index <= source.length - target.length) {
    const next = source.indexOf(target, index);
    if (next === -1) {
      break;
    }
    result.push(next);
    index = next + target.length;
  }

  return result;
}

function isInsideExcludedRange(start: number, end: number, excludedRanges: TextRange[]): boolean {
  return excludedRanges.some((range) => start < range.end && end > range.start);
}

function collectMarkdownExclusions(text: string): TextRange[] {
  const excludedRanges: TextRange[] = [];
  const fencedCodeRegex = /```[\s\S]*?```/g;
  const inlineCodeRegex = /`[^`\n]+`/g;

  for (const match of text.matchAll(fencedCodeRegex)) {
    if (typeof match.index === "number") {
      excludedRanges.push({ start: match.index, end: match.index + match[0].length });
    }
  }

  for (const match of text.matchAll(inlineCodeRegex)) {
    if (typeof match.index === "number") {
      excludedRanges.push({ start: match.index, end: match.index + match[0].length });
    }
  }

  return excludedRanges;
}

export function scanMarkdownText(text: string, terms: GlossaryTerm[]): TermMatch[] {
  const normalizedTerms = normalizeTerms(terms);
  const excludedRanges = collectMarkdownExclusions(text);
  const matches: TermMatch[] = [];

  for (const term of normalizedTerms) {
    const offsets = findOffsets(text, term.source, term.caseSensitive);
    for (const start of offsets) {
      const end = start + term.source.length;
      if (!isInsideExcludedRange(start, end, excludedRanges)) {
        matches.push({ source: term.source, preferred: term.preferred, start, end });
      }
    }
  }

  return matches.sort((left, right) => left.start - right.start);
}

function scanQuotedPoString(line: string, lineOffset: number, terms: GlossaryTerm[]): TermMatch[] {
  const quotedTextRegex = /"((?:\\.|[^"\\])*)"/g;
  const matches: TermMatch[] = [];

  for (const quoted of line.matchAll(quotedTextRegex)) {
    if (typeof quoted.index !== "number") {
      continue;
    }

    const content = quoted[1];
    const contentStart = lineOffset + quoted.index + 1;

    for (const term of terms) {
      const offsets = findOffsets(content, term.source, term.caseSensitive);
      for (const relativeStart of offsets) {
        const start = contentStart + relativeStart;
        matches.push({
          source: term.source,
          preferred: term.preferred,
          start,
          end: start + term.source.length
        });
      }
    }
  }

  return matches;
}

export function scanPoText(text: string, terms: GlossaryTerm[]): TermMatch[] {
  const normalizedTerms = normalizeTerms(terms);
  const lines = text.split("\n");
  const matches: TermMatch[] = [];
  let inMsgstr = false;
  let currentOffset = 0;

  for (const line of lines) {
    const msgstrStart = /^\s*msgstr(\[\d+\])?\s+/;
    const continuedString = /^\s*"/;

    if (msgstrStart.test(line)) {
      inMsgstr = true;
      matches.push(...scanQuotedPoString(line, currentOffset, normalizedTerms));
    } else if (inMsgstr && continuedString.test(line)) {
      matches.push(...scanQuotedPoString(line, currentOffset, normalizedTerms));
    } else {
      inMsgstr = false;
    }

    currentOffset += line.length + 1;
  }

  return matches.sort((left, right) => left.start - right.start);
}

export function scanFileContent(filePath: string, text: string, terms: GlossaryTerm[]): TermMatch[] {
  const extension = path.extname(filePath).toLocaleLowerCase();

  if (extension === ".md" || extension === ".markdown") {
    return scanMarkdownText(text, terms);
  }

  if (extension === ".po") {
    return scanPoText(text, terms);
  }

  return [];
}
