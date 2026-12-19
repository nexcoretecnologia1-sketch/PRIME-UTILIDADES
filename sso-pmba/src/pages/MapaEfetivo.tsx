import { useMemo, useState } from "react";
import { AlertTriangle, FileSpreadsheet, Sheet } from "lucide-react";
import { useApp } from "@/context/AppData";
import type { Policial } from "@/lib/types";
import { Botao, Cabecalho, Campo, Cartao, Entrada, Selo, Kpi } from "@/components/ui";
import { PolicialForm } from "@/components/PolicialForm";
import { fmtData, hojeISO, limitesMes, fmtMatricula } from "@/lib/format";
import { baixar } from "@/lib/imagem";
import { linhaMapa, planilhaMapa, type LinhaMapa } from "@/lib/mapaEfetivo";

const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];

/** Data em que o status é apurado: hoje (mês corrente), último dia (mês passado) ou primeiro dia (mês futuro) */
function dataReferencia(mesRef: string) {
  const { inicio, fim } = limitesMes(mesRef);
  const hoje = hojeISO();
  return hoje < inicio ? inicio : hoje > fim ? fim : hoje;
}

export default function MapaEfetivo() {
  const { efetivo, mp, setoresMap, status, opm, emitir, toast } = useApp();
  const [mes, setMes] = useState(hojeISO().slice(0, 7));
  const [uoe, setUoe] = useState(opm?.sigla ?? "");
  const [soPend, setSoPend] = useState(false);
  const [editar, setEditar] = useState<Policial | null>(null);
  const ref = dataReferencia(mes);
  const nomeMes = `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;

  const linhas: LinhaMapa[] = useMemo(() => efetivo
    .filter((p) => p.situacao_cadastro === "aprovado" && !mp.get(p.posto_id ?? "")?.civil && p.status_funcional !== "Inativo")
    .map((p) => linhaMapa(p, mp.get(p.posto_id ?? ""), status(p, ref), uoe.trim(), setoresMap.get(p.setor_id ?? "")?.nome ?? "")),
  [efetivo, mp, status, ref, uoe, setoresMap]);
  const visiveis = soPend ? linhas.filter((l) => l.pendencias.length) : linhas;
  const comPend = linhas.filter((l) => l.pendencias.length).length;
  const contar = (f: (l: LinhaMapa) => boolean) => linhas.filter(f).length;
  const locais = useMemo(() => [...new Set(linhas.map((l) => l.local).filter(Boolean))].sort(), [linhas]);

  const gerar = async (tipo: "xlsx" | "xls") => {
    if (!linhas.length) return toast("Não há efetivo aprovado para o mapa.", "erro");
    if (!uoe.trim()) return toast("Informe a sigla da UOE.", "erro");
    const nomeArq = `${uoe.trim()} - Mapa de efetivo (${MESES[Number(mes.slice(5, 7)) - 1]})`;
    if (tipo === "xls") {
      baixar(planilhaMapa(linhas, uoe.trim(), locais, uoe.trim(), "xls"), `${nomeArq.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w() -]+/g, "_")}.xls`);
      return;
    }
    await emitir({
      tipo: "MAPA_EFETIVO", formato: "xlsx", titulo: "Mapa de Efetivo", subtitulo: nomeMes, arquivo: nomeArq.replace(/[()]/g, ""),
      gerar: async () => planilhaMapa(linhas, uoe.trim(), locais, uoe.trim(), "xlsx"),
    });
  };

  return (
    <>
      <Cabecalho titulo="Mapa de Efetivo mensal" icone={<Sheet />}
        sub="Planilha no molde enviado mensalmente (UOE, LOCAL, GH … DT PRAÇA), gerada a partir do Pecúlio na ordem hierárquica"
        acoes={<div className="flex flex-wrap gap-2">
          <Botao icone={<FileSpreadsheet className="size-4" />} onClick={() => gerar("xlsx")}>Gerar Excel (.xlsx)</Botao>
          <Botao variante="secundario" onClick={() => gerar("xls")}>Baixar .xls (Excel 97)</Botao>
        </div>} />
      <div className="mb-5 grid gap-4 sm:grid-cols-4">
        <Kpi rotulo="Efetivo no mapa" valor={linhas.length} icone={<Sheet />} />
        <Kpi rotulo="Ordinário" valor={contar((l) => l.situacao === "Ordinário")} icone={<Sheet />} />
        <Kpi rotulo="Férias / JMS / Licença" valor={contar((l) => ["Férias", "JMS", "Licença"].includes(l.situacao))} icone={<Sheet />} />
        <Kpi rotulo="Com dado pendente" valor={comPend} icone={<AlertTriangle />} destaque={comPend ? "text-amber-700" : undefined}
          onClick={() => setSoPend((x) => !x)} sub={soPend ? "mostrando só pendentes" : "clique para filtrar"} />
      </div>
      <Cartao titulo={`Prévia — ${nomeMes}`} sub={`Situação apurada em ${fmtData(ref)} • clique no nome para completar o cadastro`}
        acoes={<div className="flex items-end gap-3">
          <Campo rotulo="Mês de referência"><Entrada type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} /></Campo>
          <Campo rotulo="UOE"><Entrada value={uoe} onChange={(e) => setUoe(e.target.value)} className="w-32" /></Campo>
        </div>}>
        {comPend > 0 && (
          <p className="mb-3 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="size-4 shrink-0" /> {comPend} policial(is) com dado pendente (sexo, escala, datas ou local). A planilha sai com a célula em branco.
            Preencha no cadastro (aba “Mapa de efetivo e documentos”) ou importe a planilha do mês anterior em Importação.
          </p>
        )}
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-caqui-200 text-left uppercase tracking-wide text-caqui-claro">
                {["UOE", "LOCAL", "GH", "NOME COMPLETO", "MATRÍCULA", "DT NASC", "SEXO", "QUADRO", "CONDIÇÃO", "SITUAÇÃO", "ESCALA", "TRANSF.", "DT PRAÇA"].map((h) => <th key={h} className="whitespace-nowrap px-1.5 py-2">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {visiveis.map((l) => {
                const falta = (k: string) => l.pendencias.includes(k) ? "bg-amber-50" : "";
                return (
                  <tr key={l.policialId} className="border-b border-caqui-100 last:border-0 hover:bg-fundo">
                    <td className="whitespace-nowrap px-1.5 py-1">{l.uoe}</td>
                    <td className={`px-1.5 ${falta("local")}`}>{l.local}</td>
                    <td className="whitespace-nowrap px-1.5">{l.gh}</td>
                    <td className="px-1.5">
                      <button type="button" className="text-left font-medium text-storm-dark hover:underline" onClick={() => setEditar(efetivo.find((p) => p.id === l.policialId) ?? null)}>{l.nome}</button>
                      {!!l.pendencias.length && <Selo className="ml-1" cor="bg-amber-50 text-amber-800 ring-amber-200">{l.pendencias.length}</Selo>}
                    </td>
                    <td className="px-1.5">{fmtMatricula(l.matricula)}</td>
                    <td className={`px-1.5 ${falta("data de nascimento")}`}>{l.nascimento ? fmtData(l.nascimento) : ""}</td>
                    <td className={`px-1.5 text-center ${falta("sexo")}`}>{l.sexo}</td>
                    <td className="px-1.5">{l.quadro}</td>
                    <td className="whitespace-nowrap px-1.5">{l.condicao}</td>
                    <td className="px-1.5">{l.situacao}</td>
                    <td className={`whitespace-nowrap px-1.5 ${falta("escala")}`}>{l.escala}</td>
                    <td className="px-1.5">{l.transferencia}</td>
                    <td className={`px-1.5 ${falta("data de praça")}`}>{l.praca ? fmtData(l.praca) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-caqui-claro">Funcionários civis e inativos não entram no mapa. GH na grafia do molde (ex.: “Subten PM”, “Sd 1ª Cl PM”; “RR” para reserva).
          Situação: Ordinário, Férias, JMS (licença médica), Licença, Curso, Cedido (à disposição), Agregado ou Outros. Quadro em branco: QOPM (oficial) / QPPM (praça).</p>
      </Cartao>
      {editar && <PolicialForm inicial={editar} aoFechar={() => setEditar(null)} />}
    </>
  );
}
