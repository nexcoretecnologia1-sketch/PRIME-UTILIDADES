import { useMemo, useState } from "react";
import { SeloUnidade } from "@/components/SeloUnidade";
import { useSearchParams } from "react-router-dom";
import { CheckCheck, Download, Filter, Plus, Search, Users, X } from "lucide-react";
import { useApp } from "@/context/AppData";
import type { Policial } from "@/lib/types";
import { Botao, Cabecalho, Cartao, Entrada, Foto, Selecao, Selo, Vazio, cx } from "@/components/ui";
import { PolicialForm } from "@/components/PolicialForm";
import { ExportPeculio } from "@/components/ExportPeculio";
import { diffDias, fmtData, hojeISO, normalizar, soDigitos, fmtMatricula } from "@/lib/format";
import { ehCivil, grupoStatus, pendenciasCadastro } from "@/lib/status";

export default function Peculio() {
  const { efetivo, mp, setoresMap, postos_graduacoes, setores, status, fotoUrl, salvar, toast, somenteLeitura } = useApp();
  const [params, setParams] = useSearchParams();
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<Partial<Policial> | null | "novo">(null);
  const [exportando, setExportando] = useState(false);
  const f = {
    posto: params.get("posto") ?? "", setor: params.get("setor") ?? "", grupo: params.get("grupo") ?? "",
    situacao: params.get("situacao") ?? "", grat: params.get("grat") ?? "", alerta: params.get("alerta") ?? "",
  };
  const setF = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n, { replace: true }); };
  const hoje = hojeISO();

  const lista = useMemo(() => {
    const q = normalizar(busca);
    return efetivo.filter((p) => {
      if (q && !normalizar(`${p.nome_completo} ${p.nome_guerra ?? ""} ${fmtMatricula(p.matricula)}`).includes(q) && !soDigitos(p.cpf).includes(soDigitos(busca) || "x") && !soDigitos(p.matricula).includes(soDigitos(busca) || "x")) return false;
      // por id ou pelo nome (na visão do orgânico cada unidade tem seus próprios postos e setores)
      if (f.posto && p.posto_id !== f.posto && mp.get(p.posto_id ?? "")?.sigla !== f.posto) return false;
      if (f.setor && p.setor_id !== f.setor && setoresMap.get(p.setor_id ?? "")?.nome !== f.setor) return false;
      if (f.situacao === "pendente" && p.situacao_cadastro !== "aguardando_conferencia") return false;
      if (f.grupo && (p.situacao_cadastro !== "aprovado" || grupoStatus(status(p)) !== f.grupo)) return false;
      if (f.grat === "cet" && !p.recebe_cet) return false;
      if (f.grat === "subst" && !p.recebe_substituicao) return false;
      if (f.alerta === "cnh" && !(p.cnh_validade && p.cnh_validade < hoje)) return false;
      if (f.alerta === "foto" && p.foto_url) return false;
      if (f.alerta === "pendencias" && !pendenciasCadastro(p, mp).length) return false;
      if (f.grat === "civil" && !ehCivil(p, mp)) return false;
      if (f.grat === "militar" && ehCivil(p, mp)) return false;
      return true;
    });
  }, [efetivo, busca, f.posto, f.setor, f.situacao, f.grupo, f.grat, f.alerta, status, hoje, mp]);

  const pendentes = efetivo.filter((p) => p.situacao_cadastro === "aguardando_conferencia");
  const semFoto = efetivo.filter((p) => !p.foto_url).length;
  const temFiltro = Object.values(f).some(Boolean) || busca;
  const aprovar = async (p: Policial) => {
    await salvar("policiais", { id: p.id, situacao_cadastro: "aprovado" });
    toast(`${p.nome_guerra ?? p.nome_completo} aprovado e posicionado na ordem hierárquica.`);
  };

  return (
    <>
      <Cabecalho titulo="Pecúlio Digital" icone={<Users />}
        sub={`${efetivo.length} registro(s) • ordenação automática por precedência hierárquica PMBA e antiguidade`}
        acoes={<>
          <Botao variante="secundario" icone={<Download className="size-4" />} onClick={() => setExportando(true)}>Exportar</Botao>
          {!somenteLeitura && <Botao icone={<Plus className="size-4" />} onClick={() => setEditando("novo")}>Novo cadastro</Botao>}
        </>} />

      {pendentes.length > 0 && f.situacao !== "pendente" && (
        <button onClick={() => setF("situacao", "pendente")} className="mb-4 flex w-full items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left">
          <span className="text-sm font-semibold text-amber-900">{pendentes.length} cadastro(s) enviados pelo Portal do PM aguardando conferência do RH</span>
          <span className="text-sm font-semibold text-amber-900 underline">Conferir</span>
        </button>
      )}

      {semFoto > 0 && f.alerta !== "foto" && (
        <button onClick={() => setF("alerta", "foto")} className="mb-4 flex w-full items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left">
          <span className="text-sm font-semibold text-amber-900">{semFoto} cadastro(s) pendente(s) de foto 3x4 • aceitos, mas a P1 precisa completar</span>
          <span className="text-sm font-semibold text-amber-900 underline">Ver</span>
        </button>
      )}

      <Cartao className="mb-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-caqui-claro" />
            <Entrada placeholder="Buscar nome, nome de guerra, matrícula ou CPF" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-9" aria-label="Buscar" />
          </div>
          <Selecao className="md:col-span-2" value={f.posto} onChange={(e) => setF("posto", e.target.value)} aria-label="Posto">
            <option value="">Todos os postos</option>
            {unicos([...postos_graduacoes].sort((a, b) => a.peso - b.peso).map((p) => p.sigla)).map((s) => <option key={s} value={s}>{s}</option>)}
          </Selecao>
          <Selecao className="md:col-span-2" value={f.setor} onChange={(e) => setF("setor", e.target.value)} aria-label="Setor">
            <option value="">Todos os setores</option>
            {unicos(setores.map((s) => s.nome)).map((n) => <option key={n} value={n}>{n}</option>)}
          </Selecao>
          <Selecao className="md:col-span-2" value={f.grupo} onChange={(e) => setF("grupo", e.target.value)} aria-label="Situação">
            <option value="">Toda situação</option><option>Prontos</option><option>Férias</option><option>Afastados</option>
          </Selecao>
          <Selecao className="md:col-span-2" value={f.grat || f.situacao} onChange={(e) => {
            const v = e.target.value; const n = new URLSearchParams(params); n.delete("grat"); n.delete("situacao");
            if (v === "pendente") n.set("situacao", v); else if (v) n.set("grat", v); setParams(n, { replace: true });
          }} aria-label="Outros filtros">
            <option value="">Sem outros filtros</option><option value="cet">Recebe CET</option><option value="subst">Recebe Substituição</option><option value="pendente">Aguardando conferência</option>
            <option value="militar">Somente policiais militares</option><option value="civil">Somente funcionários civis</option>
          </Selecao>
        </div>
        {temFiltro && (
          <div className="mt-3 flex items-center gap-2 text-xs text-storm">
            <Filter className="size-3.5" /> {lista.length} resultado(s)
            <button className="ml-2 flex items-center gap-1 font-semibold text-caqui underline" onClick={() => { setBusca(""); setParams({}, { replace: true }); }}><X className="size-3" />limpar filtros</button>
          </div>
        )}
      </Cartao>

      <Cartao className="overflow-hidden [&>div]:p-0">
        {lista.length === 0 ? (
          <Vazio icone={<Users />} titulo="Nenhum cadastro encontrado" texto="Cadastre manualmente, importe uma planilha ou envie o link do Portal do PM." />
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr>
                <th className="w-12 text-center">Nº</th><th className="w-12">Foto</th><th>Posto/Grad.</th><th>Nome</th><th>Matrícula</th>
                <th className="hidden lg:table-cell">Setor</th><th>Situação</th><th className="hidden md:table-cell">CNH</th><th className="hidden xl:table-cell">Gratificações</th><th className="w-28"></th>
              </tr></thead>
              <tbody>
                {lista.map((p) => {
                  const ordem = efetivo.indexOf(p) + 1;
                  const st = status(p);
                  const dCnh = p.cnh_validade ? diffDias(hoje, p.cnh_validade) : null;
                  return (
                    <tr key={p.id} className={somenteLeitura ? "" : "cursor-pointer"} onClick={() => { if (!somenteLeitura) setEditando(p); }}>
                      <td className="text-center font-semibold tabular-nums text-caqui-claro">{ordem}</td>
                      <td><Foto url={fotoUrl(p)} nome={p.nome_completo} tamanho="size-9" /></td>
                      <td className="whitespace-nowrap font-semibold text-storm-dark">{mp.get(p.posto_id ?? "")?.sigla ?? <span className="text-red-700">sem posto</span>}</td>
                      <td>
                        <p className="font-medium">{p.nome_completo.split(" ").map((w, i) => (
                          <span key={i} className={cx(p.nome_guerra && p.nome_guerra.split(" ").includes(w) && "font-extrabold text-storm-dark")}>{w} </span>))}<SeloUnidade opmId={p.opm_id} /></p>
                        <p className="text-xs text-caqui-claro">{ehCivil(p, mp) ? (p.cargo_funcao || "Funcionário civil") : `Adm. ${fmtData(p.data_admissao)}`}</p>
                        {pendenciasCadastro(p, mp).length > 0 && (
                          <p className="mt-0.5 text-[11px] font-semibold text-amber-700">Pendente: {pendenciasCadastro(p, mp).join(", ")}</p>
                        )}
                      </td>
                      <td className="tabular-nums">{fmtMatricula(p.matricula)}</td>
                      <td className="hidden lg:table-cell">{setoresMap.get(p.setor_id ?? "")?.nome ?? "—"}</td>
                      <td>{p.situacao_cadastro === "aguardando_conferencia" ? <Selo>Aguardando Conferência RH</Selo> : <Selo>{st}</Selo>}</td>
                      <td className="hidden md:table-cell">
                        {p.cnh_categoria ? (
                          <span className="flex items-center gap-1.5"><span className="font-semibold">{p.cnh_categoria}</span>
                            {dCnh !== null && dCnh < 0 && <Selo cor="bg-red-50 text-red-700 ring-red-200">vencida</Selo>}
                            {dCnh !== null && dCnh >= 0 && dCnh <= 60 && <Selo cor="bg-amber-50 text-amber-800 ring-amber-200">{dCnh}d</Selo>}</span>
                        ) : <span className="text-caqui-claro">—</span>}
                      </td>
                      <td className="hidden xl:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {p.recebe_cet && <Selo cor="bg-storm-dark text-white ring-storm-dark">CET {p.cet_percentual}%</Selo>}
                          {p.recebe_substituicao && <Selo cor="bg-caqui text-white ring-caqui">Subst.</Selo>}
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {somenteLeitura ? null : p.situacao_cadastro === "aguardando_conferencia"
                          ? <Botao className="!px-2.5 !py-1.5 !text-xs" variante="escuro" icone={<CheckCheck className="size-3.5" />} onClick={() => aprovar(p)}>Aprovar</Botao>
                          : <Botao className="!px-2.5 !py-1.5 !text-xs" variante="secundario" onClick={() => setEditando(p)}>Abrir</Botao>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>

      {editando && <PolicialForm inicial={editando === "novo" ? null : editando} aoFechar={() => setEditando(null)} />}
      <ExportPeculio aberto={exportando} aoFechar={() => setExportando(false)} lista={lista.filter((p) => p.situacao_cadastro === "aprovado" || f.situacao === "pendente")}
        subtitulo={temFiltro ? "Relação filtrada" : undefined} />
    </>
  );
}

const unicos = (xs: string[]) => [...new Set(xs)];
