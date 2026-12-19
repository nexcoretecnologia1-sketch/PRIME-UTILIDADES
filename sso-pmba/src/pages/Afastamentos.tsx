import { useMemo, useState } from "react";
import { SeloUnidade } from "@/components/SeloUnidade";
import { BellRing, Plus, Stethoscope, Tags, Trash2 } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import type { Afastamento, TipoAfastamento } from "@/lib/types";
import { AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, Modal, Selecao, Selo, Vazio, confirmar, cx } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { addDias, diffDias, fmtData, hojeISO, fmtMatricula } from "@/lib/format";
import { ordenarPor } from "@/lib/hierarquia";

export default function Afastamentos() {
  const { afastamentos, tipos_afastamento, tiposMap, polMap, mp, postos_graduacoes, emitir, somenteLeitura } = useApp();
  const [filtro, setFiltro] = useState<"vigentes" | "futuros" | "todos">("vigentes");
  const [tipo, setTipo] = useState("");
  const [editando, setEditando] = useState<Partial<Afastamento> | null>(null);
  const [tipos, setTipos] = useState(false);
  const hoje = hojeISO();

  const lista = useMemo(() => ordenarPor(afastamentos.filter((a) => {
    if (tipo && a.tipo_id !== tipo && tiposMap.get(a.tipo_id)?.nome !== tipo) return false;
    if (filtro === "vigentes") return a.data_inicio <= hoje && a.data_fim >= hoje;
    if (filtro === "futuros") return a.data_inicio > hoje;
    return true;
  }), (a) => polMap.get(a.policial_id), postos_graduacoes), [afastamentos, filtro, tipo, hoje, polMap, postos_graduacoes]);

  const retornando = afastamentos.filter((a) => { const d = diffDias(hoje, addDias(a.data_fim, 1)); return d >= 0 && d <= 3; });

  const exportar = (formato: Formato) => emitir({
    tipo: "AFASTAMENTOS", formato, arquivo: "Afastamentos", titulo: "Relação de Afastamentos",
    subtitulo: `${filtro === "vigentes" ? "Vigentes em " + fmtData(hoje) : filtro === "futuros" ? "Programados" : "Todos os registros"}${tipo ? ` • ${tiposMap.get(tipo)?.nome}` : ""}`,
    tabela: {
      paisagem: true,
      colunas: [
        { key: "n", label: "Nº", largura: 0.45, centro: true }, { key: "posto", label: "Posto/Grad.", largura: 1.2 }, { key: "nome", label: "Nome", largura: 3 },
        { key: "mat", label: "Matrícula", largura: 1.1 }, { key: "tipo", label: "Tipo", largura: 1.6 }, { key: "ini", label: "Início", largura: 1 },
        { key: "fim", label: "Término", largura: 1 }, { key: "ret", label: "Retorno", largura: 1 }, { key: "dias", label: "Dias", largura: 0.6, centro: true },
        { key: "bol", label: "Boletim", largura: 1.4 }, { key: "obs", label: "Observações", largura: 2 },
      ],
      linhas: lista.map((a, i) => {
        const p = polMap.get(a.policial_id)!;
        return { n: String(i + 1), posto: mp.get(p.posto_id ?? "")?.sigla ?? "", nome: p.nome_completo, mat: fmtMatricula(p.matricula), tipo: tiposMap.get(a.tipo_id)?.nome ?? "",
          ini: fmtData(a.data_inicio), fim: fmtData(a.data_fim), ret: fmtData(addDias(a.data_fim, 1)), dias: String(diffDias(a.data_inicio, a.data_fim) + 1),
          bol: a.boletim ?? "", obs: a.observacoes ?? "" };
      }),
    },
  });

  return (
    <>
      <Cabecalho titulo="Afastamentos e Situações Funcionais" icone={<Stethoscope />} sub="O status no Pecúlio é atualizado automaticamente no início e no retorno"
        acoes={<>
          {!somenteLeitura && <Botao variante="secundario" icone={<Tags className="size-4" />} onClick={() => setTipos(true)}>Tipos de afastamento</Botao>}
          <Exportar onExportar={exportar} />
          {!somenteLeitura && <Botao icone={<Plus className="size-4" />} onClick={() => setEditando({ data_inicio: hoje })}>Novo afastamento</Botao>}
        </>} />

      {retornando.length > 0 && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-bold text-red-800"><BellRing className="size-4" /> Retornos nos próximos 3 dias</p>
          <ul className="grid gap-1 text-sm text-red-900 sm:grid-cols-2">
            {retornando.map((a) => { const p = polMap.get(a.policial_id); const r = addDias(a.data_fim, 1); const d = diffDias(hoje, r);
              return <li key={a.id}><strong>{mp.get(p?.posto_id ?? "")?.sigla} {p?.nome_guerra ?? p?.nome_completo}</strong><SeloUnidade opmId={p?.opm_id} /> — {tiposMap.get(a.tipo_id)?.nome}, retorno {fmtData(r)} ({d === 0 ? "hoje" : `em ${d} dia(s)`})</li>; })}
          </ul>
        </div>
      )}

      <Cartao className="[&>div]:p-0" titulo="Registros"
        acoes={<>
          <div className="flex overflow-hidden rounded-lg border border-caqui-200 text-sm">
            {(["vigentes", "futuros", "todos"] as const).map((f) => (
              <button key={f} onClick={() => setFiltro(f)} className={cx("px-3 py-1.5 font-semibold capitalize", filtro === f ? "bg-storm-dark text-white" : "bg-white text-storm hover:bg-caqui-50")}>{f}</button>
            ))}
          </div>
          <Selecao value={tipo} onChange={(e) => setTipo(e.target.value)} className="!w-48 !py-1.5" aria-label="Tipo">
            <option value="">Todos os tipos</option>{[...new Set(tipos_afastamento.map((t) => t.nome))].map((n) => <option key={n} value={n}>{n}</option>)}
          </Selecao>
        </>}>
        {lista.length === 0 ? <Vazio icone={<Stethoscope />} titulo="Nenhum afastamento" /> : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Policial</th><th>Tipo</th><th>Período</th><th>Retorno</th><th>Boletim</th><th>Situação</th></tr></thead>
              <tbody>
                {lista.map((a) => {
                  const p = polMap.get(a.policial_id); const t = tiposMap.get(a.tipo_id); const r = addDias(a.data_fim, 1);
                  const vig = a.data_inicio <= hoje && a.data_fim >= hoje; const d = diffDias(hoje, r);
                  return (
                    <tr key={a.id} className={somenteLeitura ? "" : "cursor-pointer"} onClick={() => { if (!somenteLeitura) setEditando(a); }}>
                      <td><span className="font-semibold text-storm-dark">{mp.get(p?.posto_id ?? "")?.sigla}</span> {p?.nome_completo}<SeloUnidade opmId={p?.opm_id} /><span className="block text-xs text-caqui-claro">Mat. {fmtMatricula(p?.matricula)}</span></td>
                      <td><span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: t?.cor }} />{t?.nome}</span></td>
                      <td className="whitespace-nowrap">{fmtData(a.data_inicio)} a {fmtData(a.data_fim)}<span className="block text-xs text-caqui-claro">{diffDias(a.data_inicio, a.data_fim) + 1} dias</span></td>
                      <td className="whitespace-nowrap font-semibold">{fmtData(r)}</td>
                      <td>{a.boletim ?? "—"}</td>
                      <td>{vig ? <Selo cor={d <= 3 ? "bg-red-50 text-red-700 ring-red-200" : undefined}>{d <= 3 ? `retorna em ${d}d` : t?.status_resultante ?? "Vigente"}</Selo>
                        : a.data_inicio > hoje ? <Selo cor="bg-sky-50 text-sky-800 ring-sky-200">Programado</Selo> : <Selo>Concluído</Selo>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {editando && <FormAfastamento inicial={editando} aoFechar={() => setEditando(null)} />}
      {tipos && <TiposAfastamento aoFechar={() => setTipos(false)} />}
    </>
  );
}

function FormAfastamento({ inicial, aoFechar }: { inicial: Partial<Afastamento>; aoFechar: () => void }) {
  const { efetivo, mp, tipos_afastamento, salvar, excluir, toast, pode } = useApp();
  const [a, setA] = useState<Partial<Afastamento>>(inicial);
  const [dias, setDias] = useState<number | "">(inicial.data_inicio && inicial.data_fim ? diffDias(inicial.data_inicio, inicial.data_fim) + 1 : "");
  const set = (k: keyof Afastamento, v: string | null) => setA((x) => ({ ...x, [k]: v }));
  const porDias = (n: number | "") => { setDias(n); if (n && a.data_inicio) set("data_fim", addDias(a.data_inicio, n - 1)); };
  const gravar = async () => {
    if (!a.policial_id || !a.tipo_id || !a.data_inicio || !a.data_fim) return toast("Preencha policial, tipo, início e término.", "erro");
    if (a.data_fim < a.data_inicio) return toast("O término deve ser após o início.", "erro");
    try { await salvar("afastamentos", a); toast("Afastamento registrado. Status do Pecúlio atualizado."); aoFechar(); }
    catch (e) { toast((e as Error).message, "erro"); }
  };
  return (
    <Modal aberto aoFechar={aoFechar} titulo={a.id ? "Editar afastamento" : "Novo afastamento"}
      rodape={<>
        {a.id && pode("excluir") && <Botao variante="perigo" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={async () => { if (confirmar("Excluir este afastamento?")) { await excluir("afastamentos", a.id!); aoFechar(); } }}>Excluir</Botao>}
        <Botao onClick={gravar}>Salvar</Botao>
      </>}>
      <div className="grid gap-4 sm:grid-cols-6">
        <Campo rotulo="Policial *" className="sm:col-span-4">
          <Selecao value={a.policial_id ?? ""} onChange={(e) => set("policial_id", e.target.value)}>
            <option value="">Selecione…</option>
            {efetivo.filter((p) => p.situacao_cadastro === "aprovado").map((p) => <option key={p.id} value={p.id}>{mp.get(p.posto_id ?? "")?.sigla} {p.nome_completo} — {fmtMatricula(p.matricula)}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Tipo *" className="sm:col-span-2">
          <Selecao value={a.tipo_id ?? ""} onChange={(e) => set("tipo_id", e.target.value)}>
            <option value="">Selecione…</option>{tipos_afastamento.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Data de início *" className="sm:col-span-2"><Entrada type="date" value={a.data_inicio ?? ""} onChange={(e) => { set("data_inicio", e.target.value); if (dias && e.target.value) set("data_fim", addDias(e.target.value, Number(dias) - 1)); }} /></Campo>
        <Campo rotulo="Quantidade de dias" className="sm:col-span-2"><Entrada type="number" min={1} value={dias} onChange={(e) => porDias(e.target.value ? Number(e.target.value) : "")} /></Campo>
        <Campo rotulo="Data de término *" className="sm:col-span-2" dica={a.data_fim ? `Retorno: ${fmtData(addDias(a.data_fim, 1))}` : undefined}>
          <Entrada type="date" value={a.data_fim ?? ""} onChange={(e) => { set("data_fim", e.target.value); if (a.data_inicio && e.target.value) setDias(diffDias(a.data_inicio, e.target.value) + 1); }} />
        </Campo>
        <Campo rotulo="Boletim (BIO/BGO)" className="sm:col-span-2"><Entrada value={a.boletim ?? ""} onChange={(e) => set("boletim", e.target.value)} /></Campo>
        <Campo rotulo="Observações" className="sm:col-span-4"><AreaTexto rows={2} value={a.observacoes ?? ""} onChange={(e) => set("observacoes", e.target.value)} /></Campo>
      </div>
    </Modal>
  );
}

function TiposAfastamento({ aoFechar }: { aoFechar: () => void }) {
  const { tipos_afastamento, salvar, excluir, toast, pode } = useApp();
  const [novo, setNovo] = useState<Partial<TipoAfastamento>>({ nome: "", status_resultante: "", cor: "#90816A", sistema: false });
  const add = async () => {
    if (!novo.nome?.trim()) return toast("Informe o nome.", "erro");
    try { await salvar("tipos_afastamento", { ...novo, status_resultante: novo.status_resultante?.trim() || novo.nome!.trim() }); setNovo({ nome: "", status_resultante: "", cor: "#90816A", sistema: false }); }
    catch (e) { toast((e as Error).message, "erro"); }
  };
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Tipos de afastamento (categorias dinâmicas)">
      <ul className="mb-4 divide-y divide-caqui-100 rounded-xl border border-caqui-100">
        {tipos_afastamento.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-3 py-2 text-sm">
            <span className="size-3 rounded-full" style={{ background: t.cor }} />
            <span className="flex-1"><strong>{t.nome}</strong><span className="block text-xs text-caqui-claro">Status no Pecúlio: {t.status_resultante}</span></span>
            {t.sistema ? <Selo cor="bg-fundo text-storm ring-caqui-100">padrão</Selo> : pode("excluir") && (
              <button className="text-red-700" aria-label={`Excluir ${t.nome}`} onClick={async () => { try { await excluir("tipos_afastamento", t.id); } catch (e) { toast((e as Error).message, "erro"); } }}><Trash2 className="size-4" /></button>
            )}
          </li>
        ))}
      </ul>
      <p className="rotulo">Novo tipo (ex.: Dispensa Recompensa, Luto, Núpcias, Agregação, À Disposição)</p>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
        <Entrada placeholder="Nome" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
        <Entrada placeholder="Status no Pecúlio (opcional)" value={novo.status_resultante} onChange={(e) => setNovo({ ...novo, status_resultante: e.target.value })} />
        <input type="color" className="h-10 w-12 rounded-lg border border-caqui-200" value={novo.cor} onChange={(e) => setNovo({ ...novo, cor: e.target.value })} aria-label="Cor" />
        <Botao icone={<Plus className="size-4" />} onClick={add}>Adicionar</Botao>
      </div>
    </Modal>
  );
}
