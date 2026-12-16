import { toRegMap, waitInfo, type Reg } from "./logic";
import { TASK_IDS, TASKS } from "./tasks";

export interface CsvStudent {
  id: string;
  full_name: string;
  cohort_id: string | null;
  cohort_name: string;
  regs: readonly Reg[];
}

const HEADER = [
  "student_id",
  "student_name",
  "cohort_id",
  "cohort_name",
  "task_id",
  "task_name",
  "status",
  "submitted_on",
  "submitted_unknown",
  "completed_on",
  "completed_unknown",
  "days",
  "updated_at",
  "gewerbe_method",
  "office",
  "ust_requested_in_fragebogen",
  "ust_separate_request_date",
];

function cell(value: string | number | boolean | null): string {
  if (value == null) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text) && typeof value === "string") text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Одна строка на каждую из семи задач каждого ученика. Неизвестные сроки остаются пустыми. */
export function buildCsv(students: readonly CsvStudent[], today: string): string {
  const lines = [HEADER.join(";")];
  for (const student of students) {
    const map = toRegMap(student.regs);
    for (const id of TASK_IDS) {
      const reg = map[id];
      const info = waitInfo(reg, today);
      const days = info.kind === "waiting" || info.kind === "fixed" ? info.days : null;
      lines.push(
        [
          student.id,
          student.full_name,
          student.cohort_id,
          student.cohort_name,
          id,
          TASKS[id].title,
          reg.status,
          reg.submitted_on,
          reg.submitted_unknown,
          reg.completed_on,
          reg.completed_unknown,
          days,
          reg.updated_at,
          id === "gewerbe" ? reg.gewerbe_method : null,
          reg.office,
          id === "fragebogen" ? reg.ust_requested : null,
          id === "ust_id" && reg.start_source === "separate" ? reg.submitted_on : null,
        ]
          .map(cell)
          .join(";"),
      );
    }
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export async function deliverFile(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
