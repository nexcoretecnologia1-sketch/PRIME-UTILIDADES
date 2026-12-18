import { backend } from "./backend";
import { DOMINIO_OFICIAL } from "./marca";

export { DOMINIO_OFICIAL };
/** Base dos links públicos. No modo demonstração (dados locais do navegador) usa o endereço aberto. */
export function urlPublica(caminho = ""): string {
  const base = backend.modo === "demo" ? location.origin : DOMINIO_OFICIAL;
  return `${base}${caminho}`;
}
