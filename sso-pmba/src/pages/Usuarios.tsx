import { useCallback, useEffect, useState } from "react";
import { urlPublica } from "@/lib/url";
import { Copy, MailPlus, ShieldCheck, Trash2, UserCog, UserX } from "lucide-react";
import { useApp } from "@/context/AppData";
import { backend } from "@/lib/backend";
import type { Convite, Perfil, Usuario } from "@/lib/types";
import { GERE, NOME_PERFIL, PERFIS, UNICOS, podeGerir, type PerfilEquipe } from "@/lib/permissoes";
import { Botao, Cabecalho, Campo, Cartao, Chave, Entrada, Selecao, Selo, Vazio, confirmar } from "@/components/ui";
import { fmtData } from "@/lib/format";
import { SISTEMA_SIGLA_PADRAO } from "../lib/marca";

type PerfilConvite = Exclude<PerfilEquipe, "admin">;
const COR: Record<PerfilEquipe, string> = {
  admin: "bg-storm-dark text-white ring-storm-dark",
  comandante: "bg-storm text-white ring-storm",
  subcomandante: "bg-storm text-white ring-storm",
  chefe: "bg-caqui text-white ring-caqui",
  auxiliar: "bg-caqui-50 text-storm-dark ring-caqui-200",
};

export default function Usuarios() {
  const { sessao, opm, toast, modo } = useApp();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [convites, setConvites] = useState<Convite[]>([]);
  const [novo, setNovo] = useState<{ email: string; nome: string; perfil: PerfilConvite }>({ email: "", nome: "", perfil: "auxiliar" });
  const meu = sessao?.perfil ?? null;
  const ocupado = (p: Perfil) => UNICOS.includes(p as PerfilEquipe) && (usuarios.some((u) => u.perfil === p) || convites.some((c) => c.perfil === p));
  const titular = (p: Perfil) => usuarios.find((u) => u.perfil === p) ?? convites.find((c) => c.perfil === p);
  const convidaveis = (meu ? GERE[meu] : []).filter((p): p is PerfilConvite => p !== "admin" && !ocupado(p));
  useEffect(() => {
    if (convidaveis.length && !convidaveis.includes(novo.perfil)) setNovo((n) => ({ ...n, perfil: convidaveis[convidaveis.length - 1] }));
  }, [convidaveis.join(), novo.perfil]); // eslint-disable-line react-hooks/exhaustive-deps
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const r = await backend.listarUsuarios();
      setUsuarios(r.usuarios.filter((u) => u.perfil !== "pm"));
      setConvites(r.convites);
    } catch (e) { toast((e as Error).message, "erro"); }
  }, [toast]);
  useEffect(() => { carregar(); }, [carregar]);

  const acao = async (f: () => Promise<void>, ok: string) => {
    try { await f(); toast(ok); } catch (e) { toast((e as Error).message, "erro"); }
    await carregar();
  };

  const convidar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    await acao(async () => { await backend.convidarUsuario({ email: novo.email, nome: novo.nome.toUpperCase() || null, perfil: novo.perfil }); setNovo({ email: "", nome: "", perfil: novo.perfil }); },
      "Convite registrado. Envie o link de acesso para a pessoa.");
    setEnviando(false);
  };

  const link = urlPublica();
  const msgConvite = (c: Convite) =>
    `*${opm?.sistema_sigla || SISTEMA_SIGLA_PADRAO} — ${opm?.sigla ?? opm?.nome_oficial ?? ""}*\n\nVocê foi cadastrado(a) como *${NOME_PERFIL[c.perfil]}* no sistema da P1.\n\n1. Acesse ${link}\n2. Clique em "Criar conta" e use o e-mail *${c.email}*\n3. Confirme o e-mail recebido e entre.\n\nO acesso à unidade é liberado automaticamente.`;


  return (
    <>
      <Cabecalho titulo="Usuários e Acessos" icone={<UserCog />} sub="Administrador cria e remove qualquer usuário • Comandante cria e remove o Chefe do Setor • Chefe do Setor (e Comando) cria e remove Auxiliares" />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {PERFIS.map((p) => {
          const unico = UNICOS.includes(p.id), t = unico ? titular(p.id) : null;
          return (
            <div key={p.id} className="rounded-xl border border-caqui-100 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <Selo cor={COR[p.id]}>{p.nome}</Selo>
                {unico
                  ? <span className={`text-xs font-bold ${t ? "text-emerald-700" : "text-amber-700"}`}>{t ? ("ativo" in t ? "Ocupado" : "Convidado") : "Vago"}</span>
                  : <span className="text-2xl font-extrabold text-storm-dark">{usuarios.filter((u) => u.perfil === p.id && u.ativo).length}</span>}
              </div>
              {unico && <p className="mt-2 truncate text-sm font-semibold text-storm-dark">{t ? (t.nome || t.email) : "—"}</p>}
              <p className="mt-2 text-xs leading-relaxed text-storm">{p.descricao}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Cartao titulo="Equipe com acesso" sub={`${usuarios.length} usuário(s)`}>
          {usuarios.length === 0 ? <Vazio icone={<UserCog />} titulo="Nenhum usuário" /> : (
            <ul className="divide-y divide-caqui-100">
              {usuarios.map((u) => {
                const eu = u.id === sessao?.userId;
                const gere = !eu && podeGerir(meu, u.perfil);
                const opcoes = PERFIS.filter((p) => p.id === u.perfil || (podeGerir(meu, p.id) && !ocupado(p.id)));
                return (
                  <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-caqui-50 font-bold text-storm-dark">
                      {(u.nome || u.email || "?").trim().charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-storm-dark">{u.nome || "—"} {eu && <span className="text-xs font-normal text-caqui-claro">(você)</span>}</p>
                      <p className="truncate text-xs text-storm">{u.email}{u.created_at ? ` • desde ${fmtData(u.created_at.slice(0, 10))}` : ""}</p>
                    </div>
                    {gere && u.perfil !== "admin" ? (
                      <Selecao aria-label={`Perfil de ${u.nome ?? u.email}`} className="!w-44" value={u.perfil}
                        onChange={(e) => acao(() => backend.alterarUsuario(u.id, { perfil: e.target.value as PerfilEquipe }), "Perfil alterado.")}>
                        {opcoes.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                      </Selecao>
                    ) : <Selo cor={COR[u.perfil as PerfilEquipe] ?? COR.auxiliar}>{NOME_PERFIL[u.perfil]}</Selo>}
                    <div className={!gere || u.perfil === "admin" ? "pointer-events-none opacity-50" : ""}>
                      <Chave rotulo={u.ativo ? "Ativo" : "Desativado"} marcado={u.ativo}
                        onChange={(v) => acao(() => backend.alterarUsuario(u.id, { ativo: v }), v ? "Acesso reativado." : "Acesso desativado.")} />
                    </div>
                    {gere && u.perfil !== "admin" && (
                      <button className="rounded-lg p-2 text-red-700 hover:bg-red-50" aria-label={`Remover ${u.nome ?? u.email}`}
                        onClick={() => { if (confirmar(`Remover o acesso de ${u.nome ?? u.email}? A conta deixa de entrar nesta unidade.`)) acao(() => backend.removerUsuario(u.id), "Acesso removido."); }}>
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-fundo p-3 text-xs text-storm">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-caqui" />
            As permissões valem no banco de dados (RLS), não só na tela: cada perfil só cria, altera ou remove os perfis abaixo dele, e Administrador, Comandante, Subcomandante e Chefe do Setor são únicos na unidade.
            Desativar bloqueia o acesso na hora, sem apagar o histórico do usuário.
          </p>
        </Cartao>

        <div className="space-y-5">
          <Cartao titulo="Criar usuário" sub={convidaveis.length ? `Você pode criar: ${convidaveis.map((p) => NOME_PERFIL[p]).join(", ")}` : "Nenhum perfil disponível para você criar"}>
            {convidaveis.length === 0 ? <p className="text-sm text-storm">Os perfis que você gerencia já estão ocupados. Para trocar o titular de um cargo único, remova o atual primeiro.</p> : (
            <form onSubmit={convidar} className="space-y-3">
              <Campo rotulo="E-mail"><Entrada type="email" required value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} placeholder="nome@pm.ba.gov.br" /></Campo>
              <Campo rotulo="Nome / posto (opcional)"><Entrada value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder="Ex.: SGT PM FULANO" /></Campo>
              <Campo rotulo="Perfil">
                <Selecao value={novo.perfil} onChange={(e) => setNovo({ ...novo, perfil: e.target.value as PerfilConvite })}>
                  {PERFIS.filter((p) => convidaveis.includes(p.id as PerfilConvite)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </Selecao>
              </Campo>
              <p className="text-xs text-storm">{PERFIS.find((p) => p.id === novo.perfil)?.descricao}</p>
              <Botao type="submit" className="w-full" carregando={enviando} icone={<MailPlus className="size-4" />}>Registrar convite</Botao>
            </form>)}
            {modo === "demo" && <p className="mt-3 text-xs text-amber-800">Na demonstração o convite fica registrado, mas não há criação de conta real.</p>}
          </Cartao>

          <Cartao titulo="Convites pendentes" sub="Ainda não criaram a conta">
            {convites.length === 0 ? <p className="text-sm text-caqui-claro">Nenhum convite pendente.</p> : (
              <ul className="divide-y divide-caqui-100">
                {convites.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-storm-dark">{c.nome || c.email}</p>
                      <p className="truncate text-xs text-storm">{c.nome ? `${c.email} • ` : ""}{NOME_PERFIL[c.perfil]}</p>
                    </div>
                    <button className="rounded-lg p-2 text-storm hover:bg-caqui-50" aria-label={`Copiar mensagem de convite para ${c.email}`}
                      onClick={async () => { await navigator.clipboard.writeText(msgConvite(c)); toast("Mensagem copiada. Cole no WhatsApp ou e-mail."); }}>
                      <Copy className="size-4" />
                    </button>
                    {podeGerir(meu, c.perfil) && <button className="rounded-lg p-2 text-red-700 hover:bg-red-50" aria-label={`Cancelar convite de ${c.email}`}
                      onClick={() => acao(() => backend.removerConvite(c.id), "Convite cancelado.")}>
                      <UserX className="size-4" />
                    </button>}
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      </div>
    </>
  );
}
