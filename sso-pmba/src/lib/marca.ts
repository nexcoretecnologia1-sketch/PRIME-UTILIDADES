/** Nome e sigla oficiais da aplicação. Cada unidade pode alterá-los em Configurações → Identificação. */
export const SISTEMA_SIGLA_PADRAO = "GPE";
export const SISTEMA_NOME_PADRAO = "Gestão de Pessoal e Efetivo";

/** Domínio oficial: links enviados (Portal, TV, votação, convites) e confirmação de e-mail usam este endereço. */
export const DOMINIO_OFICIAL = ((import.meta.env.VITE_URL_PUBLICA as string | undefined) || "https://gespef.com.br").replace(/\/+$/, "");
