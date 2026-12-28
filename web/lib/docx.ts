// A small .docx writer: paragraphs, headings, tables, a cover picture, one header and footer (PRD v2 §12.16).
// A .docx is a zip of XML parts; the zip comes from SheetJS (already a dependency), so no Word library is needed.
export type Run = string | { text: string; bold?: boolean; underline?: boolean; small?: boolean; mark?: boolean }; // mark: yellow, "fill this in"
// A table cell: text, or paragraphs and tables spanning one or more columns.
export type Cell = Run | Run[] | { blocks: Block[]; span?: number };
export type Block =
  | { kind: "p"; runs: Run[]; style?: "Title" | "Heading1" | "Heading2"; align?: "center" | "right" | "both"; indent?: number; first?: boolean }
  | { kind: "table"; widths: number[]; rows: Cell[][]; border?: boolean; head?: boolean; width?: number; align?: "right" } // width: % of the page
  | { kind: "break" };
export type Picture = { data: Uint8Array; type: "png" | "jpeg"; width: number; height: number };
// front: pages before the cover (the memo), without header or footer. blocks: the report, whose pages count from 1.
export type Doc = { header: string; footer: string; front?: Block[]; cover?: Picture; blocks: Block[] };

const NS = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
].join(" ");
const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1440; // A4 and 2.54 cm margins, in twips
const TEXT_W = PAGE_W - 2 * MARGIN;

// Also drops control characters that XML does not allow; a pasted note must not corrupt the file.
const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function run(r: Run, bold = false): string {
  const { text, bold: b = bold, underline = false, small = false, mark = false } = typeof r === "string" ? { text: r } : r;
  const props = (b ? "<w:b/>" : "") + (small ? '<w:sz w:val="16"/><w:szCs w:val="16"/>' : "") + (mark ? '<w:highlight w:val="yellow"/>' : "") + (underline ? '<w:u w:val="single"/>' : "");
  const body = text.split(/\r?\n/).map((t) => `<w:t xml:space="preserve">${esc(t)}</w:t>`).join("<w:br/>");
  return `<w:r>${props && `<w:rPr>${props}</w:rPr>`}${body}</w:r>`;
}

function para(b: Extract<Block, { kind: "p" }>, extra = ""): string {
  const ind = b.indent || b.first ? `<w:ind${b.indent ? ` w:left="${b.indent}"` : ""}${b.first ? ' w:firstLine="720"' : ""}/>` : "";
  const props = (b.style ? `<w:pStyle w:val="${b.style}"/>` : "") + ind + (b.align ? `<w:jc w:val="${b.align}"/>` : "") + extra;
  return `<w:p>${props && `<w:pPr>${props}</w:pPr>`}${b.runs.map((r) => run(r)).join("")}</w:p>`;
}

const isBlocks = (c: Cell): c is { blocks: Block[]; span?: number } => typeof c === "object" && c !== null && "blocks" in c;

function table(b: Extract<Block, { kind: "table" }>): string {
  const pct = b.width ?? 100;
  const sum = b.widths.reduce((a, n) => a + n, 0);
  const cols = b.widths.map((n) => Math.round((n / sum) * TEXT_W * (pct / 100)));
  const rows = b.rows.map((row, i) => {
    const head = !!b.head && i === 0;
    let col = 0;
    const cells = row.map((c) => {
      const span = isBlocks(c) ? c.span ?? 1 : 1;
      const w = cols.slice(col, (col += span)).reduce((a, n) => a + n, 0);
      const props = `<w:tcW w:w="${w}" w:type="dxa"/>` + (span > 1 ? `<w:gridSpan w:val="${span}"/>` : "") + (head ? '<w:shd w:val="clear" w:color="auto" w:fill="DCE6F2"/>' : "");
      const body = isBlocks(c) ? c.blocks.map(block).join("") || "<w:p/>" : `<w:p>${(Array.isArray(c) ? c : [c]).map((r) => run(r, head)).join("")}</w:p>`;
      return `<w:tc><w:tcPr>${props}</w:tcPr>${body}</w:tc>`;
    });
    return `<w:tr>${head ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells.join("")}</w:tr>`;
  });
  const props = `<w:tblStyle w:val="${b.border ? "TableGrid" : "TableNormal"}"/><w:tblW w:w="${pct * 50}" w:type="pct"/>` + (b.align ? `<w:jc w:val="${b.align}"/>` : "");
  return `<w:tbl><w:tblPr>${props}</w:tblPr><w:tblGrid>${cols.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${rows.join("")}</w:tbl>`;
}

// A table is followed by an empty paragraph: Word needs one between two tables and at the end of a cell.
function block(b: Block): string {
  return b.kind === "p" ? para(b) : b.kind === "table" ? table(b) + "<w:p/>" : '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

const margins = (m: number, hf: number) => `<w:pgSz w:w="${PAGE_W}" w:h="${PAGE_H}"/><w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="${hf}" w:footer="${hf}" w:gutter="0"/>`;

// The cover fills the page: its own section without margins, the picture scaled to fit and centred.
function cover(c: Picture): string {
  const EMU = 635; // per twip
  const scale = Math.min((PAGE_W * EMU) / c.width, (PAGE_H * EMU * 0.995) / c.height);
  const cx = Math.round(c.width * scale), cy = Math.round(c.height * scale);
  const pic = `<pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="Sampul"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdCover"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>`;
  const drawing = `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Sampul"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">${pic}</a:graphicData></a:graphic></wp:inline></w:drawing>`;
  return `<w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/><w:sectPr>${margins(0, 0)}</w:sectPr></w:pPr><w:r>${drawing}</w:r></w:p>`;
}

const border = (side: string) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="240"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="180" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders></w:tblPr></w:style>
</w:styles>`;

const REL = (id: string, type: string, target: string) =>
  `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
const RELS = (...items: string[]) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.join("")}</Relationships>`;
const PART = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${[
  ["document", "document.main"], ["styles", "styles"], ["header1", "header"], ["footer1", "footer"],
].map(([f, t]) => `<Override PartName="/word/${f}.xml" ContentType="${PART}.${t}+xml"/>`).join("")}</Types>`;

// The parts by path; split from docx() so they can be checked without unzipping.
export function parts(doc: Doc): Record<string, string | Uint8Array> {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const head = `<w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="right"/></w:pPr>${run(doc.header, true)}</w:p>`;
  const foot = `<w:p><w:pPr><w:pStyle w:val="Header"/><w:tabs><w:tab w:val="right" w:pos="${TEXT_W}"/></w:tabs></w:pPr>${run(doc.footer, true)}<w:r><w:tab/></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p>`;
  // Sections without a header or footer reference of their own show none, as nothing comes before them.
  const front = doc.front?.length ? doc.front.map(block).join("") + `<w:p><w:pPr><w:sectPr>${margins(MARGIN, 708)}</w:sectPr></w:pPr></w:p>` : "";
  const last = `<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/>${margins(MARGIN, 708)}<w:pgNumType w:start="1"/></w:sectPr>`;
  const body = front + (doc.cover ? cover(doc.cover) : "") + doc.blocks.map(block).join("") + last;
  const media = doc.cover ? `media/cover.${doc.cover.type}` : null;
  return {
    "[Content_Types].xml": TYPES,
    "_rels/.rels": RELS(REL("rId1", "officeDocument", "word/document.xml")),
    "word/_rels/document.xml.rels": RELS(
      REL("rIdStyles", "styles", "styles.xml"), REL("rIdHeader", "header", "header1.xml"), REL("rIdFooter", "footer", "footer1.xml"),
      ...(media ? [REL("rIdCover", "image", media)] : []),
    ),
    "word/styles.xml": STYLES,
    "word/header1.xml": `${xml}<w:hdr ${NS}>${head}</w:hdr>`,
    "word/footer1.xml": `${xml}<w:ftr ${NS}>${foot}</w:ftr>`,
    "word/document.xml": `${xml}<w:document ${NS}><w:body>${body}</w:body></w:document>`,
    ...(media && doc.cover ? { [`word/${media}`]: doc.cover.data } : {}),
  };
}

export async function docx(doc: Doc): Promise<Uint8Array<ArrayBuffer>> {
  const { CFB } = await import("xlsx");
  const zip = CFB.utils.cfb_new();
  for (const [path, part] of Object.entries(parts(doc))) CFB.utils.cfb_add(zip, `/${path}`, typeof part === "string" ? new TextEncoder().encode(part) : part);
  CFB.utils.cfb_del(zip, "/\u0001Sh33tJ5"); // placeholder entry SheetJS adds to every new container
  return CFB.write(zip, { fileType: "zip", type: "array", compression: true }) as Uint8Array<ArrayBuffer>;
}
