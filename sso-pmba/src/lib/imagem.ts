// Tratamento de imagens: recorte 3x4, conversão para dataURL (para PDF/DOCX)

export function lerArquivo(file: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}

function carregarImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("Falha ao carregar imagem"));
    img.src = src;
  });
}

/** Recorta ao centro na proporção 3x4 e reduz para 450x600 (JPEG ~50 KB): nítida no pecúlio e na TV. */
export async function foto3x4(file: File): Promise<Blob> {
  const img = await carregarImg(await lerArquivo(file));
  const W = 450, H = 600, alvo = 3 / 4;
  let sw = img.width, sh = img.height;
  if (sw / sh > alvo) sw = sh * alvo; else sh = sw / alvo;
  const sx = (img.width - sw) / 2, sy = (img.height - sh) / 2;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  c.getContext("2d")!.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.85));
}

/** Documento fotografado (Identidade, CNH): reduz para no máx. 1800px em JPEG, legível e leve. PDF passa direto. */
export async function reduzirDocumento(file: File): Promise<File> {
  if (file.type === "application/pdf") return file;
  const img = await carregarImg(await lerArquivo(file));
  const k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  const b: Blob = await new Promise((res) => c.toBlob((x) => res(x!), "image/jpeg", 0.85));
  return new File([b], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** Reduz logos/brasões mantendo proporção (máx. 512px) em PNG. */
export async function reduzirLogo(file: File): Promise<Blob> {
  const img = await carregarImg(await lerArquivo(file));
  const k = Math.min(1, 512 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

export interface ImagemDoc {
  dataUrl: string; // sempre PNG ou JPEG
  w: number;
  h: number;
  tipo: "png" | "jpg";
}

const cache = new Map<string, Promise<ImagemDoc | null>>();

/** Converte qualquer URL (pública, assinada ou dataURL) em PNG/JPEG utilizável no jsPDF e docx. */
export function imagemParaDoc(src: string | null | undefined, jpeg = false): Promise<ImagemDoc | null> {
  if (!src) return Promise.resolve(null);
  const k = src + (jpeg ? "#j" : "");
  if (!cache.has(k)) {
    cache.set(k, (async () => {
      try {
        const img = await carregarImg(src);
        const c = document.createElement("canvas");
        c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
        const ctx = c.getContext("2d")!;
        if (jpeg) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, 0, 0);
        return { dataUrl: c.toDataURL(jpeg ? "image/jpeg" : "image/png", 0.85), w: c.width, h: c.height, tipo: jpeg ? "jpg" : "png" } as ImagemDoc;
      } catch {
        return null;
      }
    })());
  }
  return cache.get(k)!;
}

export function dataUrlParaBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(",")[1];
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Foto 3x4 para o Painel TV: 360x480 JPEG (~25 KB), fundo branco, pronta para aniversariantes e PM Padrão. */
export async function fotoParaPainel(src: string | null | undefined): Promise<string | null> {
  if (!src) return null;
  try {
    const img = await carregarImg(src);
    const W = 360, H = 480, alvo = 3 / 4;
    let sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
    const iw = sw, ih = sh;
    if (sw / sh > alvo) sw = sh * alvo; else sh = sw / alvo;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, W, H);
    return c.toDataURL("image/jpeg", 0.82);
  } catch {
    return null;
  }
}

export interface IconesSistema { i192: Blob; i512: Blob; maskable: Blob; apple: Blob }

/** Gera, a partir de uma imagem (PNG, JPG, WEBP ou SVG), os tamanhos de ícone exigidos por navegador, Android e iPhone. */
export async function gerarIconesSistema(file: File): Promise<IconesSistema> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error("Não foi possível ler a imagem. Use PNG, JPG, WEBP ou SVG."));
      i.src = url;
    });
    const w = img.naturalWidth || 512, h = img.naturalHeight || 512;
    const desenhar = (lado: number, ocupacao: number, fundo: string | null) => {
      const c = document.createElement("canvas");
      c.width = c.height = lado;
      const ctx = c.getContext("2d")!;
      if (fundo) { ctx.fillStyle = fundo; ctx.fillRect(0, 0, lado, lado); }
      const escala = (lado * ocupacao) / Math.max(w, h);
      const dw = w * escala, dh = h * escala;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (lado - dw) / 2, (lado - dh) / 2, dw, dh);
      return new Promise<Blob>((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error("Falha ao gerar o ícone."))), "image/png"));
    };
    const [i192, i512, maskable, apple] = await Promise.all([
      desenhar(192, 0.96, null),
      desenhar(512, 0.96, null),
      desenhar(512, 0.7, "#F7F6F4"),   // área segura do Android (ícone recortado em círculo/forma)
      desenhar(180, 0.86, "#F7F6F4"),  // iPhone não aceita transparência
    ]);
    return { i192, i512, maskable, apple };
  } finally {
    URL.revokeObjectURL(url);
  }
}
