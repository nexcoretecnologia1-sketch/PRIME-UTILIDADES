import { useState } from "react";
import { Columns3, ImageIcon, MonitorPlay } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import type { Policial } from "@/lib/types";
import { fmtCPF, fmtData, tempoServicoCurto, fmtMatricula } from "@/lib/format";
import { baixar, fotoParaPainel, imagemParaDoc } from "@/lib/imagem";
import { ehCivil } from "@/lib/status";
import { Botao, Modal, cx } from "./ui";
import { Exportar } from "./Exportar";

type Ctx = ReturnType<typeof useApp>;
interface ColPec { key: string; label: string; largura: number; valor: (p: Policial, c: Ctx) => string; grupo: string }

export const COLUNAS_PECULIO: ColPec[] = [
  { key: "ordem", label: "Nº", largura: 0.5, grupo: "Funcional", valor: () => "" },
  { key: "posto", label: "Posto/Grad.", largura: 1.3, grupo: "Funcional", valor: (p, c) => c.mp.get(p.posto_id ?? "")?.sigla ?? "" },
  { key: "nome", label: "Nome completo", largura: 3, grupo: "Funcional", valor: (p) => p.nome_completo },
  { key: "guerra", label: "Nome de guerra", largura: 1.4, grupo: "Funcional", valor: (p) => p.nome_guerra ?? "" },
  { key: "matricula", label: "Matrícula", largura: 1.1, grupo: "Funcional", valor: (p) => fmtMatricula(p.matricula) },
  { key: "admissao", label: "Admissão", largura: 1, grupo: "Funcional", valor: (p) => fmtData(p.data_admissao) },
  { key: "tempo", label: "Tempo serv.", largura: 1, grupo: "Funcional", valor: (p) => tempoServicoCurto(p.data_admissao) },
  { key: "setor", label: "Setor", largura: 1.3, grupo: "Funcional", valor: (p, c) => c.setoresMap.get(p.setor_id ?? "")?.nome ?? "" },
  { key: "status", label: "Situação", largura: 1.2, grupo: "Funcional", valor: (p, c) => c.status(p) },
  { key: "cpf", label: "CPF", largura: 1.3, grupo: "Pessoal", valor: (p) => fmtCPF(p.cpf) },
  { key: "rg", label: "RG", largura: 1.1, grupo: "Pessoal", valor: (p) => p.rg ?? "" },
  { key: "nascimento", label: "Nascimento", largura: 1, grupo: "Pessoal", valor: (p) => fmtData(p.data_nascimento) },
  { key: "sangue", label: "Tipo sang.", largura: 0.7, grupo: "Pessoal", valor: (p) => p.tipo_sanguineo ?? "" },
  { key: "telefone", label: "Telefone", largura: 1.3, grupo: "Pessoal", valor: (p) => p.telefone ?? "" },
  { key: "email", label: "E-mail", largura: 2, grupo: "Pessoal", valor: (p) => p.email ?? "" },
  { key: "endereco", label: "Endereço", largura: 3, grupo: "Pessoal", valor: (p) => [p.logradouro, p.numero, p.complemento, p.bairro, p.cidade && `${p.cidade}/${p.uf ?? ""}`, p.cep].filter(Boolean).join(", ") },
  { key: "cnh", label: "CNH nº", largura: 1.3, grupo: "Habilitação", valor: (p) => p.cnh_numero ?? "" },
  { key: "cnh_cat", label: "Cat.", largura: 0.6, grupo: "Habilitação", valor: (p) => p.cnh_categoria ?? "" },
  { key: "cnh_val", label: "Validade CNH", largura: 1, grupo: "Habilitação", valor: (p) => fmtData(p.cnh_validade) },
  { key: "taf", label: "Validade TAF", largura: 1, grupo: "Habilitação", valor: (p) => fmtData(p.taf_validade) },
  { key: "cet", label: "CET", largura: 0.8, grupo: "Gratificações", valor: (p) => (p.recebe_cet ? `${p.cet_percentual ?? ""}%` : "Não") },
  { key: "subst", label: "Substituição", largura: 1.8, grupo: "Gratificações", valor: (p) => (p.recebe_substituicao ? p.subst_cargo ?? "Sim" : "Não") },
];

const PRESETS: { nome: string; chaves: string[]; foto?: boolean }[] = [
  { nome: "Relação nominal", chaves: ["ordem", "posto", "nome", "matricula", "setor", "status"] },
  { nome: "Motoristas / CNH", chaves: ["ordem", "posto", "nome", "matricula", "cnh", "cnh_cat", "cnh_val", "cet"] },
  { nome: "Contatos", chaves: ["ordem", "posto", "guerra", "matricula", "telefone", "email"] },
  { nome: "Pecúlio completo com foto", chaves: ["ordem", "posto", "nome", "guerra", "matricula", "cpf", "rg", "nascimento", "admissao", "sangue", "telefone", "setor", "cnh_cat", "cet", "status"], foto: true },
];

export function ExportPeculio({ lista, aberto, aoFechar, subtitulo }: { lista: Policial[]; aberto: boolean; aoFechar: () => void; subtitulo?: string }) {
  const app = useApp();
  const [sel, setSel] = useState<string[]>(PRESETS[0].chaves);
  const [foto, setFoto] = useState(false);
  const [titulo, setTitulo] = useState("Pecúlio — Relação do Efetivo");
  const alterna = (k: string) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  const exportar = async (formato: Formato) => {
    const cols = COLUNAS_PECULIO.filter((c) => sel.includes(c.key));
    const linhas = lista.map((p, i) => Object.fromEntries(cols.map((c) => [c.key, c.key === "ordem" ? String(i + 1) : c.valor(p, app)])));
    const fotos = foto && formato !== "xlsx" ? await Promise.all(lista.map((p) => imagemParaDoc(app.fotoUrl(p), true))) : undefined;
    const larg = cols.reduce((s, c) => s + c.largura, 0) + (foto ? 1 : 0);
    await app.emitir({
      tipo: "PECULIO", titulo, formato, arquivo: "Peculio",
      subtitulo: `${subtitulo ? subtitulo + " • " : ""}${lista.length} policial(is) • ordenado por precedência hierárquica e antiguidade`,
      tabela: { colunas: cols.map((c) => ({ key: c.key, label: c.label, largura: c.largura, centro: c.key === "ordem" })), linhas, fotos, paisagem: larg > 11 },
    });
  };

  const [gerandoTv, setGerandoTv] = useState(false);
  /** Arquivo para o Painel Digital (TV): efetivo, aniversários e fotos 3x4, sem CPF nem dados sensíveis. */
  const gerarPainelTv = async () => {
    setGerandoTv(true);
    try {
      const pessoas = await Promise.all(lista.map(async (p) => {
        const civil = ehCivil(p, app.mp);
        const nasc = p.data_nascimento ? `${p.data_nascimento.slice(8, 10)}/${p.data_nascimento.slice(5, 7)}` : "";
        return {
          grad: civil ? "" : app.mp.get(p.posto_id ?? "")?.sigla ?? "",
          nome: p.nome_completo, guerra: p.nome_guerra ?? "", mat: fmtMatricula(p.matricula), civil,
          cargo: civil ? p.cargo_funcao ?? "" : "", nasc, setor: app.setoresMap.get(p.setor_id ?? "")?.nome ?? "",
          foto: await fotoParaPainel(app.fotoUrl(p)),
        };
      }));
      // PM Padrão eleitos (mês e ano, oficial e praça) para o painel
      const padrao = app.eleicoes.filter((e) => e.status === "encerrada" && e.vencedor_id).map((e) => {
        const p = app.polMap.get(e.vencedor_id!);
        return { periodo: e.periodo, mes: e.mes, ano: e.ano, categoria: e.categoria, mat: fmtMatricula(e.vencedor_matricula),
          grad: e.vencedor_posto ?? "", nome: e.vencedor_nome ?? "", guerra: p?.nome_guerra ?? "",
          texto: e.modo === "votacao" ? `Eleito pelo efetivo com ${e.votos_vencedor ?? 0} voto(s)` : e.justificativa ?? "Designado pelo Comando" };
      });
      const arq = { formato: "gpe-peculio-painel", versao: 1, gerado_em: new Date().toISOString(),
        unidade: app.opm?.sigla || app.opm?.nome_oficial || "", pessoas, padrao };
      const data = new Date().toISOString().slice(0, 10);
      baixar(new Blob([JSON.stringify(arq)], { type: "application/json" }), `peculio-painel-tv-${data}.json`);
      const semFoto = pessoas.filter((x) => !x.foto).length;
      app.toast(`Arquivo gerado: ${pessoas.length} pessoa(s)${semFoto ? `, ${semFoto} sem foto` : ", todas com foto"}. No Painel TV use "Importar do GPE".`);
    } catch (e) {
      app.toast((e as Error).message, "erro");
    }
    setGerandoTv(false);
  };

  const grupos = [...new Set(COLUNAS_PECULIO.map((c) => c.grupo))];
  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo="Exportar Pecúlio personalizado" largura="max-w-3xl"
      rodape={<Exportar onExportar={exportar} desabilitado={!sel.length} rotulo="Gerar" />}>
      <label className="mb-4 block">
        <span className="rotulo">Título do documento</span>
        <input className="campo" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </label>
      <p className="rotulo">Modelos rápidos</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {PRESETS.map((pr) => (
          <Botao key={pr.nome} variante="secundario" className="!py-1.5 !text-xs" onClick={() => { setSel(pr.chaves); setFoto(!!pr.foto); }}>{pr.nome}</Botao>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {grupos.map((g) => (
          <fieldset key={g} className="rounded-xl border border-caqui-100 p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide text-storm-dark">{g}</legend>
            <div className="grid grid-cols-2 gap-1">
              {COLUNAS_PECULIO.filter((c) => c.grupo === g).map((c) => (
                <label key={c.key} className={cx("flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm", sel.includes(c.key) && "bg-caqui-50 font-medium")}>
                  <input type="checkbox" className="accent-caqui" checked={sel.includes(c.key)} onChange={() => alterna(c.key)} />{c.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm font-medium text-storm-dark">
        <input type="checkbox" className="accent-caqui" checked={foto} onChange={(e) => setFoto(e.target.checked)} />
        <ImageIcon className="size-4" /> Incluir foto 3x4 (PDF e Word)
      </label>
      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-caqui-200 bg-fundo p-3">
        <MonitorPlay className="size-5 shrink-0 text-caqui" />
        <p className="min-w-0 flex-1 text-xs text-storm"><strong className="text-storm-dark">Arquivo para o Painel TV</strong> — efetivo, aniversários e fotos 3x4 ({lista.length} pessoa(s)),
          para importar no Painel Digital em <em>Aniversariantes</em> ou <em>Efetivo da unidade</em> › "Importar do GPE". Não leva CPF, RG, endereço nem telefone.</p>
        <Botao variante="secundario" className="!py-1.5 !text-xs" carregando={gerandoTv} onClick={gerarPainelTv}>Gerar arquivo (.json)</Botao>
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-caqui-claro"><Columns3 className="size-4" /> {sel.length} coluna(s) • {lista.length} registro(s) • com mais de ~11 unidades de largura o documento sai em paisagem.</p>
    </Modal>
  );
}
