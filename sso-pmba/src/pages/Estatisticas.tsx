import { useMemo, useState } from "react";
import { SeloUnidade } from "@/components/SeloUnidade";
import { PieChart, Users, X } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import type { Policial } from "@/lib/types";
import { Botao, Cabecalho, Cartao, Chave, cx, Vazio } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { PolicialForm } from "@/components/PolicialForm";
import { addDias, fmtData, hojeISO, parseISO, fmtMatricula } from "@/lib/format";

/** Uma fatia de um indicador: rótulo + quem está nela (um PM pode estar em várias, ex.: CNH AB conta em A e em B). */
interface Fatia { rotulo: string; lista: Policial[]; detalhe?: (p: Policial) => string }
interface Indicador { id: string; titulo: string; sub?: string; fatias: Fatia[] }

const SEM = "Não informado";

/** Categorias que cada habilitação permite conduzir (CTB, art. 143: C inclui B; D inclui B e C; E inclui B, C e D). */
const DIRIGE: Record<string, string[]> = {
  A: ["A"], B: ["B"], AB: ["A", "B"], C: ["B", "C"], D: ["B", "C", "D"], E: ["B", "C", "D", "E"],
  AC: ["A", "B", "C"], AD: ["A", "B", "C", "D"], AE: ["A", "B", "C", "D", "E"],
};
const VEICULO: Record<string, string> = { A: "motocicleta", B: "carro", C: "caminhão", D: "ônibus / micro", E: "carreta / articulado" };

function agrupar(lista: Policial[], chave: (p: Policial) => string | null | undefined, ordem?: readonly string[], detalhe?: Fatia["detalhe"]): Fatia[] {
  const m = new Map<string, Policial[]>();
  for (const p of lista) { const k = chave(p) || SEM; m.set(k, [...(m.get(k) ?? []), p]); }
  const fatias = [...m].map(([rotulo, l]) => ({ rotulo, lista: l, detalhe }));
  const pos = (r: string) => (r === SEM ? 1e9 : ordem ? (ordem.indexOf(r) + 1 || 1e8) : 0);
  return fatias.sort((a, b) => pos(a.rotulo) - pos(b.rotulo) || (ordem ? a.rotulo.localeCompare(b.rotulo) : b.lista.length - a.lista.length));
}

function idade(p: Policial) {
  const n = parseISO(p.data_nascimento); if (!n) return null;
  const h = new Date(); let a = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) a--;
  return a;
}

export default function Estatisticas() {
  const { efetivo, mp, setoresMap, emitir, status, unidadeDe, visao } = useApp();
  const [civis, setCivis] = useState(false);
  const [aberto, setAberto] = useState<{ ind: Indicador; f: Fatia } | null>(null);
  const [editar, setEditar] = useState<Policial | null>(null);

  const base = useMemo(() => efetivo.filter((p) => p.situacao_cadastro === "aprovado" && p.status_funcional !== "Inativo"
    && (civis || !mp.get(p.posto_id ?? "")?.civil)), [efetivo, mp, civis]);

  const indicadores = useMemo<Indicador[]>(() => {
    const hoje = hojeISO(), em60 = addDias(hoje, 60);
    const habil = base.filter((p) => p.cnh_categoria);
    const cnhDet = (p: Policial) => `${p.cnh_categoria ?? ""}${p.cnh_validade ? ` • val. ${fmtData(p.cnh_validade)}` : ""}`;
    const faixa = (p: Policial) => { const a = idade(p); return a == null ? null : a < 25 ? "Até 24" : a < 30 ? "25 a 29" : a < 35 ? "30 a 34" : a < 40 ? "35 a 39" : a < 45 ? "40 a 44" : a < 50 ? "45 a 49" : "50 ou mais"; };
    return [
      { id: "dirige", titulo: "Habilitados por tipo de veículo", sub: "Conta quem pode conduzir: CNH AB entra em A e em B; C, D e E também dirigem carro (B)",
        fatias: [
          ...["A", "B", "C", "D", "E"].map((c) => ({ rotulo: `${c} — ${VEICULO[c]}`, lista: habil.filter((p) => DIRIGE[p.cnh_categoria!]?.includes(c)), detalhe: cnhDet })),
          { rotulo: "Sem CNH informada", lista: base.filter((p) => !p.cnh_categoria) },
        ] },
      { id: "cnhcat", titulo: "CNH por categoria registrada", fatias: agrupar(base, (p) => p.cnh_categoria, ["A", "B", "AB", "C", "D", "E", "AC", "AD", "AE"], cnhDet) },
      { id: "cnhval", titulo: "Validade da CNH", sub: "Somente habilitados", fatias: [
        { rotulo: "Vencida", lista: habil.filter((p) => p.cnh_validade && p.cnh_validade < hoje), detalhe: cnhDet },
        { rotulo: "Vence em até 60 dias", lista: habil.filter((p) => p.cnh_validade && p.cnh_validade >= hoje && p.cnh_validade <= em60), detalhe: cnhDet },
        { rotulo: "Em dia", lista: habil.filter((p) => p.cnh_validade && p.cnh_validade > em60), detalhe: cnhDet },
        { rotulo: "Validade não informada", lista: habil.filter((p) => !p.cnh_validade), detalhe: cnhDet },
      ] },
      { id: "docs", titulo: "Documentos anexados", sub: "Usados nas fichas de inscrição em cursos", fatias: [
        { rotulo: "Identidade anexada", lista: base.filter((p) => p.doc_identidade_path) },
        { rotulo: "Identidade pendente", lista: base.filter((p) => !p.doc_identidade_path) },
        { rotulo: "CNH anexada", lista: habil.filter((p) => p.doc_cnh_path), detalhe: cnhDet },
        { rotulo: "CNH não anexada", lista: habil.filter((p) => !p.doc_cnh_path), detalhe: cnhDet },
      ] },
      { id: "situacao", titulo: "Situação hoje", fatias: agrupar(base, (p) => status(p)) },
      { id: "posto", titulo: "Posto / graduação", fatias: agrupar(base, (p) => mp.get(p.posto_id ?? "")?.sigla, [...new Set([...mp.values()].sort((a, b) => a.peso - b.peso).map((x) => x.sigla))]) },
      ...(visao === "organico" ? [{ id: "unidade", titulo: "Unidade", fatias: agrupar(base, (p) => unidadeDe(p.opm_id) ?? undefined) }] : []),
      { id: "setor", titulo: "Setor", fatias: agrupar(base, (p) => setoresMap.get(p.setor_id ?? "")?.nome) },
      { id: "sexo", titulo: "Sexo", fatias: agrupar(base, (p) => (p.sexo === "M" ? "Masculino" : p.sexo === "F" ? "Feminino" : null), ["Masculino", "Feminino"]) },
      { id: "idade", titulo: "Faixa etária", fatias: agrupar(base, faixa, ["Até 24", "25 a 29", "30 a 34", "35 a 39", "40 a 44", "45 a 49", "50 ou mais"], (p) => `${idade(p) ?? "—"} anos`) },
      { id: "sangue", titulo: "Tipo sanguíneo", fatias: agrupar(base, (p) => p.tipo_sanguineo, ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]) },
      { id: "quadro", titulo: "Quadro", fatias: agrupar(base, (p) => p.quadro) },
      { id: "escala", titulo: "Escala", fatias: agrupar(base, (p) => p.escala, ["Operacional", "Administrativa", "Apoio operacional", "Afastado"]) },
      { id: "saude", titulo: "Condição de saúde", fatias: agrupar(base, (p) => p.condicao_saude, ["Apto", "Restrição operacional", "Inapto"]) },
      { id: "comport", titulo: "Comportamento", fatias: agrupar(base, (p) => p.comportamento, ["Excepcional", "Ótimo", "Bom", "Insuficiente", "Mau"]) },
      { id: "plano", titulo: "Plano de saúde", fatias: agrupar(base, (p) => p.plano_saude?.trim().toUpperCase()) },
      { id: "cet", titulo: "Gratificações", fatias: [
        { rotulo: "Recebe CET", lista: base.filter((p) => p.recebe_cet), detalhe: (p) => (p.cet_percentual ? `${p.cet_percentual}%` : "") },
        { rotulo: "Recebe Substituição", lista: base.filter((p) => p.recebe_substituicao), detalhe: (p) => p.subst_cargo ?? "" },
      ] },
    ];
  }, [base, mp, setoresMap, status, visao, unidadeDe]);

  const exportar = (ind: Indicador, f: Fatia | null) => (formato: Formato) => {
    const fatias = f ? [f] : ind.fatias.filter((x) => x.lista.length);
    return emitir({
      tipo: "ESTATISTICA", formato, arquivo: `Estatistica_${ind.titulo}${f ? `_${f.rotulo}` : ""}`.replace(/[^\p{L}\p{N}]+/gu, "_"),
      titulo: f ? `${ind.titulo}: ${f.rotulo}` : `Estatística — ${ind.titulo}`,
      subtitulo: f ? `${f.lista.length} de ${base.length} policiais` : `${base.length} policiais considerados`,
      tabela: f ? {
        colunas: [
          { key: "ord", label: "Ord.", largura: 0.5, centro: true }, { key: "posto", label: "Posto/Grad.", largura: 1.2 },
          { key: "nome", label: "Nome", largura: 3.4 }, { key: "mat", label: "Matrícula", largura: 1.2 }, { key: "det", label: "Detalhe", largura: 1.6 },
        ],
        linhas: f.lista.map((p, i) => ({ ord: String(i + 1), posto: mp.get(p.posto_id ?? "")?.sigla ?? "", nome: `${p.nome_completo}${unidadeDe(p.opm_id) ? ` (${unidadeDe(p.opm_id)})` : ""}`, mat: fmtMatricula(p.matricula), det: f.detalhe?.(p) ?? "" })),
      } : {
        colunas: [{ key: "r", label: ind.titulo, largura: 3 }, { key: "q", label: "Quantidade", largura: 1, centro: true }, { key: "pc", label: "% do efetivo", largura: 1, centro: true }],
        linhas: fatias.map((x) => ({ r: x.rotulo, q: String(x.lista.length), pc: `${base.length ? Math.round((x.lista.length / base.length) * 1000) / 10 : 0}%` })),
      },
    });
  };

  return (
    <>
      <Cabecalho titulo="Estatísticas do Efetivo" icone={<PieChart />}
        sub="Quantos e quais policiais em cada situação. Clique em uma linha para ver os nomes e exportar a relação" />
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-caqui-100 bg-white p-3 shadow-sm">
        <p className="flex items-center gap-2 text-sm text-storm"><Users className="size-5 text-caqui" /><strong className="text-storm-dark">{base.length}</strong> cadastros aprovados e ativos</p>
        <Chave rotulo="Incluir funcionários civis" marcado={civis} onChange={setCivis} />
      </div>
      {base.length === 0 ? <Vazio icone={<Users />} titulo="Nenhum cadastro aprovado ainda" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {indicadores.map((ind) => {
            const max = Math.max(1, ...ind.fatias.map((f) => f.lista.length));
            return (
              <Cartao key={ind.id} titulo={ind.titulo} sub={ind.sub} acoes={<Exportar rotulo="Resumo" onExportar={exportar(ind, null)} />}>
                <ul className="space-y-1">
                  {ind.fatias.map((f) => (
                    <li key={f.rotulo}>
                      <button disabled={!f.lista.length} onClick={() => setAberto({ ind, f })} data-testid={`fatia-${ind.id}-${f.rotulo}`}
                        className={cx("grid w-full grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm",
                          f.lista.length ? "hover:bg-caqui-50" : "opacity-50")}>
                        <span className={cx("truncate", f.rotulo === SEM || f.rotulo.includes("pendente") || f.rotulo.includes("não anexada") || f.rotulo.startsWith("Sem") ? "text-caqui-claro" : "font-medium text-storm-dark")}>{f.rotulo}</span>
                        <span className="h-2.5 overflow-hidden rounded-full bg-caqui-50">
                          <span className="block h-full rounded-full bg-caqui transition-all" style={{ width: `${(f.lista.length / max) * 100}%` }} />
                        </span>
                        <span className="w-20 text-right tabular-nums"><strong className="text-storm-dark">{f.lista.length}</strong>
                          <span className="text-xs text-caqui-claro"> · {Math.round((f.lista.length / base.length) * 100)}%</span></span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Cartao>
            );
          })}
        </div>
      )}

      {aberto && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={() => setAberto(null)}>
          <aside className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={aberto.f.rotulo}>
            <div className="flex items-start gap-3 border-b border-caqui-100 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-wide text-caqui-claro">{aberto.ind.titulo}</p>
                <p className="text-lg font-bold text-storm-dark">{aberto.f.rotulo} <span className="font-normal text-storm">— {aberto.f.lista.length} policial(is)</span></p>
              </div>
              <Exportar onExportar={exportar(aberto.ind, aberto.f)} />
              <Botao variante="secundario" icone={<X className="size-4" />} onClick={() => setAberto(null)} aria-label="Fechar" />
            </div>
            <div className="flex-1 overflow-y-auto">
              <table className="tabela">
                <thead><tr><th>Posto/Grad.</th><th>Nome</th><th>Matrícula</th>{aberto.f.detalhe && <th>Detalhe</th>}</tr></thead>
                <tbody>{aberto.f.lista.map((p) => (
                  <tr key={p.id} className="cursor-pointer hover:bg-caqui-50" onClick={() => setEditar(p)}>
                    <td className="font-semibold">{mp.get(p.posto_id ?? "")?.sigla}</td><td>{p.nome_completo}<SeloUnidade opmId={p.opm_id} /></td><td>{fmtMatricula(p.matricula)}</td>
                    {aberto.f.detalhe && <td className="whitespace-nowrap">{aberto.f.detalhe(p)}</td>}
                  </tr>))}</tbody>
              </table>
            </div>
          </aside>
        </div>
      )}
      {editar && <PolicialForm inicial={editar} aoFechar={() => setEditar(null)} />}
    </>
  );
}
