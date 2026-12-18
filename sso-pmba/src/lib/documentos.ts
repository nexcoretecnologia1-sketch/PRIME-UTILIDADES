// Padrão ÚNICO de documentos da unidade (PDF / Excel / Word):
// cabeçalho com Brasão + Logo + dados da OPM, numeração de controle e data/hora de emissão.
import { jsPDF } from "jspdf";
import { autoTable, type CellHookData } from "jspdf-autotable";
import * as XLSX from "xlsx";
import {
  AlignmentType, BorderStyle, Document, Footer, Header, ImageRun, Packer, PageNumber, PageOrientation,
  Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import type { Opm } from "./types";
import { dataUrlParaBytes, type ImagemDoc } from "./imagem";
import { dataExtenso, fmtDataHora } from "./format";

export interface Cabecalho {
  opm: Opm;
  numero: string;          // numeração de controle (0001/2026)
  codigo: string;          // código de verificação
  emitidoEm: Date;
  titulo: string;
  subtitulo?: string;
  brasao: ImagemDoc | null;
  logo: ImagemDoc | null;
}

export interface Coluna {
  key: string;
  label: string;
  largura?: number;        // peso relativo
  centro?: boolean;
}

export interface Tabela {
  colunas: Coluna[];
  linhas: Record<string, string>[];
  fotos?: (ImagemDoc | null)[];
  paisagem?: boolean;
  notas?: string[];
  assinaturas?: { nome: string; cargo: string }[];
}

export interface Texto {
  paragrafos: string[];
  assinatura: { nome: string; cargo: string };
  /** Itens enumerados (a, b, c…) após os parágrafos, com recuo próprio */
  itens?: string[];
  /** Parágrafos finais, após os itens */
  fecho?: string[];
  /** Local e data por extenso (padrão: cidade da OPM e data da emissão) */
  localData?: string;
}

/** Célula de formulário em grade (ficha de inscrição) */
export interface CelulaForm {
  rotulo?: string;
  valor: string;
  peso?: number;
  centro?: boolean;
  /** Célula de pergunta (texto corrido, sem rótulo) em fundo claro */
  pergunta?: boolean;
}
export interface SecaoForm {
  titulo?: string;
  linhas: CelulaForm[][];
}
export interface Formulario {
  secoes: SecaoForm[];
  localData: string;
  assinaturas: { nome: string; cargo: string }[];
}

const COR_PRIMARIA: [number, number, number] = [74, 70, 60];   // #4A463C
const COR_DESTAQUE: [number, number, number] = [125, 115, 100]; // #7D7364
const COR_FUNDO: [number, number, number] = [247, 246, 244];   // #F7F6F4

function linhasCabecalho(o: Opm): { texto: string; negrito?: boolean; tam: number }[] {
  const contato = [o.endereco, o.cidade_uf, o.telefone && `Tel.: ${o.telefone}`, o.email].filter(Boolean).join(" • ");
  return [
    { texto: "GOVERNO DO ESTADO DA BAHIA", tam: 8 },
    { texto: o.instituicao || "POLÍCIA MILITAR DA BAHIA", negrito: true, tam: 10.5 },
    ...(o.cpr ? [{ texto: o.cpr.toUpperCase(), tam: 8.5 }] : []),
    { texto: `${o.nome_oficial}${o.sigla ? ` — ${o.sigla}` : ""}`.toUpperCase(), negrito: true, tam: 9.5 },
    ...(contato ? [{ texto: contato, tam: 7 }] : []),
  ];
}

function rodapeTexto(c: Cabecalho) {
  return `${c.opm.sistema_sigla} • Doc. nº ${c.numero} • Emitido em ${fmtDataHora(c.emitidoEm)} • Verificação: ${c.codigo}`;
}

// =====================================================================
// PDF
// =====================================================================
function desenharCabecalhoPdf(doc: jsPDF, c: Cabecalho) {
  const W = doc.internal.pageSize.getWidth();
  const img = (im: ImagemDoc | null, x: number) => {
    if (!im) return;
    const max = 20, k = Math.min(max / im.w, max / im.h);
    const w = im.w * k, h = im.h * k;
    doc.addImage(im.dataUrl, im.tipo === "jpg" ? "JPEG" : "PNG", x + (max - w) / 2, 8 + (max - h) / 2, w, h);
  };
  img(c.brasao, 12);
  img(c.logo, W - 32);
  let y = 11;
  doc.setTextColor(...COR_PRIMARIA);
  for (const l of linhasCabecalho(c.opm)) {
    doc.setFont("helvetica", l.negrito ? "bold" : "normal");
    doc.setFontSize(l.tam);
    const t = doc.splitTextToSize(l.texto, W - 80)[0];
    doc.text(t, W / 2, y, { align: "center" });
    y += l.tam * 0.42 + 0.6;
  }
  doc.setDrawColor(...COR_DESTAQUE);
  doc.setLineWidth(0.6);
  doc.line(12, 31, W - 12, 31);
  doc.setLineWidth(0.2);
  doc.line(12, 32, W - 12, 32);
}

function desenharRodapePdf(doc: jsPDF, c: Cabecalho, pagina: number) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...COR_DESTAQUE);
  doc.setLineWidth(0.3);
  doc.line(12, H - 13, W - 12, H - 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(93, 89, 83);
  doc.text(rodapeTexto(c), 12, H - 9);
  doc.text(`Página ${pagina} de {total}`, W - 12, H - 9, { align: "right" });
  if (c.opm.rodape_texto) doc.text(doc.splitTextToSize(c.opm.rodape_texto, W - 24)[0], 12, H - 5.5);
}

function titulos(doc: jsPDF, c: Cabecalho, y = 40) {
  const W = doc.internal.pageSize.getWidth();
  doc.setTextColor(...COR_PRIMARIA);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.text(c.titulo.toUpperCase(), W / 2, y, { align: "center" });
  if (c.subtitulo) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(93, 89, 83);
    doc.text(c.subtitulo, W / 2, y + 5.5, { align: "center" });
    return y + 10;
  }
  return y + 5;
}

function assinaturasPdf(doc: jsPDF, assin: { nome: string; cargo: string }[], yIni: number) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  let y = yIni + 18;
  if (y > H - 35) { doc.addPage(); y = 55; }
  const larg = (W - 24) / assin.length;
  const meia = Math.min(35, larg / 2 - 3);
  assin.forEach((a, i) => {
    const cx = 12 + larg * i + larg / 2;
    doc.setDrawColor(...COR_PRIMARIA);
    doc.setLineWidth(0.3);
    doc.line(cx - meia, y, cx + meia, y);
    doc.setFont("helvetica", "bold"); doc.setFontSize(assin.length > 2 ? 7.5 : 8.5); doc.setTextColor(...COR_PRIMARIA);
    doc.text(doc.splitTextToSize(a.nome || "________________", meia * 2 + 4)[0], cx, y + 4, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(assin.length > 2 ? 6.8 : 7.5);
    doc.text(doc.splitTextToSize(a.cargo, meia * 2 + 4).slice(0, 2), cx, y + 8, { align: "center" });
  });
}

function finalizarPdf(doc: jsPDF, c: Cabecalho) {
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    desenharRodapePdf(doc, c, i);
  }
  doc.putTotalPages("{total}");
  doc.setProperties({ title: `${c.titulo} — ${c.numero}`, creator: c.opm.sistema_sigla, subject: c.opm.nome_oficial });
  return doc.output("blob");
}

export function pdfTabela(c: Cabecalho, t: Tabela): Blob {
  const doc = new jsPDF({ orientation: t.paisagem ? "landscape" : "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const startY = titulos(doc, c);
  const comFoto = !!t.fotos;
  const cols = comFoto ? [{ key: "__foto", label: "Foto", largura: 1.1, centro: true }, ...t.colunas] : t.colunas;
  const somaPesos = cols.reduce((s, x) => s + (x.largura ?? 1), 0);
  const util = W - 24;
  const columnStyles: Record<number, { cellWidth: number; halign?: "center" }> = {};
  cols.forEach((col, i) => { columnStyles[i] = { cellWidth: (util * (col.largura ?? 1)) / somaPesos, ...(col.centro ? { halign: "center" } : {}) }; });

  autoTable(doc, {
    startY,
    margin: { top: 38, left: 12, right: 12, bottom: 18 },
    head: [cols.map((x) => x.label)],
    body: t.linhas.map((l) => cols.map((x) => (x.key === "__foto" ? "" : l[x.key] ?? ""))),
    theme: "grid",
    styles: { font: "helvetica", fontSize: t.paisagem ? 7.5 : 8, cellPadding: 1.4, textColor: [40, 38, 33], lineColor: [210, 205, 197], lineWidth: 0.15, valign: "middle", minCellHeight: comFoto ? 19 : 0 },
    headStyles: { fillColor: COR_PRIMARIA, textColor: 255, fontStyle: "bold", halign: "center" },
    alternateRowStyles: { fillColor: COR_FUNDO },
    columnStyles,
    didDrawPage: () => desenharCabecalhoPdf(doc, c),
    didDrawCell: (d: CellHookData) => {
      if (!comFoto || d.section !== "body" || d.column.index !== 0) return;
      const im = t.fotos![d.row.index];
      if (!im) return;
      const h = Math.min(d.cell.height - 2, 17), w = h * 0.75;
      doc.addImage(im.dataUrl, "JPEG", d.cell.x + (d.cell.width - w) / 2, d.cell.y + (d.cell.height - h) / 2, w, h);
    },
  });
  // @ts-expect-error propriedade adicionada pelo plugin
  let y: number = doc.lastAutoTable.finalY + 5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(93, 89, 83);
  for (const n of t.notas ?? []) {
    const linhas = doc.splitTextToSize(n, W - 24);
    doc.text(linhas, 12, y);
    y += linhas.length * 3.6;
  }
  if (t.assinaturas?.length) assinaturasPdf(doc, t.assinaturas, y);
  return finalizarPdf(doc, c);
}

export function pdfTexto(c: Cabecalho, t: Texto): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  desenharCabecalhoPdf(doc, c);
  let y = titulos(doc, c, 48) + 8;
  doc.setFont("times", "normal");
  doc.setFontSize(12);
  doc.setTextColor(30, 30, 30);
  const larg = W - 50;
  for (const p of t.paragrafos) {
    const linhas: string[] = doc.splitTextToSize(p, larg - 12);
    for (let i = 0; i < linhas.length; i++) {
      if (y > H - 30) { doc.addPage(); desenharCabecalhoPdf(doc, c); y = 45; }
      const ultima = i === linhas.length - 1;
      const x = i === 0 ? 37 : 25; // recuo de primeira linha
      doc.text(linhas[i], x, y, ultima ? undefined : { align: "justify", maxWidth: larg - (i === 0 ? 12 : 0) });
      y += 6.4;
    }
    y += 3;
  }
  // itens enumerados: recuo de 10 mm com a letra pendurada
  for (const it of t.itens ?? []) {
    const m = /^(\S+\))\s+(.*)$/s.exec(it);
    const marca = m ? m[1] : "", corpo = m ? m[2] : it;
    const linhas: string[] = doc.splitTextToSize(corpo, larg - 18);
    for (let i = 0; i < linhas.length; i++) {
      if (y > H - 30) { doc.addPage(); desenharCabecalhoPdf(doc, c); y = 45; }
      if (i === 0 && marca) doc.text(marca, 33, y);
      const ultima = i === linhas.length - 1;
      doc.text(linhas[i], 43, y, ultima ? undefined : { align: "justify", maxWidth: larg - 18 });
      y += 6;
    }
    y += 1.5;
  }
  if (t.itens?.length) y += 3;
  for (const p of t.fecho ?? []) {
    const linhas: string[] = doc.splitTextToSize(p, larg - 12);
    for (let i = 0; i < linhas.length; i++) {
      if (y > H - 30) { doc.addPage(); desenharCabecalhoPdf(doc, c); y = 45; }
      const ultima = i === linhas.length - 1;
      doc.text(linhas[i], i === 0 ? 37 : 25, y, ultima ? undefined : { align: "justify", maxWidth: larg - (i === 0 ? 12 : 0) });
      y += 6.4;
    }
    y += 3;
  }
  y += 4;
  if (y > H - 30) { doc.addPage(); desenharCabecalhoPdf(doc, c); y = 50; }
  doc.text(t.localData ?? `${c.opm.cidade_uf ? c.opm.cidade_uf.split("/")[0] + ", " : ""}${dataExtenso(c.emitidoEm)}.`, W - 25, y, { align: "right" });
  if (y > H - 55) { doc.addPage(); desenharCabecalhoPdf(doc, c); y = 50; }
  assinaturasPdf(doc, [t.assinatura], y + 10);
  return finalizarPdf(doc, c);
}

/** Ficha em grade (ex.: Requerimento de Inscrição em Curso), com cabeçalho institucional e assinaturas */
export function pdfFormulario(c: Cabecalho, f: Formulario): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const X0 = 12, UTIL = W - 24, PAD = 1.0, LH = 3.2;
  desenharCabecalhoPdf(doc, c);
  let y = titulos(doc, c, 39) + 1;
  const novaPagina = () => { doc.addPage(); desenharCabecalhoPdf(doc, c); y = 37; };
  doc.setLineWidth(0.2);
  for (const sec of f.secoes) {
    if (sec.titulo) {
      if (y + 12 > H - 18) novaPagina();
      doc.setFillColor(...COR_PRIMARIA);
      doc.rect(X0, y, UTIL, 4.6, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.8); doc.setTextColor(255, 255, 255);
      doc.text(sec.titulo.toUpperCase(), X0 + 2, y + 3.2);
      y += 4.6;
    }
    for (const linha of sec.linhas) {
      const soma = linha.reduce((a, x) => a + (x.peso ?? 1), 0);
      const larguras = linha.map((x) => (UTIL * (x.peso ?? 1)) / soma);
      const conteudo = linha.map((cel, i) => {
        doc.setFont("helvetica", cel.pergunta ? "normal" : "bold");
        doc.setFontSize(cel.pergunta ? 7.8 : 8.4);
        const linhas: string[] = doc.splitTextToSize(cel.valor || " ", larguras[i] - PAD * 2);
        const h = (cel.rotulo ? 2.7 : 0) + linhas.length * LH + PAD * 2;
        return { linhas, h };
      });
      const alt = Math.max(5.6, ...conteudo.map((x) => x.h));
      if (y + alt > H - 18) novaPagina();
      let x = X0;
      linha.forEach((cel, i) => {
        const w = larguras[i];
        if (cel.pergunta) { doc.setFillColor(...COR_FUNDO); doc.rect(x, y, w, alt, "F"); }
        doc.setDrawColor(150, 142, 130);
        doc.rect(x, y, w, alt);
        let ty = y + PAD + 2.3;
        if (cel.rotulo) {
          doc.setFont("helvetica", "normal"); doc.setFontSize(5.8); doc.setTextColor(93, 89, 83);
          doc.text(cel.rotulo.toUpperCase(), x + PAD, ty - 0.4);
          ty += 2.7;
        }
        doc.setFont("helvetica", cel.pergunta ? "normal" : "bold");
        doc.setFontSize(cel.pergunta ? 7.8 : 8.4);
        doc.setTextColor(30, 30, 30);
        const tx = cel.centro ? x + w / 2 : x + PAD;
        conteudo[i].linhas.forEach((l, k) => doc.text(l, tx, ty + k * LH, cel.centro ? { align: "center" } : undefined));
        x += w;
      });
      y += alt;
    }
    y += 1.5;
  }
  y += 2;
  if (y > H - 50) novaPagina();
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(30, 30, 30);
  doc.text(f.localData, W - 12, y + 2, { align: "right" });
  assinaturasPdf(doc, f.assinaturas, y - 3);
  return finalizarPdf(doc, c);
}

// =====================================================================
// EXCEL (SheetJS) — cabeçalho institucional em linhas mescladas
// =====================================================================
export function xlsxTabela(c: Cabecalho, t: Tabela): Blob {
  const n = t.colunas.length;
  const topo = linhasCabecalho(c.opm).map((l) => [l.texto]);
  const aoa: (string | number)[][] = [
    ...topo,
    [],
    [c.titulo.toUpperCase()],
    ...(c.subtitulo ? [[c.subtitulo]] : []),
    [`Documento nº ${c.numero} • Emitido em ${fmtDataHora(c.emitidoEm)} • Verificação: ${c.codigo}`],
    [],
    t.colunas.map((x) => x.label),
    ...t.linhas.map((l) => t.colunas.map((x) => l[x.key] ?? "")),
    [],
    ...(t.notas ?? []).map((x) => [x]),
    ...(t.assinaturas ?? []).map((a) => [`${a.nome} — ${a.cargo}`]),
    [c.opm.rodape_texto ?? ""],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const linhaCab = topo.length + 3 + (c.subtitulo ? 1 : 0) + 1;
  const merges: XLSX.Range[] = [];
  for (let r = 0; r < linhaCab - 1; r++) merges.push({ s: { r, c: 0 }, e: { r, c: Math.max(0, n - 1) } });
  ws["!merges"] = merges;
  ws["!cols"] = t.colunas.map((col) => ({ wch: Math.max(10, Math.min(48, Math.round((col.largura ?? 1) * 14))) }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: linhaCab, c: 0 }, e: { r: linhaCab + t.linhas.length, c: n - 1 } }) };
  const wb = XLSX.utils.book_new();
  wb.Props = { Title: c.titulo, Author: c.opm.sistema_sigla, Company: c.opm.nome_oficial };
  XLSX.utils.book_append_sheet(wb, ws, c.titulo.slice(0, 31).replace(/[\\/?*[\]:]/g, " "));
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// =====================================================================
// WORD (docx)
// =====================================================================
const SEM_BORDA = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const SEM_BORDAS = { top: SEM_BORDA, bottom: SEM_BORDA, left: SEM_BORDA, right: SEM_BORDA };

function imgRun(im: ImagemDoc | null) {
  if (!im) return new TextRun("");
  const max = 70, k = Math.min(max / im.w, max / im.h);
  return new ImageRun({ type: im.tipo === "jpg" ? "jpg" : "png", data: dataUrlParaBytes(im.dataUrl), transformation: { width: Math.round(im.w * k), height: Math.round(im.h * k) } });
}

function headerDocx(c: Cabecalho) {
  const linhas = linhasCabecalho(c.opm).map((l) => new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { after: 0 },
    children: [new TextRun({ text: l.texto, bold: !!l.negrito, size: Math.round(l.tam * 2), color: "4A463C", font: "Arial" })],
  }));
  return new Header({
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { ...SEM_BORDAS, insideHorizontal: SEM_BORDA, insideVertical: SEM_BORDA },
        rows: [new TableRow({ children: [
          new TableCell({ width: { size: 14, type: WidthType.PERCENTAGE }, borders: SEM_BORDAS, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [imgRun(c.brasao)] })] }),
          new TableCell({ width: { size: 72, type: WidthType.PERCENTAGE }, borders: SEM_BORDAS, children: linhas }),
          new TableCell({ width: { size: 14, type: WidthType.PERCENTAGE }, borders: SEM_BORDAS, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [imgRun(c.logo)] })] }),
        ] })],
      }),
      new Paragraph({ border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: "7D7364", space: 2 } }, children: [] }),
    ],
  });
}

function footerDocx(c: Cabecalho) {
  return new Footer({
    children: [
      new Paragraph({
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: "7D7364", space: 2 } },
        children: [
          new TextRun({ text: rodapeTexto(c) + "  •  ", size: 14, color: "5D5953", font: "Arial" }),
          new TextRun({ children: ["Página ", PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES], size: 14, color: "5D5953", font: "Arial" }),
        ],
      }),
      ...(c.opm.rodape_texto ? [new Paragraph({ children: [new TextRun({ text: c.opm.rodape_texto, size: 13, color: "5D5953", font: "Arial" })] })] : []),
    ],
  });
}

function tituloDocx(c: Cabecalho) {
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 60 }, children: [new TextRun({ text: c.titulo.toUpperCase(), bold: true, size: 26, color: "4A463C", font: "Arial" })] }),
    ...(c.subtitulo ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: c.subtitulo, size: 18, color: "5D5953", font: "Arial" })] })] : []),
  ];
}

function assinaturasDocx(assin: { nome: string; cargo: string }[]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...SEM_BORDAS, insideHorizontal: SEM_BORDA, insideVertical: SEM_BORDA },
    rows: [new TableRow({ children: assin.map((a) => new TableCell({ borders: SEM_BORDAS, children: [
      new Paragraph({ spacing: { before: 700 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "______________________________________", color: "4A463C" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: a.nome, bold: true, size: 18, font: "Arial" })] }),
      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: a.cargo, size: 16, font: "Arial" })] }),
    ] })) })],
  });
}

function margens(paisagem?: boolean) {
  return {
    page: {
      size: { orientation: paisagem ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
      margin: { top: 1900, bottom: 1100, left: 850, right: 850, header: 400, footer: 400 },
    },
  };
}

export async function docxTabela(c: Cabecalho, t: Tabela): Promise<Blob> {
  const comFoto = !!t.fotos;
  const cols = comFoto ? [{ key: "__foto", label: "Foto", largura: 1.1 }, ...t.colunas] : t.colunas;
  const soma = cols.reduce((s, x) => s + (x.largura ?? 1), 0);
  const cel = (texto: string, cab = false, largura = 1, i = 0) => new TableCell({
    width: { size: Math.round((largura / soma) * 100), type: WidthType.PERCENTAGE },
    shading: cab ? { fill: "4A463C", type: ShadingType.CLEAR, color: "auto" } : i % 2 ? { fill: "F7F6F4", type: ShadingType.CLEAR, color: "auto" } : undefined,
    children: [new Paragraph({ alignment: cab ? AlignmentType.CENTER : AlignmentType.LEFT, children: [new TextRun({ text: texto, bold: cab, color: cab ? "FFFFFF" : "28261F", size: t.paisagem ? 15 : 16, font: "Arial" })] })],
  });
  const linhas = [
    new TableRow({ tableHeader: true, children: cols.map((x) => cel(x.label, true, x.largura ?? 1)) }),
    ...t.linhas.map((l, i) => new TableRow({ children: cols.map((x) => {
      if (x.key === "__foto") {
        const im = t.fotos![i];
        return new TableCell({ width: { size: Math.round(((x.largura ?? 1) / soma) * 100), type: WidthType.PERCENTAGE }, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
          im ? new ImageRun({ type: "jpg", data: dataUrlParaBytes(im.dataUrl), transformation: { width: 36, height: 48 } }) : new TextRun("—"),
        ] })] });
      }
      return cel(l[x.key] ?? "", false, x.largura ?? 1, i);
    }) })),
  ];
  const doc = new Document({
    creator: c.opm.sistema_sigla, title: c.titulo,
    sections: [{
      properties: margens(t.paisagem),
      headers: { default: headerDocx(c) },
      footers: { default: footerDocx(c) },
      children: [
        ...tituloDocx(c),
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: linhas }),
        ...(t.notas ?? []).map((n) => new Paragraph({ spacing: { before: 80 }, children: [new TextRun({ text: n, size: 16, color: "5D5953", font: "Arial" })] })),
        ...(t.assinaturas?.length ? [assinaturasDocx(t.assinaturas)] : []),
      ],
    }],
  });
  return Packer.toBlob(doc);
}

export async function docxTexto(c: Cabecalho, t: Texto): Promise<Blob> {
  const doc = new Document({
    creator: c.opm.sistema_sigla, title: c.titulo,
    sections: [{
      properties: margens(false),
      headers: { default: headerDocx(c) },
      footers: { default: footerDocx(c) },
      children: [
        ...tituloDocx(c),
        ...t.paragrafos.map((p) => new Paragraph({
          alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 720 }, spacing: { after: 200, line: 360 },
          children: [new TextRun({ text: p, size: 24, font: "Times New Roman" })],
        })),
        ...(t.itens ?? []).map((p) => new Paragraph({
          alignment: AlignmentType.JUSTIFIED, indent: { left: 1134, hanging: 567 }, spacing: { after: 120, line: 320 },
          children: [new TextRun({ text: p.replace(/^(\S+\))\s+/, "$1\t"), size: 24, font: "Times New Roman" })],
        })),
        ...(t.fecho ?? []).map((p) => new Paragraph({
          alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 720 }, spacing: { before: 120, after: 200, line: 360 },
          children: [new TextRun({ text: p, size: 24, font: "Times New Roman" })],
        })),
        new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 300 }, children: [new TextRun({
          text: t.localData ?? `${c.opm.cidade_uf ? c.opm.cidade_uf.split("/")[0] + ", " : ""}${dataExtenso(c.emitidoEm)}.`, size: 24, font: "Times New Roman" })] }),
        assinaturasDocx([t.assinatura]),
      ],
    }],
  });
  return Packer.toBlob(doc);
}
