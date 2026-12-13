// Cálculo de períodos no fuso de São Paulo (UTC-3, sem horário de verão desde 2019).
const OFFSET = "-03:00";

export type PeriodKey = "hoje" | "7d" | "mes" | "ano" | "custom";

function spToday() {
  // YYYY-MM-DD no fuso de São Paulo
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const isYmd = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function resolvePeriod(period?: string, from?: string, to?: string) {
  const today = spToday();
  let start = today;
  let end = today; // inclusivo
  let key: PeriodKey = "hoje";
  switch (period) {
    case "7d":
      key = "7d";
      start = addDays(today, -6);
      break;
    case "mes":
      key = "mes";
      start = `${today.slice(0, 7)}-01`;
      break;
    case "ano":
      key = "ano";
      start = `${today.slice(0, 4)}-01-01`;
      break;
    case "custom":
      key = "custom";
      start = isYmd(from) ? from! : today;
      end = isYmd(to) ? to! : today;
      if (end < start) [start, end] = [end, start];
      break;
  }
  return {
    key,
    start,
    end,
    startIso: new Date(`${start}T00:00:00${OFFSET}`).toISOString(),
    endIso: new Date(`${addDays(end, 1)}T00:00:00${OFFSET}`).toISOString(), // exclusivo
  };
}
