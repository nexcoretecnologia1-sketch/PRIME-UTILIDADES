import { Copy, MessageCircle, RefreshCw } from "lucide-react";
import { useApp } from "@/context/AppData";
import { urlPublica } from "@/lib/url";
import { Botao, Cartao, Chave, Entrada, confirmar } from "@/components/ui";

/** Link do Portal do PM: visível a todos os usuários; ativar/desativar e gerar novo link só para quem configura a OPM. */
export function PainelPortal() {
  const { opm, salvarOpm, toast, pode } = useApp();
  const gerir = pode("configurar");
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
        {gerir ? (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-fundo p-3">
          <Chave rotulo={opm.portal_ativo ? "Portal ativo" : "Portal desativado"} marcado={opm.portal_ativo} onChange={(v) => salvarOpm({ portal_ativo: v })} />
          <Botao variante="perigo" className="!py-1.5" icone={<RefreshCw className="size-4" />} onClick={async () => {
            if (!confirmar("Gerar novo link? O link anterior deixará de funcionar imediatamente.")) return;
            const b = crypto.getRandomValues(new Uint8Array(12));
            await salvarOpm({ portal_token: [...b].map((x) => x.toString(16).padStart(2, "0")).join("") });
            toast("Novo link gerado.");
          }}>Gerar novo link</Botao>
        </div>
        ) : (
        <p className="mt-5 rounded-xl bg-fundo p-3 text-sm text-storm">
          {opm.portal_ativo ? "Portal ativo." : "Portal desativado pelo Administrador: o link não abre até ser reativado."}
          {" "}Ativar, desativar ou gerar novo link é feito pelo Administrador em Configurações.
        </p>
        )}
      </Cartao>
      <Cartao titulo="Mensagem sugerida">
        <pre className="whitespace-pre-wrap rounded-xl bg-[#e7f6ec] p-4 font-sans text-sm text-storm-dark">{msg}</pre>
        <p className="mt-3 text-xs text-caqui-claro">Os envios entram como “Aguardando Conferência RH” no Pecúlio, já posicionados na ordem hierárquica. O gestor aprova com 1 clique.</p>
      </Cartao>
    </div>
  );
}
