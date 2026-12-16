import type { WaitInfo } from "./logic";

export function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d ?? ""}.${m ?? ""}.${y ?? ""}`;
}

export function fmtDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function fmtWait(info: WaitInfo): string {
  switch (info.kind) {
    case "none":
      return "—";
    case "no_data":
      return "Нет данных";
    case "waiting":
      return `${info.days} дн. ожидания`;
    case "fixed":
      return `${info.days} дн.`;
  }
}
