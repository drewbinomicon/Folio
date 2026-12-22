/**
 * Folio — Ultra-Lightweight FLTK C++17 Word Processor
 * Copyright (C) 2026 Andrew D. Harris <andrew2325@gmail.com> with the help of Gemini
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import {
  compileMarkdownToPages,
  SAMPLE_BIBLIOGRAPHY,
  type RenderedBlock,
} from './markdownEngine';
import { buildZipArchive } from './zipBuilder';
import type { PageSetupConfig } from '../types/pageSetup';

export type ClientExportFormat =
  | 'docx'
  | 'odt'
  | 'rtf'
  | 'html'
  | 'tex'
  | 'md'
  | 'txt';

export interface ExportFormatMeta {
  id: ClientExportFormat;
  label: string;
  extension: string;
  description: string;
}

export const EXPORT_FORMATS: ExportFormatMeta[] = [
  {
    id: 'docx',
    label: 'Word Document (.docx)',
    extension: '.docx',
    description: 'OpenXML package with margins & page breaks',
  },
  {
    id: 'odt',
    label: 'OpenDocument Text (.odt)',
    extension: '.odt',
    description: 'LibreOffice / ODF 1.2 container',
  },
  {
    id: 'rtf',
    label: 'Rich Text Format (.rtf)',
    extension: '.rtf',
    description: 'Universal (Win95 WordPad, Word, Pages)',
  },
  {
    id: 'html',
    label: 'HTML Document (.html)',
    extension: '.html',
    description: 'Standalone styled web document',
  },
  {
    id: 'tex',
    label: 'LaTeX Source (.tex)',
    extension: '.tex',
    description: 'Typeset-ready geometry + fancyhdr source',
  },
  {
    id: 'md',
    label: 'Pandoc Markdown (.md)',
    extension: '.md',
    description: 'Native source with YAML frontmatter',
  },
  {
    id: 'txt',
    label: 'Plain Text (.txt)',
    extension: '.txt',
    description: 'Clean unformatted text',
  },
];

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRtf(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    const ch = s[i];
    if (ch === '\\' || ch === '{' || ch === '}') {
      out += `\\${ch}`;
    } else if (code > 127) {
      out += `\\u${code}?`;
    } else {
      out += ch;
    }
  }
  return out;
}

function escapeLatex(s: string): string {
  return s
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([#$%&_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  sup?: boolean;
}

function parseInlineRuns(text: string): InlineRun[] {
  const tokenRegex =
    /(\{\{FN:\d+\}\}|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\$[^$]+\$)/g;
  const parts = text.split(tokenRegex).filter((p) => p.length > 0);
  return parts.map((part) => {
    const fn = /^\{\{FN:(\d+)\}\}$/.exec(part);
    if (fn) return { text: fn[1], sup: true };
    if (part.startsWith('**') && part.endsWith('**')) {
      return { text: part.slice(2, -2), bold: true };
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return { text: part.slice(1, -1), italic: true };
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return { text: part.slice(1, -1), code: true };
    }
    if (part.startsWith('$') && part.endsWith('$')) {
      return { text: part.slice(1, -1), italic: true };
    }
    return { text: part };
  });
}

function stripInlineSyntax(text: string): string {
  return parseInlineRuns(text)
    .map((r) => (r.sup ? `[${r.text}]` : r.text))
    .join('');
}

function baseFileName(fileName: string): string {
  const trimmed = fileName.trim() || 'document';
  const dot = trimmed.lastIndexOf('.');
  return dot > 0 ? trimmed.slice(0, dot) : trimmed;
}

/* ============================================================================
 * 1. DOCX (OOXML ZIP Package)
 * ============================================================================ */

function docxRunsXml(text: string, baseBold = false, baseSizeHalfPt?: number): string {
  return parseInlineRuns(text)
    .map((r) => {
      const props: string[] = [];
      if (baseBold || r.bold) props.push('<w:b/>');
      if (r.italic) props.push('<w:i/>');
      if (r.code) props.push('<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>');
      if (r.sup) props.push('<w:vertAlign w:val="superscript"/>');
      if (baseSizeHalfPt) props.push(`<w:sz w:val="${baseSizeHalfPt}"/>`);
      const rPr = props.length > 0 ? `<w:rPr>${props.join('')}</w:rPr>` : '';
      return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(r.text)}</w:t></w:r>`;
    })
    .join('');
}

function buildDocxBlob(
  markdown: string,
  cslStyle: string,
  pageSetup: PageSetupConfig
): Blob {
  const doc = compileMarkdownToPages(markdown, cslStyle);
  const bodyParts: string[] = [];

  if (doc.meta.title) {
    bodyParts.push(
      `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="120"/></w:pPr>${docxRunsXml(doc.meta.title, true, 36)}</w:p>`
    );
  }
  if (doc.meta.author || doc.meta.date) {
    const sub = [doc.meta.author, doc.meta.date].filter(Boolean).join(' — ');
    bodyParts.push(
      `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr>${docxRunsXml(sub, false, 22)}</w:p>`
    );
  }

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) {
      bodyParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    }
    for (const block of page.blocks) {
      bodyParts.push(renderDocxBlock(block));
    }
    if (page.footnotes.length > 0) {
      bodyParts.push(
        `<w:p><w:pPr><w:spacing w:before="200" w:after="60"/></w:pPr>${docxRunsXml('Notes', true, 20)}</w:p>`
      );
      for (const fn of page.footnotes) {
        bodyParts.push(
          `<w:p><w:pPr><w:spacing w:after="60"/></w:pPr>${docxRunsXml(`${fn.num}. ${fn.text}`, false, 18)}</w:p>`
        );
      }
    }
  });

  if (doc.citedKeys.length > 0) {
    bodyParts.push(
      `<w:p><w:pPr><w:spacing w:before="240" w:after="100"/></w:pPr>${docxRunsXml('References', true, 28)}</w:p>`
    );
    doc.citedKeys.forEach((key, idx) => {
      const entry = SAMPLE_BIBLIOGRAPHY[key];
      const prefix = cslStyle.includes('ieee') ? `[${idx + 1}] ` : '';
      const line = entry
        ? `${prefix}${entry.author} (${entry.year}). ${entry.title}. ${entry.venue}.`
        : `${prefix}@${key}`;
      bodyParts.push(
        `<w:p><w:pPr><w:spacing w:after="80"/></w:pPr>${docxRunsXml(line, false, 20)}</w:p>`
      );
    });
  }

  // Page size & margins in twips (1 inch = 1440 twips)
  const pgW = pageSetup.paperSize === 'a4' ? 11906 : 12240;
  const pgH = pageSetup.paperSize === 'a4' ? 16838 : 15840;
  const mTop = Math.round(pageSetup.marginTopIn * 1440);
  const mBottom = Math.round(pageSetup.marginBottomIn * 1440);
  const mLeft = Math.round(pageSetup.marginLeftIn * 1440);
  const mRight = Math.round(pageSetup.marginRightIn * 1440);

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="${pgW}" w:h="${pgH}"/>
      <w:pgMar w:top="${mTop}" w:right="${mRight}" w:bottom="${mBottom}" w:left="${mLeft}" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const zip = buildZipArchive([
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: relsXml },
    { path: 'word/document.xml', content: documentXml },
  ]);
  return new Blob([zip], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function renderDocxBlock(block: RenderedBlock): string {
  switch (block.type) {
    case 'heading': {
      const sz = block.level === 1 ? 32 : block.level === 2 ? 26 : 23;
      return `<w:p><w:pPr><w:spacing w:before="220" w:after="100"/></w:pPr>${docxRunsXml(block.text, true, sz)}</w:p>`;
    }
    case 'paragraph':
      return `<w:p><w:pPr><w:spacing w:after="140"/></w:pPr>${docxRunsXml(block.text, false, 22)}</w:p>`;
    case 'blockquote':
      return `<w:p><w:pPr><w:ind w:left="720"/><w:spacing w:before="100" w:after="140"/></w:pPr>${docxRunsXml(`*${block.text}*`, false, 22)}</w:p>`;
    case 'code':
      return block.content
        .split('\n')
        .map(
          (line) =>
            `<w:p><w:pPr><w:ind w:left="360"/><w:spacing w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
        )
        .join('\n');
    case 'list':
      return block.items
        .map((item, idx) => {
          const bullet = block.ordered ? `${idx + 1}. ` : '• ';
          return `<w:p><w:pPr><w:ind w:left="480"/><w:spacing w:after="80"/></w:pPr>${docxRunsXml(bullet + item, false, 22)}</w:p>`;
        })
        .join('\n');
    case 'table': {
      const headerRow = `<w:tr>${block.headers
        .map(
          (h) =>
            `<w:tc><w:p>${docxRunsXml(h, true, 20)}</w:p></w:tc>`
        )
        .join('')}</w:tr>`;
      const bodyRows = block.rows
        .map(
          (r) =>
            `<w:tr>${r
              .map((c) => `<w:tc><w:p>${docxRunsXml(c, false, 20)}</w:p></w:tc>`)
              .join('')}</w:tr>`
        )
        .join('');
      return `<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>${headerRow}${bodyRows}</w:tbl>`;
    }
    case 'image': {
      const label = block.alt
        ? `[Image: ${block.alt} (${block.src})]`
        : `[Image: ${block.src}]`;
      return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="140"/></w:pPr>${docxRunsXml(`*${label}*`, false, 20)}</w:p>`;
    }
    case 'hr':
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6"/></w:pBdr></w:pPr></w:p>';
  }
}

/* ============================================================================
 * 2. ODT (OpenDocument Text ZIP Package)
 * ============================================================================ */

function odtSpansXml(text: string): string {
  return parseInlineRuns(text)
    .map((r) => {
      const esc = escapeXml(r.text);
      if (r.bold) return `<text:span text:style-name="BoldText">${esc}</text:span>`;
      if (r.italic) return `<text:span text:style-name="ItalicText">${esc}</text:span>`;
      if (r.code) return `<text:span text:style-name="CodeText">${esc}</text:span>`;
      if (r.sup) return `<text:span text:style-name="SupText">${esc}</text:span>`;
      return esc;
    })
    .join('');
}

function buildOdtBlob(
  markdown: string,
  cslStyle: string,
  pageSetup: PageSetupConfig
): Blob {
  const doc = compileMarkdownToPages(markdown, cslStyle);
  const bodyParts: string[] = [];

  if (doc.meta.title) {
    bodyParts.push(
      `<text:h text:style-name="TitleStyle" text:outline-level="1">${escapeXml(doc.meta.title)}</text:h>`
    );
  }
  if (doc.meta.author || doc.meta.date) {
    const sub = [doc.meta.author, doc.meta.date].filter(Boolean).join(' — ');
    bodyParts.push(`<text:p text:style-name="SubtitleStyle">${escapeXml(sub)}</text:p>`);
  }

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) {
      bodyParts.push('<text:p text:style-name="Pagebreak"/>');
    }
    for (const block of page.blocks) {
      switch (block.type) {
        case 'heading':
          bodyParts.push(
            `<text:h text:style-name="H${Math.min(3, block.level)}" text:outline-level="${block.level}">${odtSpansXml(block.text)}</text:h>`
          );
          break;
        case 'paragraph':
          bodyParts.push(`<text:p text:style-name="BodyText">${odtSpansXml(block.text)}</text:p>`);
          break;
        case 'blockquote':
          bodyParts.push(`<text:p text:style-name="QuoteText">${odtSpansXml(block.text)}</text:p>`);
          break;
        case 'code':
          for (const line of block.content.split('\n')) {
            bodyParts.push(`<text:p text:style-name="CodeBlock">${escapeXml(line)}</text:p>`);
          }
          break;
        case 'list':
          block.items.forEach((item, idx) => {
            const prefix = block.ordered ? `${idx + 1}. ` : '• ';
            bodyParts.push(
              `<text:p text:style-name="ListItem">${escapeXml(prefix)}${odtSpansXml(item)}</text:p>`
            );
          });
          break;
        case 'table': {
          const cols = block.headers.map(() => '<table:table-column/>').join('');
          const hRow = `<table:table-row>${block.headers
            .map(
              (h) =>
                `<table:table-cell><text:p text:style-name="BoldText">${odtSpansXml(h)}</text:p></table:table-cell>`
            )
            .join('')}</table:table-row>`;
          const bRows = block.rows
            .map(
              (r) =>
                `<table:table-row>${r
                  .map(
                    (c) =>
                      `<table:table-cell><text:p text:style-name="BodyText">${odtSpansXml(c)}</text:p></table:table-cell>`
                  )
                  .join('')}</table:table-row>`
            )
            .join('');
          bodyParts.push(`<table:table>${cols}${hRow}${bRows}</table:table>`);
          break;
        }
        case 'image': {
          const label = block.alt
            ? `[Image: ${stripInlineSyntax(block.alt)} (${block.src})]`
            : `[Image: ${block.src}]`;
          bodyParts.push(`<text:p text:style-name="QuoteText">${escapeXml(label)}</text:p>`);
          break;
        }
        case 'hr':
          bodyParts.push('<text:p text:style-name="BodyText">---</text:p>');
          break;
      }
    }
    if (page.footnotes.length > 0) {
      for (const fn of page.footnotes) {
        bodyParts.push(
          `<text:p text:style-name="FootnoteText">${fn.num}. ${escapeXml(fn.text)}</text:p>`
        );
      }
    }
  });

  if (doc.citedKeys.length > 0) {
    bodyParts.push('<text:h text:style-name="H2" text:outline-level="2">References</text:h>');
    doc.citedKeys.forEach((key, idx) => {
      const entry = SAMPLE_BIBLIOGRAPHY[key];
      const prefix = cslStyle.includes('ieee') ? `[${idx + 1}] ` : '';
      const line = entry
        ? `${prefix}${entry.author} (${entry.year}). ${entry.title}. ${entry.venue}.`
        : `${prefix}@${key}`;
      bodyParts.push(`<text:p text:style-name="BodyText">${escapeXml(line)}</text:p>`);
    });
  }

  const pgW = pageSetup.paperSize === 'a4' ? '210mm' : '8.5in';
  const pgH = pageSetup.paperSize === 'a4' ? '297mm' : '11in';

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="${pgW}" fo:page-height="${pgH}"
        fo:margin-top="${pageSetup.marginTopIn}in" fo:margin-bottom="${pageSetup.marginBottomIn}in"
        fo:margin-left="${pageSetup.marginLeftIn}in" fo:margin-right="${pageSetup.marginRightIn}in"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pm1"/>
  </office:master-styles>
</office:document-styles>`;

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="Pagebreak" style:family="paragraph">
      <style:paragraph-properties fo:break-before="page"/>
    </style:style>
    <style:style style:name="TitleStyle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.12in"/>
      <style:text-properties fo:font-size="18pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="SubtitleStyle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.24in"/>
      <style:text-properties fo:font-size="11pt"/>
    </style:style>
    <style:style style:name="H1" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.2in" fo:margin-bottom="0.08in"/>
      <style:text-properties fo:font-size="16pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="H2" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.16in" fo:margin-bottom="0.06in"/>
      <style:text-properties fo:font-size="13pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="H3" style:family="paragraph">
      <style:text-properties fo:font-size="11.5pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="BodyText" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.1in"/>
      <style:text-properties fo:font-size="11pt"/>
    </style:style>
    <style:style style:name="QuoteText" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="0.4in" fo:margin-bottom="0.1in"/>
      <style:text-properties fo:font-size="11pt" fo:font-style="italic"/>
    </style:style>
    <style:style style:name="ListItem" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="0.3in" fo:margin-bottom="0.05in"/>
    </style:style>
    <style:style style:name="CodeBlock" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="0.25in"/>
      <style:text-properties fo:font-family="Courier New" fo:font-size="9.5pt"/>
    </style:style>
    <style:style style:name="FootnoteText" style:family="paragraph">
      <style:text-properties fo:font-size="9pt"/>
    </style:style>
    <style:style style:name="BoldText" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="ItalicText" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
    <style:style style:name="CodeText" style:family="text"><style:text-properties fo:font-family="Courier New"/></style:style>
    <style:style style:name="SupText" style:family="text"><style:text-properties style:text-position="super 65%"/></style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      ${bodyParts.join('\n      ')}
    </office:text>
  </office:body>
</office:document-content>`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;

  // ODF requires uncompressed mimetype as the very first ZIP entry
  const zip = buildZipArchive([
    { path: 'mimetype', content: 'application/vnd.oasis.opendocument.text' },
    { path: 'styles.xml', content: stylesXml },
    { path: 'content.xml', content: contentXml },
    { path: 'META-INF/manifest.xml', content: manifestXml },
  ]);
  return new Blob([zip], { type: 'application/vnd.oasis.opendocument.text' });
}

/* ============================================================================
 * 3. RTF (Rich Text Format — compatible with Win95 WordPad through Word 365)
 * ============================================================================ */

function rtfRuns(text: string): string {
  return parseInlineRuns(text)
    .map((r) => {
      const esc = escapeRtf(r.text);
      if (r.bold) return `{\\b ${esc}}`;
      if (r.italic) return `{\\i ${esc}}`;
      if (r.code) return `{\\f1 ${esc}}`;
      if (r.sup) return `{\\super ${esc}}`;
      return esc;
    })
    .join('');
}

function buildRtfBlob(
  markdown: string,
  cslStyle: string,
  pageSetup: PageSetupConfig
): Blob {
  const doc = compileMarkdownToPages(markdown, cslStyle);
  const pgW = pageSetup.paperSize === 'a4' ? 11906 : 12240;
  const pgH = pageSetup.paperSize === 'a4' ? 16838 : 15840;
  const mt = Math.round(pageSetup.marginTopIn * 1440);
  const mb = Math.round(pageSetup.marginBottomIn * 1440);
  const ml = Math.round(pageSetup.marginLeftIn * 1440);
  const mr = Math.round(pageSetup.marginRightIn * 1440);

  const lines: string[] = [
    '{\\rtf1\\ansi\\deff0',
    '{\\fonttbl{\\f0\\froman Times New Roman;}{\\f1\\fmodern Courier New;}}',
    `\\paperw${pgW}\\paperh${pgH}\\margt${mt}\\margb${mb}\\margl${ml}\\margr${mr}`,
    '\\fs22',
  ];

  if (doc.meta.title) {
    lines.push(`\\pard\\qc\\b\\fs34 ${escapeRtf(doc.meta.title)}\\b0\\fs22\\par`);
  }
  if (doc.meta.author || doc.meta.date) {
    const sub = [doc.meta.author, doc.meta.date].filter(Boolean).join(' - ');
    lines.push(`\\pard\\qc\\sa200 ${escapeRtf(sub)}\\par`);
  }

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) lines.push('\\page');
    for (const block of page.blocks) {
      switch (block.type) {
        case 'heading': {
          const fs = block.level === 1 ? 30 : block.level === 2 ? 26 : 23;
          lines.push(`\\pard\\sb200\\sa100\\b\\fs${fs} ${rtfRuns(block.text)}\\b0\\fs22\\par`);
          break;
        }
        case 'paragraph':
          lines.push(`\\pard\\sa140 ${rtfRuns(block.text)}\\par`);
          break;
        case 'blockquote':
          lines.push(`\\pard\\li720\\sa140\\i ${rtfRuns(block.text)}\\i0\\par`);
          break;
        case 'code':
          for (const cl of block.content.split('\n')) {
            lines.push(`\\pard\\li360\\f1\\fs19 ${escapeRtf(cl)}\\f0\\fs22\\par`);
          }
          break;
        case 'list':
          block.items.forEach((item, idx) => {
            const prefix = block.ordered ? `${idx + 1}. ` : '- ';
            lines.push(`\\pard\\li480\\sa60 ${escapeRtf(prefix)}${rtfRuns(item)}\\par`);
          });
          break;
        case 'table':
          lines.push(`\\pard\\sa60\\b ${escapeRtf(block.headers.map(stripInlineSyntax).join(' | '))}\\b0\\par`);
          for (const row of block.rows) {
            lines.push(`\\pard\\sa40 ${escapeRtf(row.map(stripInlineSyntax).join(' | '))}\\par`);
          }
          break;
        case 'image': {
          const label = block.alt
            ? `[Image: ${stripInlineSyntax(block.alt)} (${block.src})]`
            : `[Image: ${block.src}]`;
          lines.push(`\\pard\\qc\\sa140\\i ${escapeRtf(label)}\\i0\\par`);
          break;
        }
        case 'hr':
          lines.push('\\pard\\sa140 ---\\par');
          break;
      }
    }
    if (page.footnotes.length > 0) {
      lines.push('\\pard\\sb180\\sa40\\fs18\\b Notes\\b0\\par');
      for (const fn of page.footnotes) {
        lines.push(`\\pard\\sa40\\fs18 ${fn.num}. ${escapeRtf(fn.text)}\\par`);
      }
      lines.push('\\fs22');
    }
  });

  if (doc.citedKeys.length > 0) {
    lines.push('\\pard\\sb220\\sa100\\b\\fs26 References\\b0\\fs22\\par');
    doc.citedKeys.forEach((key, idx) => {
      const entry = SAMPLE_BIBLIOGRAPHY[key];
      const prefix = cslStyle.includes('ieee') ? `[${idx + 1}] ` : '';
      const line = entry
        ? `${prefix}${entry.author} (${entry.year}). ${entry.title}. ${entry.venue}.`
        : `${prefix}@${key}`;
      lines.push(`\\pard\\sa60 ${escapeRtf(line)}\\par`);
    });
  }

  lines.push('}');
  return new Blob([lines.join('\r\n')], { type: 'application/rtf' });
}

/* ============================================================================
 * 4. Standalone HTML5
 * ============================================================================ */

function htmlRuns(text: string): string {
  return parseInlineRuns(text)
    .map((r) => {
      const esc = escapeHtml(r.text);
      if (r.bold) return `<strong>${esc}</strong>`;
      if (r.italic) return `<em>${esc}</em>`;
      if (r.code) return `<code>${esc}</code>`;
      if (r.sup) return `<sup>${esc}</sup>`;
      return esc;
    })
    .join('');
}

function buildHtmlBlob(
  markdown: string,
  cslStyle: string,
  pageSetup: PageSetupConfig
): Blob {
  const doc = compileMarkdownToPages(markdown, cslStyle);
  const sections: string[] = [];

  if (doc.meta.title || doc.meta.author || doc.meta.date) {
    sections.push(`<header class="doc-title">
      ${doc.meta.title ? `<h1>${escapeHtml(doc.meta.title)}</h1>` : ''}
      ${
        doc.meta.author || doc.meta.date
          ? `<p class="meta">${escapeHtml([doc.meta.author, doc.meta.date].filter(Boolean).join(' · '))}</p>`
          : ''
      }
    </header>`);
  }

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) {
      sections.push('<div class="page-break"></div>');
    }
    for (const block of page.blocks) {
      switch (block.type) {
        case 'heading': {
          const lvl = Math.min(6, Math.max(1, block.level));
          sections.push(`<h${lvl}>${htmlRuns(block.text)}</h${lvl}>`);
          break;
        }
        case 'paragraph':
          sections.push(`<p>${htmlRuns(block.text)}</p>`);
          break;
        case 'blockquote':
          sections.push(`<blockquote>${htmlRuns(block.text)}</blockquote>`);
          break;
        case 'code':
          sections.push(`<pre><code>${escapeHtml(block.content)}</code></pre>`);
          break;
        case 'list': {
          const tag = block.ordered ? 'ol' : 'ul';
          sections.push(
            `<${tag}>${block.items.map((i) => `<li>${htmlRuns(i)}</li>`).join('')}</${tag}>`
          );
          break;
        }
        case 'table':
          sections.push(
            `<table><thead><tr>${block.headers
              .map((h) => `<th>${htmlRuns(h)}</th>`)
              .join('')}</tr></thead><tbody>${block.rows
              .map(
                (r) =>
                  `<tr>${r.map((c) => `<td>${htmlRuns(c)}</td>`).join('')}</tr>`
              )
              .join('')}</tbody></table>`
          );
          break;
        case 'image': {
          const safeWidth =
            block.width && /^\d+(?:\.\d+)?(?:%|px|cm|mm|in|em|rem)$/.test(block.width)
              ? block.width
              : '80%';
          const cap = block.alt
            ? `<figcaption style="font-size:0.88rem;color:#4b5563;font-style:italic;margin-top:0.35rem;">${htmlRuns(block.alt)}</figcaption>`
            : '';
          sections.push(
            `<figure style="text-align:center;margin:1.25rem 0;"><img src="${escapeHtml(block.src)}" alt="${escapeHtml(stripInlineSyntax(block.alt) || block.src)}" style="max-width:100%;width:${escapeHtml(safeWidth)};height:auto;" />${cap}</figure>`
          );
          break;
        }
        case 'hr':
          sections.push('<hr/>');
          break;
      }
    }
    if (page.footnotes.length > 0) {
      sections.push(
        `<aside class="footnotes">${page.footnotes
          .map((fn) => `<div><sup>${fn.num}</sup> ${escapeHtml(fn.text)}</div>`)
          .join('')}</aside>`
      );
    }
  });

  if (doc.citedKeys.length > 0) {
    sections.push(
      `<section class="references"><h2>References</h2><ol>${doc.citedKeys
        .map((key, idx) => {
          const entry = SAMPLE_BIBLIOGRAPHY[key];
          const prefix = cslStyle.includes('ieee') ? `[${idx + 1}] ` : '';
          return entry
            ? `<li>${escapeHtml(prefix + entry.author)} (${escapeHtml(entry.year)}). <em>${escapeHtml(entry.title)}</em>. ${escapeHtml(entry.venue)}.</li>`
            : `<li>${escapeHtml(prefix)}@${escapeHtml(key)}</li>`;
        })
        .join('')}</ol></section>`
    );
  }

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(doc.meta.title ?? 'Folio Document')}</title>
<style>
  @page {
    size: ${pageSetup.paperSize};
    margin: ${pageSetup.marginTopIn}in ${pageSetup.marginRightIn}in ${pageSetup.marginBottomIn}in ${pageSetup.marginLeftIn}in;
  }
  body {
    font-family: Georgia, "Times New Roman", serif;
    color: #111827;
    max-width: 70ch;
    margin: 2.5rem auto;
    padding: 0 1.5rem;
    line-height: 1.65;
  }
  .doc-title { text-align: center; border-bottom: 1px solid #d1d5db; padding-bottom: 1rem; margin-bottom: 2rem; }
  .doc-title h1 { margin: 0 0 0.4rem; }
  .doc-title .meta { color: #4b5563; margin: 0; font-size: 0.95rem; }
  code, pre { font-family: "Courier New", monospace; background: #f3f4f6; }
  code { padding: 0.1rem 0.3rem; border-radius: 3px; font-size: 0.9em; }
  pre { padding: 0.9rem 1rem; overflow-x: auto; border: 1px solid #e5e7eb; }
  blockquote { margin: 1.25rem 0; padding: 0.75rem 1.1rem; background: #f9fafb; border: 1px solid #e5e7eb; font-style: italic; }
  table { width: 100%; border-collapse: collapse; margin: 1.25rem 0; font-size: 0.92rem; }
  th, td { border-bottom: 1px solid #d1d5db; padding: 0.45rem 0.6rem; text-align: left; }
  thead tr { border-top: 2px solid #374151; border-bottom: 1px solid #374151; }
  .footnotes { margin-top: 2rem; padding-top: 0.75rem; border-top: 1px solid #d1d5db; font-size: 0.85rem; color: #4b5563; }
  .page-break { page-break-after: always; border-top: 1px dashed #d1d5db; margin: 2rem 0; }
  @media print { .page-break { border: none; margin: 0; } }
</style>
</head>
<body>
${sections.join('\n')}
</body>
</html>`;

  return new Blob([html], { type: 'text/html;charset=utf-8' });
}

/* ============================================================================
 * 5. LaTeX (.tex)
 * ============================================================================ */

function latexRuns(text: string): string {
  return parseInlineRuns(text)
    .map((r) => {
      const esc = escapeLatex(r.text);
      if (r.bold) return `\\textbf{${esc}}`;
      if (r.italic) return `\\emph{${esc}}`;
      if (r.code) return `\\texttt{${esc}}`;
      if (r.sup) return `\\textsuperscript{${esc}}`;
      return esc;
    })
    .join('');
}

function buildLatexBlob(
  markdown: string,
  cslStyle: string,
  pageSetup: PageSetupConfig
): Blob {
  const doc = compileMarkdownToPages(markdown, cslStyle);
  const paper = pageSetup.paperSize === 'a4' ? 'a4paper' : 'letterpaper';

  const out: string[] = [
    `\\documentclass[11pt,${paper}]{article}`,
    `\\usepackage[top=${pageSetup.marginTopIn}in,bottom=${pageSetup.marginBottomIn}in,left=${pageSetup.marginLeftIn}in,right=${pageSetup.marginRightIn}in]{geometry}`,
    '\\usepackage{fancyhdr}',
    '\\usepackage{booktabs}',
    '\\usepackage{graphicx}',
    '\\pagestyle{fancy}',
    '\\fancyhf{}',
  ];

  if (pageSetup.headerLeft) out.push(`\\lhead{${escapeLatex(pageSetup.headerLeft)}}`);
  if (pageSetup.headerCenter) out.push(`\\chead{${escapeLatex(pageSetup.headerCenter)}}`);
  if (pageSetup.headerRight) out.push(`\\rhead{${escapeLatex(pageSetup.headerRight)}}`);
  if (pageSetup.footerLeft) out.push(`\\lfoot{${escapeLatex(pageSetup.footerLeft)}}`);
  if (pageSetup.footerCenter) out.push(`\\cfoot{${escapeLatex(pageSetup.footerCenter)}}`);
  if (pageSetup.footerRight) out.push('\\rfoot{\\thepage}');

  if (doc.meta.title) out.push(`\\title{${escapeLatex(doc.meta.title)}}`);
  if (doc.meta.author) out.push(`\\author{${escapeLatex(doc.meta.author)}}`);
  if (doc.meta.date) out.push(`\\date{${escapeLatex(doc.meta.date)}}`);

  out.push('', '\\begin{document}');
  if (doc.meta.title) out.push('\\maketitle');
  if (pageSetup.suppressFirstPage) out.push('\\thispagestyle{plain}');

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) out.push('', '\\newpage', '');
    for (const block of page.blocks) {
      switch (block.type) {
        case 'heading': {
          const cmd =
            block.level === 1
              ? '\\section'
              : block.level === 2
              ? '\\subsection'
              : '\\subsubsection';
          out.push(`${cmd}{${latexRuns(block.text)}}`);
          break;
        }
        case 'paragraph':
          out.push(latexRuns(block.text), '');
          break;
        case 'blockquote':
          out.push('\\begin{quote}', latexRuns(block.text), '\\end{quote}', '');
          break;
        case 'code':
          out.push('\\begin{verbatim}', block.content, '\\end{verbatim}', '');
          break;
        case 'list': {
          const env = block.ordered ? 'enumerate' : 'itemize';
          out.push(`\\begin{${env}}`);
          for (const item of block.items) out.push(`  \\item ${latexRuns(item)}`);
          out.push(`\\end{${env}}`, '');
          break;
        }
        case 'table': {
          const cols = block.headers.map(() => 'l').join('');
          out.push(`\\begin{tabular}{${cols}}`, '\\toprule');
          out.push(`${block.headers.map(latexRuns).join(' & ')} \\\\`, '\\midrule');
          for (const row of block.rows) {
            out.push(`${row.map(latexRuns).join(' & ')} \\\\`);
          }
          out.push('\\bottomrule', '\\end{tabular}', '');
          break;
        }
        case 'image': {
          const pctMatch = /^(\d+(?:\.\d+)?)%$/.exec(block.width ?? '');
          const texWidth = pctMatch
            ? `${(Number(pctMatch[1]) / 100).toFixed(2)}\\textwidth`
            : '0.80\\textwidth';
          out.push(
            '\\begin{figure}[h]',
            '  \\centering',
            `  \\includegraphics[width=${texWidth}]{${block.src}}`,
            ...(block.alt ? [`  \\caption{${latexRuns(block.alt)}}`] : []),
            '\\end{figure}',
            ''
          );
          break;
        }
        case 'hr':
          out.push('\\hrulefill', '');
          break;
      }
    }
  });

  out.push('\\end{document}');
  return new Blob([out.join('\n')], { type: 'application/x-tex;charset=utf-8' });
}

/* ============================================================================
 * 6. Plain Text (.txt)
 * ============================================================================ */

function buildPlainTextBlob(markdown: string, cslStyle: string): Blob {
  const doc = compileMarkdownToPages(markdown, cslStyle);
  const out: string[] = [];

  if (doc.meta.title) {
    out.push(doc.meta.title.toUpperCase());
    if (doc.meta.author || doc.meta.date) {
      out.push([doc.meta.author, doc.meta.date].filter(Boolean).join(' - '));
    }
    out.push('='.repeat(Math.min(60, doc.meta.title.length)), '');
  }

  doc.pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) out.push('\f');
    for (const block of page.blocks) {
      switch (block.type) {
        case 'heading': {
          const t = stripInlineSyntax(block.text);
          out.push(t, (block.level === 1 ? '=' : '-').repeat(t.length), '');
          break;
        }
        case 'paragraph':
          out.push(stripInlineSyntax(block.text), '');
          break;
        case 'blockquote':
          out.push(`  "${stripInlineSyntax(block.text)}"`, '');
          break;
        case 'code':
          out.push(block.content, '');
          break;
        case 'list':
          block.items.forEach((item, idx) => {
            const pfx = block.ordered ? `${idx + 1}. ` : '* ';
            out.push(`${pfx}${stripInlineSyntax(item)}`);
          });
          out.push('');
          break;
        case 'table':
          out.push(block.headers.map(stripInlineSyntax).join('\t'));
          for (const row of block.rows) {
            out.push(row.map(stripInlineSyntax).join('\t'));
          }
          out.push('');
          break;
        case 'image': {
          const caption = stripInlineSyntax(block.alt) || 'Figure';
          out.push(`[Image: ${caption} (${block.src})]`, '');
          break;
        }
        case 'hr':
          out.push('----------------------------------------', '');
          break;
      }
    }
    if (page.footnotes.length > 0) {
      out.push('Notes:');
      for (const fn of page.footnotes) out.push(`  [${fn.num}] ${fn.text}`);
      out.push('');
    }
  });

  if (doc.citedKeys.length > 0) {
    out.push('References', '----------');
    doc.citedKeys.forEach((key, idx) => {
      const entry = SAMPLE_BIBLIOGRAPHY[key];
      const prefix = cslStyle.includes('ieee') ? `[${idx + 1}] ` : '';
      out.push(
        entry
          ? `${prefix}${entry.author} (${entry.year}). ${entry.title}. ${entry.venue}.`
          : `${prefix}@${key}`
      );
    });
  }

  return new Blob([out.join('\n')], { type: 'text/plain;charset=utf-8' });
}

/* ============================================================================
 * Public Export Trigger
 * ============================================================================ */

export function exportDocumentAs(
  format: ClientExportFormat,
  fileName: string,
  markdown: string,
  cslStyle: string,
  pageSetup: PageSetupConfig
): string {
  const stem = baseFileName(fileName);
  const outName = `${stem}.${format}`;
  let blob: Blob;

  switch (format) {
    case 'docx':
      blob = buildDocxBlob(markdown, cslStyle, pageSetup);
      break;
    case 'odt':
      blob = buildOdtBlob(markdown, cslStyle, pageSetup);
      break;
    case 'rtf':
      blob = buildRtfBlob(markdown, cslStyle, pageSetup);
      break;
    case 'html':
      blob = buildHtmlBlob(markdown, cslStyle, pageSetup);
      break;
    case 'tex':
      blob = buildLatexBlob(markdown, cslStyle, pageSetup);
      break;
    case 'txt':
      blob = buildPlainTextBlob(markdown, cslStyle);
      break;
    case 'md':
    default:
      blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      break;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return outName;
}
