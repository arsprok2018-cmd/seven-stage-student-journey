import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, type ErrorComponentProps } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { canManageUser } from "@/lib/tracker/access";
import { fmtDate } from "@/lib/tracker/format";
import { addCohort, removeUser, saveTaskSetting, setRole } from "@/lib/tracker/local-db";
import { allProfilesQuery, allRolesQuery, cohortsQuery, taskSettingsQuery } from "@/lib/tracker/queries";
import { clearAllData, env, mutate } from "@/lib/tracker/store";
import { TASK_IDS, TASKS, type TaskId } from "@/lib/tracker/tasks";

export const Route = createFileRoute("/_authenticated/settings")({
  beforeLoad: ({ context }) => {
    if (!context.isStaff) throw redirect({ to: "/tracker" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(taskSettingsQuery),
      context.queryClient.ensureQueryData(cohortsQuery),
      context.queryClient.ensureQueryData(allProfilesQuery),
      context.queryClient.ensureQueryData(allRolesQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Настройки · Krisele Трекер регистраций" },
      { name: "description", content: "Пороги длительного ожидания, ссылки на уроки, потоки и доступ кураторов." },
      { property: "og:title", content: "Настройки · Krisele Трекер регистраций" },
      { property: "og:description", content: "Пороги длительного ожидания, ссылки на уроки, потоки и доступ кураторов." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="p-6 text-sm text-destructive">Не удалось загрузить настройки: {error instanceof Error ? error.message : "попробуйте обновить страницу"}</p>
  ),
  notFoundComponent: () => <p className="p-6 text-sm">Страница не найдена.</p>,
  component: SettingsPage,
});

function SettingsPage() {
  const { isAdmin, userId } = Route.useRouteContext();
  return (
    <main className="mx-auto max-w-4xl space-y-10 px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Настройки</h1>
      <TaskSettings userId={userId} />
      <Cohorts userId={userId} />
      <Access isAdmin={isAdmin} userId={userId} />
      {isAdmin && <DataStorage />}
    </main>
  );
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function TaskSettings({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const { data: settings } = useSuspenseQuery(taskSettingsQuery);
  const initial = () =>
    Object.fromEntries(
      TASK_IDS.map((id) => {
        const row = settings.find((s) => s.task_id === id);
        return [id, { days: row?.long_wait_days != null ? String(row.long_wait_days) : "", url: row?.lesson_url ?? "" }];
      }),
    ) as Record<TaskId, { days: string; url: string }>;
  const [form, setForm] = useState(initial);

  const save = useMutation({
    mutationFn: async () => {
      const values = new Map<TaskId, { long_wait_days: number | null; lesson_url: string | null }>();
      for (const id of TASK_IDS) {
        const { days, url } = form[id];
        const parsed = days.trim() === "" ? null : Number(days);
        if (parsed !== null && (!Number.isInteger(parsed) || parsed < 1)) {
          throw new Error(`${TASKS[id].short}: порог должен быть целым числом дней от 1.`);
        }
        const link = url.trim();
        if (link && !isHttpUrl(link)) throw new Error(`${TASKS[id].short}: ссылка должна начинаться с https://`);
        values.set(id, { long_wait_days: parsed, lesson_url: link || null });
      }
      await mutate((db) => {
        for (const [id, value] of values) saveTaskSetting(db, env, userId, id, value);
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["task-settings"] });
      toast.success("Настройки сохранены");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Не удалось сохранить"),
  });

  return (
    <section aria-labelledby="tasks-heading">
      <h2 id="tasks-heading" className="text-lg font-semibold">
        Задачи
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Порог длительного ожидания — внутренний сигнал для проверки, а не установленный законом срок. Пустое поле
        отключает сигнал.
      </p>
      <form
        className="mt-4 rounded-md border bg-card"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {TASK_IDS.map((id) => (
          <div key={id} className="grid gap-3 border-b p-4 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1.4fr)] sm:items-end">
            <p className="text-sm font-medium sm:pb-2">{TASKS[id].title}</p>
            <div className="space-y-1.5">
              <Label htmlFor={`days-${id}`} className="text-xs text-muted-foreground">
                Порог, дней
              </Label>
              <Input
                id={`days-${id}`}
                inputMode="numeric"
                className="font-mono"
                value={form[id].days}
                onChange={(e) => setForm((f) => ({ ...f, [id]: { ...f[id], days: e.target.value } }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`url-${id}`} className="text-xs text-muted-foreground">
                Ссылка на урок
              </Label>
              <Input
                id={`url-${id}`}
                type="url"
                placeholder="https://"
                value={form[id].url}
                onChange={(e) => setForm((f) => ({ ...f, [id]: { ...f[id], url: e.target.value } }))}
              />
            </div>
          </div>
        ))}
        <div className="p-4">
          <Button type="submit" disabled={save.isPending}>
            Сохранить настройки
          </Button>
        </div>
      </form>
    </section>
  );
}

function Cohorts({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const { data: cohorts } = useSuspenseQuery(cohortsQuery);
  const [name, setName] = useState("");
  const [startsOn, setStartsOn] = useState("");

  const add = useMutation({
    mutationFn: () => mutate((db) => addCohort(db, env, userId, name, startsOn || null)),
    onSuccess: async () => {
      setName("");
      setStartsOn("");
      await queryClient.invalidateQueries({ queryKey: ["cohorts"] });
      toast.success("Поток добавлен");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Не удалось добавить поток"),
  });

  return (
    <section aria-labelledby="cohorts-heading">
      <h2 id="cohorts-heading" className="text-lg font-semibold">
        Потоки
      </h2>
      <ul className="mt-4 divide-y rounded-md border bg-card">
        {cohorts.map((c) => (
          <li key={c.id} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm">
            <span className="font-medium">{c.name}</span>
            <span className="font-mono text-muted-foreground">старт {fmtDate(c.starts_on)}</span>
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="cohort-name">Название нового потока</Label>
          <Input id="cohort-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cohort-start">Дата старта</Label>
          <Input
            id="cohort-start"
            type="date"
            className="font-mono"
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={add.isPending}>
          Добавить поток
        </Button>
      </form>
    </section>
  );
}

function Access({ isAdmin, userId }: { isAdmin: boolean; userId: string }) {
  const queryClient = useQueryClient();
  const { data: profiles } = useSuspenseQuery(allProfilesQuery);
  const { data: roles } = useSuspenseQuery(allRolesQuery);

  const toggle = useMutation({
    mutationFn: ({ id, role, grant }: { id: string; role: "curator" | "admin"; grant: boolean }) =>
      mutate((db) => setRole(db, env, userId, id, role, grant)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff", "roles"] });
      toast.success("Доступ изменён");
    },
    onError: () => toast.error("Не удалось изменить доступ"),
  });

  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string } | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => mutate((db) => removeUser(db, userId, id)),
    onSuccess: async () => {
      setPendingDelete(null);
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
      toast.success("Пользователь удалён");
    },
    onError: () => toast.error("Не удалось удалить пользователя"),
  });
  const busy = toggle.isPending || remove.isPending;

  return (
    <section aria-labelledby="access-heading">
      <h2 id="access-heading" className="text-lg font-semibold">
        Пользователи и доступ
      </h2>
      {!isAdmin ? (
        <p className="mt-1 text-sm text-muted-foreground">Роли назначает и пользователей удаляет администратор.</p>
      ) : (
        <ul className="mt-4 divide-y rounded-md border bg-card">
          {profiles.map((p) => {
            const own = roles.filter((r) => r.user_id === p.id).map((r) => r.role);
            const admin = own.includes("admin");
            const curator = own.includes("curator");
            return (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.full_name || "Без имени"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.email} · {admin ? "администратор" : curator ? "куратор" : "ученик"}
                  </p>
                </div>
                {canManageUser(userId, isAdmin, p.id) && (
                  <div className="flex flex-wrap justify-end gap-2">
                    {!admin && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => toggle.mutate({ id: p.id, role: "curator", grant: !curator })}
                      >
                        {curator ? "Снять права куратора" : "Сделать куратором"}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => toggle.mutate({ id: p.id, role: "admin", grant: !admin })}
                    >
                      {admin ? "Снять права администратора" : "Сделать администратором"}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => setPendingDelete({ id: p.id, label: p.full_name || p.email || "Без имени" })}
                    >
                      Удалить
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить пользователя «{pendingDelete?.label}»?</AlertDialogTitle>
            <AlertDialogDescription>
              Аккаунт, его регистрации и заметки кураторов о нём будут удалены без возможности восстановления.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Отмена</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingDelete) remove.mutate(pendingDelete.id);
              }}
            >
              Удалить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function DataStorage() {
  const [confirming, setConfirming] = useState(false);
  return (
    <section aria-labelledby="storage-heading">
      <h2 id="storage-heading" className="text-lg font-semibold">
        Хранение данных
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Аккаунты, регистрации, заметки и настройки хранятся только в этом браузере на этом устройстве. Очистка данных
        сайта в браузере стирает их без возможности восстановления.
      </p>
      <Button className="mt-4" variant="destructive" onClick={() => setConfirming(true)}>
        Стереть все данные
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Стереть все данные трекера?</AlertDialogTitle>
            <AlertDialogDescription>
              Будут удалены все аккаунты, регистрации, заметки, потоки и настройки в этом браузере. Останется только
              администратор по умолчанию. Восстановить данные нельзя.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={() => clearAllData()}>Стереть</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
