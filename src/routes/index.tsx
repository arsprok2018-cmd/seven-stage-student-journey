import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { TASK_IDS, TASKS } from "@/lib/tracker/tasks";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Krisele · Трекер регистраций для курса Amazon" },
      {
        name: "description",
        content:
          "Семь регистрационных шагов для старта на Amazon в Германии: статусы, фактические даты и сроки ожидания документов.",
      },
      { property: "og:title", content: "Krisele · Трекер регистраций для курса Amazon" },
      {
        property: "og:description",
        content:
          "Семь регистрационных шагов для старта на Amazon в Германии: статусы, фактические даты и сроки ожидания документов.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();

  // Вошедшего пользователя сразу ведём в трекер, в том числе после входа через Google.
  useEffect(() => {
    const go = () => void navigate({ to: "/tracker", replace: true });
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) go();
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) go();
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto grid max-w-5xl gap-12 px-4 py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:py-24">
        <div>
          <p className="font-mono text-sm font-medium tracking-widest text-primary uppercase">Krisele · курс Amazon</p>
          <h1 className="mt-4 text-4xl leading-tight font-semibold tracking-tight text-balance md:text-5xl">
            Трекер регистраций
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Отмечайте семь регистрационных шагов, фактические даты подачи и получения документов. Трекер покажет,
            сколько дней вы ждёте ответа от ведомства.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/auth">Войти в трекер</Link>
            </Button>
          </div>
          <p className="mt-10 max-w-xl text-sm text-muted-foreground">
            Налоговые номера, документы и пароли здесь не хранятся. Завершённый трекер не подтверждает юридическую
            готовность к продажам.
          </p>
        </div>
        <ol className="self-start rounded-md border bg-card">
          {TASK_IDS.map((id, i) => (
            <li key={id} className="flex items-baseline gap-4 border-b px-4 py-3 last:border-b-0">
              <span className="font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-sm font-medium">{TASKS[id].title}</span>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
