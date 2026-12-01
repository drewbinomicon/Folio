export type PaperSize = 'letter' | 'a4';

export interface PageSetupConfig {
  paperSize: PaperSize;
  marginTopIn: number;
  marginBottomIn: number;
  marginLeftIn: number;
  marginRightIn: number;
  headerLeft: string;
  headerCenter: string;
  headerRight: string;
  footerLeft: string;
  footerCenter: string;
  footerRight: string;
  suppressFirstPage: boolean;
}

export const DEFAULT_PAGE_SETUP: PageSetupConfig = {
  paperSize: 'letter',
  marginTopIn: 1.0,
  marginBottomIn: 1.0,
  marginLeftIn: 1.0,
  marginRightIn: 1.0,
  headerLeft: '{title}',
  headerCenter: '',
  headerRight: '{author}',
  footerLeft: '{date}',
  footerCenter: '',
  footerRight: 'Page {page} of {pages}',
  suppressFirstPage: true,
};

export interface MarginPreset {
  id: string;
  label: string;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const MARGIN_PRESETS: MarginPreset[] = [
  { id: 'normal', label: 'Normal (1.0 in)', top: 1.0, bottom: 1.0, left: 1.0, right: 1.0 },
  { id: 'narrow', label: 'Narrow (0.5 in)', top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
  { id: 'wide', label: 'Wide (1.25 in)', top: 1.0, bottom: 1.0, left: 1.25, right: 1.25 },
  { id: 'manuscript', label: 'Manuscript (1.25 / 1.5 in)', top: 1.25, bottom: 1.25, left: 1.5, right: 1.25 },
];

export interface HeaderFooterContext {
  title: string;
  author: string;
  date: string;
  page: number;
  pages: number;
}

export function interpolateRunningText(
  template: string,
  ctx: HeaderFooterContext
): string {
  if (!template) return '';
  return template
    .replace(/\{title\}/gi, ctx.title)
    .replace(/\{author\}/gi, ctx.author)
    .replace(/\{date\}/gi, ctx.date)
    .replace(/\{page\}/gi, String(ctx.page))
    .replace(/\{pages\}/gi, String(ctx.pages));
}

export function buildPandocLayoutFlags(
  setup: PageSetupConfig,
  engine: 'auto' | 'typst' | 'xelatex' | 'pdflatex'
): string[] {
  const isTypst = engine === 'auto' || engine === 'typst';
  if (isTypst) {
    return [
      `-V papersize=${setup.paperSize}`,
      `-V margin-top=${setup.marginTopIn}in`,
      `-V margin-bottom=${setup.marginBottomIn}in`,
      `-V margin-left=${setup.marginLeftIn}in`,
      `-V margin-right=${setup.marginRightIn}in`,
      '-H /tmp/folio-session/page-hf.typ',
    ];
  }
  return [
    `-V papersize=${setup.paperSize}`,
    `-V geometry:top=${setup.marginTopIn}in,bottom=${setup.marginBottomIn}in,left=${setup.marginLeftIn}in,right=${setup.marginRightIn}in`,
    '-H /tmp/folio-session/page-hf.tex',
  ];
}

export function buildYamlLayoutSnippet(setup: PageSetupConfig): string {
  const lines = [
    `papersize: ${setup.paperSize}`,
    `margin-top: ${setup.marginTopIn}in`,
    `margin-bottom: ${setup.marginBottomIn}in`,
    `margin-left: ${setup.marginLeftIn}in`,
    `margin-right: ${setup.marginRightIn}in`,
  ];
  if (setup.headerLeft) lines.push(`header-left: "${setup.headerLeft}"`);
  if (setup.headerCenter) lines.push(`header-center: "${setup.headerCenter}"`);
  if (setup.headerRight) lines.push(`header-right: "${setup.headerRight}"`);
  if (setup.footerLeft) lines.push(`footer-left: "${setup.footerLeft}"`);
  if (setup.footerCenter) lines.push(`footer-center: "${setup.footerCenter}"`);
  if (setup.footerRight) lines.push(`footer-right: "${setup.footerRight}"`);
  return lines.join('\n');
}
