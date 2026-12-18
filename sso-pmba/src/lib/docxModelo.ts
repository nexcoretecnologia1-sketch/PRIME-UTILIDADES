// Preenche um modelo Word (.docx) anexado pela unidade, trocando {{VARIAVEIS}} pelos dados.
// O Word costuma quebrar "{{NOME}}" em vários trechos (runs); por isso a troca é feita
// sobre o texto corrido de cada parágrafo, mantendo a formatação do trecho onde a variável começa.
import JSZip from "jszip";

export const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const ent: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const decodificar = (t: string) => t.replace(/&(amp|lt|gt|quot|apos);/g, (m) => ent[m]);
const codificar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const RE_VAR = /\{\{\s*([A-Z0-9_]+)\s*\}\}/g;

function trocarParagrafo(p: string, valores: Record<string, string>): string {
  const re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:t\s*\/>/g;
  const nos: { ini: number; fim: number; texto: string }[] = [];
  for (let m; (m = re.exec(p)); ) nos.push({ ini: m.index, fim: m.index + m[0].length, texto: decodificar(m[1] ?? "") });
  if (!nos.length) return p;
  const corrido = nos.map((n) => n.texto).join("");
  const achados = [...corrido.matchAll(RE_VAR)].filter((m) => m[1] in valores);
  if (!achados.length) return p;

  const inicios: number[] = [];
  nos.reduce((acc, n) => { inicios.push(acc); return acc + n.texto.length; }, 0);
  const noDe = (pos: number) => { let i = 0; while (i + 1 < nos.length && inicios[i + 1] <= pos) i++; return i; };
  const textos = nos.map((n) => n.texto);

  for (const m of achados.reverse()) {
    const a = m.index!, b = a + m[0].length;
    const i = noDe(a), j = noDe(b - 1);
    const ai = a - inicios[i], bj = b - inicios[j];
    if (i === j) textos[i] = textos[i].slice(0, ai) + valores[m[1]] + textos[i].slice(bj);
    else {
      textos[i] = textos[i].slice(0, ai) + valores[m[1]];
      for (let k = i + 1; k < j; k++) textos[k] = "";
      textos[j] = textos[j].slice(bj);
    }
  }
  let out = "", ultimo = 0;
  nos.forEach((n, k) => {
    const linhas = textos[k].split("\n").map(codificar);
    out += p.slice(ultimo, n.ini) + `<w:t xml:space="preserve">${linhas.join('</w:t><w:br/><w:t xml:space="preserve">')}</w:t>`;
    ultimo = n.fim;
  });
  return out + p.slice(ultimo);
}

export async function preencherDocx(modelo: Blob, valores: Record<string, string>): Promise<Blob> {
  const zip = await JSZip.loadAsync(modelo);
  const partes = Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n));
  if (!partes.includes("word/document.xml")) throw new Error("O arquivo anexado não é um documento Word (.docx) válido.");
  for (const nome of partes) {
    const xml = await zip.file(nome)!.async("string");
    zip.file(nome, xml.replace(/<w:p[ >][\s\S]*?<\/w:p>/g, (p) => trocarParagrafo(p, valores)));
  }
  return zip.generateAsync({ type: "blob", mimeType: MIME_DOCX });
}

/** Variáveis encontradas no modelo (para conferir se o anexo está no padrão). */
export async function variaveisDocx(modelo: Blob): Promise<string[]> {
  const zip = await JSZip.loadAsync(modelo);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("O arquivo anexado não é um documento Word (.docx) válido.");
  const texto = (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [])
    .map((p) => [...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => decodificar(m[1])).join("")).join("\n");
  return [...new Set([...texto.matchAll(RE_VAR)].map((m) => m[1]))];
}
