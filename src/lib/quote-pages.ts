// Deterministic page plan for both the on-screen A4 preview and PDF/print.
// Each page owns a bounded number of elevations. Never truncate user text: long
// terms get continuation sheets, and unusual layout overflow is checked at export.
export type QuoteDocumentPage<T> =
  | { kind: "quote"; items: T[]; start: number; totals: boolean; terms?: string; signatures: boolean }
  | { kind: "terms"; terms: string; signatures: boolean }
  | { kind: "cad"; items: T[]; start: number };

const ITEMS_PER_SHEET = 3;
const INLINE_TERMS_MAX = 900;
const INLINE_TERMS_LINES = 12;
const TERMS_PAGE_MAX = 2200;
const TERMS_PAGE_LINES = 32;

export function normalizeQuoteTerms(value: unknown): string {
  return String(value || "").split(/\r?\n/).filter(line => !/^\s*(?:[-•*]\s*)?KDV\s*[:–-]?\s*(DAH[İI]L|HAR[İI]Ç)(?:[DT][İI]R)?[.!]?\s*$/iu.test(line)).join("\n");
}

/** Split at code-point/line boundaries without silently dropping any characters. */
export function termsContinuationPages(text: string): string[] {
  const chunks: string[] = [];
  let current = "", lines = 1;
  for (const char of text) {
    if (current.length >= TERMS_PAGE_MAX || (char === "\n" && lines >= TERMS_PAGE_LINES)) {
      chunks.push(current); current = ""; lines = 1;
    }
    current += char;
    if (char === "\n") lines++;
  }
  if (current) chunks.push(current);
  return chunks;
}

export function planQuoteDocument<T>(items: readonly T[], terms: string, includeLargeCad: boolean, site: boolean): QuoteDocumentPage<T>[] {
  const groups = Array.from({ length: Math.max(1, Math.ceil(items.length / ITEMS_PER_SHEET)) }, (_, n) => ({
    items: items.slice(n * ITEMS_PER_SHEET, (n + 1) * ITEMS_PER_SHEET), start: n * ITEMS_PER_SHEET,
  }));
  const inlineTerms = !site && terms.length <= INLINE_TERMS_MAX && terms.split("\n").length <= INLINE_TERMS_LINES;
  const pages: QuoteDocumentPage<T>[] = groups.map((group, n) => {
    const final = n === groups.length - 1;
    return { kind: "quote", ...group, totals: final,
      ...(final && inlineTerms ? { terms } : {}), signatures: final && (site || inlineTerms) };
  });
  if (!site && !inlineTerms) {
    const termsPages = termsContinuationPages(terms);
    termsPages.forEach((text, n) => pages.push({ kind: "terms", terms: text, signatures: n === termsPages.length - 1 }));
  }
  if (includeLargeCad) groups.filter(g => g.items.length).forEach(group => pages.push({ kind: "cad", ...group }));
  return pages;
}

export function quoteFlowOverflow(root: ParentNode): number[] {
  const sheets = Array.from(root.querySelectorAll<HTMLElement>("#a4-print-root .a4-sheet"));
  return sheets.flatMap((sheet, index) => {
    const box = sheet.getBoundingClientRect();
    const bad = sheet.scrollHeight > sheet.clientHeight + 2 || sheet.scrollWidth > sheet.clientWidth + 2
      || Array.from(sheet.querySelectorAll<HTMLElement>("[data-quote-flow]")).some(node => {
        const r = node.getBoundingClientRect();
        return r.bottom > box.bottom + 1 || r.right > box.right + 1 ||
          node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 2;
      });
    return bad ? [index + 1] : [];
  });
}

export function assertQuoteDocumentFits(root: ParentNode): void {
  const bad = quoteFlowOverflow(root);
  if (bad.length) throw new Error(`A4 sayfa ${bad.join(", ")} içeriği sığmıyor. Eksik PDF oluşturulmadı; uzun alanları kısaltın veya ayrı teklif hazırlayın.`);
}
