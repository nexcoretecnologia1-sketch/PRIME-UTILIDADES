import { useState } from "react";
import { InstalarApp } from "@/components/InstalarApp";
import { Building2, LogIn, Shield, ShieldCheck, ShieldHalf, Smartphone, UserCog, UserRound, UsersRound } from "lucide-react";
import { PERFIS } from "@/lib/permissoes";
import { useApp } from "@/context/AppData";
import { backend } from "@/lib/backend";
import { Botao, Campo, Entrada, Toasts } from "@/components/ui";
import { SISTEMA_NOME_PADRAO, SISTEMA_SIGLA_PADRAO } from "../lib/marca";

export default function Login() {
  const { sessao, recarregarSessao, toasts, toast, modo } = useApp();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [criando, setCriando] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [nomeOpm, setNomeOpm] = useState("");
  const [siglaOpm, setSiglaOpm] = useState("");

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setCarregando(true);
    try {
      if (criando) {
        await backend.cadastrar(email, senha);
        toast("Conta criada. Se o Supabase exigir confirmação, verifique seu e-mail.", "info");
      } else await backend.entrar(email, senha);
      await recarregarSessao();
    } catch (err) {
      toast((err as Error).message, "erro");
    } finally {
      setCarregando(false);
    }
  };

  const criarOpm = async (e: React.FormEvent) => {
    e.preventDefault();
    setCarregando(true);
    try {
      await backend.criarOpmInicial(nomeOpm, siglaOpm);
      await recarregarSessao();
    } catch (err) {
      toast((err as Error).message, "erro");
    } finally {
      setCarregando(false);
    }
  };

  // Usuário autenticado mas ainda sem unidade (primeiro acesso, sem convite)
  const semOpm = sessao && !sessao.opmId;
  // Vinculado, mas desativado pelo Administrador (ou perfil de policial, que usa o Portal)
  const bloqueado = sessao && sessao.opmId && (!sessao.ativo || sessao.perfil === "pm");
  const entrarDemo = async (email: string) => {
    try { await backend.entrar(email, ""); await recarregarSessao(); } catch (err) { toast((err as Error).message, "erro"); }
  };
  const ICONES = { admin: UserCog, comandante: Shield, subcomandante: ShieldHalf, chefe: UsersRound, auxiliar: UserRound } as const;

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-storm-dark p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-storm/40" />
        <div className="absolute -bottom-32 -left-16 size-96 rounded-full bg-caqui/20" />
        <div className="relative flex items-center gap-3">
          <img src="/escudo.svg" alt="" className="size-12" />
          <div><p className="text-2xl font-extrabold tracking-wider">{SISTEMA_SIGLA_PADRAO}</p><p className="text-sm text-caqui-200">{SISTEMA_NOME_PADRAO} • P1 / RH</p></div>
        </div>
        <div className="relative max-w-md space-y-5">
          <h1 className="text-3xl font-bold leading-tight">Pecúlio digital, mapas, férias e protocolo com assinatura eletrônica — em um só lugar.</h1>
          <ul className="space-y-3 text-sm text-caqui-100">
            <li className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-caqui-claro" /> Ordenação automática por precedência hierárquica e antiguidade.</li>
            <li className="flex gap-3"><Smartphone className="size-5 shrink-0 text-caqui-claro" /> Portal do PM pelo celular: cadastro, foto 3x4, PIN e 3 opções de férias.</li>
            <li className="flex gap-3"><Building2 className="size-5 shrink-0 text-caqui-claro" /> Multiunidade: cada OPM com seus dados isolados e padrão de documentos.</li>
          </ul>
        </div>
        <div className="relative flex items-center justify-between gap-3">
          <p className="text-xs text-caqui-200">Seção de Pessoal • Uso restrito</p>
          <InstalarApp variante="escuro" rotulo="Instalar aplicativo" />
        </div>
      </div>

      <div className="flex items-center justify-center bg-fundo p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src="/escudo.svg" alt="" className="size-11" />
            <div className="flex-1"><p className="text-2xl font-extrabold leading-none text-storm-dark">{SISTEMA_SIGLA_PADRAO}</p><p className="text-xs text-storm">{SISTEMA_NOME_PADRAO}</p></div>
            <InstalarApp rotulo="Instalar" />
          </div>

          {modo === "demo" ? (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-storm-dark">Modo demonstração</h2>
              <p className="text-sm text-storm">O Supabase ainda não foi configurado (<code className="rounded bg-caqui-100 px-1">VITE_SUPABASE_URL</code>).
                O sistema abre com uma unidade e um efetivo <strong>fictícios</strong>, gravados apenas neste navegador.</p>
              <p className="rounded-lg border border-caqui-200 bg-white p-3 text-xs text-storm">PIN de todos os policiais da demonstração: <strong>1234</strong>.
                Portal do PM: <code>/portal/demo</code>.</p>
              <p className="pt-1 text-sm font-semibold text-storm-dark">Entrar como:</p>
              <div className="space-y-2">
                {PERFIS.map((pf) => {
                  const Ic = ICONES[pf.id];
                  return (
                    <button key={pf.id} onClick={() => entrarDemo(`${pf.id === "auxiliar" ? "auxiliar" : pf.id}@demo`)}
                      className="flex w-full items-start gap-3 rounded-xl border border-caqui-200 bg-white p-3 text-left transition hover:border-caqui hover:shadow-sm">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-storm-dark text-caqui-100"><Ic className="size-5" /></span>
                      <span><span className="block text-sm font-bold text-storm-dark">{pf.nome}</span>
                        <span className="block text-xs text-storm">{pf.descricao}</span></span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : bloqueado ? (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-storm-dark">Acesso indisponível</h2>
              <p className="text-sm text-storm">{sessao?.perfil === "pm"
                ? "Policiais acessam pelo link do Portal enviado pela P1 da unidade."
                : "Seu acesso foi desativado pelo Administrador do sistema. Procure a P1 da sua unidade."}</p>
              <Botao variante="secundario" className="w-full" onClick={async () => { await backend.sair(); await recarregarSessao(); }}>Sair</Botao>
            </div>
          ) : semOpm ? (
            <form onSubmit={criarOpm} className="space-y-4">
              <h2 className="text-2xl font-bold text-storm-dark">Cadastrar sua unidade</h2>
              <p className="text-sm text-storm">Primeiro acesso: informe a OPM. Você será o <strong>Administrador</strong> e poderá completar os dados em Configurações e convidar o Chefe do Setor e os Auxiliares.</p>
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Foi convidado por um Administrador? Então <strong>não crie outra unidade</strong>: confira se entrou com o mesmo e-mail do convite (e se ele foi confirmado) e peça para reenviar o convite, se preciso.</p>
              <Campo rotulo="Nome oficial da unidade"><Entrada required value={nomeOpm} onChange={(e) => setNomeOpm(e.target.value)} placeholder="Ex.: 99ª Companhia Independente de Polícia Militar" /></Campo>
              <Campo rotulo="Sigla"><Entrada value={siglaOpm} onChange={(e) => setSiglaOpm(e.target.value)} placeholder="Ex.: 99ª CIPM" /></Campo>
              <Botao type="submit" className="w-full py-3" carregando={carregando}>Criar unidade</Botao>
              <button type="button" className="w-full text-sm text-storm underline" onClick={async () => { await backend.sair(); await recarregarSessao(); }}>Sair</button>
            </form>
          ) : (
            <form onSubmit={enviar} className="space-y-4">
              <h2 className="text-2xl font-bold text-storm-dark">{criando ? "Criar acesso" : "Acesso ao sistema"}</h2>
              {!criando && <p className="-mt-2 text-sm text-storm">Administrador, Chefe do Setor e Auxiliares da P1/RH.</p>}
              <Campo rotulo="E-mail institucional"><Entrada type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
              <Campo rotulo="Senha"><Entrada type="password" required minLength={8} autoComplete={criando ? "new-password" : "current-password"} value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
              <Botao type="submit" className="w-full py-3" carregando={carregando} icone={<LogIn className="size-4" />}>{criando ? "Criar conta" : "Entrar"}</Botao>
              <button type="button" className="w-full text-sm text-storm underline" onClick={() => setCriando(!criando)}>
                {criando ? "Já tenho acesso" : "Recebeu convite ou é o primeiro acesso da unidade? Criar conta"}
              </button>
              <p className="pt-4 text-center text-xs text-caqui-claro">Policial militar? Use o link do Portal enviado pela P1 da sua unidade.</p>
            </form>
          )}
        </div>
      </div>
      <Toasts itens={toasts} />
    </div>
  );
}
