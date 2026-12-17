import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function AppHeader({ email, isStaff }: { email: string; isStaff: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  const navClass =
    "rounded-sm px-2 py-1 text-sm text-muted-foreground hover:text-foreground data-[status=active]:bg-accent data-[status=active]:text-accent-foreground";

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-sm font-medium tracking-widest text-primary uppercase">Krisele</span>
          <span className="truncate text-sm text-muted-foreground">Трекер регистраций</span>
        </div>
        {isStaff && (
          <nav className="flex items-center gap-1" aria-label="Разделы">
            <Link to="/curator" className={navClass}>
              Ученики
            </Link>
            <Link to="/settings" className={navClass}>
              Настройки
            </Link>
          </nav>
        )}
        <div className="ml-auto flex min-w-0 items-center gap-3">
          <span className="hidden truncate text-sm text-muted-foreground sm:inline">{email}</span>
          <Button variant="outline" size="sm" onClick={signOut}>
            Выйти
          </Button>
        </div>
      </div>
    </header>
  );
}
