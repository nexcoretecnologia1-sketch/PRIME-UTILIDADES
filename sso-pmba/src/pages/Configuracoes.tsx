import { useEffect, useState } from "react";
import { urlPublica } from "@/lib/url";
import { useSearchParams } from "react-router-dom";
import { Building2, Copy, FileCheck2, Link2, ListOrdered, MapPinned, Medal, MessageCircle, Percent, Plus, RefreshCw, Save, Settings, Trash2, Tv, Upload, ExternalLink } from "lucide-react";
import { useApp, type Formato } from "@/context/AppData";
import type { Opm, PostoGrad } from "@/lib/types";
import { Abas, Botao, Campo, Cartao, Cabecalho, Chave, Entrada, Selo, confirmar } from "@/components/ui";
import { Exportar } from "@/components/Exportar";
import { backend } from "@/lib/backend";
import { reduzirLogo } from "@/lib/imagem";
import { fmtDataHora } from "@/lib/format";
import { SISTEMA_NOME_PADRAO, SISTEMA_SIGLA_PADRAO } from "../lib/marca";

type Aba = "unidade" | "documentos" | "postos" | "setores" | "cet" | "portal" | "tv";

export default function Configuracoes() {
  const [qs] = useSearchParams();
  const [aba, setAba] = useState<Aba>(() => (["unidade", "documentos", "postos", "setores", "cet", "portal", "tv"].includes(qs.get("aba") ?? "") ? qs.get("aba") as Aba : "unidade"));
  return (
    <>
      <Cabecalho titulo="Configurações da Unidade (OPM)" icone={<Settings />} sub="Nome do sistema, dados da OPM, padrão de documentos e tabelas de apoio" />
      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: "unidade", rotulo: "Unidade e sistema", icone: <Building2 className="size-4" /> },
        { id: "documentos", rotulo: "Padrão de documentos", icone: <FileCheck2 className="size-4" /> },
        { id: "postos", rotulo: "Postos e graduações", icone: <ListOrdered className="size-4" /> },
        { id: "setores", rotulo: "Setores", icone: <MapPinned className="size-4" /> },
        { id: "cet", rotulo: "Percentuais de CET", icone: <Percent className="size-4" /> },
        { id: "portal", rotulo: "Portal do PM", icone: <Link2 className="size-4" /> },
        { id: "tv", rotulo: "Modo TV", icone: <Tv className="size-4" /> },
      ]} />
      {aba === "unidade" && <Unidade />}
      {aba === "documentos" && <PadraoDocumentos />}
      {aba === "postos" && <Postos />}
      {aba === "setores" && <Setores />}
      {aba === "cet" && <Cet />}
      {aba === "portal" && <Portal />}
      {aba === "tv" && <ModoTv />}
    </>
  );
}

function Unidade() {
  const { opm, salvarOpm, toast } = useApp();
  const [o, setO] = useState<Partial<Opm>>(opm ?? {});
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (opm) setO(opm); }, [opm]);
  const set = (k: keyof Opm, v: string) => setO((x) => ({ ...x, [k]: v }));
  const gravar = async () => {
    setSalvando(true);
    try {
      const { sistema_nome, sistema_sigla, instituicao, cpr, nome_oficial, sigla, endereco, cidade_uf, telefone, email,
        comandante_nome, comandante_posto, subcomandante_nome, subcomandante_posto, chefe_p1_nome, chefe_p1_posto, rodape_texto } = o;
      await salvarOpm({ sistema_nome, sistema_sigla, instituicao, cpr, nome_oficial, sigla, endereco, cidade_uf, telefone, email,
        comandante_nome, comandante_posto, subcomandante_nome, subcomandante_posto, chefe_p1_nome, chefe_p1_posto, rodape_texto });
      document.title = `${sistema_sigla} — ${sistema_nome}`;
      toast("Configurações salvas. Os próximos documentos já saem com os novos dados.");
    } catch (e) { toast((e as Error).message, "erro"); } finally { setSalvando(false); }
  };
  const f = (k: keyof Opm, rotulo: string, cls = "sm:col-span-2", ph?: string) => (
    <Campo rotulo={rotulo} className={cls}><Entrada value={(o[k] as string) ?? ""} placeholder={ph} onChange={(e) => set(k, e.target.value)} /></Campo>
  );
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <Cartao titulo="Identificação" acoes={<Botao icone={<Save className="size-4" />} carregando={salvando} onClick={gravar}>Salvar</Botao>}>
        <div className="grid gap-4 sm:grid-cols-6">
          {f("sistema_sigla", "Sigla do sistema", "sm:col-span-2", SISTEMA_SIGLA_PADRAO)}
          {f("sistema_nome", "Nome do sistema", "sm:col-span-4", SISTEMA_NOME_PADRAO)}
          {f("instituicao", "Instituição", "sm:col-span-3")}
          {f("cpr", "Comando Regional (CPR)", "sm:col-span-3", "Ex.: CPR-Leste")}
          {f("nome_oficial", "Nome oficial da unidade", "sm:col-span-4", "Ex.: 99ª Companhia Independente de Polícia Militar")}
          {f("sigla", "Sigla da unidade", "sm:col-span-2", "Ex.: 99ª CIPM")}
          {f("endereco", "Endereço", "sm:col-span-4")}
          {f("cidade_uf", "Cidade/UF", "sm:col-span-2", "Cidade/BA")}
          {f("telefone", "Telefone institucional", "sm:col-span-2")}
          {f("email", "E-mail institucional", "sm:col-span-4")}
          {f("comandante_posto", "Posto do Comandante", "sm:col-span-2", "MAJ PM")}
          {f("comandante_nome", "Nome do Comandante", "sm:col-span-4")}
          {f("subcomandante_posto", "Posto do Subcomandante", "sm:col-span-2", "CAP PM")}
          {f("subcomandante_nome", "Nome do Subcomandante", "sm:col-span-4")}
          {f("chefe_p1_posto", "Posto do Chefe da P1/RH", "sm:col-span-2")}
          {f("chefe_p1_nome", "Nome do Chefe da P1/RH", "sm:col-span-4")}
          {f("rodape_texto", "Texto do rodapé dos documentos", "sm:col-span-6")}
        </div>
      </Cartao>
      <Imagens />
    </div>
  );
}

function Imagens() {
  const { opm, salvarOpm, toast } = useApp();
  const enviar = async (campo: "logo_url" | "brasao_url", file?: File) => {
    if (!file) return;
    try {
      const url = await backend.enviarInstitucional(await reduzirLogo(file), campo === "logo_url" ? "logo" : "brasao");
      await salvarOpm({ [campo]: url });
      toast("Imagem atualizada.");
    } catch (e) { toast((e as Error).message, "erro"); }
  };
  const bloco = (campo: "logo_url" | "brasao_url", titulo: string, dica: string) => (
    <div className="rounded-xl border border-caqui-100 p-3">
      <p className="rotulo">{titulo}</p>
      <div className="flex items-center gap-3">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-fundo ring-1 ring-caqui-100">
          {opm?.[campo] ? <img src={opm[campo]!} alt={titulo} className="size-full object-contain p-1" /> : <span className="text-[10px] text-caqui-claro">sem imagem</span>}
        </div>
        <div className="space-y-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-caqui-200 bg-white px-3 py-1.5 text-sm font-semibold text-storm-dark hover:bg-caqui-50">
            <Upload className="size-4" /> Enviar
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => enviar(campo, e.target.files?.[0])} />
          </label>
          {opm?.[campo] && <button className="block text-xs text-red-700 underline" onClick={() => salvarOpm({ [campo]: null })}>remover</button>}
          <p className="text-[11px] text-caqui-claro">{dica}</p>
        </div>
      </div>
    </div>
  );
  return (
    <Cartao titulo="Brasão e logo">
      <div className="space-y-3">
        {bloco("brasao_url", "Brasão (Bahia / PMBA)", "Lado esquerdo do cabeçalho. PNG transparente.")}
        {bloco("logo_url", "Logo da unidade", "Lado direito do cabeçalho e menu do sistema.")}
      </div>
    </Cartao>
  );
}

function PadraoDocumentos() {
  const { opm, efetivo, mp, emitir } = useApp();
  if (!opm) return null;
  const teste = (formato: Formato) => emitir({
    tipo: "TESTE", formato, arquivo: "Teste_Padrao", titulo: "Documento de teste do padrão institucional", subtitulo: "Verifique cabeçalho, rodapé e numeração",
    tabela: { colunas: [{ key: "n", label: "Nº", largura: 0.5, centro: true }, { key: "posto", label: "Posto/Grad.", largura: 1.3 }, { key: "nome", label: "Nome", largura: 3 }, { key: "mat", label: "Matrícula", largura: 1.2 }],
      linhas: efetivo.slice(0, 8).map((p, i) => ({ n: String(i + 1), posto: mp.get(p.posto_id ?? "")?.sigla ?? "", nome: p.nome_completo, mat: p.matricula })) },
  });
  const contato = [opm.endereco, opm.cidade_uf, opm.telefone && `Tel.: ${opm.telefone}`, opm.email].filter(Boolean).join(" • ");
  return (
    <Cartao titulo="Cabeçalho e rodapé únicos" sub="Aplicados automaticamente a TODOS os documentos (PDF, Excel e Word)" acoes={<Exportar onExportar={teste} rotulo="Gerar teste" />}>
      <div className="mx-auto max-w-3xl rounded-lg border border-caqui-200 bg-white p-6 shadow-inner">
        <div className="flex items-center gap-4 border-b-4 border-double border-caqui pb-3">
          <div className="grid size-16 shrink-0 place-items-center">{opm.brasao_url ? <img src={opm.brasao_url} alt="Brasão" className="max-h-16" /> : <span className="text-[10px] text-caqui-claro">brasão</span>}</div>
          <div className="flex-1 text-center leading-tight text-storm-dark">
            <p className="text-[10px]">GOVERNO DO ESTADO DA BAHIA</p>
            <p className="text-sm font-bold">{opm.instituicao}</p>
            {opm.cpr && <p className="text-[11px] uppercase">{opm.cpr}</p>}
            <p className="text-xs font-bold uppercase">{opm.nome_oficial}{opm.sigla ? ` — ${opm.sigla}` : ""}</p>
            {contato && <p className="text-[10px] text-storm">{contato}</p>}
          </div>
          <div className="grid size-16 shrink-0 place-items-center">{opm.logo_url ? <img src={opm.logo_url} alt="Logo" className="max-h-16" /> : <span className="text-[10px] text-caqui-claro">logo</span>}</div>
        </div>
        <p className="my-8 text-center text-sm font-bold uppercase text-storm-dark">Título do documento</p>
        <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="h-2.5 rounded bg-fundo" />)}</div>
        <div className="mt-8 flex justify-between border-t border-caqui pt-1 text-[10px] text-storm">
          <span>{opm.sistema_sigla} • Doc. nº 0000/{new Date().getFullYear()} • Emitido em {fmtDataHora(new Date())} • Verificação: XXXX-XXXX-XXXX</span><span>Página 1 de 1</span>
        </div>
        {opm.rodape_texto && <p className="text-[10px] text-storm">{opm.rodape_texto}</p>}
      </div>
      <p className="mt-3 text-center text-xs text-caqui-claro">Cada emissão recebe número de controle sequencial (0001/AAAA), registrado no histórico, e um código de verificação.
        No Excel, brasão/logo não são incorporados (limitação do formato aberto); os dados da OPM vão nas linhas do cabeçalho.</p>
    </Cartao>
  );
}

function Postos() {
  const { postos_graduacoes, efetivo, salvar, excluir, toast } = useApp();
  const [lista, setLista] = useState<PostoGrad[]>([]);
  const [novo, setNovo] = useState({ sigla: "", descricao: "", peso: 150 });
  useEffect(() => { setLista([...postos_graduacoes].sort((a, b) => a.peso - b.peso)); }, [postos_graduacoes]);
  const salvarLinha = async (p: PostoGrad) => { try { await salvar("postos_graduacoes", p); toast(`${p.sigla} salvo. Toda a ordenação foi recalculada.`); } catch (e) { toast((e as Error).message, "erro"); } };
  return (
    <Cartao titulo="Precedência hierárquica" sub="Peso menor = posto mais alto. Empates no peso usam a antiguidade (admissão, depois nascimento). Marque “Civil” no vínculo de funcionário civil.">
      <div className="overflow-x-auto">
        <table className="tabela">
          <thead><tr><th className="w-24">Peso</th><th>Sigla</th><th>Descrição</th><th className="text-center">Efetivo</th><th className="text-center" title="Funcionário civil: dispensa nome de guerra, admissão, TAF e CET">Civil</th><th className="text-center">Ativo</th><th></th></tr></thead>
          <tbody>
            {lista.map((p, i) => {
              const qtd = efetivo.filter((x) => x.posto_id === p.id).length;
              const upd = (patch: Partial<PostoGrad>) => setLista((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <tr key={p.id}>
                  <td><Entrada type="number" value={p.peso} onChange={(e) => upd({ peso: Number(e.target.value) })} className="!py-1" aria-label="Peso" /></td>
                  <td><Entrada value={p.sigla} onChange={(e) => upd({ sigla: e.target.value })} className="!py-1 font-semibold" aria-label="Sigla" /></td>
                  <td><Entrada value={p.descricao ?? ""} onChange={(e) => upd({ descricao: e.target.value })} className="!py-1" aria-label="Descrição" /></td>
                  <td className="text-center tabular-nums">{qtd}</td>
                  <td className="text-center"><input type="checkbox" className="accent-caqui" checked={!!p.civil} onChange={(e) => upd({ civil: e.target.checked })} aria-label="Vínculo civil" /></td>
                  <td className="text-center"><input type="checkbox" className="accent-caqui" checked={p.ativo} onChange={(e) => upd({ ativo: e.target.checked })} aria-label="Ativo" /></td>
                  <td className="whitespace-nowrap">
                    <Botao variante="secundario" className="!px-2 !py-1 !text-xs" onClick={() => salvarLinha(p)}>Salvar</Botao>
                    {qtd === 0 && <button className="ml-2 text-red-700" aria-label="Excluir" onClick={async () => { if (confirmar(`Excluir ${p.sigla}?`)) await excluir("postos_graduacoes", p.id); }}><Trash2 className="inline size-4" /></button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-[100px_1fr_2fr_auto]">
        <Entrada type="number" value={novo.peso} onChange={(e) => setNovo({ ...novo, peso: Number(e.target.value) })} aria-label="Peso do novo posto" />
        <Entrada placeholder="Sigla (ex.: 2º TEN PM)" value={novo.sigla} onChange={(e) => setNovo({ ...novo, sigla: e.target.value })} />
        <Entrada placeholder="Descrição" value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} />
        <Botao icone={<Plus className="size-4" />} onClick={async () => {
          if (!novo.sigla.trim()) return;
          try { await salvar("postos_graduacoes", { ...novo, sigla: novo.sigla.trim().toUpperCase(), ativo: true }); setNovo({ sigla: "", descricao: "", peso: novo.peso + 5 }); }
          catch (e) { toast((e as Error).message, "erro"); }
        }}>Adicionar</Botao>
      </div>
    </Cartao>
  );
}

function Setores() {
  const { setores, efetivo, salvar, excluir, toast } = useApp();
  const [nome, setNome] = useState("");
  return (
    <Cartao titulo="Locais de trabalho / setores" sub="Pelotões, companhias destacadas, seções, guarnições/VTR…">
      <ul className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {setores.map((s) => {
          const qtd = efetivo.filter((p) => p.setor_id === s.id).length;
          return (
            <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-caqui-100 px-3 py-2 text-sm">
              <span className="font-medium text-storm-dark">{s.nome}</span>
              <span className="flex items-center gap-2"><Selo cor="bg-fundo text-storm ring-caqui-100">{qtd}</Selo>
                <button className="text-red-700 disabled:opacity-30" disabled={qtd > 0} title={qtd ? "Setor com efetivo" : "Excluir"} aria-label={`Excluir ${s.nome}`}
                  onClick={async () => { if (confirmar(`Excluir ${s.nome}?`)) await excluir("setores", s.id); }}><Trash2 className="size-4" /></button></span>
            </li>
          );
        })}
      </ul>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!nome.trim()) return; try { await salvar("setores", { nome: nome.trim(), ativo: true }); setNome(""); } catch (er) { toast((er as Error).message, "erro"); } }}>
        <Entrada placeholder="Novo setor (ex.: 3º Pelotão)" value={nome} onChange={(e) => setNome(e.target.value)} />
        <Botao type="submit" icone={<Plus className="size-4" />}>Adicionar</Botao>
      </form>
    </Cartao>
  );
}

function Cet() {
  const { opm, salvarOpm, efetivo } = useApp();
  const [v, setV] = useState("");
  const lista = [...(opm?.cet_percentuais ?? [])].sort((a, b) => a - b);
  return (
    <Cartao titulo="Percentuais de CET disponíveis" sub="Opções exibidas no cadastro do motorista • aceita valores acima de 100%">
      <div className="mb-4 flex flex-wrap gap-2">
        {lista.map((x) => {
          const uso = efetivo.filter((p) => p.recebe_cet && p.cet_percentual === x).length;
          return (
            <span key={x} className="flex items-center gap-2 rounded-full bg-storm-dark py-1 pl-3 pr-1 text-sm font-semibold text-white">
              <Medal className="size-3.5 text-caqui-200" />{x}% <span className="text-xs text-caqui-200">({uso})</span>
              <button className="rounded-full p-1 hover:bg-storm disabled:opacity-30" disabled={uso > 0} aria-label={`Remover ${x}%`}
                onClick={() => salvarOpm({ cet_percentuais: lista.filter((y) => y !== x) })}><Trash2 className="size-3.5" /></button>
            </span>
          );
        })}
      </div>
      <form className="flex max-w-xs gap-2" onSubmit={(e) => { e.preventDefault(); const n = Math.round(Number(v)); if (n > 0 && n <= 1000 && !lista.includes(n)) salvarOpm({ cet_percentuais: [...lista, n] }); setV(""); }}>
        <Entrada type="number" min={1} max={1000} placeholder="Ex.: 120" value={v} onChange={(e) => setV(e.target.value)} />
        <Botao type="submit" icone={<Plus className="size-4" />}>Adicionar</Botao>
      </form>
    </Cartao>
  );
}

function Portal() {
  const { opm, salvarOpm, toast } = useApp();
  if (!opm) return null;
  const link = urlPublica(`/portal/${opm.portal_token}`);
  const msg = `*${opm.sistema_sigla} — ${opm.sigla ?? opm.nome_oficial}*\n\nPrezado(a) policial, acesse o link abaixo para atualizar seu cadastro (Pecúlio), enviar sua foto 3x4, criar sua Assinatura Eletrônica (PIN) e indicar suas 3 opções de férias:\n\n${link}\n\nAcesso com Matrícula + CPF. Dúvidas: P1.`;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Cartao titulo="Link de preenchimento / atualização cadastral" sub="Envie no grupo de WhatsApp da unidade">
        <div className="flex gap-2">
          <Entrada readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link do portal" />
          <Botao variante="secundario" icone={<Copy className="size-4" />} onClick={async () => { await navigator.clipboard.writeText(link); toast("Link copiado."); }}>Copiar</Botao>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
            <Botao className="!bg-[#1f7a4d] hover:!bg-[#17603c]" icone={<MessageCircle className="size-4" />}>Enviar pelo WhatsApp</Botao>
          </a>
          <a href={link} target="_blank" rel="noreferrer"><Botao variante="secundario">Abrir portal</Botao></a>
        </div>
        <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-fundo p-3">
          <Chave rotulo={opm.portal_ativo ? "Portal ativo" : "Portal desativado"} marcado={opm.portal_ativo} onChange={(v) => salvarOpm({ portal_ativo: v })} />
          <Botao variante="perigo" className="!py-1.5" icone={<RefreshCw className="size-4" />} onClick={async () => {
            if (!confirmar("Gerar novo link? O link anterior deixará de funcionar imediatamente.")) return;
            const b = crypto.getRandomValues(new Uint8Array(12));
            await salvarOpm({ portal_token: [...b].map((x) => x.toString(16).padStart(2, "0")).join("") });
            toast("Novo link gerado.");
          }}>Gerar novo link</Botao>
        </div>
      </Cartao>
      <Cartao titulo="Mensagem sugerida">
        <pre className="whitespace-pre-wrap rounded-xl bg-[#e7f6ec] p-4 font-sans text-sm text-storm-dark">{msg}</pre>
        <p className="mt-3 text-xs text-caqui-claro">Os envios entram como “Aguardando Conferência RH” no Pecúlio, já posicionados na ordem hierárquica. O gestor aprova com 1 clique.</p>
      </Cartao>
    </div>
  );
}

const PAINEIS_TV = [
  { id: "painel", rotulo: "Painel da Seção (visão geral animada)" },
  { id: "efetivo", rotulo: "Efetivo hoje (prontos, férias, afastados, por posto)" },
  { id: "setores", rotulo: "Prontidão por setor" },
  { id: "aniversariantes", rotulo: "Aniversariantes do mês" },
  { id: "ferias", rotulo: "Férias e retornos" },
];

function ModoTv() {
  const { opm, salvarOpm, toast } = useApp();
  const [sel, setSel] = useState<string[]>(PAINEIS_TV.map((p) => p.id));
  const [tempo, setTempo] = useState(15);
  const [temaTv, setTemaTv] = useState<"escuro" | "claro">("escuro");
  if (!opm) return null;
  const params = new URLSearchParams();
  if (sel.length && sel.length < PAINEIS_TV.length) params.set("painel", sel.join(","));
  if (tempo !== 15) params.set("tempo", String(tempo));
  if (temaTv === "claro") params.set("tema", "claro");
  const link = urlPublica(`/tv/${opm.tv_token}${params.size ? `?${params}` : ""}`);
  const duracao = Math.max(30, (sel.length || PAINEIS_TV.length) * tempo);
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
      <Cartao titulo="Painel para a TV corporativa" sub="Página pública, somente leitura, em 16:9 e com rotação automática">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-fundo p-3">
          <Chave rotulo={opm.tv_ativo ? "Modo TV ativo" : "Modo TV desativado"} marcado={opm.tv_ativo} onChange={(v) => salvarOpm({ tv_ativo: v })} />
          <Botao variante="perigo" className="!py-1.5" icone={<RefreshCw className="size-4" />} onClick={async () => {
            if (!confirmar("Gerar novo link da TV? O link atual para de funcionar e precisará ser trocado no slide da TV.")) return;
            const b = crypto.getRandomValues(new Uint8Array(12));
            await salvarOpm({ tv_token: [...b].map((x) => x.toString(16).padStart(2, "0")).join("") });
            toast("Novo link da TV gerado.");
          }}>Gerar novo link</Botao>
        </div>
        <p className="rotulo">Painéis exibidos</p>
        <div className="mb-4 grid gap-2 sm:grid-cols-2">
          {PAINEIS_TV.map((p) => (
            <label key={p.id} className="flex items-center gap-2 rounded-lg border border-caqui-100 px-3 py-2 text-sm">
              <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} />
              {p.rotulo}
            </label>
          ))}
        </div>
        <div className="mb-4 grid max-w-lg gap-4 sm:grid-cols-2">
          <Campo rotulo="Tempo de cada painel (segundos)">
            <Entrada type="number" min={5} max={120} value={tempo} onChange={(e) => setTempo(Number(e.target.value) || 15)} />
          </Campo>
          <Campo rotulo="Tema da TV">
            <div className="flex gap-2">
              {(["escuro", "claro"] as const).map((t) => (
                <button key={t} type="button" onClick={() => setTemaTv(t)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold capitalize ${temaTv === t ? "border-caqui bg-caqui text-white" : "border-caqui-200 text-storm-dark"}`}>{t}</button>
              ))}
            </div>
          </Campo>
        </div>
        <p className="rotulo">Link para a TV</p>
        <div className="flex gap-2">
          <Entrada readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link do Modo TV" />
          <Botao variante="secundario" icone={<Copy className="size-4" />} onClick={async () => { await navigator.clipboard.writeText(link); toast("Link da TV copiado."); }}>Copiar</Botao>
          <a href={link} target="_blank" rel="noreferrer"><Botao variante="secundario" icone={<ExternalLink className="size-4" />}>Abrir</Botao></a>
        </div>
        {!opm.tv_ativo && <p className="mt-2 text-sm text-amber-800">Ative o Modo TV para o link funcionar.</p>}
        {opm.tv_ativo && (
          <div className="mt-5 overflow-hidden rounded-xl border border-caqui-200 bg-black" style={{ aspectRatio: "16 / 9" }}>
            <iframe title="Prévia do Modo TV" src={link} className="size-full" />
          </div>
        )}
      </Cartao>
      <div className="space-y-5">
        <Cartao titulo="Como exibir na TV corporativa">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-storm">
            <li>Copie o link ao lado.</li>
            <li>No <strong>Painel Digital (TV corporativa)</strong>, clique em <em>Entrar no painel</em> com o PIN da Administração.</li>
            <li>Adicione um slide do tipo <strong>“App / página web”</strong> e cole o link.</li>
            <li>Defina a duração do slide em <strong>{duracao} segundos</strong> ou mais, para passar por todos os painéis escolhidos.</li>
            <li>Salve. A TV passa a mostrar o efetivo do dia, atualizado sozinho a cada 5 minutos.</li>
          </ol>
          <p className="mt-3 text-xs text-caqui-claro">Prefere um painel por slide? Marque só um painel, copie o link e repita para os demais.</p>
        </Cartao>
        <Cartao titulo="O que a TV mostra (e o que não mostra)">
          <ul className="space-y-1.5 text-sm text-storm">
            <li>✔ Totais de prontos, férias e afastados; por posto e por setor.</li>
            <li>✔ Aniversariantes do mês (posto e nome de guerra).</li>
            <li>✔ Férias em gozo, próximas férias e retornos da semana.</li>
            <li>✘ Não mostra CPF, matrícula, telefone, endereço nem fotos.</li>
            <li>✘ Não mostra o <strong>motivo</strong> do afastamento de cada policial (só totais por tipo).</li>
          </ul>
          <p className="mt-3 text-xs text-caqui-claro">Qualquer pessoa com o link vê esse resumo. Se o link vazar, gere um novo.</p>
        </Cartao>
      </div>
    </div>
  );
}
