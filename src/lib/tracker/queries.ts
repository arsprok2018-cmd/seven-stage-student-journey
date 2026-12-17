import { queryOptions } from "@tanstack/react-query";

import { rolesOf, toProfile, type AppRole, type ProfileRow } from "./local-db";
import { loadDb } from "./store";

export type {
  AppRole,
  CohortRow,
  NoteRow,
  ProfileRow,
  RegistrationRow,
  RoleRow,
  TaskSettingRow,
} from "./local-db";

// Данные читаются из хранилища браузера; запросы нужны, чтобы экраны обновлялись после изменений.

export const rolesQuery = (userId: string) =>
  queryOptions({
    queryKey: ["roles", userId],
    queryFn: async (): Promise<AppRole[]> => rolesOf(await loadDb(), userId),
  });

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async (): Promise<ProfileRow | null> => {
      const user = (await loadDb()).users.find((u) => u.id === userId);
      return user ? toProfile(user) : null;
    },
  });

export const cohortsQuery = queryOptions({
  queryKey: ["cohorts"],
  queryFn: async () =>
    [...(await loadDb()).cohorts].sort((a, b) => (a.starts_on ?? "9999").localeCompare(b.starts_on ?? "9999")),
});

export const taskSettingsQuery = queryOptions({
  queryKey: ["task-settings"],
  queryFn: async () => (await loadDb()).settings,
});

export const myRegistrationsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["registrations", userId],
    queryFn: async () => (await loadDb()).registrations.filter((r) => r.student_id === userId),
  });

export const allProfilesQuery = queryOptions({
  queryKey: ["staff", "profiles"],
  queryFn: async () =>
    (await loadDb()).users.map(toProfile).sort((a, b) => a.full_name.localeCompare(b.full_name, "ru")),
});

export const allRolesQuery = queryOptions({
  queryKey: ["staff", "roles"],
  queryFn: async () => (await loadDb()).roles,
});

export const allRegistrationsQuery = queryOptions({
  queryKey: ["staff", "registrations"],
  queryFn: async () => (await loadDb()).registrations,
});

export const allNotesQuery = queryOptions({
  queryKey: ["staff", "notes"],
  queryFn: async () => (await loadDb()).notes,
});
