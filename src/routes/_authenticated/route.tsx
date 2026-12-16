import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { AppHeader } from "@/components/app-header";
import { supabase } from "@/integrations/supabase/client";
import { rolesQuery } from "@/lib/tracker/queries";

// Сессия хранится в браузере, поэтому защищённые страницы строятся только там.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) throw redirect({ to: "/auth" });
    const roles = await context.queryClient.ensureQueryData(rolesQuery(user.id));
    const isAdmin = roles.includes("admin");
    return {
      userId: user.id,
      email: user.email ?? "",
      isAdmin,
      isStaff: isAdmin || roles.includes("curator"),
    };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { email, isStaff } = Route.useRouteContext();
  return (
    <div className="min-h-screen bg-background">
      <AppHeader email={email} isStaff={isStaff} />
      <Outlet />
    </div>
  );
}
