import { useEffect, useState } from "react";
import { useIconeSistema } from "@/lib/iconeSistema";
import { useParams } from "react-router-dom";
import { Award, BadgeCheck, CheckCircle2, Loader2, Lock, ShieldAlert, Trophy } from "lucide-react";
import { backend } from "@/lib/backend";
import type { EleicaoPublica } from "@/lib/types";
import { Botao, Campo, Entrada, Foto, cx } from "@/components/ui";
import { cpfValido, fmtDataHora, MESES, mascaraCPF, mascaraMatricula, soDigitos } from "@/lib/format";

/** Página pública da eleição do PM Padrão: o policial do Pecúlio vota com matrícula e CPF. */
export default function Votacao() {
  const iconeSis = useIconeSistema();
  const { token = "" } = useParams();
  const [info, setInfo] = useState<EleicaoPublica | null | undefined>(undefined);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [escolha, setEscolha] = useState("");
  const [matricula, setMatricula] = useState("");
  const [cpf, setCpf] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [comprovante, setComprovante] = useState<string | null>(null);

  useEffect(() => {
    backend.eleicaoInfo(token).then(async (i) => {
      setInfo(i);
      if (i) setFotos(await backend.urlsFotosPublicas(i.candidatos.map((c) => c.foto ?? "")).catch(() => ({})));
    }).catch(() => setInfo(null));
  }, [token]);
  useEffect(() => { if (info) document.title = `${info.opm.sistema_sigla} — Eleição do PM Padrão`; }, [info]);

  if (info === undefined) return <div className="grid min-h-dvh place-items-center bg-fundo"><Loader2 className="size-8 animate-spin text-caqui" /></div>;
  if (info === null) return (
    <div className="grid min-h-dvh place-items-center bg-fundo p-6 text-center">
      <div><ShieldAlert className="mx-auto size-12 text-caqui" /><p className="mt-3 text-lg font-bold text-storm-dark">Link de votação inválido</p>
        <p className="text-sm text-storm">Solicite o link correto ao Comando da sua unidade.</p></div>
    </div>
  );

  const e = info.eleicao;
  const titulo = `PM Padrão ${e.periodo === "mes" ? `de ${MESES[(e.mes ?? 1) - 1]}/${e.ano}` : `do Ano ${e.ano}`}`;
  const cat = e.categoria === "oficial" ? "Oficial" : "Praça";
  const votar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!escolha) return setErro("Escolha um dos indicados.");
    if (!cpfValido(cpf)) return setErro("CPF inválido.");
    setEnviando(true); setErro("");
    try { setComprovante(await backend.eleicaoVotar(token, matricula.trim(), soDigitos(cpf), escolha)); window.scrollTo(0, 0); }
    catch (er) { setErro((er as Error).message); } finally { setEnviando(false); }
  };

  return (
    <div className="min-h-dvh bg-fundo pb-10">
      <header className="bg-storm-dark px-4 pb-14 pt-5 text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {info.opm.logo_url ? <img src={info.opm.logo_url} alt="" className="size-12 rounded-lg bg-white/10 object-contain p-0.5" /> : <img src={iconeSis} alt="" className="size-12" />}
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold leading-tight">{info.opm.sistema_sigla} • Eleição do PM Padrão</p>
            <p className="truncate text-xs text-caqui-200">{info.opm.sigla ?? info.opm.nome_oficial}{info.opm.cpr ? ` • ${info.opm.cpr}` : ""}</p>
          </div>
        </div>
      </header>
      <main className="mx-auto -mt-10 max-w-xl space-y-4 px-4">
        <div className="rounded-2xl bg-white p-5 shadow-lg">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-caqui"><Award className="size-4" /> {cat}</p>
          <h1 className="text-2xl font-extrabold text-storm-dark">{titulo}</h1>
          <p className="text-sm text-storm">{e.aberta ? `Escolha um dos indicados pelo Comando. Cada policial vota uma única vez.${e.fecha_em ? ` Votação até ${fmtDataHora(e.fecha_em)}.` : ""}` : "Votação encerrada."}</p>
        </div>

        {comprovante ? (
          <div className="rounded-2xl bg-white p-6 text-center shadow-lg">
            <BadgeCheck className="mx-auto size-16 text-emerald-600" />
            <p className="mt-3 text-xl font-bold text-storm-dark">Voto registrado!</p>
            <p className="mt-1 text-sm text-storm">Seu voto foi computado em {comprovante}. O voto é secreto: só o total de cada indicado é apurado.</p>
          </div>
        ) : !e.aberta ? (
          <div className="rounded-2xl bg-white p-6 text-center shadow-lg">
            {info.vencedor ? (<>
              <Trophy className="mx-auto size-14 text-amber-500" />
              <p className="mt-2 text-sm font-semibold uppercase tracking-wide text-caqui">Eleito</p>
              <p className="text-xl font-bold text-storm-dark">{info.vencedor.posto} {info.vencedor.nome}</p>
            </>) : (<><Lock className="mx-auto size-12 text-caqui" /><p className="mt-2 font-semibold text-storm-dark">Esta votação não está aceitando votos.</p></>)}
          </div>
        ) : (
          <form onSubmit={votar} className="space-y-4">
            <div className="space-y-2">
              {info.candidatos.map((c) => (
                <button type="button" key={c.policial_id} onClick={() => setEscolha(c.policial_id)}
                  className={cx("flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm ring-1 transition",
                    escolha === c.policial_id ? "ring-2 ring-caqui" : "ring-caqui-100 hover:ring-caqui-200")}>
                  <Foto url={c.foto ? fotos[c.foto] ?? null : null} nome={c.nome} tamanho="size-16" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-storm-dark">{c.posto} {c.nome_guerra || c.nome}</p>
                    <p className="truncate text-xs text-storm">{c.nome}</p>
                    {c.motivo && <p className="mt-1 text-xs text-caqui-claro">{c.motivo}</p>}
                  </div>
                  {escolha === c.policial_id ? <CheckCircle2 className="size-6 shrink-0 text-caqui" /> : <span className="size-6 shrink-0 rounded-full border-2 border-caqui-200" />}
                </button>
              ))}
            </div>
            <div className="space-y-3 rounded-2xl bg-white p-5 shadow-lg">
              <p className="font-bold text-storm-dark">Identificação do eleitor</p>
              <Campo rotulo="Matrícula"><Entrada required inputMode="numeric" value={mascaraMatricula(matricula)} placeholder="00.000.000-0" onChange={(x) => setMatricula(soDigitos(x.target.value).slice(0, 15))} /></Campo>
              <Campo rotulo="CPF"><Entrada required inputMode="numeric" value={mascaraCPF(cpf)} onChange={(x) => setCpf(x.target.value)} /></Campo>
              {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
              <Botao type="submit" className="w-full py-3" carregando={enviando} disabled={!escolha}>Confirmar voto</Botao>
            </div>
          </form>
        )}
        <p className="text-center text-[11px] text-caqui-claro">A matrícula e o CPF servem apenas para garantir um voto por policial do Pecúlio da unidade.</p>
      </main>
    </div>
  );
}
