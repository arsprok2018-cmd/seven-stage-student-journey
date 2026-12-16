export const TASK_IDS = [
  "gewerbe",
  "elster",
  "fragebogen",
  "steuernummer",
  "ust_id",
  "eori",
  "lucid",
] as const;
export type TaskId = (typeof TASK_IDS)[number];

export const STATUSES = ["not_started", "in_progress", "waiting", "done", "not_required"] as const;
export type Status = (typeof STATUSES)[number];

export interface TaskDef {
  id: TaskId;
  title: string;
  short: string;
  startLabel: string;
  endLabel: string;
  /** «Не требуется» разрешено только для условных задач. */
  optional: boolean;
  /** Дата начала необязательна даже для завершённой задачи. */
  startOptional: boolean;
}

export const TASKS: Record<TaskId, TaskDef> = {
  gewerbe: {
    id: "gewerbe",
    title: "Gewerbeanmeldung",
    short: "Gewerbe",
    startLabel: "Дата подачи заявления",
    endLabel: "Дата получения Gewerbeschein",
    optional: false,
    startOptional: false,
  },
  elster: {
    id: "elster",
    title: "ELSTER",
    short: "ELSTER",
    startLabel: "Дата создания аккаунта / подачи регистрации",
    endLabel: "Дата активации аккаунта",
    optional: false,
    startOptional: false,
  },
  fragebogen: {
    id: "fragebogen",
    title: "Fragebogen zur steuerlichen Erfassung",
    short: "Fragebogen",
    startLabel: "Дата начала заполнения (необязательно)",
    endLabel: "Дата отправки анкеты",
    optional: false,
    startOptional: true,
  },
  steuernummer: {
    id: "steuernummer",
    title: "Steuernummer",
    short: "St.-Nr.",
    startLabel: "Дата отправки Fragebogen",
    endLabel: "Дата фактического получения номера",
    optional: false,
    startOptional: false,
  },
  ust_id: {
    id: "ust_id",
    title: "Umsatzsteuer-ID (USt-IdNr.)",
    short: "USt-IdNr.",
    startLabel: "Дата запроса номера",
    endLabel: "Дата фактического получения номера",
    optional: true,
    startOptional: false,
  },
  eori: {
    id: "eori",
    title: "EORI-Nummer",
    short: "EORI",
    startLabel: "Дата подачи заявления",
    endLabel: "Дата получения номера",
    optional: true,
    startOptional: false,
  },
  lucid: {
    id: "lucid",
    title: "LUCID",
    short: "LUCID",
    startLabel: "Дата подачи / завершения регистрации в реестре",
    endLabel: "Дата получения регистрационного номера",
    optional: false,
    startOptional: false,
  },
};

export const STATUS_LABELS: Record<Status, string> = {
  not_started: "Не начато",
  in_progress: "В процессе",
  waiting: "Ожидаю ответ",
  done: "Завершено",
  not_required: "Не требуется",
};

export function isTaskId(value: unknown): value is TaskId {
  return typeof value === "string" && (TASK_IDS as readonly string[]).includes(value);
}
