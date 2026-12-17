import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Вход · Krisele Трекер регистраций" },
      { name: "description", content: "Вход и регистрация в трекере регистраций курса Amazon." },
      { property: "og:title", content: "Вход · Krisele Трекер регистраций" },
      { property: "og:description", content: "Вход и регистрация в трекере регистраций курса Amazon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/tracker", replace: true });
    });
  }, [navigate]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          toast.error("Не удалось войти. Проверьте email и пароль.");
          return;
        }
        await navigate({ to: "/tracker" });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim() } },
        });
        if (error) {
          toast.error("Не удалось зарегистрироваться. Проверьте данные и попробуйте ещё раз.");
          return;
        }
        if (data.session) await navigate({ to: "/tracker" });
        else setNotice("Аккаунт создан. Войдите с вашим email и паролем.");
      }
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signin" ? "Вход" : "Регистрация";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <Link to="/" className="font-mono text-sm font-medium tracking-widest text-primary uppercase">
          Krisele
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Трекер регистраций курса Amazon</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-md border bg-card p-5">
          {mode === "signup" && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Имя и фамилия</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Пароль</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </div>
          {notice && (
            <p role="status" className="rounded-sm border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
              {notice}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "signin" ? "Войти" : "Зарегистрироваться"}
          </Button>
        </form>

        <p className="mt-6 text-sm text-muted-foreground">
          {mode === "signin" ? "Ещё нет аккаунта? " : "Уже есть аккаунт? "}
          <button
            type="button"
            className="text-primary underline-offset-4 hover:underline"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setNotice(null);
            }}
          >
            {mode === "signin" ? "Зарегистрироваться" : "Войти"}
          </button>
        </p>
      </div>
    </main>
  );
}
