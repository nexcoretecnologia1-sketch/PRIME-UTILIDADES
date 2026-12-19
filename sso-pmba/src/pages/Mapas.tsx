import { useMemo, useState } from "react";
import { CarFront, Map as MapIcon, Repeat2, TriangleAlert } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import { Abas, Cabecalho, Cartao, Entrada, Selo, Vazio } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { PolicialForm } from "@/components/PolicialForm";
import type { Policial } from "@/lib/types";
import { fmtData, limitesMes, MESES, sobrepoe, fmtMatricula } from "@/lib/format";
import { ocorrenciasNoPeriodo } from "@/lib/status";

type Aba = "cet" | "subst";

export default function Mapas() {
  const { efetivo, mp, setoresMap, polMap, ctxStatus, emitir, opm } = useApp();
  const [aba, setAba] = useState<Aba>("cet");
  const agora = new Date();
  const [mes, setMes] = useState(`${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`);
  const [editando, setEditando] = useState<Policial | null>(null);
  const { inicio, fim } = limitesMes(mes);
  const [ano, m] = mes.split("-").map(Number);
  const refTexto = `${MESES[m - 1]} de ${ano}`;
  const aprovados = useMemo(() => efetivo.filter((p) => p.situacao_cadastro === "aprovado"), [efetivo]);

  const cet = useMemo(() => aprovados.filter((p) => p.recebe_cet).map((p) => {
    const ocorr = ocorrenciasNoPeriodo(p, ctxStatus, inicio, fim);
    const cnhVencida = !p.cnh_validade || p.cnh_validade < inicio;
    return { p, ocorr, cnhVencida };
  }), [aprovados, ctxStatus, inicio, fim]);

  const subst = useMemo(() => aprovados.filter((p) => p.recebe_substituicao).map((p) => ({
    p, vigente: !!p.subst_inicio && sobrepoe(p.subst_inicio, p.subst_fim, inicio, fim),
    titular: p.subst_titular_id ? polMap.get(p.subst_titular_id) : undefined,
  })), [aprovados, polMap, inicio, fim]);

  const nomePM = (p?: Policial) => (p ? `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_completo}` : "");
  const assinaturas = [
    { nome: [opm?.chefe_p1_posto, opm?.chefe_p1_nome].filter(Boolean).join(" "), cargo: "Chefe da P1 / Seção de Pessoal" },
    { nome: [opm?.comandante_posto, opm?.comandante_nome].filter(Boolean).join(" "), cargo: "Comandante da Unidade" },
  ];

  const exportarCet = (formato: Formato) => emitir({
    tipo: "MAPA_CET", formato, arquivo: `Mapa_CET_${mes}`, titulo: "Mapa de CET de Motorista",
    subtitulo: `Mês de referência: ${refTexto} • ${cet.length} motorista(s)`,
    tabela: {
      paisagem: true, assinaturas,
      colunas: [
        { key: "n", label: "Nº", largura: 0.45, centro: true }, { key: "posto", label: "Posto/Grad.", largura: 1.2 },
        { key: "nome", label: "Nome", largura: 3 }, { key: "mat", label: "Matrícula", largura: 1.1 },
        { key: "cnh", label: "CNH / Cat.", largura: 1.6 }, { key: "val", label: "Validade CNH", largura: 1 },
        { key: "vtr", label: "Viatura / Setor", largura: 1.6 }, { key: "pct", label: "% CET", largura: 0.7, centro: true },
        { key: "port", label: "Portaria / BIO", largura: 1.8 }, { key: "sit", label: "Situação no mês", largura: 2.2 },
      ],
      linhas: cet.map(({ p, ocorr, cnhVencida }, i) => ({
        n: String(i + 1), posto: mp.get(p.posto_id ?? "")?.sigla ?? "", nome: p.nome_completo, mat: fmtMatricula(p.matricula),
        cnh: `${p.cnh_numero ?? "—"} / ${p.cnh_categoria ?? "—"}`, val: fmtData(p.cnh_validade),
        vtr: [p.cet_viatura, setoresMap.get(p.setor_id ?? "")?.nome].filter(Boolean).join(" • "),
        pct: p.cet_percentual ? `${p.cet_percentual}%` : "—", port: p.cet_portaria ?? "",
        sit: [...ocorr, ...(cnhVencida ? ["CNH vencida"] : [])].join("; ") || "Pronto",
      })),
      notas: ["Situações de férias, licenças ou CNH vencida no mês de referência estão sinalizadas para análise do pagamento."],
    },
  });

  const exportarSubst = (formato: Formato) => emitir({
    tipo: "MAPA_SUBST", formato, arquivo: `Mapa_Substituicao_${mes}`, titulo: "Mapa de Substituição",
    subtitulo: `Mês de referência: ${refTexto} • ${subst.filter((s) => s.vigente).length} substituição(ões) vigente(s)`,
    tabela: {
      paisagem: true, assinaturas,
      colunas: [
        { key: "n", label: "Nº", largura: 0.45, centro: true }, { key: "subst", label: "Substituto", largura: 3 },
        { key: "mat", label: "Matrícula", largura: 1.1 }, { key: "cargo", label: "Cargo/Função substituída", largura: 2.2 },
        { key: "eq", label: "Posto equivalente", largura: 1.2 }, { key: "tit", label: "Titular substituído", largura: 2.6 },
        { key: "ini", label: "Início", largura: 0.95 }, { key: "fim", label: "Término", largura: 0.95 },
        { key: "fund", label: "Fundamentação", largura: 1.8 },
      ],
      linhas: subst.filter((s) => s.vigente).map(({ p, titular }, i) => ({
        n: String(i + 1), subst: nomePM(p), mat: fmtMatricula(p.matricula), cargo: p.subst_cargo ?? "",
        eq: mp.get(p.subst_posto_id ?? "")?.sigla ?? "", tit: titular ? nomePM(titular) : p.subst_titular_nome ?? "",
        ini: fmtData(p.subst_inicio), fim: p.subst_fim ? fmtData(p.subst_fim) : "Em aberto", fund: p.subst_portaria ?? "",
      })),
    },
  });

  return (
    <>
      <Cabecalho titulo="Mapas Operacionais e Financeiros" icone={<MapIcon />}
        sub="Gerados automaticamente a partir do Pecúlio, na ordem hierárquica"
        acoes={<>
          <label className="flex items-center gap-2 text-sm font-semibold text-storm">Mês de referência
            <Entrada type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} className="!w-44" /></label>
          <Exportar onExportar={aba === "cet" ? exportarCet : exportarSubst} rotulo="Mapa oficial" />
        </>} />

      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: "cet", rotulo: "Mapa de CET Motorista", icone: <CarFront className="size-4" />, contador: cet.length },
        { id: "subst", rotulo: "Mapa de Substituição", icone: <Repeat2 className="size-4" />, contador: subst.filter((s) => s.vigente).length },
      ]} />

      {aba === "cet" && (
        <Cartao titulo={`CET de Motorista — ${refTexto}`} sub="Policiais com “Recebe CET Motorista = Sim” • clique para editar" className="[&>div]:p-0">
          {cet.length === 0 ? <Vazio icone={<CarFront />} titulo="Nenhum motorista com CET" texto="Marque “Recebe CET Motorista” no Pecúlio do policial." /> : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th className="text-center">Nº</th><th>Posto/Grad.</th><th>Nome</th><th>Matrícula</th><th>CNH / Cat.</th><th>Viatura / Setor</th><th className="text-center">% CET</th><th>Situação no mês</th></tr></thead>
                <tbody>
                  {cet.map(({ p, ocorr, cnhVencida }, i) => (
                    <tr key={p.id} className="cursor-pointer" onClick={() => setEditando(p)}>
                      <td className="text-center text-caqui-claro">{i + 1}</td>
                      <td className="whitespace-nowrap font-semibold text-storm-dark">{mp.get(p.posto_id ?? "")?.sigla}</td>
                      <td>{p.nome_completo}</td>
                      <td className="tabular-nums">{fmtMatricula(p.matricula)}</td>
                      <td className="whitespace-nowrap">{p.cnh_numero ?? "—"} / <strong>{p.cnh_categoria ?? "—"}</strong>
                        <span className="block text-xs text-caqui-claro">val. {fmtData(p.cnh_validade)}</span></td>
                      <td>{p.cet_viatura ?? "—"}<span className="block text-xs text-caqui-claro">{setoresMap.get(p.setor_id ?? "")?.nome}</span></td>
                      <td className="text-center"><Selo cor="bg-storm-dark text-white ring-storm-dark">{p.cet_percentual}%</Selo></td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {ocorr.length === 0 && !cnhVencida && <Selo>Ativo</Selo>}
                          {ocorr.map((o) => <Selo key={o} cor="bg-amber-50 text-amber-800 ring-amber-200"><TriangleAlert className="size-3" />{o}</Selo>)}
                          {cnhVencida && <Selo cor="bg-red-50 text-red-700 ring-red-200">CNH vencida/ausente</Selo>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Cartao>
      )}

      {aba === "subst" && (
        <Cartao titulo={`Substituições — ${refTexto}`} sub="Policiais com “Recebe Substituição = Sim” • somente as vigentes no mês entram no mapa oficial" className="[&>div]:p-0">
          {subst.length === 0 ? <Vazio icone={<Repeat2 />} titulo="Nenhuma substituição cadastrada" texto="Marque “Recebe Substituição” no Pecúlio do policial substituto." /> : (
            <div className="overflow-x-auto">
              <table className="tabela">
                <thead><tr><th>Substituto</th><th>Cargo/Função</th><th>Posto equiv.</th><th>Titular substituído</th><th>Período</th><th>Fundamentação</th><th>No mês</th></tr></thead>
                <tbody>
                  {subst.map(({ p, vigente, titular }) => (
                    <tr key={p.id} className="cursor-pointer" onClick={() => setEditando(p)}>
                      <td><span className="font-semibold text-storm-dark">{mp.get(p.posto_id ?? "")?.sigla}</span> {p.nome_completo}<span className="block text-xs text-caqui-claro">Mat. {fmtMatricula(p.matricula)}</span></td>
                      <td>{p.subst_cargo}</td>
                      <td className="whitespace-nowrap">{mp.get(p.subst_posto_id ?? "")?.sigla ?? "—"}</td>
                      <td>{titular ? nomePM(titular) : p.subst_titular_nome ?? "—"}</td>
                      <td className="whitespace-nowrap">{fmtData(p.subst_inicio)} a {p.subst_fim ? fmtData(p.subst_fim) : "em aberto"}</td>
                      <td>{p.subst_portaria ?? "—"}</td>
                      <td>{vigente ? <Selo>Ativo</Selo> : <Selo cor="bg-stone-100 text-stone-600 ring-stone-200">Fora do período</Selo>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Cartao>
      )}
      {editando && <PolicialForm inicial={editando} aoFechar={() => setEditando(null)} />}
    </>
  );
}
