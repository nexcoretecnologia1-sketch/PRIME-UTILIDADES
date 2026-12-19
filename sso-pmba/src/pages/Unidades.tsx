import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Building2, LogIn, Network, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/context/AppData";
import { backend } from "@/lib/backend";
import type { UnidadeArvore } from "@/lib/types";
import { NOME_TIPO, emArvore, rotuloUnidade } from "@/lib/unidades";
import { IconeSistemaCard } from "@/components/IconeSistemaCard";
import { Botao, Cabecalho, Campo, Cartao, Entrada, Modal, Selecao, Selo, Vazio } from "@/components/ui";

type Tipo = UnidadeArvore["tipo"];
const COR_TIPO: Record<Tipo, string> = {
  comando: "bg-storm-dark text-white ring-storm-dark",
  unidade: "bg-caqui text-white ring-caqui",
  subunidade: "bg-caqui-50 text-storm-dark ring-caqui-200",
};

export default function Unidades() {
  const { sessao, opm, toast, modo } = useApp();
  const dev = sessao?.perfil === "desenvolvedor";
  const [lista, setLista] = useState<UnidadeArvore[]>([]);
  const [novo, setNovo] = useState<{ nome: string; sigla: string; tipo: Tipo; superior: string }>({ nome: "", sigla: "", tipo: dev ? "comando" : "unidade", superior: "" });
  const [superiorPronto, setSuperiorPronto] = useState(dev);
  const [enviando, setEnviando] = useState(false);
  const [mover, setMover] = useState<{ u: UnidadeArvore; superior: string; tipo: Tipo } | null>(null);

  const carregar = useCallback(async () => {
    try { setLista(await backend.unidades()); } catch (e) { toast((e as Error).message, "erro"); }
  }, [toast]);
  useEffect(() => { carregar(); }, [carregar]);
  const arvore = useMemo(() => emArvore(lista), [lista]);
  const filhos = (id: string) => lista.filter((u) => u.parent_id === id).length;
  // só o grande comando é superior: CIPM, batalhão, pelotão e base comunitária nunca são
  const comandos = useMemo(() => arvore.filter((u) => u.tipo === "comando"), [arvore]);
  const tiposPermitidos: Tipo[] = dev ? ["comando", "unidade", "subunidade"] : ["unidade", "subunidade"];

  // superior padrão: a lotação (normalmente o grande comando do Administrador)
  useEffect(() => {
    if (superiorPronto || !lista.length) return;
    setSuperiorPronto(true);
    const gc = lista.find((u) => u.id === sessao?.lotacaoId && u.tipo === "comando") ?? lista.find((u) => u.tipo === "comando");
    if (!novo.superior && gc) setNovo((n) => ({ ...n, superior: gc.id }));
  }, [lista, novo.superior, sessao?.lotacaoId, superiorPronto]);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    try {
      await backend.criarUnidade(novo.nome, novo.sigla, novo.tipo, novo.tipo === "comando" ? null : novo.superior || null);
      toast(`Unidade ${novo.sigla || novo.nome} criada. Selecione-a no topo para cadastrar os usuários e completar as configurações.`);
      setNovo({ ...novo, nome: "", sigla: "" });
      await carregar();
    } catch (x) { toast((x as Error).message, "erro"); }
    setEnviando(false);
  };
  const trabalhar = async (u: UnidadeArvore) => {
    try { await backend.definirUnidadeAtiva(u.id === sessao?.lotacaoId ? null : u.id); location.assign("/"); }
    catch (x) { toast((x as Error).message, "erro"); }
  };
  const remover = async (u: UnidadeArvore) => {
    const resp = prompt(`Remover a unidade ${rotuloUnidade(u)}? Só é possível se ela estiver vazia (sem subordinadas, usuários, policiais e documentos).\n\nPara confirmar, digite a sigla ou o nome: ${rotuloUnidade(u)}`);
    if (resp === null) return;
    if (resp.trim().toUpperCase() !== rotuloUnidade(u).toUpperCase()) { toast("Texto não confere. Nada foi removido.", "erro"); return; }
    try { await backend.removerUnidade(u.id); toast("Unidade removida."); await carregar(); }
    catch (x) { toast((x as Error).message, "erro"); }
  };
  const confirmarMover = async () => {
    if (!mover) return;
    try {
      await backend.moverUnidade(mover.u.id, mover.tipo === "comando" ? null : mover.superior || null, mover.tipo);
      toast("Vínculo alterado."); setMover(null); await carregar();
    } catch (x) { toast((x as Error).message, "erro"); }
  };
  return (
    <>
      <Cabecalho titulo="Unidades" icone={<Network />}
        sub={dev ? "Desenvolvedor: todas as unidades do sistema" : "Seu grande comando e as unidades subordinadas"} />

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Cartao titulo="Estrutura" sub={`${lista.length} unidade(s)`}>
          {arvore.length === 0 ? <Vazio icone={<Building2 />} titulo="Nenhuma unidade" /> : (
            <ul className="divide-y divide-caqui-100" data-testid="arvore-unidades">
              {arvore.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-3 py-3" style={{ paddingLeft: `${u.nivel * 1.5}rem` }}>
                  <Building2 className="size-5 shrink-0 text-caqui" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-storm-dark">{rotuloUnidade(u)}
                      {u.id === opm?.id && <span className="ml-2 text-xs font-normal text-emerald-700">(trabalhando nesta)</span>}
                      {u.id === sessao?.lotacaoId && <span className="ml-2 text-xs font-normal text-caqui-claro">(sua lotação)</span>}</p>
                    <p className="truncate text-xs text-storm">{u.sigla ? u.nome_oficial : ""}{u.cidade_uf ? ` • ${u.cidade_uf}` : ""}{filhos(u.id) ? ` • ${filhos(u.id)} subordinada(s)` : ""}</p>
                  </div>
                  <Selo cor={COR_TIPO[u.tipo]}>{NOME_TIPO[u.tipo]}</Selo>
                  {u.id !== opm?.id && (
                    <Botao data-testid={`trabalhar-${u.id}`} variante="secundario" className="!py-1.5" icone={<LogIn className="size-4" />} onClick={() => trabalhar(u)}>Trabalhar nesta</Botao>
                  )}
                  {dev && (
                    <button className="rounded-lg p-2 text-storm hover:bg-caqui-50" title="Mover para outro grande comando" aria-label={`Mover ${rotuloUnidade(u)}`}
                      onClick={() => setMover({ u, superior: u.parent_id ?? "", tipo: u.tipo })}>
                      <ArrowRightLeft className="size-4" />
                    </button>
                  )}
                  {dev && u.id !== opm?.id && (
                    <button className="rounded-lg p-2 text-red-700 hover:bg-red-50" title="Remover unidade (somente se estiver vazia)" aria-label={`Remover ${rotuloUnidade(u)}`}
                      onClick={() => remover(u)}>
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 rounded-lg bg-fundo p-3 text-xs text-storm">
            O grande comando vê os dados e as estatísticas das subordinadas (só leitura); fotos, anexos e documentos ficam com cada unidade.
            O Administrador também opera nas subordinadas: escolha a unidade no topo da tela ou em “Trabalhar nesta”.
            {!dev && " Para mudar uma unidade de grande comando, procure o Desenvolvedor do sistema."}
          </p>
        </Cartao>

        <div className="space-y-5">
        <Cartao titulo="Criar unidade" sub="Já nasce vinculada à unidade superior escolhida">
          <form onSubmit={criar} className="space-y-3">
            <Campo rotulo="Nome oficial"><Entrada required value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder="Ex.: Companhia Independente de Policiamento Rodoviário" /></Campo>
            <Campo rotulo="Sigla"><Entrada value={novo.sigla} onChange={(e) => setNovo({ ...novo, sigla: e.target.value })} placeholder="Ex.: CIPRv/BRUMADO" /></Campo>
            <Campo rotulo="Tipo">
              <Selecao value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as Tipo, superior: novo.superior || comandos[0]?.id || "" })}>
                {tiposPermitidos.map((t) => <option key={t} value={t}>{NOME_TIPO[t]}</option>)}
              </Selecao>
            </Campo>
            {novo.tipo === "comando" ? (
              <p className="rounded-lg bg-fundo p-3 text-xs text-storm">Grande comando não tem unidade superior.</p>
            ) : (
              <Campo rotulo="Grande comando (superior)">
                <Selecao required value={novo.superior} onChange={(e) => setNovo({ ...novo, superior: e.target.value })}>
                  {!comandos.length && <option value="">Nenhum grande comando cadastrado</option>}
                  {comandos.map((u) => <option key={u.id} value={u.id}>{rotuloUnidade(u)}</option>)}
                </Selecao>
              </Campo>
            )}
            <Botao type="submit" className="w-full" carregando={enviando} icone={<Plus className="size-4" />}>Criar unidade</Botao>
            <p className="text-xs text-caqui-claro">Postos/graduações, setores e tipos de afastamento padrão são criados automaticamente.
              Depois, trabalhe na nova unidade para completar as Configurações e criar o Comandante, o Chefe da Seção e os demais usuários.</p>
            {modo === "demo" && <p className="text-xs text-amber-800">A demonstração tem uma única unidade.</p>}
          </form>
        </Cartao>
        {dev && <IconeSistemaCard />}
        </div>
      </div>

      <Modal aberto={!!mover} aoFechar={() => setMover(null)} titulo={`Mover ${mover ? rotuloUnidade(mover.u) : ""}`} largura="max-w-md"
        rodape={<><Botao variante="secundario" onClick={() => setMover(null)}>Cancelar</Botao><Botao onClick={confirmarMover}>Salvar vínculo</Botao></>}>
        {mover && (
          <div className="space-y-3">
            <Campo rotulo="Tipo">
              <Selecao value={mover.tipo} onChange={(e) => setMover({ ...mover, tipo: e.target.value as Tipo })}>
                {(Object.keys(NOME_TIPO) as Tipo[]).map((t) => <option key={t} value={t}>{NOME_TIPO[t]}</option>)}
              </Selecao>
            </Campo>
            {mover.tipo !== "comando" && (
              <Campo rotulo="Grande comando (superior)">
                <Selecao value={mover.superior} onChange={(e) => setMover({ ...mover, superior: e.target.value })}>
                  <option value="">Nenhum (unidade independente)</option>
                  {comandos.filter((u) => u.id !== mover.u.id).map((u) => <option key={u.id} value={u.id}>{rotuloUnidade(u)}</option>)}
                </Selecao>
              </Campo>
            )}
            <p className="text-xs text-storm">Quem estava trabalhando nesta unidade a partir de outro comando volta para a própria lotação.</p>
          </div>
        )}
      </Modal>
    </>
  );
}
