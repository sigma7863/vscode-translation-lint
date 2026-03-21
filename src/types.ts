export interface GlossaryTerm {
  source: string;
  preferred: string;
  caseSensitive: boolean;
}

export interface TermMatch {
  source: string;
  preferred: string;
  start: number;
  end: number;
}
