import { useRef, useState } from "react";
import { Eye, FileUp, IdCard, Trash2 } from "lucide-react";
import { useApp } from "@/context/AppData";
import { backend } from "@/lib/backend";
import { baixar } from "@/lib/imagem";
import type { Policial } from "@/lib/types";
import { Botao, Selo, confirmar } from "./ui";

type Campo = "doc_identidade_path" | "doc_cnh_path";
const DOCS: { campo: Campo; rotulo: string; base: string }[] = [
  { campo: "doc_identidade_path", rotulo: "Identidade Funcional (frente e verso)", base: "identidade" },
  { campo: "doc_cnh_path", rotulo: "CNH", base: "cnh" },
];
const ACEITOS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/** Anexos permanentes do policial (Identidade Funcional e CNH), reaproveitados nas fichas de inscrição em cursos. */
export function DocumentosPM({ policial, aoAlterar }: { policial: Policial; aoAlterar?: (patch: Partial<Policial>) => void }) {
  const { salvar, toast, pode } = useApp();
  const [enviando, setEnviando] = useState<Campo | null>(null);
  const inputs = useRef<Partial<Record<Campo, HTMLInputElement | null>>>({});

  const enviar = async (campo: Campo, base: string, f: File) => {
    if (!ACEITOS.includes(f.type)) return toast("Envie PDF ou imagem (JPG, PNG ou WEBP).", "erro");
    if (f.size > 20 * 1024 * 1024) return toast("Arquivo acima de 20 MB.", "erro");
    setEnviando(campo);
    try {
      const ext = f.type === "application/pdf" ? "pdf" : f.type.split("/")[1].replace("jpeg", "jpg");
      const caminho = await backend.enviarArquivo(`pm/${policial.id}/${base}-${Date.now()}.${ext}`, f);
      await salvar("policiais", { id: policial.id, [campo]: caminho } as Partial<Policial>);
      aoAlterar?.({ [campo]: caminho } as Partial<Policial>);
      toast("Documento anexado ao cadastro.");
    } catch (e) {
      toast((e as Error).message, "erro");
    } finally {
      setEnviando(null);
    }
  };

  const ver = async (caminho: string) => {
    try {
      const b = await backend.baixarArquivo(caminho);
      const url = URL.createObjectURL(b);
      const w = window.open(url, "_blank");
      if (!w) baixar(b, caminho.split("/").pop() ?? "documento");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      toast((e as Error).message, "erro");
    }
  };

  const remover = async (campo: Campo) => {
    if (!confirmar("Remover este anexo do cadastro? (o arquivo deixa de ser juntado às novas fichas)")) return;
    await salvar("policiais", { id: policial.id, [campo]: null } as Partial<Policial>);
    aoAlterar?.({ [campo]: null } as Partial<Policial>);
  };

  return (
    <div className="rounded-xl border border-caqui-100 p-3">
      <p className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-storm-dark"><IdCard className="size-4" /> Documentos anexos</p>
      <p className="mb-3 text-xs text-caqui-claro">Juntados automaticamente ao final da ficha de inscrição em PDF. Documentos com validade
        (antecedentes, comprovante de residência) não são solicitados.</p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-2">
        {DOCS.map(({ campo, rotulo, base }) => {
          const atual = policial[campo];
          return (
            <div key={campo} className="flex flex-wrap items-center gap-2 rounded-lg bg-fundo p-2 text-sm">
              <span className="font-medium text-storm-dark">{rotulo}</span>
              {atual ? <Selo cor="bg-emerald-50 text-emerald-800 ring-emerald-200">Anexado</Selo> : <Selo cor="bg-amber-50 text-amber-800 ring-amber-200">Pendente</Selo>}
              <span className="ml-auto flex gap-1">
                {atual && <Botao variante="secundario" icone={<Eye className="size-4" />} onClick={() => ver(atual)}>Ver</Botao>}
                <Botao variante="secundario" carregando={enviando === campo} icone={<FileUp className="size-4" />}
                  onClick={() => inputs.current[campo]?.click()}>{atual ? "Trocar" : "Anexar"}</Botao>
                {atual && pode("excluir") && <Botao variante="secundario" icone={<Trash2 className="size-4" />} onClick={() => remover(campo)} aria-label="Remover" />}
              </span>
              <input ref={(el) => { inputs.current[campo] = el; }} type="file" hidden accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) enviar(campo, base, f); }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
