import { describe, expect, it } from "vitest";

import { buildCsv } from "@/lib/tracker/csv";
import {
  emptyReg,
  isLongWait,
  prepareSave,
  progress,
  toRegMap,
  validateReg,
  waitInfo,
  type Reg,
} from "@/lib/tracker/logic";

const TODAY = "2027-02-11";
const reg = (task_id: Reg["task_id"], patch: Partial<Reg> = {}): Reg => ({ ...emptyReg(task_id), ...patch });

describe("дни ожидания", () => {
  it("считает календарные дни с даты подачи для незавершённого заявления", () => {
    const r = reg("steuernummer", { status: "waiting", submitted_on: "2027-01-08" });
    expect(waitInfo(r, TODAY)).toEqual({ kind: "waiting", days: 34 });
    expect(waitInfo(r, "2027-02-12")).toEqual({ kind: "waiting", days: 35 });
  });

  it("фиксирует длительность после получения документа", () => {
    const r = reg("steuernummer", { status: "done", submitted_on: "2027-01-13", completed_on: "2027-02-02" });
    expect(waitInfo(r, TODAY)).toEqual({ kind: "fixed", days: 20 });
    expect(waitInfo(r, "2027-06-01")).toEqual({ kind: "fixed", days: 20 });
  });

  it("выводит «Нет данных», если дата неизвестна", () => {
    expect(waitInfo(reg("gewerbe", { status: "done", submitted_unknown: true, completed_on: "2027-01-12" }), TODAY)).toEqual({
      kind: "no_data",
    });
    expect(waitInfo(reg("gewerbe", { status: "waiting", submitted_unknown: true }), TODAY)).toEqual({ kind: "no_data" });
  });

  it("коррекция ошибочной даты пересчитывает срок", () => {
    const base = reg("gewerbe", { status: "done", submitted_on: "2027-01-12", completed_on: "2027-01-12" });
    expect(waitInfo(base, TODAY)).toEqual({ kind: "fixed", days: 0 });
    expect(waitInfo({ ...base, completed_on: "2027-01-15" }, TODAY)).toEqual({ kind: "fixed", days: 3 });
  });

  it("выделяет длительное ожидание по порогу только для незавершённых", () => {
    const waiting = reg("ust_id", { status: "waiting", submitted_on: "2027-01-08" });
    expect(isLongWait(waiting, TODAY, 28)).toBe(true);
    expect(isLongWait(waiting, "2027-02-04", 28)).toBe(false);
    expect(isLongWait(waiting, TODAY, null)).toBe(false);
    expect(isLongWait({ ...waiting, status: "done", completed_on: "2027-02-10" }, TODAY, 28)).toBe(false);
  });
});

describe("проверка дат", () => {
  it("не допускает завершение раньше подачи и будущие даты", () => {
    expect(validateReg(reg("gewerbe", { status: "done", submitted_on: "2027-01-12", completed_on: "2027-01-10" }), TODAY)).toMatch(
      /раньше/,
    );
    expect(validateReg(reg("gewerbe", { status: "waiting", submitted_on: "2027-02-12" }), TODAY)).toMatch(/будущем/);
  });

  it("требует даты для соответствующих статусов, но принимает «Дата неизвестна»", () => {
    expect(validateReg(reg("elster", { status: "waiting" }), TODAY)).not.toBeNull();
    expect(validateReg(reg("elster", { status: "done", submitted_on: "2027-01-05" }), TODAY)).not.toBeNull();
    expect(validateReg(reg("elster", { status: "done", submitted_unknown: true, completed_unknown: true }), TODAY)).toBeNull();
    expect(validateReg(reg("fragebogen", { status: "done", completed_on: "2027-01-20" }), TODAY)).toBeNull();
  });

  it("«Не требуется» только для условных задач", () => {
    expect(validateReg(reg("eori", { status: "not_required" }), TODAY)).toBeNull();
    expect(validateReg(reg("gewerbe", { status: "not_required" }), TODAY)).not.toBeNull();
  });
});

describe("прогресс", () => {
  it("исключает «Не требуется» и не считает незаполненное завершённым", () => {
    const map = toRegMap([
      reg("gewerbe", { status: "done", submitted_on: "2027-01-12", completed_on: "2027-01-12" }),
      reg("eori", { status: "not_required" }),
    ]);
    expect(progress(map)).toEqual({ done: 1, applicable: 6 });
  });
});

describe("отправка Fragebogen", () => {
  const sendFragebogen = (ust_requested: boolean) =>
    prepareSave(toRegMap([]), reg("fragebogen", { status: "done", completed_on: "2027-01-08", ust_requested }), TODAY);

  it("переносит дату в начало ожидания Steuernummer и USt-IdNr., если номер запрошен", () => {
    const result = sendFragebogen(true);
    if (!result.ok) throw new Error(result.error);
    const map = toRegMap(result.rows);
    expect(map.steuernummer).toMatchObject({ status: "waiting", submitted_on: "2027-01-08" });
    expect(map.ust_id).toMatchObject({ status: "waiting", submitted_on: "2027-01-08", start_source: "fragebogen" });
  });

  it("без запроса в анкете USt-IdNr. не начинает ожидание", () => {
    const result = sendFragebogen(false);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows.map((r) => r.task_id)).toEqual(["fragebogen", "steuernummer"]);
  });

  it("получение одного номера не завершает ожидание второго", () => {
    const sent = sendFragebogen(true);
    if (!sent.ok) throw new Error(sent.error);
    const map = toRegMap(sent.rows);
    const result = prepareSave(map, { ...map.steuernummer, status: "done", completed_on: "2027-02-02" }, TODAY);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ task_id: "steuernummer", status: "done" });
    expect(waitInfo(map.ust_id, TODAY)).toEqual({ kind: "waiting", days: 34 });
  });

  it("поздний запрос USt-IdNr. хранится с собственной датой и не меняется при правке анкеты", () => {
    const sent = sendFragebogen(false);
    if (!sent.ok) throw new Error(sent.error);
    let map = toRegMap(sent.rows);
    const later = prepareSave(map, { ...map.ust_id, status: "waiting", submitted_on: "2027-01-25" }, TODAY);
    if (!later.ok) throw new Error(later.error);
    expect(later.rows[0]).toMatchObject({ submitted_on: "2027-01-25", start_source: "separate" });
    map = { ...map, ust_id: later.rows[0]! };
    const fixed = prepareSave(map, { ...map.fragebogen, completed_on: "2027-01-10", ust_requested: true }, TODAY);
    if (!fixed.ok) throw new Error(fixed.error);
    const after = { ...map, ...toRegMapPartial(fixed.rows) };
    expect(after.steuernummer.submitted_on).toBe("2027-01-10");
    expect(after.ust_id.submitted_on).toBe("2027-01-25");
  });
});

function toRegMapPartial(rows: Reg[]): Partial<Record<Reg["task_id"], Reg>> {
  return Object.fromEntries(rows.map((r) => [r.task_id, r]));
}

describe("экспорт CSV", () => {
  it("содержит все семь задач ученика и не подставляет срок при неизвестной дате", () => {
    const csv = buildCsv(
      [
        {
          id: "s1",
          full_name: "А",
          cohort_id: "c1",
          cohort_name: "Январь 2027",
          regs: [reg("gewerbe", { status: "done", submitted_unknown: true, completed_on: "2027-01-12", gewerbe_method: "offline" })],
        },
      ],
      TODAY,
    );
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(8);
    const header = lines[0]!.replace("\uFEFF", "").split(";");
    const gewerbe = lines[1]!.split(";");
    expect(gewerbe[header.indexOf("status")]).toBe("done");
    expect(gewerbe[header.indexOf("completed_on")]).toBe("2027-01-12");
    expect(gewerbe[header.indexOf("days")]).toBe("");
    expect(gewerbe[header.indexOf("gewerbe_method")]).toBe("offline");
  });
});
