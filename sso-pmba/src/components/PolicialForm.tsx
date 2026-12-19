import { useMemo, useRef, useState } from "react";
import { Camera, CarFront, ClipboardList, IdCard, KeyRound, MapPin, Medal, Save, Trash2, UserRound } from "lucide-react";
import { useApp } from "@/context/AppData";
import { COMPORTAMENTOS, CONDICOES, ESCALAS, QUADROS, type CnhCategoria, type Policial } from "@/lib/types";
import { DocumentosPM } from "./DocumentosPM";
import { backend } from "@/lib/backend";
import { foto3x4 } from "@/lib/imagem";
import { cpfValido, diffDias, fmtCPF, fmtMatricula, hojeISO, mascaraCPF, mascaraMatricula, matriculaValida, mascaraTelefone, soDigitos, tempoServicoCurto } from "@/lib/format";
import { STATUS_MANUAIS, ehCivil, pendenciasCadastro } from "@/lib/status";
import { Abas, Botao, Campo, Chave, Entrada, Foto, Modal, Selecao, AreaTexto, Selo, confirmar } from "./ui";

export const CATEGORIAS_CNH: CnhCategoria[] = ["A", "B", "AB", "C", "D", "E", "AC", "AD", "AE"];
export const TIPOS_SANGUE = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export function novoPolicial(): Partial<Policial> {
  return {
    nome_completo: "", nome_guerra: "", matricula: "", cpf: "", status_funcional: "Ativo", uf: "BA",
    recebe_cet: false, recebe_substituicao: false, situacao_cadastro: "aprovado", origem: "rh",
  };
}

type Aba = "pessoal" | "contato" | "lotacao" | "situacao" | "gratificacoes" | "assinatura";

export function PolicialForm({ inicial, aoFechar }: { inicial: Partial<Policial> | null; aoFechar: () => void }) {
  const { postos_graduacoes, setores, opm, efetivo, mp, salvar, excluir, toast, fotoUrl, status, pode } = useApp();
  const [p, setP] = useState<Partial<Policial>>(() => inicial ?? novoPolicial());
  const [aba, setAba] = useState<Aba>("pessoal");
  const [salvando, setSalvando] = useState(false);
  const [fotoNova, setFotoNova] = useState<{ blob: Blob; url: string } | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [pin, setPin] = useState("");
  const arquivo = useRef<HTMLInputElement>(null);
  const editando = !!p.id;
  const set = <K extends keyof Policial>(k: K, v: Policial[K] | null) => setP((x) => ({ ...x, [k]: v }));
  const postosOrd = useMemo(() => [...postos_graduacoes].filter((x) => x.ativo).sort((a, b) => a.peso - b.peso), [postos_graduacoes]);
  const civil = ehCivil(p, mp);
  const pendencias = editando ? pendenciasCadastro({ ...(p as Policial), foto_url: fotoNova ? "nova" : p.foto_url ?? null }, mp) : [];

  const validar = () => {
    const e: Record<string, string> = {};
    if (!p.nome_completo?.trim()) e.nome_completo = "Informe o nome completo";
    if (!p.matricula?.trim()) e.matricula = "Informe a matrícula";
    else if (!matriculaValida(p.matricula, civil)) e.matricula = civil ? "Matrícula inválida" : "A matrícula tem 9 dígitos (ex.: 30.490.085-7)";
    if (!cpfValido(p.cpf ?? "")) e.cpf = "CPF inválido";
    if (!p.posto_id) e.posto_id = "Selecione o posto/graduação ou o vínculo civil";
    if (p.recebe_cet && !p.cet_percentual) e.cet_percentual = "Informe o percentual da CET";
    if (p.recebe_substituicao && !p.subst_cargo) e.subst_cargo = "Informe o cargo/função substituída";
    if (pin && pin.length < 4) e.pin = "PIN com no mínimo 4 dígitos";
    setErros(e);
    if (Object.keys(e).length) {
      const mapaAba: Record<string, Aba> = { cet_percentual: "gratificacoes", subst_cargo: "gratificacoes", pin: "assinatura" };
      setAba(mapaAba[Object.keys(e)[0]] ?? "pessoal");
    }
    return !Object.keys(e).length;
  };

  const gravar = async (aprovar = false) => {
    if (!validar()) return;
    setSalvando(true);
    try {
      const dados: Partial<Policial> = {
        ...p,
        nome_completo: p.nome_completo!.trim().toUpperCase(),
        nome_guerra: p.nome_guerra?.trim().toUpperCase() || null,
        cargo_funcao: p.cargo_funcao?.trim() || null,
        cpf: soDigitos(p.cpf),
        ...(aprovar ? { situacao_cadastro: "aprovado" as const } : {}),
      };
      if (civil) Object.assign(dados, { recebe_cet: false, recebe_substituicao: false });
      if (!dados.recebe_cet) Object.assign(dados, { cet_percentual: null, cet_portaria: null, cet_viatura: null });
      if (!dados.recebe_substituicao) Object.assign(dados, { subst_cargo: null, subst_posto_id: null, subst_titular_id: null, subst_titular_nome: null, subst_inicio: null, subst_fim: null, subst_portaria: null });
      let salvo = await salvar("policiais", dados);
      if (fotoNova) {
        const caminho = await backend.enviarFoto(fotoNova.blob, salvo.id);
        salvo = await salvar("policiais", { id: salvo.id, foto_url: caminho });
      }
      if (pin) await backend.redefinirPin(salvo.id, pin);
      toast(aprovar ? "Cadastro conferido e aprovado." : "Policial salvo. Posição hierárquica atualizada automaticamente.");
      aoFechar();
    } catch (e) {
      toast((e as Error).message, "erro");
    } finally {
      setSalvando(false);
    }
  };

  const remover = async () => {
    if (!p.id || !confirmar(`Excluir ${p.nome_completo} do Pecúlio? Férias, afastamentos e entregas dele também serão apagados.`)) return;
    await excluir("policiais", p.id);
    toast("Registro excluído.");
    aoFechar();
  };

  const cnhDias = p.cnh_validade ? diffDias(hojeISO(), p.cnh_validade) : null;
  const ordem = editando ? efetivo.findIndex((x) => x.id === p.id) + 1 : null;

  return (
    <Modal aberto aoFechar={aoFechar} largura="max-w-4xl"
      titulo={editando ? `${mp.get(p.posto_id ?? "")?.sigla ?? ""} ${p.nome_completo}` : "Novo cadastro (policial militar ou funcionário civil)"}
      rodape={<>
        {editando && pode("excluir") ? <Botao variante="perigo" icone={<Trash2 className="size-4" />} onClick={remover} className="mr-auto">Excluir</Botao> : <span className="mr-auto" />}
        <Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao>
        {p.situacao_cadastro === "aguardando_conferencia" && (
          <Botao variante="escuro" carregando={salvando} onClick={() => gravar(true)}>Conferir e aprovar</Botao>
        )}
        <Botao icone={<Save className="size-4" />} carregando={salvando} onClick={() => gravar()}>Salvar</Botao>
      </>}>
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl bg-fundo p-3">
        <button type="button" onClick={() => arquivo.current?.click()} className="group relative" title="Enviar foto 3x4">
          <Foto url={fotoNova?.url ?? fotoUrl(p as Policial)} nome={p.nome_completo} tamanho="size-20" />
          <span className="absolute inset-0 grid place-items-center rounded-md bg-storm-dark/0 text-white opacity-0 transition group-hover:bg-storm-dark/50 group-hover:opacity-100"><Camera /></span>
        </button>
        <input ref={arquivo} type="file" accept="image/*" capture="user" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const blob = await foto3x4(f);
          setFotoNova({ blob, url: URL.createObjectURL(blob) });
        }} />
        <div className="text-sm">
          <p className="font-semibold text-storm-dark">Foto 3x4</p>
          <p className="text-xs text-caqui-claro">Recorte 3x4 e compressão automáticos (450×600), no formato usado no pecúlio e no Painel TV.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ordem ? <Selo cor="bg-storm-dark text-white ring-storm-dark">Nº {ordem} na ordem hierárquica</Selo> : null}
            {p.data_admissao && <Selo cor="bg-caqui-100 text-storm-dark ring-caqui-200">Tempo de serviço: {tempoServicoCurto(p.data_admissao)}</Selo>}
            {editando && <Selo>{status(p as Policial)}</Selo>}
            {p.situacao_cadastro === "aguardando_conferencia" && <Selo>Aguardando Conferência RH</Selo>}
            {civil && <Selo cor="bg-sky-50 text-sky-800 ring-sky-200">Funcionário civil</Selo>}
            {pendencias.map((x) => <Selo key={x} cor="bg-amber-50 text-amber-800 ring-amber-200">Pendente: {x}</Selo>)}
          </div>
        </div>
      </div>

      <Abas<Aba> ativa={aba} onChange={setAba} abas={[
        { id: "pessoal", rotulo: "Dados pessoais e funcionais", icone: <UserRound className="size-4" /> },
        { id: "contato", rotulo: "Endereço e contato", icone: <MapPin className="size-4" /> },
        { id: "lotacao", rotulo: "Lotação e CNH", icone: <CarFront className="size-4" /> },
        { id: "situacao", rotulo: "Mapa de efetivo e documentos", icone: <ClipboardList className="size-4" /> },
        ...(civil ? [] : [{ id: "gratificacoes" as const, rotulo: "CET e Substituição", icone: <Medal className="size-4" /> }]),
        { id: "assinatura", rotulo: "Assinatura (PIN)", icone: <KeyRound className="size-4" /> },
      ]} />

      {aba === "pessoal" && (
        <div className="grid gap-4 sm:grid-cols-6">
          <Campo rotulo="Posto/Graduação ou vínculo *" erro={erros.posto_id} className="sm:col-span-2" dica={civil ? "Funcionário civil: nome de guerra, admissão, TAF e CET são dispensados" : undefined}>
            <Selecao value={p.posto_id ?? ""} onChange={(e) => set("posto_id", e.target.value || null)}>
              <option value="">Selecione…</option>
              {postosOrd.map((x) => <option key={x.id} value={x.id}>{x.sigla}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Nome completo *" erro={erros.nome_completo} className="sm:col-span-4">
            <Entrada value={p.nome_completo ?? ""} onChange={(e) => set("nome_completo", e.target.value)} className="uppercase" />
          </Campo>
          {civil ? (
            <Campo rotulo="Cargo / função" className="sm:col-span-2">
              <Entrada value={p.cargo_funcao ?? ""} placeholder="Ex.: Auxiliar administrativo" onChange={(e) => set("cargo_funcao", e.target.value)} />
            </Campo>
          ) : (
            <Campo rotulo="Nome de guerra" className="sm:col-span-2">
              <Entrada value={p.nome_guerra ?? ""} onChange={(e) => set("nome_guerra", e.target.value)} className="uppercase" />
            </Campo>
          )}
          <Campo rotulo="Matrícula *" erro={erros.matricula} className="sm:col-span-2">
            <Entrada value={civil ? soDigitos(p.matricula) : mascaraMatricula(p.matricula ?? "")} inputMode="numeric" placeholder={civil ? "" : "00.000.000-0"}
              onChange={(e) => set("matricula", soDigitos(e.target.value).slice(0, civil ? 15 : 9))} />
          </Campo>
          <Campo rotulo="CPF *" erro={erros.cpf} className="sm:col-span-2">
            <Entrada value={mascaraCPF(p.cpf ?? "")} inputMode="numeric" onChange={(e) => set("cpf", e.target.value)} />
          </Campo>
          <Campo rotulo="RG" className="sm:col-span-2"><Entrada value={p.rg ?? ""} onChange={(e) => set("rg", e.target.value)} /></Campo>
          <Campo rotulo="Data de nascimento" className="sm:col-span-2"><Entrada type="date" value={p.data_nascimento ?? ""} onChange={(e) => set("data_nascimento", e.target.value || null)} /></Campo>
          <Campo rotulo={civil ? "Data de admissão (opcional)" : "Data de admissão"} dica={civil ? undefined : "Define a antiguidade"} className="sm:col-span-2"><Entrada type="date" value={p.data_admissao ?? ""} onChange={(e) => set("data_admissao", e.target.value || null)} /></Campo>
          <Campo rotulo="Tipo sanguíneo / RH" className="sm:col-span-2">
            <Selecao value={p.tipo_sanguineo ?? ""} onChange={(e) => set("tipo_sanguineo", e.target.value || null)}>
              <option value="">—</option>{TIPOS_SANGUE.map((t) => <option key={t}>{t}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Status funcional (manual)" dica="Férias e afastamentos alteram o status automaticamente" className="sm:col-span-2">
            <Selecao value={p.status_funcional ?? "Ativo"} onChange={(e) => set("status_funcional", e.target.value)}>
              {STATUS_MANUAIS.map((s) => <option key={s}>{s}</option>)}
            </Selecao>
          </Campo>
          {!civil && <Campo rotulo="Validade do TAF" className="sm:col-span-2"><Entrada type="date" value={p.taf_validade ?? ""} onChange={(e) => set("taf_validade", e.target.value || null)} /></Campo>}
          <Campo rotulo="Observações" className="sm:col-span-6"><AreaTexto rows={2} value={p.observacoes ?? ""} onChange={(e) => set("observacoes", e.target.value)} /></Campo>
        </div>
      )}

      {aba === "contato" && (
        <div className="grid gap-4 sm:grid-cols-6">
          <Campo rotulo="Telefone / WhatsApp" className="sm:col-span-2"><Entrada value={mascaraTelefone(p.telefone ?? "")} inputMode="tel" onChange={(e) => set("telefone", e.target.value)} /></Campo>
          <Campo rotulo="E-mail" className="sm:col-span-4"><Entrada type="email" value={p.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Campo>
          <Campo rotulo="CEP" className="sm:col-span-2"><Entrada value={p.cep ?? ""} inputMode="numeric" onChange={(e) => set("cep", e.target.value)} /></Campo>
          <Campo rotulo="Logradouro" className="sm:col-span-3"><Entrada value={p.logradouro ?? ""} onChange={(e) => set("logradouro", e.target.value)} /></Campo>
          <Campo rotulo="Número" className="sm:col-span-1"><Entrada value={p.numero ?? ""} onChange={(e) => set("numero", e.target.value)} /></Campo>
          <Campo rotulo="Complemento" className="sm:col-span-2"><Entrada value={p.complemento ?? ""} onChange={(e) => set("complemento", e.target.value)} /></Campo>
          <Campo rotulo="Bairro" className="sm:col-span-2"><Entrada value={p.bairro ?? ""} onChange={(e) => set("bairro", e.target.value)} /></Campo>
          <Campo rotulo="Cidade" className="sm:col-span-1"><Entrada value={p.cidade ?? ""} onChange={(e) => set("cidade", e.target.value)} /></Campo>
          <Campo rotulo="UF" className="sm:col-span-1"><Entrada value={p.uf ?? ""} maxLength={2} onChange={(e) => set("uf", e.target.value.toUpperCase())} /></Campo>
        </div>
      )}

      {aba === "lotacao" && (
        <div className="grid gap-4 sm:grid-cols-6">
          <Campo rotulo="Local de trabalho / Setor" className="sm:col-span-3">
            <Selecao value={p.setor_id ?? ""} onChange={(e) => set("setor_id", e.target.value || null)}>
              <option value="">—</option>
              {setores.filter((s) => s.ativo).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Selecao>
          </Campo>
          <div className="sm:col-span-3" />
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-storm-dark sm:col-span-6"><IdCard className="size-4" /> Carteira Nacional de Habilitação</p>
          <Campo rotulo="Nº de registro da CNH" className="sm:col-span-2"><Entrada value={p.cnh_numero ?? ""} inputMode="numeric" onChange={(e) => set("cnh_numero", e.target.value)} /></Campo>
          <Campo rotulo="Categoria" className="sm:col-span-2">
            <Selecao value={p.cnh_categoria ?? ""} onChange={(e) => set("cnh_categoria", (e.target.value || null) as CnhCategoria | null)}>
              <option value="">—</option>{CATEGORIAS_CNH.map((c) => <option key={c}>{c}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Validade" className="sm:col-span-2"
            erro={cnhDias !== null && cnhDias < 0 ? `CNH VENCIDA há ${-cnhDias} dia(s)` : undefined}
            dica={cnhDias !== null && cnhDias >= 0 && cnhDias <= 60 ? `Atenção: vence em ${cnhDias} dia(s)` : undefined}>
            <Entrada type="date" value={p.cnh_validade ?? ""} onChange={(e) => set("cnh_validade", e.target.value || null)} />
          </Campo>
        </div>
      )}

      {aba === "situacao" && (
        <div className="grid gap-4 sm:grid-cols-6">
          <p className="text-xs text-caqui-claro sm:col-span-6">Usados no <strong>Mapa de Efetivo mensal</strong> e na <strong>ficha de inscrição em cursos</strong>.</p>
          <Campo rotulo="Sexo" className="sm:col-span-2">
            <Selecao value={p.sexo ?? ""} onChange={(e) => set("sexo", (e.target.value || null) as Policial["sexo"])}>
              <option value="">—</option><option value="M">Masculino (M)</option><option value="F">Feminino (F)</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Quadro" className="sm:col-span-2" dica="Em branco: QOPM (oficial) ou QPPM (praça)">
            <Entrada list="lista-quadros" value={p.quadro ?? ""} onChange={(e) => set("quadro", e.target.value.toUpperCase() || null)} />
            <datalist id="lista-quadros">{QUADROS.map((q) => <option key={q} value={q} />)}</datalist>
          </Campo>
          <Campo rotulo="Comportamento" className="sm:col-span-2">
            <Selecao value={p.comportamento ?? ""} onChange={(e) => set("comportamento", (e.target.value || null) as Policial["comportamento"])}>
              <option value="">—</option>{COMPORTAMENTOS.map((c) => <option key={c}>{c}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Condição de saúde" className="sm:col-span-2">
            <Selecao value={p.condicao_saude ?? ""} onChange={(e) => set("condicao_saude", (e.target.value || null) as Policial["condicao_saude"])}>
              <option value="">Apto (padrão)</option>{CONDICOES.map((c) => <option key={c}>{c}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Escala" className="sm:col-span-2">
            <Selecao value={p.escala ?? ""} onChange={(e) => set("escala", (e.target.value || null) as Policial["escala"])}>
              <option value="">—</option>{ESCALAS.map((c) => <option key={c}>{c}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Transferência" className="sm:col-span-2">
            <Selecao value={p.transferencia ?? ""} onChange={(e) => set("transferencia", (e.target.value || null) as Policial["transferencia"])}>
              <option value="">Regularizada (padrão)</option><option>Regularizada</option><option>Pendente</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Plano de saúde" className="sm:col-span-3"><Entrada value={p.plano_saude ?? ""} placeholder="Ex.: PLANSERV" onChange={(e) => set("plano_saude", e.target.value || null)} /></Campo>
          <Campo rotulo="Nº do plano de saúde" className="sm:col-span-3"><Entrada value={p.plano_saude_numero ?? ""} onChange={(e) => set("plano_saude_numero", e.target.value || null)} /></Campo>
          <div className="sm:col-span-6">
            {editando ? <DocumentosPM policial={p as Policial} aoAlterar={(patch) => setP((x) => ({ ...x, ...patch }))} />
              : <p className="text-xs text-caqui-claro">Salve o cadastro para anexar a Identidade Funcional e a CNH.</p>}
          </div>
        </div>
      )}

      {aba === "gratificacoes" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-caqui-100 p-4">
            <Chave rotulo="Recebe CET Motorista?" marcado={!!p.recebe_cet} onChange={(v) => set("recebe_cet", v)} />
            {p.recebe_cet && (
              <div className="mt-4 grid gap-4 sm:grid-cols-6">
                <Campo rotulo="Percentual da CET *" erro={erros.cet_percentual} className="sm:col-span-2">
                  <Selecao value={p.cet_percentual ?? ""} onChange={(e) => set("cet_percentual", e.target.value ? Number(e.target.value) : null)}>
                    <option value="">Selecione…</option>
                    {(opm?.cet_percentuais ?? []).map((v) => <option key={v} value={v}>{v}%</option>)}
                  </Selecao>
                </Campo>
                <Campo rotulo="Viatura / Prefixo" className="sm:col-span-2"><Entrada value={p.cet_viatura ?? ""} onChange={(e) => set("cet_viatura", e.target.value)} /></Campo>
                <Campo rotulo="Portaria / BIO de concessão" className="sm:col-span-2"><Entrada value={p.cet_portaria ?? ""} onChange={(e) => set("cet_portaria", e.target.value)} /></Campo>
                {!p.cnh_numero && <p className="text-xs font-medium text-amber-700 sm:col-span-6">Atenção: motorista sem CNH cadastrada (aba “Lotação e CNH”).</p>}
              </div>
            )}
          </div>
          <div className="rounded-xl border border-caqui-100 p-4">
            <Chave rotulo="Recebe Substituição?" marcado={!!p.recebe_substituicao} onChange={(v) => set("recebe_substituicao", v)} />
            {p.recebe_substituicao && (
              <div className="mt-4 grid gap-4 sm:grid-cols-6">
                <Campo rotulo="Cargo / função substituída *" erro={erros.subst_cargo} className="sm:col-span-3"><Entrada value={p.subst_cargo ?? ""} onChange={(e) => set("subst_cargo", e.target.value)} /></Campo>
                <Campo rotulo="Posto/Grad. equivalente" className="sm:col-span-3">
                  <Selecao value={p.subst_posto_id ?? ""} onChange={(e) => set("subst_posto_id", e.target.value || null)}>
                    <option value="">—</option>{postosOrd.map((x) => <option key={x.id} value={x.id}>{x.sigla}</option>)}
                  </Selecao>
                </Campo>
                <Campo rotulo="Titular substituído (do efetivo)" className="sm:col-span-3">
                  <Selecao value={p.subst_titular_id ?? ""} onChange={(e) => set("subst_titular_id", e.target.value || null)}>
                    <option value="">— Externo / não listado —</option>
                    {efetivo.filter((x) => x.id !== p.id).map((x) => <option key={x.id} value={x.id}>{mp.get(x.posto_id ?? "")?.sigla} {x.nome_completo}</option>)}
                  </Selecao>
                </Campo>
                <Campo rotulo="Titular (se externo)" className="sm:col-span-3"><Entrada value={p.subst_titular_nome ?? ""} disabled={!!p.subst_titular_id} onChange={(e) => set("subst_titular_nome", e.target.value)} /></Campo>
                <Campo rotulo="Início" className="sm:col-span-2"><Entrada type="date" value={p.subst_inicio ?? ""} onChange={(e) => set("subst_inicio", e.target.value || null)} /></Campo>
                <Campo rotulo="Término" className="sm:col-span-2"><Entrada type="date" value={p.subst_fim ?? ""} onChange={(e) => set("subst_fim", e.target.value || null)} /></Campo>
                <Campo rotulo="Portaria / Fundamentação" className="sm:col-span-2"><Entrada value={p.subst_portaria ?? ""} onChange={(e) => set("subst_portaria", e.target.value)} /></Campo>
              </div>
            )}
          </div>
        </div>
      )}

      {aba === "assinatura" && (
        <div className="max-w-lg space-y-3 text-sm">
          <p className="text-storm">A <strong>Assinatura Eletrônica (PIN)</strong> é criada pelo próprio policial no Portal de Autoatendimento.
            O RH pode definir um <strong>PIN temporário</strong> (ex.: esquecimento), que o policial deve trocar no portal.</p>
          <p className="rounded-lg bg-fundo p-3 text-xs text-storm">O PIN é guardado apenas como hash (bcrypt) em tabela inacessível ao navegador.
            5 tentativas erradas bloqueiam a assinatura por 15 minutos.</p>
          <Campo rotulo="Novo PIN temporário (4 a 6 dígitos)">
            <Entrada type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin} onChange={(e) => setPin(soDigitos(e.target.value))} />
          </Campo>
          {pin && pin.length < 4 && <p className="text-xs text-red-700">Mínimo de 4 dígitos.</p>}
          {editando && <p className="text-xs text-caqui-claro">CPF {fmtCPF(p.cpf)} • Matrícula {fmtMatricula(p.matricula)}</p>}
        </div>
      )}
    </Modal>
  );
}
