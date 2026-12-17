import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
export type RegistrationRow = Tables["registrations"]["Row"];
export type ProfileRow = Tables["profiles"]["Row"];
export type CohortRow = Tables["cohorts"]["Row"];
export type NoteRow = Tables["curator_notes"]["Row"];
export type TaskSettingRow = Tables["task_settings"]["Row"];
export type RoleRow = Tables["user_roles"]["Row"];
export type AppRole = Database["public"]["Enums"]["app_role"];

const PAGE = 1000;

/** Читает все строки постранично: один ответ ограничен 1000 строк. */
async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length === 0 || rows.length < PAGE) return out;
  }
}

export const rolesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["roles", userId],
    staleTime: 60_000,
    queryFn: async (): Promise<AppRole[]> => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
      if (error) throw new Error(error.message);
      return data.map((r) => r.role);
    },
  });

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async (): Promise<ProfileRow | null> => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });

export const cohortsQuery = queryOptions({
  queryKey: ["cohorts"],
  queryFn: () =>
    fetchAllRows<CohortRow>((from, to) =>
      supabase.from("cohorts").select("*").order("starts_on", { nullsFirst: false }).order("id").range(from, to),
    ),
});

export const taskSettingsQuery = queryOptions({
  queryKey: ["task-settings"],
  queryFn: async (): Promise<TaskSettingRow[]> => {
    const { data, error } = await supabase.from("task_settings").select("*");
    if (error) throw new Error(error.message);
    return data;
  },
});

export const myRegistrationsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["registrations", userId],
    queryFn: async (): Promise<RegistrationRow[]> => {
      const { data, error } = await supabase.from("registrations").select("*").eq("student_id", userId);
      if (error) throw new Error(error.message);
      return data;
    },
  });

export const allProfilesQuery = queryOptions({
  queryKey: ["staff", "profiles"],
  queryFn: () =>
    fetchAllRows<ProfileRow>((from, to) =>
      supabase.from("profiles").select("*").order("full_name").order("id").range(from, to),
    ),
});

export const allRolesQuery = queryOptions({
  queryKey: ["staff", "roles"],
  queryFn: () =>
    fetchAllRows<RoleRow>((from, to) => supabase.from("user_roles").select("*").order("id").range(from, to)),
});

export const allRegistrationsQuery = queryOptions({
  queryKey: ["staff", "registrations"],
  queryFn: () =>
    fetchAllRows<RegistrationRow>((from, to) =>
      supabase.from("registrations").select("*").order("id").range(from, to),
    ),
});

export const allNotesQuery = queryOptions({
  queryKey: ["staff", "notes"],
  queryFn: () =>
    fetchAllRows<NoteRow>((from, to) => supabase.from("curator_notes").select("*").order("id").range(from, to)),
});
