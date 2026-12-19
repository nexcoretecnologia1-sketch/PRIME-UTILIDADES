import { useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, FilePlus2, FileText, GraduationCap, Pencil, RotateCcw, ScrollText, Trash2 } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import { backend } from "@/lib/backend";
import type { InscricaoCurso, Policial } from "@/lib/types";
import type { Cabecalho as CabDoc, CelulaForm, SecaoForm } from "@/lib/documentos";
import { Abas, AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, Selo, Vazio, confirmar, cx } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { DocumentosPM } from "@/components/DocumentosPM";
import { dataExtenso, fmtCPF, fmtData, hojeISO, normalizar, tempoEntre, fmtMatricula } from "@/lib/format";

type Aba = "nova" | "registro";
type SN = "sim" | "nao" | "na" | "";

interface Pergunta { id: string; texto: string; detalhe?: string; na?: boolean }

const PERGUNTAS: Pergunta[] = [
  { id: "q_comportamento", texto: "Encontra-se, no mínimo, no BOM comportamento?", detalhe: "Comportamento atual" },
  { id: "q_curso", texto: "Está realizando algum curso?", detalhe: "Qual?" },
  { id: "q_licenca", texto: "Encontra-se de licença ou afastado do serviço?", detalhe: "Qual?" },
  { id: "q_subjudice", texto: "Encontra-se sub judice?", detalhe: "Por quê?" },
  { id: "q_condenado", texto: "Foi condenado ou encontra-se em gozo de sursis ou de liberdade condicional?", detalhe: "Especificar" },
  { id: "q_agregado", texto: "Encontra-se agregado aguardando reserva remunerada ou reforma?" },
  { id: "q_sancao", texto: "Sofreu sanção disciplinar nos últimos 4 (quatro) anos?" },
  { id: "q_incapaz", texto: "Foi julgado incapaz, por motivo de saúde, para o serviço policial militar?" },
  { id: "q_restricao", texto: "Possui restrição médica para o serviço operacional?", detalhe: "Qual?" },
];
const PERGUNTAS_CMT: Pergunta[] = [
  { id: "c_requisitos", texto: "O candidato preenche os requisitos exigidos no edital?", detalhe: "Em caso negativo, por quê?" },
  { id: "c_dedicacao", texto: "Está ciente de que o curso exige dedicação integral do candidato?" },
  { id: "c_emprego", texto: "Está ciente de que, durante o curso, o candidato não poderá ser empregado em serviços na OPM?" },
  { id: "c_liberacao", texto: "Autoriza a liberação do candidato para a realização das provas/etapas do certame?", na: true },
];
const CURSOS_ANT = [
  { id: "formacao", rotulo: "Formação" },
  { id: "capacitacao", rotulo: "Capacitação" },
  { id: "aperfeicoamento", rotulo: "Aperfeiçoamento" },
  { id: "especializacao", rotulo: "Especialização" },
];
const ITENS_CERTIDAO = [
  "Não responde a Processo Administrativo Disciplinar com fundamento no art. 130, inciso V, da Lei nº 7.990/2001;",
  "Encontra-se no efetivo exercício das funções policiais militares;",
  "Encontra-se no comportamento {COMPORTAMENTO} e não sofreu punições disciplinares no período exigido pelo edital;",
  "Não se encontra agregado;",
  "Não foi julgado incapaz, definitiva ou temporariamente, para o serviço policial militar;",
  "Não foi dispensado pela Junta Militar de Saúde (JMS) por período superior a 30 (trinta) dias, no período exigido pelo edital;",
  "Não se encontra na condição de desertor, extraviado ou desaparecido;",
  "Possui conceito moral e profissional que o recomenda para a matrícula no curso;",
  "Não se encontra em licença para tratar de interesse particular;",
  "Não foi condenado por sentença transitada em julgado;",
  "Não possui restrição ao uso de arma de fogo;",
  "Não se encontra cumprindo pena.",
];
// enumeração jurídica (sem a letra "k")
const LETRAS = "abcdefghijlmnopqrstuvxz";

interface Respostas {
  anexo: string;
  local: string;
  funcao: string;
  tempo: string;
  quadro: string;
  cursos: Record<string, { curso: string; data: string }>;
  sn: Record<string, SN>;
  det: Record<string, string>;
  sancao: { especie: string; periodo: string; boletim: string; data: string; obs: string };
  chefe_nome: string;
  chefe_cargo: string;
  cmt_nome: string;
  cmt_cargo: string;
  juntar_docs: boolean;
  cert_itens: { texto: string; on: boolean }[];
  cert_paragrafo: string;
  cert_fecho: string;
}

const marca = (v: SN, na?: boolean) =>
  `(${v === "sim" ? "X" : "  "}) SIM   (${v === "nao" ? "X" : "  "}) NÃO${na ? `   (${v === "na" ? "X" : "  "}) N/A` : ""}`;

export default function Cursos() {
  const { inscricoes_cursos } = useApp();
  const [aba, setAba] = useState<Aba>("nova");
  const [aberta, setAberta] = useState<InscricaoCurso | null>(null);
  return (
    <>
      <Cabecalho titulo="Inscrições em Cursos" icone={<GraduationCap />}
        sub="Ficha de inscrição preenchida pelo Pecúlio (com Identidade Funcional e CNH anexas) e certidão do Comandante, prontas para imprimir ou assinar" />
      <Abas<Aba> ativa={aba} onChange={(a) => { setAba(a); if (a === "nova") setAberta(null); }} abas={[
        { id: "nova", rotulo: aberta ? "Editar inscrição" : "Nova inscrição", icone: <FilePlus2 className="size-4" /> },
        { id: "registro", rotulo: "Inscrições registradas", icone: <ScrollText className="size-4" />, contador: inscricoes_cursos.length || undefined },
      ]} />
      {aba === "nova"
        ? <Nova key={aberta?.id ?? "nova"} inicial={aberta} aoSalvar={(i) => setAberta(i)} />
        : <Registro aoAbrir={(i) => { setAberta(i); setAba("nova"); }} />}
    </>
  );
}

// -------------------------------------------------------------------
function Nova({ inicial, aoSalvar }: { inicial: InscricaoCurso | null; aoSalvar: (i: InscricaoCurso) => void }) {
  const { efetivo, polMap, mp, setoresMap, status, opm, inscricoes_cursos, emitir, salvar, toast } = useApp();
  const [pid, setPid] = useState(inicial?.policial_id ?? "");
  const [busca, setBusca] = useState("");
  const [curso, setCurso] = useState(inicial?.curso ?? "");
  const [edital, setEdital] = useState(inicial?.edital ?? "");
  const [item, setItem] = useState(inicial?.edital_item ?? "");
  const [data, setData] = useState(inicial?.data ?? hojeISO());
  const [inscId, setInscId] = useState(inicial?.id ?? "");
  const [numeros, setNumeros] = useState({ form: inicial?.numero_formulario ?? "", cert: inicial?.numero_certidao ?? "" });
  const cidadeOpm = opm?.cidade_uf?.split("/")[0]?.trim() ?? "";
  const cmtPadrao = { nome: [opm?.comandante_posto, opm?.comandante_nome].filter(Boolean).join(" "), cargo: `Comandante da ${opm?.sigla ?? opm?.nome_oficial ?? "Unidade"}` };
  const [r, setR] = useState<Respostas>(() => ({
    anexo: "ANEXO IV", local: cidadeOpm, funcao: "", tempo: "", quadro: "", cursos: {}, sn: {}, det: {},
    sancao: { especie: "", periodo: "", boletim: "", data: "", obs: "" },
    chefe_nome: [opm?.chefe_p1_posto, opm?.chefe_p1_nome].filter(Boolean).join(" "), chefe_cargo: "Chefe da Seção de Pessoal",
    cmt_nome: cmtPadrao.nome, cmt_cargo: cmtPadrao.cargo, juntar_docs: true,
    cert_itens: ITENS_CERTIDAO.map((texto) => ({ texto, on: true })),
    cert_paragrafo: "", cert_fecho: "O referido é verdade e dou fé.",
    ...(inicial?.respostas as Partial<Respostas> | undefined),
  }));
  const set = <K extends keyof Respostas>(k: K, v: Respostas[K]) => setR((x) => ({ ...x, [k]: v }));

  const p = pid ? polMap.get(pid) : undefined;
  const posto = p ? mp.get(p.posto_id ?? "") : undefined;
  const st = p ? status(p) : "";
  const opcoes = efetivo.filter((x) => x.situacao_cadastro === "aprovado" && !mp.get(x.posto_id ?? "")?.civil
    && (!busca || normalizar(`${x.nome_completo} ${x.nome_guerra} ${x.matricula}`).includes(normalizar(busca)))).slice(0, 60);

  /** Respostas sugeridas a partir do Pecúlio (status, condição de saúde, comportamento) */
  const escolher = (x: Policial) => {
    setPid(x.id);
    setBusca("");
    const s = status(x);
    const pt = mp.get(x.posto_id ?? "");
    const anterior = [...inscricoes_cursos].filter((i) => i.policial_id === x.id).sort((a, b) => b.data.localeCompare(a.data))[0];
    const t = x.data_admissao ? tempoEntre(x.data_admissao) : null;
    const comp = x.comportamento ?? "";
    const licenca = !["Ativo", "Em Férias", "Agregado", "À Disposição", "Reserva Remunerada", "Curso"].includes(s);
    setR((v) => ({
      ...v,
      funcao: x.cargo_funcao || setoresMap.get(x.setor_id ?? "")?.nome || "",
      tempo: t ? `${t.anos} ano(s), ${t.meses} mês(es) e ${t.dias} dia(s)` : "",
      quadro: x.quadro || ((pt?.peso ?? 999) < 70 ? "QOPM" : "QPPM"),
      cursos: (anterior?.respostas as Partial<Respostas> | undefined)?.cursos ?? {},
      sn: {
        q_comportamento: comp ? (["Excepcional", "Ótimo", "Bom"].includes(comp) ? "sim" : "nao") : "sim",
        q_curso: s === "Curso" ? "sim" : "nao",
        q_licenca: licenca ? "sim" : "nao",
        q_subjudice: "nao", q_condenado: "nao",
        q_agregado: s === "Agregado" ? "sim" : "nao",
        q_sancao: "nao",
        q_incapaz: x.condicao_saude === "Inapto" ? "sim" : "nao",
        q_restricao: x.condicao_saude === "Restrição operacional" ? "sim" : "nao",
        c_requisitos: "sim", c_dedicacao: "sim", c_emprego: "sim", c_liberacao: "sim",
      },
      det: { q_comportamento: comp, q_licenca: licenca ? s : "", q_curso: "" },
    }));
  };

  const endereco = p ? [p.logradouro, p.numero, p.complemento, p.bairro, p.cep && `CEP ${p.cep}`].filter(Boolean).join(", ") : "";
  const pendencias = p ? [
    !endereco && "endereço", !p.cidade && "município", !p.cnh_numero && "CNH", !p.plano_saude && "plano de saúde",
    !p.comportamento && "comportamento", !p.doc_identidade_path && "anexo da Identidade Funcional", !p.doc_cnh_path && "anexo da CNH",
  ].filter(Boolean) as string[] : [];
  const localData = (rr = r) => `${rr.local || cidadeOpm || "________"}, ${dataExtenso(new Date(`${data}T12:00:00`))}.`;
  const nomePM = p ? `${posto?.sigla ?? ""} ${p.nome_completo}`.trim() : "";
  const pronto = !!p && !!curso.trim();

  const registrar = async (patch: Partial<InscricaoCurso>) => {
    const salvo = await salvar("inscricoes_cursos", {
      ...(inscId ? { id: inscId } : {}), policial_id: pid, curso: curso.trim(), edital: edital.trim() || null, edital_item: item.trim() || null,
      data, respostas: r as unknown as Record<string, unknown>, ...patch,
    });
    setInscId(salvo.id);
    aoSalvar(salvo);
  };

  // ---------------- Ficha (Anexo IV) ----------------
  const secoesFicha = (): SecaoForm[] => {
    if (!p) return [];
    const linhaSN = (q: Pergunta): CelulaForm[][] => {
      const v = r.sn[q.id] ?? "";
      const linhas: CelulaForm[][] = [[{ valor: q.texto, peso: 5, pergunta: true }, { valor: marca(v, q.na), peso: q.na ? 2.3 : 1.7, centro: true }]];
      if (q.id === "q_sancao" && v === "sim") {
        linhas.push([{ rotulo: "Espécie", valor: r.sancao.especie, peso: 1.4 }, { rotulo: "Período", valor: r.sancao.periodo },
          { rotulo: "BGO/BGR nº", valor: r.sancao.boletim }, { rotulo: "Data", valor: fmtData(r.sancao.data || null) === "—" ? "" : fmtData(r.sancao.data) }]);
        linhas.push([{ rotulo: "Observação", valor: r.sancao.obs }]);
      } else if (q.detalhe && (q.id === "c_requisitos" ? v === "nao" : q.id === "q_comportamento" ? !!r.det[q.id] : v === "sim")) {
        linhas.push([{ rotulo: q.detalhe, valor: r.det[q.id] ?? "" }]);
      }
      return linhas;
    };
    return [
      { titulo: "Curso pretendido", linhas: [[{ rotulo: "Curso", valor: curso, peso: 3 }, { rotulo: "Edital", valor: [edital, item && `item ${item}`].filter(Boolean).join(", "), peso: 1.6 }]] },
      { titulo: "Dados do candidato", linhas: [
        [{ rotulo: "GH (posto/graduação)", valor: posto?.sigla ?? "", peso: 1.1 }, { rotulo: "Nome", valor: p.nome_completo, peso: 3 }, { rotulo: "Matrícula", valor: fmtMatricula(p.matricula), peso: 1 }],
        [{ rotulo: "CPF", valor: fmtCPF(p.cpf) }, { rotulo: "Quadro", valor: r.quadro, peso: 0.7 }, { rotulo: "OPM", valor: opm ? `${opm.sigla ?? opm.nome_oficial}` : "", peso: 2 }],
        [{ rotulo: "Endereço", valor: endereco, peso: 3 }, { rotulo: "Município/UF", valor: [p.cidade, p.uf].filter(Boolean).join("/"), peso: 1.4 }],
        [{ rotulo: "Plano de saúde", valor: p.plano_saude ?? "", peso: 1.3 }, { rotulo: "Nº do plano", valor: p.plano_saude_numero ?? "", peso: 1.3 },
          { rotulo: "CNH nº", valor: p.cnh_numero ?? "", peso: 1.3 }, { rotulo: "Cat.", valor: p.cnh_categoria ?? "", peso: 0.6 },
          { rotulo: "Validade", valor: p.cnh_validade ? fmtData(p.cnh_validade) : "", peso: 0.9 }],
        [{ rotulo: "Classificação na OPM (função)", valor: r.funcao, peso: 2 }, { rotulo: "Tempo de serviço", valor: r.tempo, peso: 1.6 }],
      ] },
      { titulo: "Últimos cursos realizados pela PMBA", linhas: CURSOS_ANT.map((c) => [
        { rotulo: `Último curso de ${c.rotulo.toLowerCase()}`, valor: r.cursos[c.id]?.curso ?? "", peso: 4 },
        { rotulo: "Data", valor: r.cursos[c.id]?.data ?? "", peso: 1 },
      ]) },
      { titulo: "Informações do candidato", linhas: PERGUNTAS.flatMap(linhaSN) },
      { titulo: "Informações do Comandante / Diretor", linhas: PERGUNTAS_CMT.flatMap(linhaSN) },
    ];
  };

  const gerarFicha = async () => {
    if (!p || !opm) return;
    if (!curso.trim()) return toast("Informe o curso pretendido.", "erro");
    try {
      const anexos: { titulo: string; caminho: string }[] = r.juntar_docs ? [
        ...(p.doc_identidade_path ? [{ titulo: "Identidade Funcional", caminho: p.doc_identidade_path }] : []),
        ...(p.doc_cnh_path ? [{ titulo: "Carteira Nacional de Habilitação", caminho: p.doc_cnh_path }] : []),
      ] : [];
      let falhas: string[] = [];
      const numero = await emitir({
        tipo: "CURSO_INSCRICAO", formato: "pdf", titulo: "Requerimento de Inscrição em Curso",
        subtitulo: [r.anexo, curso.trim()].filter(Boolean).join(" • "), policialId: p.id, arquivo: `Inscricao_${p.matricula}`,
        gerar: async (cab: CabDoc) => {
          const { pdfFormulario } = await import("@/lib/documentos");
          const ficha = pdfFormulario(cab, {
            secoes: secoesFicha(), localData: localData(),
            assinaturas: [{ nome: nomePM, cargo: "Candidato" }, { nome: r.chefe_nome, cargo: r.chefe_cargo }, { nome: r.cmt_nome, cargo: r.cmt_cargo }],
          });
          if (!anexos.length) return ficha;
          const { juntarAnexos } = await import("@/lib/pdfAnexos");
          const arquivos = await Promise.all(anexos.map(async (a) => ({ titulo: a.titulo, arquivo: await backend.baixarArquivo(a.caminho).catch(() => new Blob()) })));
          const res = await juntarAnexos(ficha, arquivos);
          falhas = res.falhas;
          return res.pdf;
        },
      });
      if (!numero) return;
      if (falhas.length) toast(`Não foi possível juntar: ${falhas.join(", ")} (verifique o arquivo anexado).`, "info");
      setNumeros((n) => ({ ...n, form: numero }));
      await registrar({ numero_formulario: numero });
    } catch (e) { toast((e as Error).message, "erro"); }
  };

  // ---------------- Certidão do Comandante ----------------
  const artigo = p?.sexo === "F" ? "a" : "o";
  const paragrafoPadrao = p
    ? `Certifico, para fins de efetivação de matrícula no ${curso.trim() || "[CURSO]"}, em conformidade com o que estabelece o Edital nº ${edital.trim() || "[EDITAL]"}${item.trim() ? `, item ${item.trim()}` : ""}, que ${artigo} ${(posto?.descricao ?? posto?.sigla ?? "").trim()} PM ${p.nome_completo}, Matrícula nº ${fmtMatricula(p.matricula)}, pertence ao efetivo desta OPM (${opm?.sigla || opm?.nome_oficial || "Unidade"}) e que:`
    : "";
  const paragrafo = r.cert_paragrafo.trim() || paragrafoPadrao;
  const comportamento = (p?.comportamento ?? r.det.q_comportamento ?? "").toUpperCase() || "BOM";
  const itensCert = r.cert_itens.filter((i) => i.on && i.texto.trim()).map((i, k, arr) => {
    let t = i.texto.trim().replace(/\{COMPORTAMENTO\}/g, comportamento);
    t = t.replace(/[;.]$/, "") + (k === arr.length - 1 ? "." : ";");
    return `${LETRAS[k]}) ${t}`;
  });

  const gerarCertidao = async (formato: Formato) => {
    if (!p || !opm) return;
    if (!curso.trim() || !edital.trim()) return toast("Informe o curso e o número do edital.", "erro");
    try {
      const texto = { paragrafos: [paragrafo], itens: itensCert, fecho: r.cert_fecho.trim() ? [r.cert_fecho.trim()] : [],
        localData: localData(), assinatura: { nome: r.cmt_nome, cargo: r.cmt_cargo } };
      const numero = await emitir({ tipo: "CURSO_CERTIDAO", formato, titulo: "Certidão", subtitulo: curso.trim(), policialId: p.id,
        arquivo: `Certidao_curso_${p.matricula}`, texto });
      if (!numero) return;
      setNumeros((n) => ({ ...n, cert: numero }));
      await registrar({ numero_certidao: numero });
    } catch (e) { toast((e as Error).message, "erro"); }
  };

  const snBotoes = (q: Pergunta) => {
    const v = r.sn[q.id] ?? "";
    const op: [SN, string][] = [["sim", "Sim"], ["nao", "Não"], ...(q.na ? [["na", "N/A"] as [SN, string]] : [])];
    return (
      <div className="flex shrink-0 overflow-hidden rounded-lg border border-caqui-200">
        {op.map(([k, rot]) => (
          <button key={k} type="button" onClick={() => set("sn", { ...r.sn, [q.id]: k })} aria-pressed={v === k}
            className={cx("px-3 py-1 text-xs font-semibold", v === k ? (k === "sim" ? "bg-storm-dark text-white" : k === "nao" ? "bg-caqui text-white" : "bg-storm text-white") : "bg-white text-storm hover:bg-caqui-50")}>{rot}</button>
        ))}
      </div>
    );
  };
  const blocoPerguntas = (lista: Pergunta[]) => (
    <div className="divide-y divide-caqui-100 rounded-lg border border-caqui-100">
      {lista.map((q) => {
        const v = r.sn[q.id] ?? "";
        return (
          <div key={q.id} className="p-2.5">
            <div className="flex items-start gap-3"><p className="flex-1 text-sm text-storm-dark">{q.texto}</p>{snBotoes(q)}</div>
            {q.id === "q_sancao" && v === "sim" && (
              <div className="mt-2 grid gap-2 sm:grid-cols-4">
                <Entrada placeholder="Espécie" value={r.sancao.especie} onChange={(e) => set("sancao", { ...r.sancao, especie: e.target.value })} />
                <Entrada placeholder="Período" value={r.sancao.periodo} onChange={(e) => set("sancao", { ...r.sancao, periodo: e.target.value })} />
                <Entrada placeholder="BGO/BGR nº" value={r.sancao.boletim} onChange={(e) => set("sancao", { ...r.sancao, boletim: e.target.value })} />
                <Entrada type="date" value={r.sancao.data} onChange={(e) => set("sancao", { ...r.sancao, data: e.target.value })} />
                <Entrada className="sm:col-span-4" placeholder="Observação" value={r.sancao.obs} onChange={(e) => set("sancao", { ...r.sancao, obs: e.target.value })} />
              </div>
            )}
            {q.detalhe && q.id !== "q_sancao" && (q.id === "c_requisitos" ? v === "nao" : q.id === "q_comportamento" || v === "sim") && (
              <Entrada className="mt-2" placeholder={q.detalhe} value={r.det[q.id] ?? ""} onChange={(e) => set("det", { ...r.det, [q.id]: e.target.value })} />
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
      <div className="space-y-5">
        <Cartao titulo="1. Candidato e curso">
          {p ? (
            <div className="flex items-start gap-2 rounded-lg bg-fundo p-3 text-sm">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
              <div className="flex-1">
                <p className="font-semibold text-storm-dark">{nomePM}</p>
                <p className="text-xs text-caqui-claro">Mat. {fmtMatricula(p.matricula)} • {st}{p.comportamento ? ` • Comportamento ${p.comportamento}` : ""}</p>
              </div>
              {!inicial && <Botao variante="fantasma" icone={<RotateCcw className="size-4" />} onClick={() => setPid("")}>Trocar</Botao>}
            </div>
          ) : (
            <>
              <Campo rotulo="Buscar policial"><Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, nome de guerra ou matrícula" /></Campo>
              <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-caqui-100">
                {opcoes.map((x) => (
                  <button key={x.id} type="button" onClick={() => escolher(x)}
                    className="flex w-full items-center gap-2 border-b border-caqui-100 px-3 py-2 text-left text-sm last:border-0 hover:bg-fundo">
                    <span className="w-20 shrink-0 font-semibold">{mp.get(x.posto_id ?? "")?.sigla}</span><span className="truncate">{x.nome_completo}</span>
                  </button>
                ))}
                {!opcoes.length && <p className="p-3 text-sm text-caqui-claro">Nenhum policial encontrado.</p>}
              </div>
            </>
          )}
          <Campo rotulo="Curso pretendido *" className="mt-3"><Entrada value={curso} onChange={(e) => setCurso(e.target.value)} placeholder="Ex.: Curso de Formação de Oficiais Auxiliares (CFOA 2027)" /></Campo>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Campo rotulo="Edital nº"><Entrada value={edital} onChange={(e) => setEdital(e.target.value)} placeholder="Ex.: 001/2027" /></Campo>
            <Campo rotulo="Item / alíneas"><Entrada value={item} onChange={(e) => setItem(e.target.value)} placeholder="Ex.: 3.1, alíneas a a m" /></Campo>
            <Campo rotulo="Local"><Entrada value={r.local} onChange={(e) => set("local", e.target.value)} /></Campo>
            <Campo rotulo="Data"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
            <Campo rotulo="Identificação do anexo" className="col-span-2"><Entrada value={r.anexo} onChange={(e) => set("anexo", e.target.value)} /></Campo>
          </div>
          {(numeros.form || numeros.cert) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {numeros.form && <Selo cor="bg-emerald-50 text-emerald-800 ring-emerald-200">Ficha nº {numeros.form}</Selo>}
              {numeros.cert && <Selo cor="bg-emerald-50 text-emerald-800 ring-emerald-200">Certidão nº {numeros.cert}</Selo>}
            </div>
          )}
        </Cartao>
        {p && (
          <Cartao titulo="Dados vindos do Pecúlio">
            {pendencias.length ? (
              <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Pendente no cadastro: {pendencias.join(", ")}. A ficha sai com o campo em branco para preenchimento manual.</p>
            ) : <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Cadastro completo para a ficha de inscrição.</p>}
            <dl className="grid grid-cols-[110px_1fr] gap-x-2 gap-y-1 text-xs">
              <dt className="text-caqui-claro">CPF</dt><dd>{fmtCPF(p.cpf)}</dd>
              <dt className="text-caqui-claro">Endereço</dt><dd>{endereco || "—"}{p.cidade ? ` — ${p.cidade}/${p.uf ?? ""}` : ""}</dd>
              <dt className="text-caqui-claro">CNH</dt><dd>{p.cnh_numero ? `${p.cnh_numero} • ${p.cnh_categoria ?? ""} • val. ${fmtData(p.cnh_validade)}` : "—"}</dd>
              <dt className="text-caqui-claro">Plano de saúde</dt><dd>{[p.plano_saude, p.plano_saude_numero].filter(Boolean).join(" • ") || "—"}</dd>
            </dl>
            <div className="mt-3"><DocumentosPM policial={p} /></div>
          </Cartao>
        )}
      </div>

      {!p ? <Cartao><Vazio icone={<GraduationCap />} titulo="Selecione o candidato" texto="Os dados pessoais, o endereço, a CNH, o tempo de serviço e as respostas sugeridas vêm do Pecúlio." /></Cartao> : (
        <div className="space-y-5">
          <Cartao titulo={`2. Ficha de inscrição (${r.anexo || "Anexo"})`}
            acoes={<Botao icone={<FileText className="size-4" />} disabled={!pronto} onClick={gerarFicha}>Gerar ficha em PDF</Botao>}>
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo rotulo="Classificação na OPM (função)"><Entrada value={r.funcao} onChange={(e) => set("funcao", e.target.value)} /></Campo>
              <Campo rotulo="Tempo de serviço"><Entrada value={r.tempo} onChange={(e) => set("tempo", e.target.value)} /></Campo>
              <Campo rotulo="Quadro"><Entrada value={r.quadro} onChange={(e) => set("quadro", e.target.value.toUpperCase())} /></Campo>
            </div>
            <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-storm">Últimos cursos realizados pela PMBA</p>
            <div className="grid gap-2">
              {CURSOS_ANT.map((c) => (
                <div key={c.id} className="grid grid-cols-[1fr_130px] gap-2">
                  <Entrada placeholder={`Último curso de ${c.rotulo.toLowerCase()}`} value={r.cursos[c.id]?.curso ?? ""}
                    onChange={(e) => set("cursos", { ...r.cursos, [c.id]: { curso: e.target.value, data: r.cursos[c.id]?.data ?? "" } })} />
                  <Entrada placeholder="Data / ano" value={r.cursos[c.id]?.data ?? ""}
                    onChange={(e) => set("cursos", { ...r.cursos, [c.id]: { curso: r.cursos[c.id]?.curso ?? "", data: e.target.value } })} />
                </div>
              ))}
            </div>
            <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-storm">Informações do candidato <span className="font-normal normal-case text-caqui-claro">(sugeridas pelo Pecúlio — confira)</span></p>
            {blocoPerguntas(PERGUNTAS)}
            <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-storm">Informações do Comandante / Diretor</p>
            {blocoPerguntas(PERGUNTAS_CMT)}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Chefe da seção (nome)"><Entrada value={r.chefe_nome} onChange={(e) => set("chefe_nome", e.target.value)} /></Campo>
              <Campo rotulo="Cargo"><Entrada value={r.chefe_cargo} onChange={(e) => set("chefe_cargo", e.target.value)} /></Campo>
              <Campo rotulo="Comandante (nome)"><Entrada value={r.cmt_nome} onChange={(e) => set("cmt_nome", e.target.value)} /></Campo>
              <Campo rotulo="Cargo"><Entrada value={r.cmt_cargo} onChange={(e) => set("cmt_cargo", e.target.value)} /></Campo>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-storm-dark">
              <input type="checkbox" checked={r.juntar_docs} onChange={(e) => set("juntar_docs", e.target.checked)} />
              Juntar ao PDF a Identidade Funcional e a CNH anexadas ao cadastro
              {r.juntar_docs && (!p.doc_identidade_path || !p.doc_cnh_path) && <Selo cor="bg-amber-50 text-amber-800 ring-amber-200">falta anexo</Selo>}
            </label>
          </Cartao>

          <Cartao titulo="3. Certidão do Comandante"
            acoes={<Exportar onExportar={gerarCertidao} formatos={["pdf", "docx"]} rotulo="Gerar certidão" desabilitado={!pronto} />}>
            <Campo rotulo="Parágrafo de abertura" dica="Em branco: texto padrão montado com o curso, o edital e os dados do policial">
              <AreaTexto rows={4} value={r.cert_paragrafo} placeholder={paragrafoPadrao} onChange={(e) => set("cert_paragrafo", e.target.value)} />
            </Campo>
            <p className="mb-1 mt-3 text-xs font-bold uppercase tracking-wide text-storm">Itens certificados <span className="font-normal normal-case text-caqui-claro">(desmarque os que não se aplicam; {"{COMPORTAMENTO}"} = {comportamento})</span></p>
            <div className="space-y-1.5">
              {r.cert_itens.map((it, i) => {
                const k = r.cert_itens.slice(0, i).filter((x) => x.on && x.texto.trim()).length;
                return (
                  <div key={i} className="flex items-start gap-2">
                    <input type="checkbox" className="mt-2.5" checked={it.on} aria-label={`Incluir item ${i + 1}`}
                      onChange={(e) => set("cert_itens", r.cert_itens.map((x, j) => j === i ? { ...x, on: e.target.checked } : x))} />
                    <span className="mt-2 w-5 text-sm font-semibold text-storm">{it.on ? `${LETRAS[k]})` : "—"}</span>
                    <AreaTexto rows={2} className={cx("flex-1", !it.on && "opacity-50")} value={it.texto}
                      onChange={(e) => set("cert_itens", r.cert_itens.map((x, j) => j === i ? { ...x, texto: e.target.value } : x))} />
                  </div>
                );
              })}
              <Botao variante="secundario" onClick={() => set("cert_itens", [...r.cert_itens, { texto: "", on: true }])}>Acrescentar item</Botao>
            </div>
            <Campo rotulo="Fecho" className="mt-3"><Entrada value={r.cert_fecho} onChange={(e) => set("cert_fecho", e.target.value)} /></Campo>
            <article className="mt-4 rounded-lg border border-caqui-100 bg-white p-6 font-serif text-[13px] leading-relaxed text-storm-dark shadow-inner">
              <p className="mb-3 text-center font-sans font-bold tracking-widest">CERTIDÃO</p>
              <p className="indent-10 text-justify">{paragrafo}</p>
              <ol className="mt-2 space-y-1 pl-6">{itensCert.map((t) => <li key={t} className="text-justify">{t}</li>)}</ol>
              {r.cert_fecho.trim() && <p className="mt-2 indent-10">{r.cert_fecho}</p>}
              <p className="mt-4 text-right">{localData()}</p>
              <p className="mt-8 text-center font-sans text-xs font-semibold">{r.cmt_nome || "________________"}<br /><span className="font-normal">{r.cmt_cargo}</span></p>
            </article>
          </Cartao>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------------
function Registro({ aoAbrir }: { aoAbrir: (i: InscricaoCurso) => void }) {
  const { inscricoes_cursos, polMap, mp, excluir, toast, pode } = useApp();
  const [busca, setBusca] = useState("");
  const lista = useMemo(() => [...inscricoes_cursos]
    .filter((i) => {
      const p = polMap.get(i.policial_id);
      return !busca || normalizar(`${p?.nome_completo} ${fmtMatricula(p?.matricula)} ${i.curso} ${i.edital}`).includes(normalizar(busca));
    })
    .sort((a, b) => (b.data + (b.created_at ?? "")).localeCompare(a.data + (a.created_at ?? ""))), [inscricoes_cursos, polMap, busca]);

  if (!inscricoes_cursos.length) {
    return <Cartao><Vazio icone={<ClipboardList />} titulo="Nenhuma inscrição registrada" texto="As inscrições aparecem aqui ao gerar a ficha ou a certidão." /></Cartao>;
  }
  return (
    <Cartao titulo="Inscrições registradas" acoes={<Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" className="w-56" />}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-caqui-100 text-left text-xs uppercase tracking-wide text-caqui-claro">
            <th className="py-2 pr-3">Data</th><th className="pr-3">Policial</th><th className="pr-3">Curso</th><th className="pr-3">Edital</th>
            <th className="pr-3">Ficha</th><th className="pr-3">Certidão</th><th />
          </tr></thead>
          <tbody>
            {lista.map((i) => {
              const p = polMap.get(i.policial_id);
              return (
                <tr key={i.id} className="border-b border-caqui-100 last:border-0">
                  <td className="py-2 pr-3 whitespace-nowrap">{fmtData(i.data)}</td>
                  <td className="pr-3">{p ? `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_completo}` : "—"}</td>
                  <td className="pr-3">{i.curso}</td>
                  <td className="pr-3">{i.edital ?? "—"}</td>
                  <td className="pr-3">{i.numero_formulario ?? "—"}</td>
                  <td className="pr-3">{i.numero_certidao ?? "—"}</td>
                  <td className="whitespace-nowrap text-right">
                    <Botao variante="fantasma" icone={<Pencil className="size-4" />} onClick={() => aoAbrir(i)}>Abrir</Botao>
                    {pode("excluir") && <Botao variante="fantasma" icone={<Trash2 className="size-4" />} aria-label="Excluir"
                      onClick={async () => { if (confirmar("Excluir o registro desta inscrição? (os documentos emitidos permanecem no Arquivo)")) { await excluir("inscricoes_cursos", i.id); toast("Inscrição excluída."); } }} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-caqui-claro">Os PDFs e documentos Word ficam no <strong>Arquivo de Documentos</strong>, categoria “Inscrições em Cursos”.</p>
    </Cartao>
  );
}
