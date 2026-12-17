import { TASK_IDS, TASKS, type Status, type TaskId } from "./tasks";

export interface Reg {
  task_id: TaskId;
  status: Status;
  submitted_on: string | null;
  submitted_unknown: boolean;
  completed_on: string | null;
  completed_unknown: boolean;
  gewerbe_method: string | null;
  office: string | null;
  ust_requested: boolean | null;
  start_source: string | null;
  updated_at: string | null;
}

export type RegMap = Record<TaskId, Reg>;

export function emptyReg(task_id: TaskId): Reg {
  return {
    task_id,
    status: "not_started",
    submitted_on: null,
    submitted_unknown: false,
    completed_on: null,
    completed_unknown: false,
    gewerbe_method: null,
    office: null,
    ust_requested: null,
    start_source: null,
    updated_at: null,
  };
}

/** Все семь задач ученика; для отсутствующих записей — «Не начато». */
export function toRegMap(rows: readonly Reg[]): RegMap {
  const map = {} as RegMap;
  for (const id of TASK_IDS) map[id] = emptyReg(id);
  for (const row of rows) map[row.task_id] = row;
  return map;
}

/** Сегодняшняя дата по времени Германии, ГГГГ-ММ-ДД. */
export function berlinToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export type WaitInfo =
  | { kind: "none" }
  | { kind: "no_data" }
  | { kind: "waiting"; days: number }
  | { kind: "fixed"; days: number };

/** Дни ожидания идут только при статусе «Ожидаю ответ»; у завершённых остаётся зафиксированная длительность. */
export function waitInfo(reg: Reg, today: string): WaitInfo {
  if (reg.status === "done") {
    if (reg.submitted_on && reg.completed_on) {
      return { kind: "fixed", days: daysBetween(reg.submitted_on, reg.completed_on) };
    }
    return { kind: "no_data" };
  }
  if (reg.status !== "waiting") return { kind: "none" };
  if (reg.submitted_on) return { kind: "waiting", days: daysBetween(reg.submitted_on, today) };
  if (reg.submitted_unknown) return { kind: "no_data" };
  return { kind: "none" };
}

export function isLongWait(reg: Reg, today: string, thresholdDays: number | null): boolean {
  if (thresholdDays == null) return false;
  const info = waitInfo(reg, today);
  return info.kind === "waiting" && info.days >= thresholdDays;
}

/** Прогресс = завершённые применимые / все применимые; «Не требуется» исключается. */
export function progress(map: RegMap): { done: number; applicable: number } {
  let done = 0;
  let applicable = 0;
  for (const id of TASK_IDS) {
    const status = map[id].status;
    if (status === "not_required") continue;
    applicable += 1;
    if (status === "done") done += 1;
  }
  return { done, applicable };
}

export function validateReg(reg: Reg, today: string): string | null {
  const task = TASKS[reg.task_id];
  if (reg.status === "not_required" && !task.optional) {
    return "Статус «Не требуется» доступен только для условных задач.";
  }
  if (reg.submitted_on && reg.submitted_on > today) return "Дата подачи не может быть в будущем.";
  if (reg.completed_on && reg.completed_on > today) {
    return "Дата завершения не может быть в будущем.";
  }
  if (reg.submitted_on && reg.completed_on && reg.completed_on < reg.submitted_on) {
    return "Дата завершения не может быть раньше даты подачи.";
  }
  const hasStart = Boolean(reg.submitted_on) || reg.submitted_unknown;
  const hasEnd = Boolean(reg.completed_on) || reg.completed_unknown;
  if (reg.status === "waiting" && !hasStart) {
    return reg.task_id === "steuernummer"
      ? "Сначала укажите дату отправки Fragebogen или отметьте «Дата неизвестна»."
      : "Укажите дату подачи или отметьте «Дата неизвестна».";
  }
  if (reg.status === "done") {
    if (!hasEnd) return "Укажите дату завершения или отметьте «Дата неизвестна».";
    if (!hasStart && !task.startOptional) {
      return reg.task_id === "steuernummer"
        ? "Сначала укажите дату отправки Fragebogen или отметьте «Дата неизвестна»."
        : "Укажите дату подачи или отметьте «Дата неизвестна».";
    }
  }
  return null;
}

export const GEWERBE_METHODS = ["offline", "online", "unknown"] as const;
export type GewerbeMethod = (typeof GEWERBE_METHODS)[number];
export const GEWERBE_METHOD_LABELS: Record<GewerbeMethod, string> = {
  offline: "Офлайн",
  online: "Онлайн",
  unknown: "Неизвестно",
};

function isStarted(status: Status): boolean {
  return status === "in_progress" || status === "waiting" || status === "done";
}

/**
 * «Неизвестно» как способ подачи Gewerbe разрешено только старым регистрациям:
 * сохранённым раньше без способа или поданным в неизвестную дату.
 */
export function gewerbeUnknownAllowed(saved: Reg, edited: Reg): boolean {
  const savedWithoutMethod =
    isStarted(saved.status) && (saved.gewerbe_method == null || saved.gewerbe_method === "unknown");
  return savedWithoutMethod || edited.submitted_unknown;
}

/** Способ подачи Gewerbe обязателен, как только регистрация начата. */
export function validateGewerbeMethod(saved: Reg, edited: Reg): string | null {
  if (edited.task_id !== "gewerbe" || !isStarted(edited.status)) return null;
  const method = edited.gewerbe_method;
  if (method === "offline" || method === "online") return null;
  if (method === "unknown" && gewerbeUnknownAllowed(saved, edited)) return null;
  return gewerbeUnknownAllowed(saved, edited)
    ? "Укажите способ подачи: офлайн, онлайн или «Неизвестно»."
    : "Укажите способ подачи: офлайн или онлайн.";
}

function isOpen(status: Status): boolean {
  return status === "not_started" || status === "in_progress" || status === "waiting";
}

function sentInfo(fragebogen: Reg): { date: string | null; has: boolean } {
  if (fragebogen.status !== "done") return { date: null, has: false };
  return {
    date: fragebogen.completed_on,
    has: Boolean(fragebogen.completed_on) || fragebogen.completed_unknown,
  };
}

/** Убирает даты, которые не относятся к выбранному статусу. */
function normalizeForStatus(reg: Reg): Reg {
  const next = { ...reg };
  if (next.submitted_unknown) next.submitted_on = null;
  if (next.completed_unknown) next.completed_on = null;
  if (next.status !== "done") {
    next.completed_on = null;
    next.completed_unknown = false;
  }
  if (next.status === "not_required") {
    next.submitted_on = null;
    next.submitted_unknown = false;
    next.start_source = null;
  }
  if (next.status === "not_started") {
    const auto = next.task_id === "steuernummer" || next.start_source === "fragebogen";
    if (!auto) {
      next.submitted_on = null;
      next.submitted_unknown = false;
      next.start_source = null;
    }
  }
  return next;
}

/** Дата отправки Fragebogen переносится в начало ожидания Steuernummer и USt-IdNr. */
function syncFromFragebogen(map: RegMap): RegMap {
  const fragebogen = map.fragebogen;
  const sent = sentInfo(fragebogen);

  const st = { ...map.steuernummer };
  if (sent.has) {
    st.submitted_on = sent.date;
    st.submitted_unknown = !sent.date;
    if (st.status === "not_started" || st.status === "in_progress") st.status = "waiting";
  } else {
    st.submitted_on = null;
    if (st.status === "waiting" && !st.submitted_unknown) st.status = "not_started";
  }

  const ust = { ...map.ust_id };
  const follows = ust.start_source === "fragebogen";
  const canFollow = follows || (ust.start_source !== "separate" && isOpen(ust.status));
  if (sent.has && fragebogen.ust_requested === true && canFollow) {
    ust.submitted_on = sent.date;
    ust.submitted_unknown = !sent.date;
    ust.start_source = "fragebogen";
    if (ust.status === "not_started" || ust.status === "in_progress") ust.status = "waiting";
  } else if (follows) {
    ust.submitted_on = null;
    ust.submitted_unknown = false;
    ust.start_source = null;
    if (ust.status === "waiting") ust.status = "not_started";
  }

  return { ...map, steuernummer: st, ust_id: ust };
}

const COMPARED: readonly (keyof Reg)[] = [
  "status",
  "submitted_on",
  "submitted_unknown",
  "completed_on",
  "completed_unknown",
  "gewerbe_method",
  "office",
  "ust_requested",
  "start_source",
];

function sameReg(a: Reg, b: Reg): boolean {
  return COMPARED.every((key) => a[key] === b[key]);
}

export type SaveResult = { ok: true; rows: Reg[] } | { ok: false; error: string };

/** Готовит изменённые строки к сохранению: нормализация, автоперенос дат, проверка. */
export function prepareSave(current: RegMap, edited: Reg, today: string): SaveResult {
  let next = normalizeForStatus(edited);
  const prev = current[next.task_id];

  if (next.task_id === "ust_id" && next.status !== "not_required") {
    const startChanged =
      next.submitted_on !== prev.submitted_on || next.submitted_unknown !== prev.submitted_unknown;
    if (startChanged) {
      next = {
        ...next,
        start_source: next.submitted_on || next.submitted_unknown ? "separate" : null,
      };
    }
  }
  if (next.task_id === "steuernummer") {
    const sent = sentInfo(current.fragebogen);
    if (sent.date) next = { ...next, submitted_on: sent.date, submitted_unknown: false };
  }

  const methodError = validateGewerbeMethod(prev, next);
  if (methodError) return { ok: false, error: methodError };

  let map: RegMap = { ...current, [next.task_id]: next };
  if (next.task_id === "fragebogen") map = syncFromFragebogen(map);

  const rows: Reg[] = [];
  for (const id of TASK_IDS) {
    const row = map[id];
    if (sameReg(current[id], row)) continue;
    const error = validateReg(row, today);
    if (error) {
      return {
        ok: false,
        error: id === next.task_id ? error : `${TASKS[id].short}: ${error}`,
      };
    }
    rows.push(row);
  }
  return { ok: true, rows };
}
