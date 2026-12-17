import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { TaskEditDialog } from "@/components/task-edit-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { fmtDate, fmtDateTime, fmtWait } from "@/lib/tracker/format";
import { berlinToday, progress, toRegMap, waitInfo, type Reg } from "@/lib/tracker/logic";
import { cohortsQuery, myRegistrationsQuery, profileQuery, taskSettingsQuery } from "@/lib/tracker/queries";
import { TASK_IDS, TASKS, type TaskId } from "@/lib/tracker/tasks";

export const Route = createFileRoute("/_authenticated/tracker")({
  beforeLoad: ({ context }) => {
    if (context.isStaff) throw redirect({ to: "/curator" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(profileQuery(context.userId)),
      context.queryClient.ensureQueryData(cohortsQuery),
      context.queryClient.ensureQueryData(taskSettingsQuery),
      context.queryClient.ensureQueryData(myRegistrationsQuery(context.userId)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Мои регистрации · Krisele" },
      { name: "description", content: "Статусы и даты семи регистрационных шагов." },
      { property: "og:title", content: "Мои регистрации · Krisele" },
      { property: "og:description", content: "Статусы и даты семи регистрационных шагов." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="p-6 text-sm text-destructive">Не удалось загрузить трекер: {error instanceof Error ? error.message : "попробуйте обновить страницу"}</p>
  ),
  notFoundComponent: () => <p className="p-6 text-sm">Страница не найдена.</p>,
  component: TrackerPage,
});

function dateCell(date: string | null, unknown: boolean): string {
  if (date) return fmtDate(date);
  return unknown ? "Неизвестна" : "—";
}

function TrackerPage() {
  const { userId } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQuery(userId));
  const { data: cohorts } = useSuspenseQuery(cohortsQuery);
  const { data: settings } = useSuspenseQuery(taskSettingsQuery);
  const { data: rows } = useSuspenseQuery(myRegistrationsQuery(userId));
  const [editing, setEditing] = useState<TaskId | null>(null);

  const regs = toRegMap(rows as Reg[]);
  const today = berlinToday();
  const { done, applicable } = progress(regs);
  const finished = applicable > 0 && done === applicable;
  const lessons = new Map(settings.map((s) => [s.task_id, s.lesson_url]));

  const setCohort = useMutation({
    mutationFn: async (cohortId: string) => {
      const { error } = await supabase.from("profiles").update({ cohort_id: cohortId }).eq("id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile", userId] });
      toast.success("Поток сохранён");
    },
    onError: () => toast.error("Не удалось сохранить поток"),
  });

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Мои регистрации</h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">{profile?.full_name || profile?.email}</p>
        </div>
        <div className="w-56 space-y-1">
          <label htmlFor="cohort" className="text-xs font-medium text-muted-foreground">
            Поток
          </label>
          <Select value={profile?.cohort_id ?? ""} onValueChange={(v) => setCohort.mutate(v)}>
            <SelectTrigger id="cohort" className={profile?.cohort_id ? "" : "border-warning"}>
              <SelectValue placeholder="Выберите поток" />
            </SelectTrigger>
            <SelectContent>
              {cohorts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <section className="mt-6 rounded-md border bg-card p-4" aria-label="Прогресс">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-sm font-medium">
            Завершено <span className="font-mono">{done}</span> из <span className="font-mono">{applicable}</span>{" "}
            применимых задач
          </p>
          <span className="font-mono text-sm text-muted-foreground">
            {applicable ? Math.round((done / applicable) * 100) : 0}%
          </span>
        </div>
        <Progress value={applicable ? (done / applicable) * 100 : 0} className="mt-3 h-1.5" />
        {finished && (
          <p className="mt-3 text-sm text-muted-foreground">
            Трекер завершён. Это не подтверждает юридическую готовность к продажам.
          </p>
        )}
      </section>

      <section className="mt-6 overflow-hidden rounded-md border bg-card">
        <div className="hidden grid-cols-[2rem_minmax(0,1fr)_8.5rem_6.5rem_6.5rem_8.5rem_6rem] gap-3 border-b bg-muted px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
          <span>№</span>
          <span>Регистрация</span>
          <span>Статус</span>
          <span>Подано</span>
          <span>Завершено</span>
          <span>Срок</span>
          <span />
        </div>
        <ol>
          {TASK_IDS.map((id, index) => {
            const reg = regs[id];
            const task = TASKS[id];
            const lesson = lessons.get(id);
            return (
              <li
                key={id}
                data-testid={`task-${id}`}
                className="grid grid-cols-1 gap-x-3 gap-y-2 border-b px-4 py-4 last:border-b-0 md:grid-cols-[2rem_minmax(0,1fr)_8.5rem_6.5rem_6.5rem_8.5rem_6rem] md:items-center"
              >
                <span className="hidden font-mono text-xs text-muted-foreground md:block">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="font-medium">{task.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground" data-testid="order-hint">
                    {task.orderHint}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {lesson && /^https?:\/\//.test(lesson) ? (
                      <a
                        href={lesson}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        Открыть урок
                      </a>
                    ) : (
                      "Урок появится позже"
                    )}
                    {reg.updated_at && <span> · изменено {fmtDateTime(reg.updated_at)}</span>}
                  </p>
                </div>
                <div>
                  <StatusBadge status={reg.status} />
                </div>
                <p className="font-mono text-sm">
                  <span className="mr-2 font-sans text-xs text-muted-foreground md:hidden">Подано</span>
                  <span data-testid="submitted">{dateCell(reg.submitted_on, reg.submitted_unknown)}</span>
                </p>
                <p className="font-mono text-sm">
                  <span className="mr-2 font-sans text-xs text-muted-foreground md:hidden">Завершено</span>
                  <span data-testid="completed">{dateCell(reg.completed_on, reg.completed_unknown)}</span>
                </p>
                <p className="text-sm" data-testid="wait">
                  {fmtWait(waitInfo(reg, today))}
                </p>
                <div className="md:text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(id)}
                    aria-label={`Изменить: ${task.title}`}
                  >
                    Изменить
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <p className="mt-6 text-sm text-muted-foreground">
        Подсказки под названиями показывают рекомендуемый порядок, но фактически выполненную регистрацию можно отметить в любом порядке. Налоговые номера и документы в трекер
        вводить не нужно.
      </p>

      {editing && (
        <TaskEditDialog key={editing} taskId={editing} regs={regs} userId={userId} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}
