import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { buildCsv, deliverFile } from "@/lib/tracker/csv";
import { fmtDate, fmtDateTime, fmtWait } from "@/lib/tracker/format";
import { berlinToday, isLongWait, progress, toRegMap, waitInfo, type Reg, type RegMap } from "@/lib/tracker/logic";
import {
  allNotesQuery,
  allProfilesQuery,
  allRegistrationsQuery,
  allRolesQuery,
  cohortsQuery,
  taskSettingsQuery,
  type CohortRow,
  type NoteRow,
  type ProfileRow,
} from "@/lib/tracker/queries";
import { TASK_IDS, TASKS, isTaskId, type TaskId } from "@/lib/tracker/tasks";
import { cn } from "@/lib/utils";

interface Search {
  cohort?: string;
  q?: string;
  task?: TaskId;
  long?: boolean;
}

export const Route = createFileRoute("/_authenticated/curator")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    const cohort = s["cohort"];
    const q = s["q"];
    const task = s["task"];
    if (typeof cohort === "string" && cohort) out.cohort = cohort;
    if (typeof q === "string" && q) out.q = q;
    if (isTaskId(task)) out.task = task;
    if (s["long"] === true || s["long"] === "true") out.long = true;
    return out;
  },
  beforeLoad: ({ context }) => {
    if (!context.isStaff) throw redirect({ to: "/tracker" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(allProfilesQuery),
      context.queryClient.ensureQueryData(allRolesQuery),
      context.queryClient.ensureQueryData(allRegistrationsQuery),
      context.queryClient.ensureQueryData(allNotesQuery),
      context.queryClient.ensureQueryData(cohortsQuery),
      context.queryClient.ensureQueryData(taskSettingsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Ученики · Krisele Трекер регистраций" },
      { name: "description", content: "Таблица куратора: статусы, даты и сроки ожидания всех учеников." },
      { property: "og:title", content: "Ученики · Krisele Трекер регистраций" },
      { property: "og:description", content: "Таблица куратора: статусы, даты и сроки ожидания всех учеников." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="p-6 text-sm text-destructive">Не удалось загрузить данные: {error instanceof Error ? error.message : "попробуйте обновить страницу"}</p>
  ),
  notFoundComponent: () => <p className="p-6 text-sm">Страница не найдена.</p>,
  component: CuratorPage,
});

interface StudentView {
  profile: ProfileRow;
  cohortName: string;
  regs: Reg[];
  map: RegMap;
  longTasks: TaskId[];
  lastUpdate: string | null;
}

const ALL = "all";
const NO_COHORT = "none";

function CuratorPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { userId } = Route.useRouteContext();
  const { data: profiles } = useSuspenseQuery(allProfilesQuery);
  const { data: roles } = useSuspenseQuery(allRolesQuery);
  const { data: registrations } = useSuspenseQuery(allRegistrationsQuery);
  const { data: notes } = useSuspenseQuery(allNotesQuery);
  const { data: cohorts } = useSuspenseQuery(cohortsQuery);
  const { data: settings } = useSuspenseQuery(taskSettingsQuery);
  const [expanded, setExpanded] = useState<string | null>(null);
  const today = berlinToday();

  const thresholds = useMemo(() => new Map(settings.map((s) => [s.task_id, s.long_wait_days])), [settings]);

  const students = useMemo<StudentView[]>(() => {
    const staff = new Set(roles.filter((r) => r.role !== "student").map((r) => r.user_id));
    const cohortNames = new Map(cohorts.map((c) => [c.id, c.name]));
    const byStudent = new Map<string, Reg[]>();
    for (const row of registrations as Reg[] & { student_id: string }[]) {
      const list = byStudent.get(row.student_id) ?? [];
      list.push(row);
      byStudent.set(row.student_id, list);
    }
    return profiles
      .filter((p) => !staff.has(p.id))
      .map((profile) => {
        const regs = byStudent.get(profile.id) ?? [];
        const map = toRegMap(regs);
        let lastUpdate: string | null = null;
        for (const r of regs) if (r.updated_at && (!lastUpdate || r.updated_at > lastUpdate)) lastUpdate = r.updated_at;
        return {
          profile,
          cohortName: profile.cohort_id ? (cohortNames.get(profile.cohort_id) ?? "—") : "Не выбран",
          regs,
          map,
          longTasks: TASK_IDS.filter((id) => isLongWait(map[id], today, thresholds.get(id) ?? null)),
          lastUpdate,
        };
      });
  }, [profiles, roles, registrations, cohorts, thresholds, today]);

  const visibleTasks: readonly TaskId[] = search.task ? [search.task] : TASK_IDS;
  const query = (search.q ?? "").trim().toLowerCase();
  const filtered = students.filter((s) => {
    if (search.cohort === NO_COHORT ? s.profile.cohort_id !== null : search.cohort && s.profile.cohort_id !== search.cohort) {
      return false;
    }
    if (query && !`${s.profile.full_name} ${s.profile.email ?? ""}`.toLowerCase().includes(query)) return false;
    if (search.long && !s.longTasks.some((id) => visibleTasks.includes(id))) return false;
    return true;
  });
  const longCount = students.filter((s) => s.longTasks.length > 0).length;

  function setSearch(patch: { [K in keyof Search]?: Search[K] | undefined }) {
    void navigate({
      to: ".",
      replace: true,
      search: (prev) => {
        const merged = { ...prev, ...patch };
        const out: Search = {};
        if (merged.cohort) out.cohort = merged.cohort;
        if (merged.q) out.q = merged.q;
        if (merged.task) out.task = merged.task;
        if (merged.long) out.long = true;
        return out;
      },
    });
  }

  function exportCsv() {
    const csv = buildCsv(
      students.map((s) => ({
        id: s.profile.id,
        full_name: s.profile.full_name,
        cohort_id: s.profile.cohort_id,
        cohort_name: s.profile.cohort_id ? s.cohortName : "",
        regs: s.regs,
      })),
      today,
    );
    void deliverFile(new Blob([csv], { type: "text/csv;charset=utf-8" }), `registrations-${today}.csv`);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ученики</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Всего: <span className="font-mono">{students.length}</span> · с длительным ожиданием:{" "}
            <span className="font-mono">{longCount}</span>
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv}>
          <Download />
          Экспорт CSV по всем потокам
        </Button>
      </div>

      <section className="mt-6 grid gap-4 rounded-md border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Фильтры">
        <div className="space-y-1.5">
          <Label htmlFor="f-cohort">Поток</Label>
          <Select value={search.cohort ?? ALL} onValueChange={(v) => setSearch({ cohort: v === ALL ? undefined : v })}>
            <SelectTrigger id="f-cohort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Все потоки</SelectItem>
              {cohorts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
              <SelectItem value={NO_COHORT}>Поток не выбран</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-student">Ученик</Label>
          <Input
            id="f-student"
            placeholder="Имя или email"
            value={search.q ?? ""}
            onChange={(e) => setSearch({ q: e.target.value || undefined })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="f-task">Задача</Label>
          <Select
            value={search.task ?? ALL}
            onValueChange={(v) => setSearch({ task: isTaskId(v) ? v : undefined })}
          >
            <SelectTrigger id="f-task">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Все задачи</SelectItem>
              {TASK_IDS.map((id) => (
                <SelectItem key={id} value={id}>
                  {TASKS[id].title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end gap-2 pb-1.5">
          <Switch id="f-long" checked={search.long === true} onCheckedChange={(c) => setSearch({ long: c || undefined })} />
          <Label htmlFor="f-long">Только длительное ожидание</Label>
        </div>
      </section>

      <div className="mt-6 overflow-x-auto rounded-md border bg-card">
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-muted text-left text-xs text-muted-foreground">
              <th className="w-8 px-2 py-2" />
              <th className="px-3 py-2 font-medium">Ученик</th>
              <th className="px-3 py-2 font-medium">Поток</th>
              {visibleTasks.map((id) => (
                <th key={id} className="px-2 py-2 font-medium" title={TASKS[id].title}>
                  {TASKS[id].short}
                </th>
              ))}
              <th className="px-3 py-2 font-medium">Прогресс</th>
              <th className="px-3 py-2 font-medium">Обновлено</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5 + visibleTasks.length} className="px-4 py-10 text-center text-muted-foreground">
                  {students.length === 0 ? "Ученики ещё не зарегистрировались." : "По этим фильтрам никого нет."}
                </td>
              </tr>
            )}
            {filtered.map((s) => {
              const open = expanded === s.profile.id;
              const p = progress(s.map);
              return (
                <Fragment key={s.profile.id}>
                  <tr className="border-b align-top last:border-b-0" data-testid={`student-${s.profile.id}`}>
                    <td className="px-2 py-3">
                      <button
                        type="button"
                        className="rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                        aria-expanded={open}
                        aria-label={`${open ? "Свернуть" : "Раскрыть"}: ${s.profile.full_name || s.profile.email || "ученик"}`}
                        onClick={() => setExpanded(open ? null : s.profile.id)}
                      >
                        {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium">{s.profile.full_name || "Без имени"}</p>
                      <p className="text-xs text-muted-foreground">{s.profile.email}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{s.cohortName}</td>
                    {visibleTasks.map((id) => {
                      const reg = s.map[id];
                      const info = waitInfo(reg, today);
                      const long = s.longTasks.includes(id);
                      return (
                        <td key={id} className={cn("px-2 py-3", long && "bg-warning/25")}>
                          <StatusBadge status={reg.status} />
                          {info.kind !== "none" && (
                            <p className={cn("mt-1 text-xs", long ? "font-semibold text-warning-foreground" : "text-muted-foreground")}>
                              {info.kind === "no_data" ? "Нет данных" : `${info.days} дн.`}
                              {long && " · долго"}
                            </p>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 font-mono whitespace-nowrap">
                      {p.done} / {p.applicable}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs whitespace-nowrap">{fmtDateTime(s.lastUpdate)}</td>
                  </tr>
                  {open && (
                    <tr className="border-b bg-background last:border-b-0">
                      <td colSpan={5 + visibleTasks.length} className="px-4 py-4">
                        <StudentDetail
                          student={s}
                          cohorts={cohorts}
                          notes={notes}
                          thresholds={thresholds}
                          today={today}
                          curatorId={userId}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        Длительное ожидание отмечается по внутреннему порогу из настроек. Это сигнал для проверки, а не установленный
        законом срок.
      </p>
    </main>
  );
}

function StudentDetail(props: {
  student: StudentView;
  cohorts: CohortRow[];
  notes: NoteRow[];
  thresholds: Map<TaskId, number | null>;
  today: string;
  curatorId: string;
}) {
  const { student, today } = props;
  const queryClient = useQueryClient();

  const setCohort = useMutation({
    mutationFn: async (cohortId: string | null) => {
      const { error } = await supabase.from("profiles").update({ cohort_id: cohortId }).eq("id", student.profile.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff", "profiles"] });
      toast.success("Поток изменён");
    },
    onError: () => toast.error("Не удалось изменить поток"),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Label htmlFor={`cohort-${student.profile.id}`} className="text-sm">
          Поток ученика
        </Label>
        <Select
          value={student.profile.cohort_id ?? NO_COHORT}
          onValueChange={(v) => setCohort.mutate(v === NO_COHORT ? null : v)}
        >
          <SelectTrigger id={`cohort-${student.profile.id}`} className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_COHORT}>Не выбран</SelectItem>
            {props.cohorts.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ul className="divide-y rounded-md border bg-card">
        {TASK_IDS.map((id) => {
          const reg = student.map[id];
          const threshold = props.thresholds.get(id) ?? null;
          const long = student.longTasks.includes(id);
          const note = props.notes.find((n) => n.student_id === student.profile.id && n.task_id === id);
          const extra = [
            id === "gewerbe" && reg.gewerbe_method
              ? `способ: ${reg.gewerbe_method === "online" ? "онлайн" : reg.gewerbe_method === "offline" ? "офлайн" : "неизвестно"}`
              : null,
            reg.office,
            id === "fragebogen" && reg.ust_requested ? "USt-IdNr. запрошен в анкете" : null,
            id === "ust_id" && reg.start_source === "separate" ? "отдельный запрос" : null,
            id === "ust_id" && reg.start_source === "fragebogen" ? "запрос в анкете" : null,
          ].filter(Boolean);
          return (
            <li key={id} className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{TASKS[id].title}</p>
                  <StatusBadge status={reg.status} />
                </div>
                <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Подано</dt>
                  <dd className="font-mono">{reg.submitted_on ? fmtDate(reg.submitted_on) : reg.submitted_unknown ? "Неизвестна" : "—"}</dd>
                  <dt className="text-muted-foreground">Получено</dt>
                  <dd className="font-mono">{reg.completed_on ? fmtDate(reg.completed_on) : reg.completed_unknown ? "Неизвестна" : "—"}</dd>
                  <dt className="text-muted-foreground">Срок</dt>
                  <dd>{fmtWait(waitInfo(reg, today))}</dd>
                  <dt className="text-muted-foreground">Изменено</dt>
                  <dd className="font-mono text-xs">{fmtDateTime(reg.updated_at)}</dd>
                  {extra.length > 0 && (
                    <>
                      <dt className="text-muted-foreground">Детали</dt>
                      <dd>{extra.join(" · ")}</dd>
                    </>
                  )}
                </dl>
                {long && (
                  <p className="mt-3 rounded-sm border border-warning/60 bg-warning/20 px-3 py-2 text-sm text-warning-foreground">
                    Ожидание дольше внутреннего порога ({threshold} дн.). Рекомендуйте Sachstandsanfrage, при
                    необходимости повторное обращение.
                  </p>
                )}
              </div>
              <NoteEditor
                key={note?.updated_at ?? "new"}
                studentId={student.profile.id}
                taskId={id}
                note={note}
                today={today}
                curatorId={props.curatorId}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function NoteEditor(props: {
  studentId: string;
  taskId: TaskId;
  note: NoteRow | undefined;
  today: string;
  curatorId: string;
}) {
  const queryClient = useQueryClient();
  const [comment, setComment] = useState(props.note?.comment ?? "");
  const [contact, setContact] = useState(props.note?.last_contact_on ?? "");
  const dirty = comment !== (props.note?.comment ?? "") || contact !== (props.note?.last_contact_on ?? "");
  const base = `note-${props.studentId}-${props.taskId}`;

  const save = useMutation({
    mutationFn: async () => {
      if (contact && contact > props.today) throw new Error("Дата обращения не может быть в будущем.");
      const { error } = await supabase.from("curator_notes").upsert(
        {
          student_id: props.studentId,
          task_id: props.taskId,
          comment: comment.trim(),
          last_contact_on: contact || null,
          updated_by: props.curatorId,
        },
        { onConflict: "student_id,task_id" },
      );
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff", "notes"] });
      toast.success("Заметка сохранена");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Не удалось сохранить заметку"),
  });

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${base}-contact`}>Последнее обращение в ведомство</Label>
        <Input
          id={`${base}-contact`}
          type="date"
          max={props.today}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          className="w-44 font-mono"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${base}-comment`}>Комментарий куратора</Label>
        <Textarea
          id={`${base}-comment`}
          rows={2}
          maxLength={2000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>
      <Button size="sm" variant="outline" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
        Сохранить заметку
      </Button>
    </div>
  );
}
