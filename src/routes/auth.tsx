import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable/index";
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

type Mode = "signin" | "signup" | "forgot";

function GoogleLogo() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style={{ width: 18, height: 18 }}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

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
      } else if (mode === "signup") {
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
        else setNotice("Мы отправили письмо на ваш email. Перейдите по ссылке из письма, чтобы подтвердить адрес.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) {
          toast.error("Не удалось отправить письмо. Попробуйте позже.");
          return;
        }
        setNotice("Если такой email зарегистрирован, мы отправили на него ссылку для смены пароля.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function oauth(provider: "google" | "lovable") {
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (result.error) {
      toast.error("Не удалось войти. Попробуйте ещё раз.");
      return;
    }
    if (result.redirected) return;
    await navigate({ to: "/tracker" });
  }

  const title = mode === "signin" ? "Вход" : mode === "signup" ? "Регистрация" : "Смена пароля";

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
          {mode !== "forgot" && (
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
          )}
          {notice && (
            <p role="status" className="rounded-sm border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
              {notice}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "signin" ? "Войти" : mode === "signup" ? "Зарегистрироваться" : "Отправить ссылку"}
          </Button>
          {mode === "signin" && (
            <button
              type="button"
              className="block text-sm text-primary underline-offset-4 hover:underline"
              onClick={() => {
                setMode("forgot");
                setNotice(null);
              }}
            >
              Забыли пароль?
            </button>
          )}
        </form>

        {mode !== "forgot" && (
          <div className="mt-4 space-y-2">
            <Button
              type="button"
              variant="outline"
              className="w-full gap-[10px] px-3 font-medium"
              style={{ backgroundColor: "#FFFFFF", borderColor: "#747775", color: "#1F1F1F" }}
              onClick={() => void oauth("google")}
            >
              <GoogleLogo />
              Продолжить с Google
            </Button>
            <Button type="button" variant="outline" className="w-full" onClick={() => void oauth("lovable")}>
              <LovableMark className="size-[18px]" />
              Продолжить с Lovable
            </Button>
          </div>
        )}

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
