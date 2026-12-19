import { useState } from "react";
import { useIconeSistema } from "@/lib/iconeSistema";
import { Eye, EyeOff, KeyRound, LogOut } from "lucide-react";
import { useApp } from "@/context/AppData";
import { backend } from "@/lib/backend";
import { Botao, Campo, Entrada, Modal } from "./ui";

/** Regras simples: 8+ caracteres, com letra e número */
function problemaSenha(s: string) {
  if (s.length < 8) return "Use pelo menos 8 caracteres.";
  if (!/[A-Za-zÀ-ÿ]/.test(s) || !/\d/.test(s)) return "Use letras e números.";
  return null;
}

function Formulario({ aoConcluir, provisoria }: { aoConcluir: () => void; provisoria: boolean }) {
  const { toast } = useApp();
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [ver, setVer] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const gravar = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = problemaSenha(nova);
    if (p) return setErro(p);
    if (nova !== conf) return setErro("As senhas não conferem.");
    setSalvando(true); setErro("");
    try {
      await backend.definirSenha(nova);
      toast(provisoria ? "Senha criada. Bem-vindo(a)!" : "Senha alterada.");
      aoConcluir();
    } catch (x) { setErro((x as Error).message); } finally { setSalvando(false); }
  };
  return (
    <form onSubmit={gravar} className="space-y-3">
      <Campo rotulo="Nova senha" dica="Mínimo de 8 caracteres, com letras e números">
        <div className="relative">
          <Entrada type={ver ? "text" : "password"} autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} autoFocus />
          <button type="button" onClick={() => setVer(!ver)} className="absolute inset-y-0 right-2 text-storm" aria-label={ver ? "Ocultar senha" : "Mostrar senha"}>
            {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Campo>
      <Campo rotulo="Confirmar nova senha"><Entrada type={ver ? "text" : "password"} autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} /></Campo>
      {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{erro}</p>}
      <Botao type="submit" className="w-full" carregando={salvando} icone={<KeyRound className="size-4" />}>Salvar senha</Botao>
    </form>
  );
}

/** Tela obrigatória do primeiro acesso (senha provisória criada pelo gestor) */
export function PrimeiroAcesso() {
  const iconeSis = useIconeSistema();
  const { sessao, opm, recarregarSessao } = useApp();
  return (
    <div className="grid min-h-dvh place-items-center bg-fundo p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-lg">
        <div className="mb-4 flex items-center gap-3">
          <img src={iconeSis} alt="" className="size-11" />
          <div><p className="text-lg font-extrabold text-storm-dark">Crie sua senha</p><p className="text-xs text-storm">{opm?.sistema_sigla} • {opm?.sigla ?? opm?.nome_oficial}</p></div>
        </div>
        <p className="mb-4 text-sm text-storm">Olá{sessao?.nome ? `, ${sessao.nome}` : ""}! Você entrou com uma <strong>senha provisória</strong>. Defina agora a sua senha pessoal para continuar.</p>
        <Formulario provisoria aoConcluir={recarregarSessao} />
        <button type="button" onClick={async () => { await backend.sair(); await recarregarSessao(); }}
          className="mt-4 flex w-full items-center justify-center gap-2 text-sm text-storm hover:underline"><LogOut className="size-4" /> Sair</button>
      </div>
    </div>
  );
}

/** "Alterar minha senha" (a qualquer momento) */
export function AlterarSenha({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo="Alterar minha senha" largura="max-w-sm">
      {aberto && <Formulario provisoria={false} aoConcluir={aoFechar} />}
    </Modal>
  );
}
