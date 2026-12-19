import { useRef, useState } from "react";
import { ImageUp, RotateCcw } from "lucide-react";
import { useApp } from "@/context/AppData";
import { backend } from "@/lib/backend";
import { gerarIconesSistema, type IconesSistema } from "@/lib/imagem";
import { ICONE_PADRAO, carregarIconeSistema, useConfigSistema } from "@/lib/iconeSistema";
import { Botao, Cartao, confirmar } from "./ui";

/** Desenvolvedor: troca o ícone da tela de login, da aba do navegador e do aplicativo instalado. */
export function IconeSistemaCard() {
  const { toast } = useApp();
  const config = useConfigSistema();
  const entrada = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<{ icones: IconesSistema; urls: Record<keyof IconesSistema, string> } | null>(null);
  const [salvando, setSalvando] = useState(false);

  const escolher = async (f: File | undefined) => {
    if (!f) return;
    try {
      const icones = await gerarIconesSistema(f);
      const urls = Object.fromEntries(Object.entries(icones).map(([k, b]) => [k, URL.createObjectURL(b)])) as Record<keyof IconesSistema, string>;
      setPrevia({ icones, urls });
    } catch (e) { toast((e as Error).message, "erro"); }
    if (entrada.current) entrada.current.value = "";
  };
  const salvar = async (icones: IconesSistema | null) => {
    setSalvando(true);
    try {
      await backend.definirIconeSistema(icones);
      await carregarIconeSistema(true);
      setPrevia(null);
      toast(icones ? "Ícone do sistema atualizado." : "Ícone padrão restaurado.");
    } catch (e) { toast((e as Error).message, "erro"); }
    setSalvando(false);
  };
  const atual = config?.icone_512 || ICONE_PADRAO;

  return (
    <Cartao titulo="Ícone do sistema" sub="Tela de login, aba do navegador e aplicativo instalado">
      <div className="space-y-3">
        <div className="flex items-end gap-4">
          {previa ? (
            <>
              <Figura src={previa.urls.i512} rotulo="Tela de login" grande />
              <Figura src={previa.urls.maskable} rotulo="Android" redondo />
              <Figura src={previa.urls.apple} rotulo="iPhone" arredondado />
            </>
          ) : <Figura src={atual} rotulo={config?.icone_512 ? "Atual" : "Atual (padrão)"} grande />}
        </div>
        <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" data-testid="icone-arquivo"
          onChange={(e) => escolher(e.target.files?.[0])} />
        {previa ? (
          <div className="flex gap-2">
            <Botao variante="secundario" className="flex-1" onClick={() => setPrevia(null)}>Cancelar</Botao>
            <Botao className="flex-1" carregando={salvando} onClick={() => salvar(previa.icones)}>Salvar ícone</Botao>
          </div>
        ) : (
          <div className="flex gap-2">
            <Botao className="flex-1" icone={<ImageUp className="size-4" />} onClick={() => entrada.current?.click()}>Carregar imagem</Botao>
            {config?.icone_512 && (
              <Botao variante="secundario" icone={<RotateCcw className="size-4" />} carregando={salvando}
                onClick={() => { if (confirmar("Voltar ao escudo padrão do sistema?")) salvar(null); }}>Padrão</Botao>
            )}
          </div>
        )}
        <p className="text-xs text-caqui-claro">Use uma imagem quadrada de pelo menos 512×512 (PNG com fundo transparente ou SVG). Vale para todas as unidades.
          Quem já instalou o aplicativo pode precisar removê-lo e instalar de novo para ver o novo ícone.</p>
      </div>
    </Cartao>
  );
}

function Figura({ src, rotulo, grande, redondo, arredondado }: { src: string; rotulo: string; grande?: boolean; redondo?: boolean; arredondado?: boolean }) {
  return (
    <figure className="flex flex-col items-center gap-1">
      <img src={src} alt={`Ícone: ${rotulo}`} className={`${grande ? "size-20" : "size-12"} object-contain ${redondo ? "rounded-full" : arredondado ? "rounded-xl" : ""} ${redondo || arredondado ? "ring-1 ring-caqui-200" : ""}`} />
      <figcaption className="text-[10px] text-storm">{rotulo}</figcaption>
    </figure>
  );
}
