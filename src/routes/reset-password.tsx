import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Новый пароль · Krisele Трекер регистраций" },
      { name: "description", content: "Установка нового пароля для входа в трекер регистраций." },
      { property: "og:title", content: "Новый пароль · Krisele Трекер регистраций" },
      { property: "og:description", content: "Установка нового пароля для входа в трекер регистраций." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setReady(true);
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("Не удалось сохранить пароль. Откройте ссылку из письма ещё раз.");
      return;
    }
    toast.success("Пароль изменён");
    await navigate({ to: "/tracker" });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Новый пароль</h1>
        {ready ? (
          <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-md border bg-card p-5">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Новый пароль</Label>
              <Input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              Сохранить пароль
            </Button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Откройте эту страницу по ссылке из письма о смене пароля.
          </p>
        )}
      </div>
    </main>
  );
}
