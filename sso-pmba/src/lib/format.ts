// Datas, máscaras, tempo de serviço e números por extenso (pt-BR)

export const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
export const MESES_CURTOS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

/** Converte "AAAA-MM-DD" em Date local (sem deslocamento de fuso). */
export function parseISO(d: string | null | undefined): Date | null {
  if (!d) return null;
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  if (!y || !m || !day) return null;
  return new Date(y, m - 1, day);
}

export function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function hojeISO(): string {
  return toISO(new Date());
}

export function addDias(iso: string, dias: number): string {
  const d = parseISO(iso)!;
  d.setDate(d.getDate() + dias);
  return toISO(d);
}

export function diffDias(aISO: string, bISO: string): number {
  const a = parseISO(aISO)!, b = parseISO(bISO)!;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function fmtData(d: string | null | undefined): string {
  const x = parseISO(d ?? null);
  if (!x) return "—";
  return x.toLocaleDateString("pt-BR");
}

export function fmtDataHora(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.toLocaleDateString("pt-BR")} ${x.toLocaleTimeString("pt-BR")}`;
}

export function dataExtenso(d: Date = new Date()): string {
  return `${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`;
}

export function soDigitos(s: string | null | undefined): string {
  return (s ?? "").replace(/\D/g, "");
}

export function fmtCPF(s: string | null | undefined): string {
  const d = soDigitos(s).slice(0, 11);
  if (d.length !== 11) return s ?? "";
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Matrícula PMBA: 9 dígitos, exibida como 30.490.085-7. Outros tamanhos (ex.: funcionário civil) saem como estão. */
export function fmtMatricula(m: string | null | undefined): string {
  const d = soDigitos(m);
  return d.length === 9 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}-${d[8]}` : (m ?? "");
}
/** Máscara enquanto digita (até 9 dígitos: 30.490.085-7). */
export function mascaraMatricula(v: string): string {
  const d = soDigitos(v);
  if (d.length > 9) return d;   // funcionário civil com matrícula de outro tamanho
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
}
/** Policial militar: exatamente 9 dígitos. Funcionário civil: de 3 a 15 dígitos. */
export function matriculaValida(m: string | null | undefined, civil = false): boolean {
  const n = soDigitos(m).length;
  return civil ? n >= 3 && n <= 15 : n === 9;
}

export function mascaraCPF(v: string): string {
  const d = soDigitos(v).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

export function mascaraTelefone(v: string): string {
  const d = soDigitos(v).slice(0, 11);
  if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
}

export function cpfValido(cpf: string): boolean {
  const d = soDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const calc = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

/** Diferença em anos, meses e dias (contagem civil). */
export function tempoEntre(inicioISO: string, fim: Date = new Date()) {
  const ini = parseISO(inicioISO)!;
  let anos = fim.getFullYear() - ini.getFullYear();
  let meses = fim.getMonth() - ini.getMonth();
  let dias = fim.getDate() - ini.getDate();
  if (dias < 0) {
    meses -= 1;
    dias += new Date(fim.getFullYear(), fim.getMonth(), 0).getDate();
  }
  if (meses < 0) {
    anos -= 1;
    meses += 12;
  }
  const totalDias = Math.floor((fim.getTime() - ini.getTime()) / 86400000);
  return { anos, meses, dias, totalDias };
}

export function idade(nascISO: string | null): number | null {
  if (!nascISO) return null;
  return tempoEntre(nascISO).anos;
}

const UNID = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
  "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CEN = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

export function numeroExtenso(n: number): string {
  if (n < 20) return UNID[n];
  if (n < 100) return DEZ[Math.floor(n / 10)] + (n % 10 ? " e " + UNID[n % 10] : "");
  if (n === 100) return "cem";
  if (n < 1000) return CEN[Math.floor(n / 100)] + (n % 100 ? " e " + numeroExtenso(n % 100) : "");
  if (n < 1_000_000) {
    const mil = Math.floor(n / 1000), resto = n % 1000;
    const pre = mil === 1 ? "mil" : numeroExtenso(mil) + " mil";
    if (!resto) return pre;
    return pre + (resto < 100 || resto % 100 === 0 ? " e " : " ") + numeroExtenso(resto);
  }
  return String(n);
}

function parte(n: number, sing: string, plur: string) {
  return `${String(n).padStart(2, "0")} (${numeroExtenso(n)}) ${n === 1 ? sing : plur}`;
}

export function tempoServicoExtenso(admissaoISO: string | null, ate: Date = new Date()): string {
  if (!admissaoISO) return "—";
  const t = tempoEntre(admissaoISO, ate);
  return `${parte(t.anos, "ano", "anos")}, ${parte(t.meses, "mês", "meses")} e ${parte(t.dias, "dia", "dias")}, ` +
    `perfazendo o total de ${t.totalDias.toLocaleString("pt-BR")} (${numeroExtenso(t.totalDias)}) dias`;
}

export function tempoServicoCurto(admissaoISO: string | null): string {
  if (!admissaoISO) return "—";
  const t = tempoEntre(admissaoISO);
  return `${t.anos}a ${t.meses}m ${t.dias}d`;
}

export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
}

export function uid(): string {
  return crypto.randomUUID();
}

/** Primeiro e último dia de um mês "AAAA-MM". */
export function limitesMes(mesRef: string): { inicio: string; fim: string } {
  const [y, m] = mesRef.split("-").map(Number);
  return { inicio: toISO(new Date(y, m - 1, 1)), fim: toISO(new Date(y, m, 0)) };
}

export function sobrepoe(aIni: string, aFim: string | null, bIni: string, bFim: string): boolean {
  return aIni <= bFim && (aFim ?? "9999-12-31") >= bIni;
}
