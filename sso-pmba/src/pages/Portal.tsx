import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useIconeSistema } from "@/lib/iconeSistema";
import { InstalarApp, ehIOS } from "@/components/InstalarApp";
import { useParams } from "react-router-dom";
import { BadgeCheck, Camera, CalendarDays, CarFront, CheckCircle2, ClipboardCheck, FileUp, IdCard, KeyRound, Loader2, LogOut, MapPin, PackageCheck, ShieldAlert, UserRound } from "lucide-react";
import { backend } from "@/lib/backend";
import { QUADROS, type Carimbo, type PortalAcesso, type PortalEntrega, type PortalInfo, type Parcelamento } from "@/lib/types";
import { Botao, Campo, Entrada, Selecao, Foto, Modal, cx } from "@/components/ui";
import { PinPad } from "@/components/PinPad";
import { CATEGORIAS_CNH, TIPOS_SANGUE } from "@/components/PolicialForm";
import { PARCELAMENTOS } from "./Ferias";
import { foto3x4, lerArquivo, reduzirDocumento } from "@/lib/imagem";
import { cpfValido, fmtDataHora, MESES, mascaraCPF, mascaraMatricula, matriculaValida, mascaraTelefone, soDigitos, fmtMatricula } from "@/lib/format";

type Dados = Record<string, string>;

export default function Portal() {
  const iconeSis = useIconeSistema();
  const { token = "" } = useParams();
  const [info, setInfo] = useState<PortalInfo | null | undefined>(undefined);
  const [cred, setCred] = useState<{ matricula: string; cpf: string } | null>(null);
  const [acesso, setAcesso] = useState<PortalAcesso | null>(null);
  const [enviado, setEnviado] = useState(false);

  useEffect(() => { backend.portalInfo(token).then(setInfo).catch(() => setInfo(null)); }, [token]);
  useEffect(() => { if (info) document.title = `${info.opm.sistema_sigla} — Portal do PM`; }, [info]);
  // aplicativo instalado a partir do Portal abre direto no Portal desta unidade
  useEffect(() => {
    if (!info) return;
    try { localStorage.setItem("gpe-portal", `/portal/${token}`); } catch { /* armazenamento indisponível */ }
    // iPhone/iPad: sem manifesto, "Adicionar à Tela de Início" usa este endereço como início do app
    if (ehIOS()) document.querySelector('link[rel="manifest"]')?.remove();
  }, [info, token]);

  if (info === undefined) return <div className="grid min-h-dvh place-items-center bg-fundo"><Loader2 className="size-8 animate-spin text-caqui" /></div>;
  if (info === null) return (
    <div className="grid min-h-dvh place-items-center bg-fundo p-6 text-center">
      <div><ShieldAlert className="mx-auto size-12 text-caqui" /><p className="mt-3 text-lg font-bold text-storm-dark">Link inválido ou desativado</p><p className="text-sm text-storm">Solicite um novo link à P1 da sua unidade.</p></div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-fundo pb-10">
      <header className="bg-storm-dark px-4 pb-14 pt-5 text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {info.opm.logo_url ? <img src={info.opm.logo_url} alt="" className="size-12 rounded-lg bg-white/10 object-contain p-0.5" /> : <img src={iconeSis} alt="" className="size-12" />}
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold leading-tight">{info.opm.sistema_sigla} • Portal do PM</p>
            <p className="truncate text-xs text-caqui-200">{info.opm.sigla ?? info.opm.nome_oficial}{info.opm.cpr ? ` • ${info.opm.cpr}` : ""}</p>
          </div>
          {!cred && <InstalarApp variante="escuro" rotulo="Instalar" />}
          {cred && <button onClick={() => { setCred(null); setAcesso(null); setEnviado(false); }} className="rounded-lg p-2 hover:bg-storm" aria-label="Sair"><LogOut className="size-5" /></button>}
        </div>
      </header>
      <main className="mx-auto -mt-10 max-w-xl px-4">
        {enviado ? (
          <div className="rounded-2xl bg-white p-6 text-center shadow-lg">
            <BadgeCheck className="mx-auto size-16 text-emerald-600" />
            <p className="mt-3 text-xl font-bold text-storm-dark">Dados enviados com sucesso!</p>
            <p className="mt-2 text-sm text-storm">Seu cadastro foi registrado e está <strong>aguardando conferência da P1/RH</strong>. Suas opções de férias serão analisadas pelo gestor.</p>
            <Botao variante="secundario" className="mt-5" onClick={() => setEnviado(false)}>Revisar meus dados</Botao>
          </div>
        ) : !cred ? (
          <Acesso token={token} onEntrar={(c, a) => { setCred(c); setAcesso(a); }} />
        ) : (
          <Formulario token={token} info={info} cred={cred} acesso={acesso} onEnviado={async () => {
            setAcesso(await backend.portalAcessar(token, cred.matricula, cred.cpf)); setEnviado(true); window.scrollTo(0, 0);
          }} />
        )}
        <p className="mt-6 text-center text-[11px] text-caqui-claro"><a href="/" className="underline">Acesso da Seção de Pessoal</a></p>
        <p className="mt-2 text-center text-[11px] text-caqui-claro">Seus dados são tratados pela Seção de Pessoal da unidade, conforme a LGPD, exclusivamente para fins funcionais.</p>
      </main>
    </div>
  );
}

function Acesso({ token, onEntrar }: { token: string; onEntrar: (c: { matricula: string; cpf: string }, a: PortalAcesso | null) => void }) {
  const [matricula, setMatricula] = useState("");
  const [cpf, setCpf] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpfValido(cpf)) return setErro("CPF inválido.");
    setCarregando(true); setErro("");
    try {
      const a = await backend.portalAcessar(token, matricula.trim(), soDigitos(cpf));
      onEntrar({ matricula: matricula.trim(), cpf: soDigitos(cpf) }, a);
    } catch (er) { setErro((er as Error).message); } finally { setCarregando(false); }
  };
  return (
    <form onSubmit={entrar} className="space-y-4 rounded-2xl bg-white p-5 shadow-lg">
      <div><p className="text-lg font-bold text-storm-dark">Acesso do policial</p>
        <p className="text-sm text-storm">Informe sua matrícula e CPF. Se for seu primeiro acesso, você fará o cadastro completo.</p></div>
      <Campo rotulo="Matrícula"><Entrada required inputMode="numeric" autoComplete="username" value={mascaraMatricula(matricula)} placeholder="00.000.000-0" onChange={(e) => setMatricula(soDigitos(e.target.value).slice(0, 15))} /></Campo>
      <Campo rotulo="CPF"><Entrada required inputMode="numeric" value={mascaraCPF(cpf)} onChange={(e) => setCpf(e.target.value)} /></Campo>
      {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      <Botao type="submit" className="w-full py-3" carregando={carregando}>Continuar</Botao>
    </form>
  );
}

function Secao({ titulo, icone, children, sub }: { titulo: string; icone: ReactNode; children: ReactNode; sub?: string }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-caqui-100">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-lg bg-storm-dark text-caqui-100">{icone}</span>
        <div><h2 className="font-bold text-storm-dark">{titulo}</h2>{sub && <p className="text-xs text-caqui-claro">{sub}</p>}</div>
      </div>
      <div className="grid gap-3">{children}</div>
    </section>
  );
}

function Formulario({ token, info, cred, acesso, onEnviado }: { token: string; info: PortalInfo; cred: { matricula: string; cpf: string }; acesso: PortalAcesso | null; onEnviado: () => void }) {
  const p = acesso?.policial;
  const anoFerias = new Date().getFullYear() + 1;
  const ferAtual = acesso?.ferias.find((f) => f.exercicio === anoFerias);
  const [d, setD] = useState<Dados>(() => ({
    posto_id: p?.posto_id ?? "", nome_completo: p?.nome_completo ?? "", nome_guerra: p?.nome_guerra ?? "", cargo_funcao: p?.cargo_funcao ?? "", rg: p?.rg ?? "",
    data_nascimento: p?.data_nascimento ?? "", data_admissao: p?.data_admissao ?? "", tipo_sanguineo: p?.tipo_sanguineo ?? "",
    telefone: p?.telefone ?? "", email: p?.email ?? "", cep: p?.cep ?? "", logradouro: p?.logradouro ?? "", numero: p?.numero ?? "",
    complemento: p?.complemento ?? "", bairro: p?.bairro ?? "", cidade: p?.cidade ?? "", uf: p?.uf ?? "BA", setor_id: p?.setor_id ?? "",
    cnh_numero: p?.cnh_numero ?? "", cnh_categoria: p?.cnh_categoria ?? "", cnh_validade: p?.cnh_validade ?? "",
    sexo: p?.sexo ?? "", quadro: p?.quadro ?? "", plano_saude: p?.plano_saude ?? "", plano_saude_numero: p?.plano_saude_numero ?? "",
  }));
  const [docs, setDocs] = useState<{ identidade?: File; cnh?: File }>({});
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [pin, setPin] = useState({ atual: "", novo: "", conf: "" });
  const podeEditarFerias = !ferAtual || ferAtual.status === "Aguardando Análise";
  const [ferias, setFerias] = useState({ parcelamento: (ferAtual?.parcelamento ?? "30") as Parcelamento,
    opcoes: ferAtual?.opcoes.length ? ferAtual.opcoes.map((o) => ({ mes: o.mes, inicio: o.inicio ?? "" })) : [{ mes: 1, inicio: "" }, { mes: 2, inicio: "" }, { mes: 3, inicio: "" }] });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [assinar, setAssinar] = useState<PortalEntrega | null>(null);
  const [entregas, setEntregas] = useState(acesso?.entregas ?? []);
  const arq = useRef<HTMLInputElement>(null);
  const set = (k: string, v: string) => { setD((x) => ({ ...x, [k]: v })); setErro(""); };

  const civil = !!info.postos.find((x) => x.id === d.posto_id)?.civil;
  const enviar = async () => {
    setErro("");
    if (!d.nome_completo.trim() || !d.posto_id || !d.data_nascimento) return setErro("Preencha posto/graduação (ou vínculo civil), nome completo e nascimento.");
    if (!civil && !d.data_admissao) return setErro("Informe a data de admissão.");
    if (!d.sexo) return setErro("Informe o sexo (usado no Mapa de Efetivo).");
    if (!matriculaValida(cred.matricula, civil)) return setErro("A matrícula do policial tem 9 dígitos (ex.: 30.490.085-7). Saia e entre de novo com a matrícula correta.");
    if (d.cnh_numero && (!d.cnh_categoria || !d.cnh_validade)) return setErro("Informe a categoria e a validade da CNH.");
    if (!acesso?.tem_pin && !pin.novo) return setErro("Crie sua Assinatura Eletrônica (PIN).");
    if (pin.novo && !/^\d{4,6}$/.test(pin.novo)) return setErro("O PIN deve ter de 4 a 6 números.");
    if (pin.novo && pin.novo !== pin.conf) return setErro("A confirmação do PIN não confere.");
    if (pin.novo && /^(\d)\1+$|^(0123|1234|2345|3456|4567|5678|6789)/.test(pin.novo) && !confirm("PIN muito simples (sequência ou repetido). Usar mesmo assim?")) return;
    const meses = ferias.opcoes.map((o) => o.mes);
    if (podeEditarFerias && new Set(meses).size < 3) return setErro("Escolha 3 meses diferentes para as opções de férias.");
    const faltaDoc = [
      !docs.identidade && !p?.doc_identidade_path && "Identidade Funcional",
      d.cnh_numero && !docs.cnh && !p?.doc_cnh_path && "CNH",
    ].filter(Boolean);
    if (faltaDoc.length && !confirm(`Falta anexar: ${faltaDoc.join(" e ")}.\n\nO cadastro será aceito, mas ficará PENDENTE DE DOCUMENTO na P1. Enviar mesmo assim?`)) return;
    if (!foto && !p?.foto_url && !confirm("Você não enviou a foto 3x4.\n\nO cadastro será aceito e ficará PENDENTE DE FOTO na P1. Enviar mesmo assim?")) return;
    setEnviando(true);
    try {
      // a falha no envio da foto não impede o cadastro: ele segue e fica pendente de foto para a P1
      const foto_url = foto ? await backend.portalEnviarFoto(info.opm.id, foto.blob).catch(() => "") : "";
      const doc_identidade_path = docs.identidade ? await backend.portalEnviarDocumento(info.opm.id, docs.identidade) : "";
      const doc_cnh_path = docs.cnh ? await backend.portalEnviarDocumento(info.opm.id, docs.cnh) : "";
      await backend.portalEnviar(token, {
        ...d, ...cred, foto_url, doc_identidade_path, doc_cnh_path, telefone: d.telefone, pin: pin.novo, pin_atual: pin.atual,
        ...(podeEditarFerias ? { ferias: { exercicio: anoFerias, parcelamento: ferias.parcelamento, opcoes: ferias.opcoes.map((o) => ({ mes: o.mes, inicio: o.inicio || null })) } } : {}),
      });
      onEnviado();
    } catch (e) { setErro((e as Error).message); } finally { setEnviando(false); }
  };

  const assinarEntrega = useCallback(async (pinDigitado: string): Promise<string | null> => {
    if (!assinar) return null;
    const r = await backend.portalAssinar(token, cred.matricula, cred.cpf, assinar.id, pinDigitado);
    if ("erro" in r) return r.erro;
    setEntregas((l) => l.map((x) => (x.id === assinar.id ? { ...x, assinado_em: (r as Carimbo).data_hora, hash: (r as Carimbo).hash } : x)));
    return null;
  }, [assinar, token, cred]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white p-4 shadow-lg">
        <p className="text-sm text-storm">{p ? "Bem-vindo(a) de volta," : "Primeiro cadastro"}</p>
        <p className="text-lg font-bold text-storm-dark">{p ? `${info.postos.find((x) => x.id === p.posto_id)?.sigla ?? ""} ${p.nome_guerra ?? p.nome_completo}` : `Matrícula ${fmtMatricula(cred.matricula)}`}</p>
        {p?.situacao_cadastro === "aguardando_conferencia" && <p className="mt-1 text-xs font-semibold text-amber-700">Seu último envio está aguardando conferência da P1.</p>}
      </div>

      {entregas.some((e) => !e.assinado_em) && (
        <Secao titulo="Entregas para assinar" icone={<PackageCheck className="size-5" />} sub="Confirme o recebimento com seu PIN">
          {entregas.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 rounded-xl border border-caqui-100 p-3">
              <div className="min-w-0 text-sm"><p className="font-semibold text-storm-dark">{e.titulo}</p><p className="text-xs text-storm">{e.item_descricao} • qtd. {e.quantidade}</p>
                {e.assinado_em && <p className="text-xs font-semibold text-emerald-700">Assinado em {fmtDataHora(e.assinado_em)}</p>}</div>
              {e.assinado_em ? <CheckCircle2 className="size-6 shrink-0 text-emerald-600" /> : <Botao className="!px-3 !py-1.5" onClick={() => setAssinar(e)}>Assinar</Botao>}
            </div>
          ))}
        </Secao>
      )}

      <Secao titulo="Foto 3x4" icone={<Camera className="size-5" />} sub="Fundo claro, rosto centralizado, farda ou traje adequado • se não puder agora, envie depois: o cadastro fica pendente de foto">
        <div className="flex items-center gap-4">
          <Foto url={foto?.url ?? null} tamanho="size-20" />
          <div className="space-y-2">
            <Botao variante="secundario" icone={<Camera className="size-4" />} onClick={() => arq.current?.click()}>{foto ? "Trocar foto" : p?.foto_url ? "Enviar nova foto" : "Tirar / enviar foto"}</Botao>
            <p className="text-xs text-caqui-claro">Recorte 3x4 automático.</p>
          </div>
          <input ref={arq} type="file" accept="image/*" capture="user" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return; const b = await foto3x4(f); setFoto({ blob: b, url: await lerArquivo(b) });
          }} />
        </div>
      </Secao>

      <Secao titulo="Dados funcionais" icone={<UserRound className="size-5" />}>
        <Campo rotulo="Posto/Graduação ou vínculo *"><Selecao value={d.posto_id} onChange={(e) => set("posto_id", e.target.value)}>
          <option value="">Selecione…</option>{info.postos.map((x) => <option key={x.id} value={x.id}>{x.sigla}</option>)}</Selecao></Campo>
        <Campo rotulo="Nome completo *"><Entrada className="uppercase" value={d.nome_completo} onChange={(e) => set("nome_completo", e.target.value)} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          {civil
            ? <Campo rotulo="Cargo / função"><Entrada value={d.cargo_funcao} onChange={(e) => set("cargo_funcao", e.target.value)} /></Campo>
            : <Campo rotulo="Nome de guerra"><Entrada className="uppercase" value={d.nome_guerra} onChange={(e) => set("nome_guerra", e.target.value)} /></Campo>}
          <Campo rotulo="RG"><Entrada value={d.rg} onChange={(e) => set("rg", e.target.value)} /></Campo>
          <Campo rotulo="Nascimento *"><Entrada type="date" value={d.data_nascimento} onChange={(e) => set("data_nascimento", e.target.value)} /></Campo>
          <Campo rotulo={civil ? "Admissão" : "Admissão *"}><Entrada type="date" value={d.data_admissao} onChange={(e) => set("data_admissao", e.target.value)} /></Campo>
          <Campo rotulo="Tipo sanguíneo"><Selecao value={d.tipo_sanguineo} onChange={(e) => set("tipo_sanguineo", e.target.value)}><option value="">—</option>{TIPOS_SANGUE.map((t) => <option key={t}>{t}</option>)}</Selecao></Campo>
          <Campo rotulo="Sexo *"><Selecao value={d.sexo} onChange={(e) => set("sexo", e.target.value)}><option value="">—</option><option value="M">Masculino</option><option value="F">Feminino</option></Selecao></Campo>
          {!civil && <Campo rotulo="Quadro"><Selecao value={d.quadro} onChange={(e) => set("quadro", e.target.value)}><option value="">—</option>{QUADROS.map((q) => <option key={q}>{q}</option>)}</Selecao></Campo>}
          <Campo rotulo="Plano de saúde"><Entrada placeholder="Ex.: PLANSERV" value={d.plano_saude} onChange={(e) => set("plano_saude", e.target.value)} /></Campo>
          <Campo rotulo="Nº da carteira do plano"><Entrada value={d.plano_saude_numero} onChange={(e) => set("plano_saude_numero", e.target.value)} /></Campo>
          <Campo rotulo="Setor"><Selecao value={d.setor_id} onChange={(e) => set("setor_id", e.target.value)}><option value="">—</option>{info.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Selecao></Campo>
        </div>
      </Secao>

      <Secao titulo="Contato e endereço" icone={<MapPin className="size-5" />}>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="WhatsApp"><Entrada inputMode="tel" value={mascaraTelefone(d.telefone)} onChange={(e) => set("telefone", e.target.value)} /></Campo>
          <Campo rotulo="CEP"><Entrada inputMode="numeric" value={d.cep} onChange={(e) => set("cep", e.target.value)} /></Campo>
        </div>
        <Campo rotulo="E-mail"><Entrada type="email" value={d.email} onChange={(e) => set("email", e.target.value)} /></Campo>
        <div className="grid grid-cols-[1fr_90px] gap-3">
          <Campo rotulo="Logradouro"><Entrada value={d.logradouro} onChange={(e) => set("logradouro", e.target.value)} /></Campo>
          <Campo rotulo="Número"><Entrada value={d.numero} onChange={(e) => set("numero", e.target.value)} /></Campo>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Complemento"><Entrada value={d.complemento} onChange={(e) => set("complemento", e.target.value)} /></Campo>
          <Campo rotulo="Bairro"><Entrada value={d.bairro} onChange={(e) => set("bairro", e.target.value)} /></Campo>
        </div>
        <div className="grid grid-cols-[1fr_70px] gap-3">
          <Campo rotulo="Cidade"><Entrada value={d.cidade} onChange={(e) => set("cidade", e.target.value)} /></Campo>
          <Campo rotulo="UF"><Entrada maxLength={2} value={d.uf} onChange={(e) => set("uf", e.target.value.toUpperCase())} /></Campo>
        </div>
      </Secao>

      <Secao titulo="Habilitação (CNH)" icone={<CarFront className="size-5" />}>
        <Campo rotulo="Nº de registro"><Entrada inputMode="numeric" value={d.cnh_numero} onChange={(e) => set("cnh_numero", e.target.value)} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Categoria"><Selecao value={d.cnh_categoria} onChange={(e) => set("cnh_categoria", e.target.value)}><option value="">—</option>{CATEGORIAS_CNH.map((c) => <option key={c}>{c}</option>)}</Selecao></Campo>
          <Campo rotulo="Validade"><Entrada type="date" value={d.cnh_validade} onChange={(e) => set("cnh_validade", e.target.value)} /></Campo>
        </div>
      </Secao>

      <Secao titulo="Documentos anexos" icone={<IdCard className="size-5" />} sub="Juntados automaticamente às fichas de inscrição em cursos • PDF ou foto legível (frente e verso)">
        <AnexoDoc rotulo="Identidade Funcional *" enviado={!!p?.doc_identidade_path} arquivo={docs.identidade} onEscolher={(f) => setDocs((x) => ({ ...x, identidade: f }))} />
        <AnexoDoc rotulo={d.cnh_numero ? "CNH *" : "CNH (se for habilitado)"} enviado={!!p?.doc_cnh_path} arquivo={docs.cnh} onEscolher={(f) => setDocs((x) => ({ ...x, cnh: f }))} />
        <p className="text-xs text-caqui-claro">Antecedentes e comprovante de residência não são pedidos aqui.</p>
      </Secao>

      <Checklist itens={[
        ["Foto 3x4", !!(foto || p?.foto_url)], ["Sexo", !!d.sexo], ["Nascimento", !!d.data_nascimento],
        ...(civil ? [] : [["Admissão (data de praça)", !!d.data_admissao] as [string, boolean]]),
        ["RG", !!d.rg.trim()], ["WhatsApp", soDigitos(d.telefone).length >= 10], ["Endereço completo", !!(d.logradouro && d.bairro && d.cidade && d.cep)],
        ["Identidade Funcional anexada", !!(docs.identidade || p?.doc_identidade_path)],
        ...(d.cnh_numero ? [["CNH (categoria, validade e anexo)", !!(d.cnh_categoria && d.cnh_validade && (docs.cnh || p?.doc_cnh_path))] as [string, boolean]] : []),
      ]} />

      <Secao titulo="Assinatura Eletrônica (PIN)" icone={<KeyRound className="size-5" />} sub={acesso?.tem_pin ? "Você já possui PIN. Preencha apenas para trocar." : "Obrigatória: usada para assinar recebimentos"}>
        {acesso?.tem_pin && <Campo rotulo="PIN atual"><Entrada type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} value={pin.atual} onChange={(e) => setPin({ ...pin, atual: soDigitos(e.target.value) })} /></Campo>}
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo={acesso?.tem_pin ? "Novo PIN" : "Criar PIN (4 a 6 números)"}><Entrada type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin.novo} onChange={(e) => setPin({ ...pin, novo: soDigitos(e.target.value) })} /></Campo>
          <Campo rotulo="Confirmar PIN"><Entrada type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={pin.conf} onChange={(e) => setPin({ ...pin, conf: soDigitos(e.target.value) })} /></Campo>
        </div>
        <p className="text-xs text-caqui-claro">Pessoal e intransferível. Nunca compartilhe seu PIN. Ele fica guardado de forma criptografada.</p>
      </Secao>

      <Secao titulo={`Férias — exercício ${anoFerias}`} icone={<CalendarDays className="size-5" />} sub="Indique 3 opções em ordem de preferência">
        {!podeEditarFerias ? (
          <p className="rounded-lg bg-caqui-50 p-3 text-sm text-storm-dark">Sua solicitação já foi analisada: <strong>{ferAtual?.status}</strong>
            {ferAtual?.data_inicio && <> — início em {ferAtual.data_inicio.split("-").reverse().join("/")} ({ferAtual.dias} dias)</>}.</p>
        ) : (<>
          <Campo rotulo="Parcelamento"><Selecao value={ferias.parcelamento} onChange={(e) => setFerias({ ...ferias, parcelamento: e.target.value as Parcelamento })}>
            {PARCELAMENTOS.map((x) => <option key={x.v} value={x.v}>{x.rotulo}</option>)}</Selecao></Campo>
          {ferias.opcoes.map((o, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr] gap-3 rounded-xl bg-fundo p-3">
              <Campo rotulo={`${i + 1}ª opção — mês`}><Selecao value={o.mes} onChange={(e) => setFerias({ ...ferias, opcoes: ferias.opcoes.map((x, j) => (j === i ? { ...x, mes: Number(e.target.value) } : x)) })}>
                {MESES.map((m, j) => <option key={m} value={j + 1}>{m}</option>)}</Selecao></Campo>
              <Campo rotulo="Início desejado (opcional)"><Entrada type="date" value={o.inicio} min={`${anoFerias}-01-01`} max={`${anoFerias}-12-31`}
                onChange={(e) => setFerias({ ...ferias, opcoes: ferias.opcoes.map((x, j) => (j === i ? { ...x, inicio: e.target.value } : x)) })} /></Campo>
            </div>
          ))}
        </>)}
      </Secao>

      {erro && <p className={cx("rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700")} role="alert">{erro}</p>}
      <Botao className="w-full py-3.5 text-base" carregando={enviando} onClick={enviar}>Enviar para a P1</Botao>

      {assinar && <AssinarModal entrega={assinar} aoFechar={() => setAssinar(null)} assinar={assinarEntrega} />}
    </div>
  );
}

function AnexoDoc({ rotulo, enviado, arquivo, onEscolher }: { rotulo: string; enviado: boolean; arquivo?: File; onEscolher: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState("");
  const [preparando, setPreparando] = useState(false);
  return (
    <div className="rounded-xl border border-caqui-100 p-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-storm-dark">{rotulo}</p>
          <p className={cx("truncate text-xs", arquivo || enviado ? "text-emerald-700" : "text-amber-700")}>
            {arquivo ? `Pronto para enviar: ${arquivo.name}` : enviado ? "Já enviado à P1 (envie de novo só se mudou)" : "Pendente"}</p>
        </div>
        <Botao variante="secundario" carregando={preparando} icone={<FileUp className="size-4" />} onClick={() => ref.current?.click()}>{arquivo || enviado ? "Trocar" : "Anexar"}</Botao>
      </div>
      {erro && <p className="mt-1 text-xs text-red-700">{erro}</p>}
      <input ref={ref} type="file" hidden accept="application/pdf,image/jpeg,image/png,image/webp" aria-label={rotulo}
        onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
          setErro("");
          if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(f.type)) return setErro("Envie PDF ou foto (JPG, PNG).");
          setPreparando(true);
          try {
            const r = await reduzirDocumento(f);
            if (r.size > 10 * 1024 * 1024) return setErro("Arquivo acima de 10 MB.");
            onEscolher(r);
          } catch { setErro("Não foi possível ler o arquivo."); } finally { setPreparando(false); }
        }} />
    </div>
  );
}

function Checklist({ itens }: { itens: [string, boolean][] }) {
  const ok = itens.filter(([, v]) => v).length;
  return (
    <Secao titulo={`Seu cadastro: ${ok} de ${itens.length} itens`} icone={<ClipboardCheck className="size-5" />} sub="Com tudo completo, a P1 gera sua ficha de curso, mapa de efetivo e certidões sem precisar te procurar">
      <div className="h-2 overflow-hidden rounded-full bg-caqui-100"><div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${(ok / itens.length) * 100}%` }} /></div>
      <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
        {itens.map(([r, v]) => <li key={r} className={cx("flex items-center gap-1.5", v ? "text-emerald-700" : "text-amber-700")}>
          {v ? <CheckCircle2 className="size-4" /> : <span className="inline-block size-4 rounded-full border-2 border-current" />}{r}</li>)}
      </ul>
    </Secao>
  );
}

function AssinarModal({ entrega, aoFechar, assinar }: { entrega: PortalEntrega; aoFechar: () => void; assinar: (pin: string) => Promise<string | null> }) {
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [ok, setOk] = useState(false);
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Assinar recebimento" largura="max-w-sm">
      {ok ? (
        <div className="py-4 text-center"><BadgeCheck className="mx-auto size-14 text-emerald-600" /><p className="mt-2 font-bold text-storm-dark">Recebimento assinado!</p>
          <Botao className="mt-4" onClick={aoFechar}>Concluir</Botao></div>
      ) : (<>
        <p className="mb-4 rounded-lg bg-caqui-50 p-3 text-sm">Confirmo o recebimento de: <strong>{entrega.item_descricao}</strong> (qtd. {entrega.quantidade}) — {entrega.titulo}.</p>
        <PinPad carregando={carregando} erro={erro} onConfirmar={async (pin) => {
          setCarregando(true); const e = await assinar(pin); setCarregando(false);
          if (e) setErro(e); else setOk(true);
        }} />
      </>)}
    </Modal>
  );
}
