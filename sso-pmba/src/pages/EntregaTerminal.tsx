import { useCallback, useEffect, useMemo, useState } from "react";
import { useIconeSistema } from "@/lib/iconeSistema";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, PackageOpen, Search, X } from "lucide-react";
import { useApp } from "@/context/AppData";
import type { Carimbo, EntregaItem } from "@/lib/types";
import { TelaCheia } from "@/components/Layout";
import { PinPad } from "@/components/PinPad";
import { Entrada, Foto } from "@/components/ui";
import { backend } from "@/lib/backend";
import { fmtDataHora, normalizar, fmtMatricula } from "@/lib/format";
import { ordenarPor } from "@/lib/hierarquia";

/** Terminal de assinatura presencial (computador / tablet / celular do setor). */
export default function EntregaTerminal() {
  const iconeSis = useIconeSistema();
  const { id } = useParams();
  const nav = useNavigate();
  const { entregas_lotes, entregas_itens, polMap, mp, postos_graduacoes, fotoUrl, recarregar, opm } = useApp();
  const lote = entregas_lotes.find((l) => l.id === id);
  const [busca, setBusca] = useState("");
  const [item, setItem] = useState<EntregaItem | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [assinando, setAssinando] = useState(false);
  const [carimbo, setCarimbo] = useState<Carimbo | null>(null);

  const pendentes = useMemo(() => ordenarPor(entregas_itens.filter((i) => i.lote_id === id && !i.assinado_em), (i) => polMap.get(i.policial_id), postos_graduacoes)
    .filter((i) => { const p = polMap.get(i.policial_id); return !busca || normalizar(`${p?.nome_completo} ${p?.nome_guerra} ${fmtMatricula(p?.matricula)}`).includes(normalizar(busca)); }),
  [entregas_itens, id, polMap, postos_graduacoes, busca]);
  const total = entregas_itens.filter((i) => i.lote_id === id).length;

  const assinar = useCallback(async (pin: string) => {
    if (!item) return;
    setAssinando(true); setErro(null);
    const r = await backend.assinarRecebimento(item.id, pin);
    setAssinando(false);
    if ("erro" in r) { setErro(r.erro); return; }
    setCarimbo(r);
    recarregar("entregas_itens");
  }, [item, recarregar]);

  useEffect(() => {
    if (!carimbo) return;
    const t = setTimeout(() => { setCarimbo(null); setItem(null); setBusca(""); }, 6000);
    return () => clearTimeout(t);
  }, [carimbo]);

  if (!lote) return null;
  const pol = item ? polMap.get(item.policial_id) : undefined;

  return (
    <TelaCheia>
      <header className="flex items-center gap-3 bg-storm-dark px-4 py-3 text-white">
        <button onClick={() => nav(`/entregas/${lote.id}`)} className="rounded-lg p-1.5 hover:bg-storm" aria-label="Voltar"><ArrowLeft /></button>
        {opm?.logo_url ? <img src={opm.logo_url} alt="" className="size-9 object-contain" /> : <img src={iconeSis} alt="" className="size-9" />}
        <div className="min-w-0 flex-1"><p className="truncate font-bold">{lote.titulo}</p><p className="truncate text-xs text-caqui-200">{lote.item_descricao}</p></div>
        <p className="text-sm font-semibold text-caqui-100">{total - entregas_itens.filter((i) => i.lote_id === id && !i.assinado_em).length}/{total}</p>
      </header>

      <main className="mx-auto max-w-3xl p-4">
        {carimbo ? (
          <div className="mt-6 rounded-2xl border-2 border-emerald-600 bg-white p-6 text-center shadow-lg">
            <BadgeCheck className="mx-auto size-16 text-emerald-600" />
            <p className="mt-2 text-2xl font-bold text-storm-dark">Recebimento confirmado</p>
            <div className="mx-auto mt-4 max-w-md rounded-xl border border-dashed border-storm-dark bg-fundo p-4 text-left text-sm">
              <p className="text-[11px] font-bold uppercase tracking-widest text-caqui">Carimbo eletrônico</p>
              <p className="mt-1 font-bold text-storm-dark">{carimbo.posto} {carimbo.nome}</p>
              <p>Matrícula: {fmtMatricula(carimbo.matricula)}</p>
              <p>Data/hora: {fmtDataHora(carimbo.data_hora)}</p>
              <p className="mt-1 break-all font-mono text-[11px] text-storm">Hash: {carimbo.hash}</p>
            </div>
            <p className="mt-4 text-xs text-caqui-claro">Retornando à lista…</p>
          </div>
        ) : item && pol ? (
          <div className="mt-2 rounded-2xl bg-white p-5 shadow-lg">
            <div className="mb-4 flex items-center gap-4">
              <Foto url={fotoUrl(pol)} nome={pol.nome_completo} tamanho="size-16" />
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-storm-dark">{mp.get(pol.posto_id ?? "")?.sigla} {pol.nome_guerra ?? pol.nome_completo}</p>
                <p className="text-sm text-storm">{pol.nome_completo}</p><p className="text-xs text-caqui-claro">Matrícula {fmtMatricula(pol.matricula)}</p>
              </div>
              <button onClick={() => { setItem(null); setErro(null); }} className="rounded-lg p-2 text-storm hover:bg-fundo" aria-label="Cancelar"><X /></button>
            </div>
            <div className="mb-5 flex items-center gap-3 rounded-xl bg-caqui-50 p-3 text-sm">
              <PackageOpen className="size-6 shrink-0 text-caqui" />
              <span>Confira o item: <strong>{lote.item_descricao}</strong> — quantidade: <strong>{lote.quantidade}</strong></span>
            </div>
            <p className="mb-3 text-center text-sm font-semibold text-storm-dark">Digite sua Assinatura Eletrônica (PIN)</p>
            <PinPad onConfirmar={assinar} carregando={assinando} erro={erro} />
          </div>
        ) : (
          <>
            <p className="mb-3 text-center text-lg font-semibold text-storm-dark">Selecione seu nome para assinar o recebimento</p>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-caqui-claro" />
              <Entrada autoFocus className="!py-3 pl-10 !text-base" placeholder="Nome, nome de guerra ou matrícula" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {pendentes.map((i) => { const p = polMap.get(i.policial_id)!; return (
                <li key={i.id}><button onClick={() => { setItem(i); setErro(null); }} className="flex w-full items-center gap-3 rounded-xl border border-caqui-100 bg-white p-3 text-left shadow-sm hover:border-caqui">
                  <Foto url={fotoUrl(p)} nome={p.nome_completo} tamanho="size-10" />
                  <span className="min-w-0"><span className="block truncate font-bold text-storm-dark">{mp.get(p.posto_id ?? "")?.sigla} {p.nome_guerra ?? p.nome_completo}</span>
                    <span className="text-xs text-caqui-claro">Mat. {fmtMatricula(p.matricula)}</span></span>
                </button></li>); })}
            </ul>
            {pendentes.length === 0 && <p className="py-12 text-center text-caqui-claro">{busca ? "Nenhum nome encontrado entre os pendentes." : "Todos os contemplados já assinaram."}</p>}
          </>
        )}
      </main>
    </TelaCheia>
  );
}
