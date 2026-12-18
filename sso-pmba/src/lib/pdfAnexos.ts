// Junta anexos (PDF ou imagem) ao final de um PDF gerado pelo sistema.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface Anexo {
  titulo: string;
  arquivo: Blob;
}

const A4: [number, number] = [595.28, 841.89];

/** Converte qualquer imagem suportada pelo navegador em JPEG (corrige orientação EXIF e WEBP) */
async function imagemJpeg(b: Blob): Promise<{ bytes: Uint8Array; w: number; h: number }> {
  const bmp = await createImageBitmap(b);
  const max = 2000, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close?.();
  const jpg = await new Promise<Blob>((ok, erro) => cv.toBlob((x) => (x ? ok(x) : erro(new Error("Falha ao converter imagem"))), "image/jpeg", 0.88));
  return { bytes: new Uint8Array(await jpg.arrayBuffer()), w: cv.width, h: cv.height };
}

function ehPdf(b: Blob, cab: Uint8Array) {
  return b.type === "application/pdf" || (cab[0] === 0x25 && cab[1] === 0x50 && cab[2] === 0x44 && cab[3] === 0x46);
}

/** Retorna o PDF com os anexos acrescentados e a lista dos que não puderam ser juntados */
export async function juntarAnexos(principal: Blob, anexos: Anexo[]): Promise<{ pdf: Blob; falhas: string[] }> {
  if (!anexos.length) return { pdf: principal, falhas: [] };
  const saida = await PDFDocument.load(await principal.arrayBuffer());
  const fonte = await saida.embedFont(StandardFonts.HelveticaBold);
  const falhas: string[] = [];
  for (const a of anexos) {
    try {
      const bytes = new Uint8Array(await a.arquivo.arrayBuffer());
      if (ehPdf(a.arquivo, bytes)) {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const paginas = await saida.copyPages(src, src.getPageIndices());
        paginas.forEach((p) => saida.addPage(p));
        continue;
      }
      const img = await imagemJpeg(a.arquivo);
      const emb = await saida.embedJpg(img.bytes);
      const pg = saida.addPage(A4);
      const [W, H] = A4, M = 36, topo = 28;
      pg.drawText(a.titulo.toUpperCase(), { x: M, y: H - M, size: 10, font: fonte, color: rgb(0.29, 0.27, 0.235) });
      const k = Math.min((W - 2 * M) / img.w, (H - 2 * M - topo) / img.h);
      const w = img.w * k, h = img.h * k;
      pg.drawImage(emb, { x: (W - w) / 2, y: H - M - topo - h, width: w, height: h });
    } catch {
      falhas.push(a.titulo);
    }
  }
  const out = await saida.save();
  return { pdf: new Blob([out as BlobPart], { type: "application/pdf" }), falhas };
}
