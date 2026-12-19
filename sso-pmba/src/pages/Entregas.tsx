import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock3, Lock, MonitorSmartphone, PackageCheck, Plus, Search, Trash2, UserPlus } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import type { EntregaLote } from "@/lib/types";
import { Botao, Cabecalho, Campo, Cartao, Entrada, Modal, Selecao, Selo, Vazio, confirmar, cx, AreaTexto } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { backend } from "@/lib/backend";
import { fmtData, fmtDataHora, hojeISO, normalizar, fmtMatricula } from "@/lib/format";
import { ordenarPor } from "@/lib/hierarquia";

export function textoCarimbo(c: { posto: string | null; nome: string; matricula: string; data_hora: string; hash: string; canal?: string }) {
  return `ASSINADO ELETRONICAMENTE por ${c.posto ?? ""} ${c.nome}, Mat. ${fmtMatricula(c.matricula)}, em ${fmtDataHora(c.data_hora)}` +
    `${c.canal === "link" ? " (via link individual)" : " (presencial)"} • Hash: ${c.hash.slice(0, 32)}…`;
}

export default function Entregas() {
  const { id } = useParams();
  return id ? <DetalheLote id={id} /> : <ListaLotes />;
}

function ListaLotes() {
  const { entregas_lotes, entregas_itens } = useApp();
  const [novo, setNovo] = useState(false);
  const lotes = [...entregas_lotes].sort((a, b) => b.data_entrega.localeCompare(a.data_entrega));
  return (
    <>
      <Cabecalho titulo="Protocolo Digital e Entregas" icone={<PackageCheck />} sub="Comprovante de recebimento por Assinatura Eletrônica (PIN) • zero papel"
        acoes={<Botao icone={<Plus className="size-4" />} onClick={() => setNovo(true)}>Novo lote de entrega</Botao>} />
      {lotes.length === 0 ? <Cartao><Vazio icone={<PackageCheck />} titulo="Nenhum lote de entrega" texto="Crie um lote (ex.: fardamento, equipamentos, brindes) e selecione os contemplados." /></Cartao> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lotes.map((l) => {
            const itens = entregas_itens.filter((i) => i.lote_id === l.id);
            const ok = itens.filter((i) => i.assinado_em).length;
            const pct = itens.length ? Math.round((ok / itens.length) * 100) : 0;
            return (
              <Link key={l.id} to={`/entregas/${l.id}`} className="group rounded-xl border border-caqui-100 bg-white p-4 shadow-sm transition hover:border-caqui hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="truncate font-bold text-storm-dark">{l.titulo}</p><p className="truncate text-sm text-storm">{l.item_descricao}</p></div>
                  <Selo>{l.status}</Selo>
                </div>
                <p className="mt-2 text-xs text-caqui-claro">{fmtData(l.data_entrega)} • {itens.length} contemplado(s)</p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-caqui-100"><div className="h-full rounded-full bg-storm-dark transition-all" style={{ width: `${pct}%` }} /></div>
                <p className="mt-1.5 text-sm font-semibold text-storm-dark">{ok}/{itens.length} assinado(s) <span className="font-normal text-caqui-claro">• {pct}%</span></p>
              </Link>
            );
          })}
        </div>
      )}
      {novo && <FormLote aoFechar={() => setNovo(false)} />}
    </>
  );
}

function FormLote({ aoFechar, lote }: { aoFechar: () => void; lote?: EntregaLote }) {
  const { efetivo, mp, setores, entregas_itens, salvar, recarregar, toast } = useApp();
  const nav = useNavigate();
  const [l, setL] = useState<Partial<EntregaLote>>(lote ?? { titulo: "", item_descricao: "", quantidade: 1, data_entrega: hojeISO(), status: "Aberto" });
  const ja = new Set(lote ? entregas_itens.filter((i) => i.lote_id === lote.id).map((i) => i.policial_id) : []);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");
  const [setor, setSetor] = useState("");
  const [salvando, setSalvando] = useState(false);
  const candidatos = efetivo.filter((p) => p.situacao_cadastro === "aprovado" && !ja.has(p.id) && (!setor || p.setor_id === setor) &&
    (!busca || normalizar(`${p.nome_completo} ${p.nome_guerra} ${fmtMatricula(p.matricula)}`).includes(normalizar(busca))));
  const todos = candidatos.length > 0 && candidatos.every((p) => sel.has(p.id));

  const gravar = async () => {
    if (!l.titulo?.trim() || !l.item_descricao?.trim()) return toast("Informe título e descrição do item.", "erro");
    if (!sel.size && !lote) return toast("Selecione ao menos um policial.", "erro");
    setSalvando(true);
    try {
      const salvo = lote ?? await salvar("entregas_lotes", l);
      await backend.salvarVarios("entregas_itens", [...sel].map((pid) => ({ lote_id: salvo.id, policial_id: pid })));
      await recarregar("entregas_itens");
      toast(`${sel.size} contemplado(s) incluído(s).`);
      aoFechar();
      if (!lote) nav(`/entregas/${salvo.id}`);
    } catch (e) { toast((e as Error).message, "erro"); } finally { setSalvando(false); }
  };

  return (
    <Modal aberto aoFechar={aoFechar} largura="max-w-3xl" titulo={lote ? `Adicionar contemplados — ${lote.titulo}` : "Novo lote de entrega"}
      rodape={<><span className="mr-auto self-center text-sm text-storm">{sel.size} selecionado(s)</span><Botao carregando={salvando} onClick={gravar}>{lote ? "Adicionar" : "Criar lote"}</Botao></>}>
      {!lote && (
        <div className="mb-4 grid gap-4 sm:grid-cols-6">
          <Campo rotulo="Título do lote *" className="sm:col-span-4"><Entrada value={l.titulo} onChange={(e) => setL({ ...l, titulo: e.target.value })} placeholder="Ex.: Festa de aniversário da unidade" /></Campo>
          <Campo rotulo="Data" className="sm:col-span-2"><Entrada type="date" value={l.data_entrega} onChange={(e) => setL({ ...l, data_entrega: e.target.value })} /></Campo>
          <Campo rotulo="Descrição do item *" className="sm:col-span-5"><AreaTexto rows={2} value={l.item_descricao} onChange={(e) => setL({ ...l, item_descricao: e.target.value })} placeholder="Ex.: Copo térmico personalizado" /></Campo>
          <Campo rotulo="Qtd./PM" className="sm:col-span-1"><Entrada type="number" min={1} value={l.quantidade} onChange={(e) => setL({ ...l, quantidade: Number(e.target.value) })} /></Campo>
        </div>
      )}
      <p className="rotulo">Policiais contemplados (ordem hierárquica)</p>
      <div className="mb-2 grid gap-2 sm:grid-cols-[1fr_200px]">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-caqui-claro" /><Entrada className="pl-9" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        <Selecao value={setor} onChange={(e) => setSetor(e.target.value)}><option value="">Todos os setores</option>{setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Selecao>
      </div>
      <label className="flex items-center gap-2 border-b border-caqui-100 px-2 py-2 text-sm font-semibold text-storm-dark">
        <input type="checkbox" className="accent-caqui" checked={todos} onChange={() => setSel((s) => { const n = new Set(s); candidatos.forEach((p) => (todos ? n.delete(p.id) : n.add(p.id))); return n; })} />
        Selecionar todos ({candidatos.length})
      </label>
      <div className="max-h-72 overflow-y-auto">
        {candidatos.map((p) => (
          <label key={p.id} className={cx("flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm hover:bg-fundo", sel.has(p.id) && "bg-caqui-50")}>
            <input type="checkbox" className="accent-caqui" checked={sel.has(p.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} />
            <span className="w-24 shrink-0 font-semibold text-storm-dark">{mp.get(p.posto_id ?? "")?.sigla}</span>{p.nome_completo}<span className="ml-auto text-xs text-caqui-claro">{fmtMatricula(p.matricula)}</span>
          </label>
        ))}
      </div>
    </Modal>
  );
}

function DetalheLote({ id }: { id: string }) {
  const { entregas_lotes, entregas_itens, polMap, mp, postos_graduacoes, salvar, excluir, emitir, toast, opm, pode } = useApp();
  const nav = useNavigate();
  const [adicionar, setAdicionar] = useState(false);
  const lote = entregas_lotes.find((l) => l.id === id);
  const itens = useMemo(() => ordenarPor(entregas_itens.filter((i) => i.lote_id === id), (i) => polMap.get(i.policial_id), postos_graduacoes),
    [entregas_itens, id, polMap, postos_graduacoes]);
  if (!lote) return <Cartao><Vazio icone={<PackageCheck />} titulo="Lote não encontrado" acao={<Link to="/entregas" className="text-caqui underline">Voltar</Link>} /></Cartao>;
  const ok = itens.filter((i) => i.assinado_em).length;

  const relatorio = (formato: Formato) => emitir({
    tipo: "ENTREGA", formato, arquivo: `Recebimento_${lote.titulo}`, titulo: "Relatório Geral de Recebimento",
    subtitulo: `${lote.titulo} • ${lote.item_descricao} (qtd. ${lote.quantidade}/PM) • ${fmtData(lote.data_entrega)} • ${ok}/${itens.length} assinado(s)`,
    tabela: {
      paisagem: true,
      colunas: [
        { key: "n", label: "Nº", largura: 0.45, centro: true }, { key: "posto", label: "Posto/Grad.", largura: 1.1 }, { key: "nome", label: "Nome", largura: 2.6 },
        { key: "mat", label: "Matrícula", largura: 1 }, { key: "carimbo", label: "Carimbo eletrônico de recebimento", largura: 6 },
      ],
      linhas: itens.map((i, k) => {
        const p = polMap.get(i.policial_id)!;
        return { n: String(k + 1), posto: mp.get(p.posto_id ?? "")?.sigla ?? "", nome: p.nome_completo, mat: fmtMatricula(p.matricula),
          carimbo: i.carimbo ? textoCarimbo(i.carimbo) : "PENDENTE — não recebido / não assinado" };
      }),
      notas: [
        "A Assinatura Eletrônica é validada por PIN pessoal e intransferível. O código hash (SHA-256) vincula o item, o policial, a data/hora e a credencial, garantindo a autenticidade do aceite.",
      ],
      assinaturas: [{ nome: [opm?.chefe_p1_posto, opm?.chefe_p1_nome].filter(Boolean).join(" "), cargo: "Responsável pela entrega — P1" }],
    },
  });

  return (
    <>
      <button onClick={() => nav("/entregas")} className="mb-3 flex items-center gap-1 text-sm font-semibold text-storm hover:text-storm-dark"><ArrowLeft className="size-4" /> Lotes de entrega</button>
      <Cabecalho titulo={lote.titulo} sub={`${lote.item_descricao} • qtd. ${lote.quantidade}/PM • ${fmtData(lote.data_entrega)}`} icone={<PackageCheck />}
        acoes={<>
          <Exportar onExportar={relatorio} formatos={["pdf", "xlsx", "docx"]} rotulo="Relatório" />
          {lote.status === "Aberto" && <>
            <Botao variante="secundario" icone={<UserPlus className="size-4" />} onClick={() => setAdicionar(true)}>Contemplados</Botao>
            <Botao variante="escuro" icone={<MonitorSmartphone className="size-4" />} onClick={() => nav(`/entregas/${lote.id}/terminal`)}>Abrir terminal de assinatura</Botao>
          </>}
        </>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-caqui-100 bg-white p-4"><p className="text-2xl font-bold text-storm-dark">{itens.length}</p><p className="text-xs font-semibold uppercase text-caqui-claro">Contemplados</p></div>
        <div className="rounded-xl border border-caqui-100 bg-white p-4"><p className="text-2xl font-bold text-emerald-700">{ok}</p><p className="text-xs font-semibold uppercase text-caqui-claro">Assinados</p></div>
        <div className="rounded-xl border border-caqui-100 bg-white p-4"><p className="text-2xl font-bold text-amber-700">{itens.length - ok}</p><p className="text-xs font-semibold uppercase text-caqui-claro">Pendentes</p></div>
      </div>

      <Cartao className="[&>div]:p-0" titulo="Contemplados e carimbos eletrônicos" acoes={<>
        {lote.status === "Aberto"
          ? <Botao variante="secundario" className="!py-1.5" icone={<Lock className="size-4" />} onClick={async () => { if (confirmar("Encerrar o lote? Não será mais possível assinar.")) { await salvar("entregas_lotes", { id: lote.id, status: "Encerrado" }); toast("Lote encerrado."); } }}>Encerrar lote</Botao>
          : <Botao variante="secundario" className="!py-1.5" onClick={() => salvar("entregas_lotes", { id: lote.id, status: "Aberto" })}>Reabrir</Botao>}
        {pode("excluir") && <Botao variante="perigo" className="!py-1.5" icone={<Trash2 className="size-4" />} onClick={async () => { if (confirmar("Excluir o lote e todos os registros de assinatura?")) { await excluir("entregas_lotes", lote.id); nav("/entregas"); } }}>Excluir</Botao>}
      </>}>
        <div className="overflow-x-auto">
          <table className="tabela">
            <thead><tr><th className="text-center">Nº</th><th>Policial</th><th>Carimbo eletrônico</th><th></th></tr></thead>
            <tbody>
              {itens.map((i, k) => {
                const p = polMap.get(i.policial_id);
                return (
                  <tr key={i.id}>
                    <td className="text-center text-caqui-claro">{k + 1}</td>
                    <td className="whitespace-nowrap"><span className="font-semibold text-storm-dark">{mp.get(p?.posto_id ?? "")?.sigla}</span> {p?.nome_completo}<span className="block text-xs text-caqui-claro">Mat. {fmtMatricula(p?.matricula)}</span></td>
                    <td>{i.carimbo ? (
                      <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                        <span><strong>Recebido em {fmtDataHora(i.carimbo.data_hora)}</strong> • {i.carimbo.canal === "link" ? "via link individual" : "presencial"}<br />
                          <code className="break-all font-mono text-[10px]">{i.carimbo.hash}</code></span>
                      </div>
                    ) : <Selo cor="bg-amber-50 text-amber-800 ring-amber-200"><Clock3 className="size-3" /> Pendente</Selo>}</td>
                    <td>{!i.assinado_em && lote.status === "Aberto" && pode("excluir") && (
                      <button className="text-red-700" aria-label="Remover" onClick={async () => { if (confirmar("Remover este policial do lote?")) await excluir("entregas_itens", i.id); }}><Trash2 className="size-4" /></button>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Cartao>
      {adicionar && <FormLote lote={lote} aoFechar={() => setAdicionar(false)} />}
    </>
  );
}
