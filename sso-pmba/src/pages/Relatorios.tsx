import { useMemo, useState } from "react";
import { SeloUnidade } from "@/components/SeloUnidade";
import { Link } from "react-router-dom";
import { BarChart3, Cake, CalendarDays, FileClock, Map, Users } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import { Botao, Cabecalho, Cartao, Selecao, Selo, Vazio } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { ExportPeculio } from "@/components/ExportPeculio";
import { fmtData, fmtDataHora, MESES, parseISO, fmtMatricula } from "@/lib/format";

export default function Relatorios() {
  const { efetivo, mp, emitir, documentos_emitidos, polMap, unidadeDe } = useApp();
  const [pec, setPec] = useState(false);
  const [mes, setMes] = useState(new Date().getMonth());
  const aprovados = efetivo.filter((p) => p.situacao_cadastro === "aprovado");
  // Aniversariantes: ordem do dia; empate -> hierarquia (efetivo já está ordenado)
  const aniversariantes = useMemo(() => aprovados.filter((p) => p.data_nascimento && parseISO(p.data_nascimento)!.getMonth() === mes)
    .map((p, ordemHier) => ({ p, ordemHier, dia: parseISO(p.data_nascimento)!.getDate() }))
    .sort((a, b) => a.dia - b.dia || a.ordemHier - b.ordemHier), [aprovados, mes]);

  const exportarAniv = (formato: Formato) => emitir({
    tipo: "ANIVERSARIANTES", formato, arquivo: `Aniversariantes_${MESES[mes]}`, titulo: `Relação de Aniversariantes — ${MESES[mes]}`,
    subtitulo: `${aniversariantes.length} aniversariante(s)`,
    tabela: {
      colunas: [
        { key: "dia", label: "Dia", largura: 0.6, centro: true }, { key: "posto", label: "Posto/Grad.", largura: 1.3 },
        { key: "nome", label: "Nome", largura: 3.2 }, { key: "mat", label: "Matrícula", largura: 1.2 },
        { key: "data", label: "Data de nascimento", largura: 1.4 }, { key: "idade", label: "Completa (anos)", largura: 1, centro: true },
      ],
      linhas: aniversariantes.map(({ p, dia }) => ({ dia: String(dia).padStart(2, "0"), posto: mp.get(p.posto_id ?? "")?.sigla ?? "", nome: `${p.nome_completo}${unidadeDe(p.opm_id) ? ` (${unidadeDe(p.opm_id)})` : ""}`,
        mat: fmtMatricula(p.matricula), data: fmtData(p.data_nascimento), idade: String(new Date().getFullYear() - parseISO(p.data_nascimento)!.getFullYear()) })),
    },
  });

  const historico = [...documentos_emitidos].sort((a, b) => b.emitido_em.localeCompare(a.emitido_em)).slice(0, 50);

  return (
    <>
      <Cabecalho titulo="Gerador de Relatórios" icone={<BarChart3 />} sub="Todos os documentos saem no padrão institucional da unidade, com numeração de controle" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Cartao titulo="Pecúlio personalizado" sub="Escolha as colunas: só Nome, Posto e CNH, ou o Pecúlio completo com foto 3x4">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm text-storm"><Users className="size-5 text-caqui" />{aprovados.length} policiais na ordem hierárquica</p>
            <Botao onClick={() => setPec(true)}>Configurar e exportar</Botao>
          </div>
        </Cartao>
        <Cartao titulo="Plano anual de férias e mapas" sub="Documentos operacionais">
          <div className="flex flex-wrap gap-2">
            <Link to="/ferias"><Botao variante="secundario" icone={<CalendarDays className="size-4" />}>Plano Anual de Férias</Botao></Link>
            <Link to="/mapas"><Botao variante="secundario" icone={<Map className="size-4" />}>Mapas de CET e Substituição</Botao></Link>
          </div>
        </Cartao>

        <Cartao titulo="Relação de aniversariantes por mês" className="lg:col-span-2"
          acoes={<><Selecao value={mes} onChange={(e) => setMes(Number(e.target.value))} className="!w-40 !py-1.5" aria-label="Mês">{MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}</Selecao>
            <Exportar onExportar={exportarAniv} /></>}>
          {aniversariantes.length === 0 ? <Vazio icone={<Cake />} titulo={`Nenhum aniversariante em ${MESES[mes]}`} /> : (
            <div className="overflow-x-auto"><table className="tabela">
              <thead><tr><th className="text-center">Dia</th><th>Posto/Grad.</th><th>Nome</th><th>Matrícula</th><th>Nascimento</th></tr></thead>
              <tbody>{aniversariantes.map(({ p, dia }) => (
                <tr key={p.id}><td className="text-center font-bold text-storm-dark">{String(dia).padStart(2, "0")}</td><td className="font-semibold">{mp.get(p.posto_id ?? "")?.sigla}</td>
                  <td>{p.nome_completo}<SeloUnidade opmId={p.opm_id} /></td><td>{fmtMatricula(p.matricula)}</td><td>{fmtData(p.data_nascimento)}</td></tr>))}</tbody>
            </table></div>
          )}
        </Cartao>

        <Cartao titulo="Histórico de documentos emitidos" sub="Numeração de controle sequencial por ano" className="lg:col-span-2 [&>div:last-child]:p-0">
          {historico.length === 0 ? <Vazio icone={<FileClock />} titulo="Nenhum documento emitido ainda" /> : (
            <div className="overflow-x-auto"><table className="tabela">
              <thead><tr><th>Nº de controle</th><th>Documento</th><th>Tipo</th><th>Formato</th><th>Policial</th><th>Emissão</th></tr></thead>
              <tbody>{historico.map((d) => { const p = d.policial_id ? polMap.get(d.policial_id) : undefined; return (
                <tr key={d.id}><td className="font-mono font-semibold">{d.numero_controle}</td><td>{d.titulo}</td><td><Selo cor="bg-caqui-50 text-storm-dark ring-caqui-200">{d.tipo}</Selo></td>
                  <td className="uppercase">{d.formato}</td><td>{p ? `${mp.get(p.posto_id ?? "")?.sigla} ${p.nome_guerra ?? p.nome_completo}` : "—"}</td><td className="whitespace-nowrap">{fmtDataHora(d.emitido_em)}</td></tr>); })}</tbody>
            </table></div>
          )}
        </Cartao>
      </div>
      <ExportPeculio aberto={pec} aoFechar={() => setPec(false)} lista={aprovados} />
    </>
  );
}
