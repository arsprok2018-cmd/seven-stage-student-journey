import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canManageUser } from "@/lib/tracker/access";

/** Удаляет аккаунт вместе с его профилем, ролями, регистрациями и заметками о нём. Только для администратора. */
export const deleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error) throw new Error("Не удалось проверить права.");
    if (!canManageUser(context.userId, isAdmin === true, data.userId)) {
      throw new Error("Удалять пользователей может только администратор, и только не себя.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (deleteError) {
      console.error("[deleteUser]", deleteError.message);
      throw new Error("Не удалось удалить пользователя.");
    }
    return { ok: true };
  });
