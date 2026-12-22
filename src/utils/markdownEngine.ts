export interface HeadingEntry {
  level: number;
  byteOffset: number;
  lineNumber: number;
  title: string;
}

export interface DocumentStats {
  words: number;
  chars: number;
  lines: number;
}

export interface FrontmatterMeta {
  title?: string;
  author?: string;
  date?: string;
  subtitle?: string;
  bodyStartIndex: number;
}

export type StyleCode =
  | 'A' // Plain text
  | 'B' // Heading
  | 'C' // Bold
  | 'D' // Italic
  | 'E' // YAML Frontmatter
  | 'F' // Footnote
  | 'G' // Citation
  | 'H' // Code / Math / LaTeX
  | 'I'; // Misspelled

export interface StyledRun {
  text: string;
  style: StyleCode;
  start: number;
  end: number;
}

export interface BibEntry {
  key: string;
  author: string;
  year: string;
  title: string;
  venue: string;
}

export const SAMPLE_BIBLIOGRAPHY: Record<string, BibEntry> = {
  knuth1984: {
    key: 'knuth1984',
    author: 'Knuth, D. E.',
    year: '1984',
    title: 'The TeXbook',
    venue: 'Addison-Wesley',
  },
  macfarlane2024: {
    key: 'macfarlane2024',
    author: 'MacFarlane, J.',
    year: '2024',
    title: 'Pandoc: A Universal Document Converter',
    venue: 'Journal of Open Source Publishing',
  },
  typst2025: {
    key: 'typst2025',
    author: 'Haug, M. & Mädje, L.',
    year: '2025',
    title: 'Typst: Programmable Markup-Based Typesetting',
    venue: 'Technical Report, TU Berlin',
  },
  spitzak2023: {
    key: 'spitzak2023',
    author: 'Spitzak, B. & FLTK Contributors',
    year: '2023',
    title: 'Fast Light Toolkit (FLTK) Architecture Guide',
    venue: 'fltk.org Documentation',
  },
};

export const INITIAL_DOCUMENT = `---
title: Minimalist Typesetting on Low-Memory Linux
author: Andrew D. Harris with the help of Gemini
date: December 2026
---

# Introduction

**Folio** is an ultra-low-memory C++17 word processor engineered for minimalist X11 Linux desktops such as *Devuan*, *Armbian*, and *Raspberry Pi OS* running Fluxbox or Window Maker.

By pairing FLTK with Pandoc [@macfarlane2024] and Typst [@typst2025], Folio keeps idle resident memory below 20 MB while supporting academic footnotes^[Footnotes are numbered automatically and placed at the bottom of the rendered page in both Typst and LaTeX outputs.], math expressions like $E = mc^2$, and legacy format imports.

Try right-clicking a flagged word like **teh** or **documnt** in the editor to test inline Hunspell-style spellcheck suggestions.

## Architecture Overview

Folio avoids Electron, WebKit, GTK, and Qt completely. External CLI filters execute asynchronously via \`posix_spawnp\`, non-blocking \`poll()\`, and \`Fl::awake()\` so typing never stalls.

| Subsystem | Library / CLI Tool | Idle Memory Budget |
| --------- | ------------------ | ------------------ |
| Windowing & Editor | FLTK 1.3 / 1.4 | 5.2 MiB |
| Inline Spellcheck | libhunspell | 3.8 MiB |
| Live PDF Rasterizer | libmupdf (4 MiB store cap) | 6.4 MiB |
| Archive Inspection | libzip | 0.6 MiB |

\\newpage

# Multi-Stage Document Pipeline

When opening proprietary or legacy office formats, \`DocumentPipeline\` creates an isolated temporary directory in \`/tmp\` and runs a safe two-stage conversion without shell invocation:

1. **Direct Pandoc formats:** \`.docx\`, \`.odt\`, \`.fodt\`, \`.rtf\`, \`.epub\`, \`.html\`, \`.rst\`, \`.org\`
2. **Legacy Document Liberation filters:** \`.doc\` via \`wvHtml\` / \`antiword\`, \`.wpd\` via \`wpd2html\`, \`.pages\` via \`pages2html\`, and \`.wps\` via \`wps2html\`
3. **PDF & Scanned OCR:** \`.pdf\` via \`pdftohtml -s -noframes\` or multi-page \`tesseract\` OCR

## Typesetting & Citations

Press **Ctrl+S** or **F5** to compile the active Markdown buffer through \`pandoc --pdf-engine=typst\` (with automatic fallback to \`xelatex\` and \`pdflatex\`) and rasterize the resulting PDF directly into the right-hand MuPDF pane [@knuth1984; @spitzak2023].

> Good engineering on constrained hardware is not about stripping away capability; it is about composing sharp, single-purpose UNIX tools behind a calm native interface.
`;

// Compact English + technical vocabulary for responsive client-side spellcheck preview
const BASE_DICTIONARY = new Set(
  (
    'a about above academic across active add added adding address after again against all allow allows almost along already also always am among an and andrew another any anyone anything anywhere apart appear apple application architecture archive archives are armbian around as ask at author automatic automatically avoid avoids back background bar based be because become becomes been before being below beside best better between bibliography binary block blocks bold book both bottom break breaks buffer build built but by call called calls calm can capability capture card case category cell cells center change changes char character characters check citation citations clean cli click client close code column columns command commands compile compiled compiles compiling complete completely composing config configuration constrained container containers content contents context control controls conversion convert converter converting copy core count create creates crisp cross ctrl current cursor custom cut data date debian december default defaults demo desktop desktops devuan dictionary direct directly directory display doc document documentation documents docx does done down download drag drop each edit editor elena else embed embedded empty enable enabled end engine engineered engines english entry entries environment environments epub error errors every example execute executes export exported exporting expression expressions ext extension external extra fallback fast feature features file files filter filters find first fit flag flagged flags fltk fluxbox focus folio font footnote footnotes for format formats formatting forward frame free from frontmatter full function gemini generate generated gets give global go good group guide handle handled handler handles hardware harris has have header heading headings help her here highlight highlighted highlighting his home html hunspell i idea idle if image images import imported importing imports in include includes index info inline input insert inserted inspect inspection install installed instead interface into is italic item items its jump keep keeps key keys layout latex left legacy let level libetonyek libhunspell libmupdf libwpd libwps libzip light lightweight like line lines linux list live load loaded loading local lock log long look low lower lua macfarlane macro macros mail main make makefile manage manual map markdown math max mb memory menu message meta metadata method mib minimal minimalist mode model modern modify module modules more most move multi mupdf must my name named names native navigation near need needs never new newpage next no non none not note notes nothing now number numbered numbers object ocr odt of off office often ok on once one only open opened opening opendocument openxml option options or org other our out outline output outputs over overview own page pagebreak pages pane panel pandoc paper paragraph parse parsed parser parsing part pass path pdf pdflatex pdftohtml pdftoppm per preview previous primary print process profile program programmable project prompt proper proprietary prose provide provides public pure push put quick quit ram raspberry rasterize rasterizer rather raw read reader ready real recent record red refresh regular render rendered rendering replace report repository require required requires resident resize resizable resource rest result resulting return rich right ris root route router routing row rows rss run running safe sample save saved saves saving scale scan scanned screen scroll search second section sections see select selected selection send set setting settings setup several shape share sharp sheet sheets shell short shortcut should show shows side sidebar signal simple single size skip slash slate small smooth so software some something sort source space span spans spell spellcheck spellchecking split standard start starter state static status step still store strip strong structure style styled styles stylesheet sub subject subprocess subsystem such suggest suggestion suggestions summary support supported supporting supports surface switch syntax system systems tab table tables tag tags take target template templates temporary term terminal tesseract test tex text than that the their them then there these they thing things think this those through time timeout title to toggle toolbar toolkit tools top total track tree try tu two type types typeset typesetting typst ultra under undo unix unlike unstyled untitled up update updated updates upon upper url us usage use used user users uses using utf valid value values vance var various version via view viewer viewport visual wait want way we web weight welcome well were what when where whether which while white who whole why wide width will window windowing windows with within without word words work workbench working workspace wrap write writer writes writing written xelatex xml yaml year yes yet you your zero zip zoom'
  ).split(' ')
);

const COMMON_TYPOS: Record<string, string[]> = {
  teh: ['the', 'ten', 'tea'],
  documnt: ['document', 'documents'],
  recieve: ['receive', 'relieve'],
  seperate: ['separate', 'desperate'],
  occured: ['occurred', 'occurs'],
  adress: ['address', 'dress'],
  langauge: ['language', 'languages'],
  markdownn: ['markdown'],
  spellchek: ['spellcheck'],
  proccessor: ['processor', 'process'],
  linx: ['linux', 'links'],
  fnt: ['font', 'fit'],
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}

export function isWordMisspelled(word: string, sessionDict: Set<string>): boolean {
  const clean = word.replace(/^'+|'+$/g, '');
  if (clean.length < 2) return false;
  if (/^[A-Z0-9]+$/.test(clean)) return false; // Acronyms
  if (/\d/.test(clean)) return false;
  const lower = clean.toLowerCase();
  if (COMMON_TYPOS[lower]) return true;
  if (sessionDict.has(lower) || BASE_DICTIONARY.has(lower)) return false;
  // Simple plural/past/gerund stemmer to keep false positives low
  if (lower.endsWith('s') && BASE_DICTIONARY.has(lower.slice(0, -1))) return false;
  if (lower.endsWith('es') && BASE_DICTIONARY.has(lower.slice(0, -2))) return false;
  if (lower.endsWith('ed') && BASE_DICTIONARY.has(lower.slice(0, -2))) return false;
  if (lower.endsWith('d') && BASE_DICTIONARY.has(lower.slice(0, -1))) return false;
  if (lower.endsWith('ing') && BASE_DICTIONARY.has(lower.slice(0, -3))) return false;
  if (lower.endsWith('ly') && BASE_DICTIONARY.has(lower.slice(0, -2))) return false;
  // Flag unknown words that are reasonably close to a dictionary word or known typos
  for (const dictWord of BASE_DICTIONARY) {
    if (Math.abs(dictWord.length - lower.length) <= 1 && levenshtein(lower, dictWord) === 1) {
      return true;
    }
  }
  return false;
}

export function getSpellingSuggestions(word: string, sessionDict: Set<string>): string[] {
  const lower = word.toLowerCase().replace(/^'+|'+$/g, '');
  if (COMMON_TYPOS[lower]) {
    return COMMON_TYPOS[lower];
  }
  const scored: { w: string; d: number }[] = [];
  const pool = [...BASE_DICTIONARY, ...sessionDict];
  for (const candidate of pool) {
    if (Math.abs(candidate.length - lower.length) > 2) continue;
    const d = levenshtein(lower, candidate);
    if (d > 0 && d <= 2) {
      scored.push({ w: candidate, d });
    }
  }
  scored.sort((a, b) => a.d - b.d || a.w.localeCompare(b.w));
  const isCapitalized = word.length > 0 && word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase();
  return scored.slice(0, 6).map((s) => (isCapitalized ? s.w[0].toUpperCase() + s.w.slice(1) : s.w));
}

export function computeStats(text: string): DocumentStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = Array.from(text).length;
  const lines = text.length === 0 ? 1 : text.split('\n').length;
  return { words, chars, lines };
}

export function extractFrontmatter(markdown: string): FrontmatterMeta {
  const meta: FrontmatterMeta = { bodyStartIndex: 0 };
  if (!markdown.startsWith('---\n') && !markdown.startsWith('---\r\n')) {
    return meta;
  }
  const lines = markdown.split('\n');
  let offset = lines[0].length + 1;
  for (let idx = 1; idx < lines.length; idx++) {
    const raw = lines[idx];
    const clean = raw.replace(/\r$/, '').trim();
    offset += raw.length + 1;
    if (clean === '---' || clean === '...') {
      meta.bodyStartIndex = Math.min(offset, markdown.length);
      return meta;
    }
    const colon = clean.indexOf(':');
    if (colon > 0) {
      const k = clean.slice(0, colon).trim().toLowerCase();
      const v = clean.slice(colon + 1).trim().replace(/^["']|["']$/g, '');
      if (k === 'title') meta.title = v;
      else if (k === 'author') meta.author = v;
      else if (k === 'date') meta.date = v;
      else if (k === 'subtitle') meta.subtitle = v;
    }
  }
  return meta;
}

export function extractOutline(markdown: string): HeadingEntry[] {
  const entries: HeadingEntry[] = [];
  const meta = extractFrontmatter(markdown);
  let i = meta.bodyStartIndex;
  let lineNumber = markdown.slice(0, i).split('\n').length;
  let inFence = false;
  let fenceChar = '`';

  while (i < markdown.length) {
    let lineEnd = markdown.indexOf('\n', i);
    if (lineEnd === -1) lineEnd = markdown.length;
    const line = markdown.slice(i, lineEnd).replace(/\r$/, '');

    if (line.startsWith('```') || line.startsWith('~~~')) {
      if (!inFence) {
        inFence = true;
        fenceChar = line[0];
      } else if (line[0] === fenceChar) {
        inFence = false;
      }
    } else if (!inFence) {
      const match = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
      if (match) {
        entries.push({
          level: match[1].length,
          byteOffset: i,
          lineNumber,
          title: match[2],
        });
      }
    }

    i = lineEnd + 1;
    lineNumber++;
  }
  return entries;
}

/**
 * Mirrors EditorWidget::parseAndStyleBuffer() producing styled runs for
 * every character in the Markdown document.
 */
export function tokenizeMarkdownStyles(
  text: string,
  spellEnabled: boolean,
  sessionDict: Set<string>
): StyledRun[] {
  const n = text.length;
  const styles: StyleCode[] = new Array<StyleCode>(n).fill('A');
  let i = 0;

  // 1. YAML frontmatter
  if (n >= 4 && text.startsWith('---') && (text[3] === '\n' || text[3] === '\r')) {
    const meta = extractFrontmatter(text);
    const fmEnd = meta.bodyStartIndex > 0 ? meta.bodyStartIndex : n;
    for (let k = 0; k < fmEnd; k++) styles[k] = 'E';
    i = fmEnd;
  }

  let inFence = false;
  let fenceChar = '`';

  while (i < n) {
    let lineEnd = text.indexOf('\n', i);
    if (lineEnd === -1) lineEnd = n;
    const line = text.slice(i, lineEnd);

    if (line.startsWith('```') || line.startsWith('~~~')) {
      if (!inFence) {
        inFence = true;
        fenceChar = line[0];
      } else if (line[0] === fenceChar) {
        inFence = false;
      }
      for (let k = i; k < lineEnd; k++) styles[k] = 'H';
      i = lineEnd + 1;
      continue;
    }

    if (inFence) {
      for (let k = i; k < lineEnd; k++) styles[k] = 'H';
      i = lineEnd + 1;
      continue;
    }

    let isHeading = false;
    const hMatch = /^(#{1,6})\s/.exec(line);
    if (hMatch) {
      for (let k = i; k < lineEnd; k++) styles[k] = 'B';
      isHeading = true;
    }

    if (!isHeading) {
      let j = i;
      while (j < lineEnd) {
        if (text[j] === '\\' && j + 1 < lineEnd && /[A-Za-z]/.test(text[j + 1])) {
          let k = j + 1;
          while (k < lineEnd && /[A-Za-z]/.test(text[k])) k++;
          for (let p = j; p < k; p++) styles[p] = 'H';
          j = k;
          continue;
        }
        if (text[j] === '`') {
          const close = text.indexOf('`', j + 1);
          if (close !== -1 && close < lineEnd) {
            for (let p = j; p <= close; p++) styles[p] = 'H';
            j = close + 1;
            continue;
          }
        }
        if (text[j] === '$') {
          const close = text.indexOf('$', j + 1);
          if (close !== -1 && close < lineEnd) {
            for (let p = j; p <= close; p++) styles[p] = 'H';
            j = close + 1;
            continue;
          }
        }
        if (text[j] === '^' && j + 1 < lineEnd && text[j + 1] === '[') {
          const close = text.indexOf(']', j + 2);
          if (close !== -1 && close < lineEnd) {
            for (let p = j; p <= close; p++) styles[p] = 'F';
            j = close + 1;
            continue;
          }
        }
        if (text[j] === '[' && j + 1 < lineEnd && text[j + 1] === '^') {
          const close = text.indexOf(']', j + 2);
          if (close !== -1 && close < lineEnd) {
            for (let p = j; p <= close; p++) styles[p] = 'F';
            j = close + 1;
            continue;
          }
        }
        if (text[j] === '!' && j + 1 < lineEnd && text[j + 1] === '[') {
          const closeBracket = text.indexOf(']', j + 2);
          if (closeBracket !== -1 && closeBracket + 1 < lineEnd && text[closeBracket + 1] === '(') {
            const closeParen = text.indexOf(')', closeBracket + 2);
            if (closeParen !== -1 && closeParen < lineEnd) {
              let endIdx = closeParen;
              if (closeParen + 1 < lineEnd && text[closeParen + 1] === '{') {
                const closeBrace = text.indexOf('}', closeParen + 2);
                if (closeBrace !== -1 && closeBrace < lineEnd) {
                  endIdx = closeBrace;
                }
              }
              for (let p = j; p <= closeBracket; p++) styles[p] = 'F';
              for (let p = closeBracket + 1; p <= endIdx; p++) styles[p] = 'G';
              j = endIdx + 1;
              continue;
            }
          }
        }
        if (text[j] === '[') {
          const close = text.indexOf(']', j + 1);
          if (close !== -1 && close < lineEnd) {
            const at = text.indexOf('@', j + 1);
            if (at !== -1 && at < close) {
              for (let p = j; p <= close; p++) styles[p] = 'G';
              j = close + 1;
              continue;
            }
          }
        }
        if (
          j + 1 < lineEnd &&
          ((text[j] === '*' && text[j + 1] === '*') || (text[j] === '_' && text[j + 1] === '_'))
        ) {
          const delim = text.slice(j, j + 2);
          const close = text.indexOf(delim, j + 2);
          if (close !== -1 && close < lineEnd) {
            for (let p = j; p < close + 2; p++) styles[p] = 'C';
            j = close + 2;
            continue;
          }
        }
        if ((text[j] === '*' || text[j] === '_') && !(j + 1 < lineEnd && /\s/.test(text[j + 1]))) {
          const close = text.indexOf(text[j], j + 1);
          if (close !== -1 && close < lineEnd && close > j + 1) {
            for (let p = j; p <= close; p++) styles[p] = 'D';
            j = close + 1;
            continue;
          }
        }
        j++;
      }
    }

    if (spellEnabled) {
      let j = i;
      while (j < lineEnd) {
        if (!/[A-Za-z']/.test(text[j])) {
          j++;
          continue;
        }
        const wStart = j;
        while (j < lineEnd && /[A-Za-z']/.test(text[j])) j++;
        const wEnd = j;
        const st = styles[wStart];
        if (st === 'E' || st === 'G' || st === 'H') continue;
        const word = text.slice(wStart, wEnd);
        if (isWordMisspelled(word, sessionDict)) {
          for (let p = wStart; p < wEnd; p++) styles[p] = 'I';
        }
      }
    }

    i = lineEnd + 1;
  }

  // Coalesce contiguous runs of the same style
  const runs: StyledRun[] = [];
  let start = 0;
  while (start < n) {
    let end = start + 1;
    while (end < n && styles[end] === styles[start]) end++;
    runs.push({ text: text.slice(start, end), style: styles[start], start, end });
    start = end;
  }
  return runs;
}

export interface RenderedFootnote {
  num: number;
  text: string;
  kind: 'inline' | 'ref';
  label?: string;
  inlineIdx?: number;
}

export interface RenderedPage {
  pageNumber: number;
  blocks: RenderedBlock[];
  footnotes: RenderedFootnote[];
  isTitlePage: boolean;
}

export type RenderedBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'blockquote'; text: string }
  | { type: 'code'; lang: string; content: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'image'; alt: string; src: string; width?: string; imageIndex: number }
  | { type: 'hr' };

export interface CompiledDocument {
  meta: FrontmatterMeta;
  pages: RenderedPage[];
  citedKeys: string[];
}

export function formatInlineCitation(
  rawCite: string,
  cslStyle: string,
  citedOrder: string[]
): string {
  const keys = Array.from(rawCite.matchAll(/@([A-Za-z0-9_:-]+)/g)).map((m) => m[1]);
  if (keys.length === 0) return `[${rawCite}]`;

  for (const k of keys) {
    if (!citedOrder.includes(k)) citedOrder.push(k);
  }

  if (cslStyle.includes('ieee')) {
    const nums = keys.map((k) => citedOrder.indexOf(k) + 1);
    return `[${nums.join(', ')}]`;
  }

  const labels = keys.map((k) => {
    const entry = SAMPLE_BIBLIOGRAPHY[k];
    if (!entry) return k;
    const surname = entry.author.split(',')[0];
    return cslStyle.includes('apa') ? `${surname}, ${entry.year}` : `${surname} ${entry.year}`;
  });
  return `(${labels.join('; ')})`;
}

export function compileMarkdownToPages(markdown: string, cslStyle: string): CompiledDocument {
  const meta = extractFrontmatter(markdown);
  const body = markdown.slice(meta.bodyStartIndex);

  // Collect reference footnote definitions [^id]: text across the body (outside code fences)
  const refDefs = new Map<string, string>();
  {
    const allLines = body.replace(/\r/g, '').split('\n');
    let inFence = false;
    let fenceChar = '`';
    for (const rawLine of allLines) {
      const t = rawLine.trim();
      if (t.startsWith('```') || t.startsWith('~~~')) {
        if (!inFence) {
          inFence = true;
          fenceChar = t[0];
        } else if (t[0] === fenceChar) {
          inFence = false;
        }
        continue;
      }
      if (inFence) continue;
      const defMatch = /^\[\^([A-Za-z0-9_-]+)\]:\s*(.*)$/.exec(t);
      if (defMatch) {
        refDefs.set(defMatch[1], defMatch[2]);
      }
    }
  }

  const rawPages = body.split(/^\s*(?:\\newpage|\\pagebreak|<!--\s*pagebreak\s*-->)\s*$/m);

  let footnoteCounter = 0;
  let inlineFootnoteCounter = 0;
  let imageCounter = 0;
  const citedKeys: string[] = [];

  const pages: RenderedPage[] = rawPages.map((pageText, pageIdx) => {
    const footnotes: RenderedFootnote[] = [];
    const processInlineMarkers = (input: string): string => {
      // Inline footnotes ^[text] and reference footnotes [^label]
      let out = input.replace(
        /\^\[([^\]]*)\]|\[\^([A-Za-z0-9_-]+)\](?!:)/g,
        (_m, inlineText: string | undefined, refLabel: string | undefined) => {
          footnoteCounter++;
          if (refLabel !== undefined) {
            footnotes.push({
              num: footnoteCounter,
              text: refDefs.get(refLabel) ?? '',
              kind: 'ref',
              label: refLabel,
            });
          } else {
            footnotes.push({
              num: footnoteCounter,
              text: inlineText ?? '',
              kind: 'inline',
              inlineIdx: inlineFootnoteCounter++,
            });
          }
          return `{{FN:${footnoteCounter}}}`;
        }
      );
      out = out.replace(/\[([^\]]*@[A-Za-z0-9_:-]+[^\]]*)\]/g, (_m, inner: string) => {
        return formatInlineCitation(inner, cslStyle, citedKeys);
      });
      return out;
    };

    const lines = pageText.replace(/\r/g, '').split('\n');
    const blocks: RenderedBlock[] = [];
    let idx = 0;

    while (idx < lines.length) {
      const line = lines[idx];
      const trimmed = line.trim();

      if (trimmed === '') {
        idx++;
        continue;
      }

      // Skip reference footnote definition lines (rendered in the bottom-of-page footnote zone)
      if (/^\[\^([A-Za-z0-9_-]+)\]:\s*/.test(trimmed)) {
        idx++;
        continue;
      }

      // Fenced code block
      if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
        const fence = trimmed.slice(0, 3);
        const lang = trimmed.slice(3).trim();
        const codeLines: string[] = [];
        idx++;
        while (idx < lines.length && !lines[idx].trim().startsWith(fence)) {
          codeLines.push(lines[idx]);
          idx++;
        }
        idx++;
        blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
        continue;
      }

      // Heading
      const hMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
      if (hMatch) {
        blocks.push({
          type: 'heading',
          level: hMatch[1].length,
          text: processInlineMarkers(hMatch[2]),
        });
        idx++;
        continue;
      }

      // Standalone Markdown image: ![Caption](path/to/image.png){width=80%}
      const imgMatch =
        /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)(?:\{([^}]*)\})?$/.exec(trimmed);
      if (imgMatch) {
        const attrRaw = imgMatch[3] ?? '';
        const widthMatch = /width\s*=\s*([^\s,}]+)/i.exec(attrRaw);
        blocks.push({
          type: 'image',
          alt: processInlineMarkers(imgMatch[1].trim()),
          src: imgMatch[2].trim(),
          width: widthMatch ? widthMatch[1].replace(/^["']|["']$/g, '') : undefined,
          imageIndex: imageCounter++,
        });
        idx++;
        continue;
      }

      // Horizontal rule
      if (/^([-*_])\1{2,}$/.test(trimmed)) {
        blocks.push({ type: 'hr' });
        idx++;
        continue;
      }

      // Markdown table
      if (
        trimmed.startsWith('|') &&
        idx + 1 < lines.length &&
        /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[idx + 1].trim())
      ) {
        const splitRow = (r: string) =>
          r
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => processInlineMarkers(c.trim()));

        const headers = splitRow(trimmed);
        idx += 2;
        const rows: string[][] = [];
        while (idx < lines.length && lines[idx].trim().startsWith('|')) {
          rows.push(splitRow(lines[idx]));
          idx++;
        }
        blocks.push({ type: 'table', headers, rows });
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (idx < lines.length && lines[idx].trim().startsWith('>')) {
          quoteLines.push(lines[idx].trim().replace(/^>\s?/, ''));
          idx++;
        }
        blocks.push({ type: 'blockquote', text: processInlineMarkers(quoteLines.join(' ')) });
        continue;
      }

      // Unordered or Ordered list
      if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        const ordered = /^\d+\.\s+/.test(trimmed);
        const items: string[] = [];
        while (
          idx < lines.length &&
          (ordered ? /^\d+\.\s+/.test(lines[idx].trim()) : /^[-*+]\s+/.test(lines[idx].trim()))
        ) {
          items.push(
            processInlineMarkers(
              lines[idx].trim().replace(ordered ? /^\d+\.\s+/ : /^[-*+]\s+/, '')
            )
          );
          idx++;
        }
        blocks.push({ type: 'list', ordered, items });
        continue;
      }

      // Paragraph
      const paraLines: string[] = [];
      while (
        idx < lines.length &&
        lines[idx].trim() !== '' &&
        !/^(#{1,6}\s|```|~~~|>|[-*+]\s|\d+\.\s|\||!\[[^\]]*\]\(|\[\^[A-Za-z0-9_-]+\]:)/.test(
          lines[idx].trim()
        )
      ) {
        paraLines.push(lines[idx].trim());
        idx++;
      }
      if (paraLines.length === 0) {
        paraLines.push(trimmed);
        idx++;
      }
      blocks.push({ type: 'paragraph', text: processInlineMarkers(paraLines.join(' ')) });
    }

    return {
      pageNumber: pageIdx + 1,
      blocks,
      footnotes,
      isTitlePage: pageIdx === 0 && Boolean(meta.title || meta.author),
    };
  });

  return { meta, pages, citedKeys };
}

/**
 * Updates {width=XX%} on the Nth standalone Markdown image line in-place (zero extra buffers).
 */
export function updateImageWidthInMarkdown(
  markdown: string,
  targetImageIndex: number,
  widthPct: number
): string {
  const clamped = Math.max(15, Math.min(100, Math.round(widthPct)));
  const meta = extractFrontmatter(markdown);
  const head = markdown.slice(0, meta.bodyStartIndex);
  const body = markdown.slice(meta.bodyStartIndex);
  const lines = body.split('\n');

  let inFence = false;
  let fenceChar = '`';
  let seen = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const hasCr = raw.endsWith('\r');
    const clean = hasCr ? raw.slice(0, -1) : raw;
    const trimmed = clean.trim();

    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      if (!inFence) {
        inFence = true;
        fenceChar = trimmed[0];
      } else if (trimmed[0] === fenceChar) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    const m = /^(\s*!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\))(?:\{([^}]*)\})?(\s*)$/.exec(clean);
    if (!m) continue;

    if (seen === targetImageIndex) {
      const prefix = m[1];
      const existingAttr = (m[2] ?? '').trim();
      const suffix = m[3] ?? '';
      let nextAttr: string;
      if (!existingAttr) {
        nextAttr = `width=${clamped}%`;
      } else if (/width\s*=\s*[^\s,}]+/i.test(existingAttr)) {
        nextAttr = existingAttr.replace(/width\s*=\s*[^\s,}]+/i, `width=${clamped}%`);
      } else {
        nextAttr = `${existingAttr} width=${clamped}%`;
      }
      lines[i] = `${prefix}{${nextAttr}}${suffix}${hasCr ? '\r' : ''}`;
      return head + lines.join('\n');
    }
    seen++;
  }

  return markdown;
}

/**
 * Updates either an inline ^[text] footnote or a bottom-of-page [^label]: text definition
 * directly inside the single Markdown string.
 */
export function updateFootnoteInMarkdown(
  markdown: string,
  fn: RenderedFootnote,
  nextText: string
): string {
  const singleLine = nextText.replace(/[\r\n]+/g, ' ');
  const meta = extractFrontmatter(markdown);
  const head = markdown.slice(0, meta.bodyStartIndex);
  const body = markdown.slice(meta.bodyStartIndex);

  if (fn.kind === 'ref' && fn.label) {
    const escaped = fn.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const defRe = new RegExp(`^(\\[\\^${escaped}\\]:[ \\t]*)(.*)$`, 'm');
    if (defRe.test(body)) {
      return head + body.replace(defRe, `$1${singleLine}`);
    }
    const sep = body.endsWith('\n') ? '' : '\n';
    return `${head}${body}${sep}\n[^${fn.label}]: ${singleLine}\n`;
  }

  if (fn.kind === 'inline' && fn.inlineIdx !== undefined) {
    const safeInline = singleLine.replace(/\]/g, ')');
    let seen = 0;
    const lines = body.split('\n');
    let inFence = false;
    let fenceChar = '`';

    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (t.startsWith('```') || t.startsWith('~~~')) {
        if (!inFence) {
          inFence = true;
          fenceChar = t[0];
        } else if (t[0] === fenceChar) {
          inFence = false;
        }
        continue;
      }
      if (inFence) continue;
      if (/^\[\^[A-Za-z0-9_-]+\]:/.test(t)) continue;

      lines[i] = lines[i].replace(/\^\[([^\]]*)\]/g, (match) => {
        if (seen++ === fn.inlineIdx) {
          return `^[${safeInline}]`;
        }
        return match;
      });
    }
    return head + lines.join('\n');
  }

  return markdown;
}

/**
 * Inserts a numbered Pandoc reference footnote [^n] at cursorOffset and places
 * its definition [^n]: at the bottom of the current page (just before the next
 * pagebreak or end of document). Zero extra RAM or shadow buffers.
 */
export function insertPageFootnoteInMarkdown(
  markdown: string,
  cursorOffset: number
): { nextMarkdown: string; caretAfterRef: number; label: string; pageIndex: number } {
  const clampedCursor = Math.max(0, Math.min(cursorOffset, markdown.length));

  // Find next unused numeric footnote label
  const used = new Set<number>();
  for (const m of markdown.matchAll(/\[\^(\d+)\]/g)) {
    used.add(Number(m[1]));
  }
  let n = 1;
  while (used.has(n)) n++;
  const label = String(n);
  const refToken = `[^${label}]`;

  // Insert [^n] at the cursor
  const withRef =
    markdown.slice(0, clampedCursor) + refToken + markdown.slice(clampedCursor);
  const caretAfterRef = clampedCursor + refToken.length;

  // Locate the bottom of the current page (before the next \newpage / \pagebreak / EOF)
  const meta = extractFrontmatter(withRef);
  const afterRef = withRef.slice(caretAfterRef);
  const pbMatch = /^\s*(?:\\newpage|\\pagebreak|<!--\s*pagebreak\s*-->)\s*$/m.exec(afterRef);
  const pageEndOffset = pbMatch ? caretAfterRef + pbMatch.index : withRef.length;

  const beforePageEnd = withRef.slice(0, pageEndOffset).replace(/[ \t]*$/, '');
  const afterPageEnd = withRef.slice(pageEndOffset);
  const needsDoubleNewline =
    beforePageEnd.length > 0 && !beforePageEnd.endsWith('\n\n') && !/\[\^\d+\]:[^\n]*\n?$/.test(beforePageEnd);
  const prefix = beforePageEnd.endsWith('\n')
    ? needsDoubleNewline
      ? '\n'
      : ''
    : needsDoubleNewline
    ? '\n\n'
    : '\n';
  const defLine = `${prefix}[^${label}]: \n${afterPageEnd ? '\n' : ''}`;
  const nextMarkdown = beforePageEnd + defLine + afterPageEnd;

  // Determine which 0-based page the footnote belongs to
  const bodyBeforeCursor = withRef.slice(meta.bodyStartIndex, caretAfterRef);
  const pageBreaksBefore = bodyBeforeCursor.match(
    /^\s*(?:\\newpage|\\pagebreak|<!--\s*pagebreak\s*-->)\s*$/gm
  );
  const pageIndex = pageBreaksBefore ? pageBreaksBefore.length : 0;

  return { nextMarkdown, caretAfterRef, label, pageIndex };
}
