import { canManageUser } from "./access";
import type { Reg } from "./logic";
import { TASK_IDS, type TaskId } from "./tasks";

export type AppRole = "admin" | "curator" | "student";

export interface ProfileRow {
  id: string;
  email: string | null;
  full_name: string;
  cohort_id: string | null;
  created_at: string;
  updated_at: string;
}
/** Аккаунт: профиль и данные для входа. Пароль хранится только в виде хеша. */
export interface UserRow extends ProfileRow {
  salt: string;
  password_hash: string;
}
export interface RoleRow {
  id: string;
  user_id: string;
  role: AppRole;
}
export interface CohortRow {
  id: string;
  name: string;
  starts_on: string | null;
  created_at: string;
}
export interface RegistrationRow extends Reg {
  id: string;
  student_id: string;
  created_at: string;
  updated_at: string;
}
export interface NoteRow {
  id: string;
  student_id: string;
  task_id: TaskId;
  comment: string;
  last_contact_on: string | null;
  updated_at: string;
  updated_by: string | null;
}
export interface TaskSettingRow {
  task_id: TaskId;
  long_wait_days: number | null;
  lesson_url: string | null;
  updated_at: string;
}

/** Всё, что приложение хранит в браузере. */
export interface Db {
  version: 1;
  users: UserRow[];
  roles: RoleRow[];
  cohorts: CohortRow[];
  registrations: RegistrationRow[];
  notes: NoteRow[];
  settings: TaskSettingRow[];
}

/** Источник идентификаторов и текущего времени; в тестах подменяется. */
export interface Env {
  id: () => string;
  now: () => string;
}

export const DEFAULT_LONG_WAIT_DAYS = 28;

export interface Credentials {
  email: string;
  full_name: string;
  salt: string;
  password_hash: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Начальное состояние: первый поток, пороги ожидания и администратор по умолчанию. */
export function seedDb(env: Env, admin: Credentials): Db {
  const now = env.now();
  const adminId = env.id();
  return {
    version: 1,
    users: [
      {
        id: adminId,
        email: normalizeEmail(admin.email),
        full_name: admin.full_name,
        cohort_id: null,
        created_at: now,
        updated_at: now,
        salt: admin.salt,
        password_hash: admin.password_hash,
      },
    ],
    roles: [{ id: env.id(), user_id: adminId, role: "admin" }],
    cohorts: [{ id: env.id(), name: "Январь 2027", starts_on: "2027-01-05", created_at: now }],
    registrations: [],
    notes: [],
    settings: TASK_IDS.map((task_id) => ({
      task_id,
      long_wait_days: DEFAULT_LONG_WAIT_DAYS,
      lesson_url: null,
      updated_at: now,
    })),
  };
}

export function toProfile(user: UserRow): ProfileRow {
  const { salt: _salt, password_hash: _hash, ...profile } = user;
  return profile;
}

export function rolesOf(db: Db, userId: string): AppRole[] {
  return db.roles.filter((r) => r.user_id === userId).map((r) => r.role);
}

export function isAdmin(db: Db, userId: string): boolean {
  return rolesOf(db, userId).includes("admin");
}

export function isStaff(db: Db, userId: string): boolean {
  const roles = rolesOf(db, userId);
  return roles.includes("admin") || roles.includes("curator");
}

export function findUserByEmail(db: Db, email: string): UserRow | undefined {
  const wanted = normalizeEmail(email);
  return db.users.find((u) => u.email === wanted);
}

/** Регистрация: каждый новый аккаунт — ученик. */
export function addUser(db: Db, env: Env, input: Credentials): UserRow {
  if (findUserByEmail(db, input.email)) throw new Error("Аккаунт с таким email уже есть.");
  const now = env.now();
  const user: UserRow = {
    id: env.id(),
    email: normalizeEmail(input.email),
    full_name: input.full_name.trim(),
    cohort_id: null,
    created_at: now,
    updated_at: now,
    salt: input.salt,
    password_hash: input.password_hash,
  };
  db.users.push(user);
  db.roles.push({ id: env.id(), user_id: user.id, role: "student" });
  return user;
}

function requireStaff(db: Db, actorId: string) {
  if (!isStaff(db, actorId)) throw new Error("Это действие доступно только куратору или администратору.");
}

function requireManage(db: Db, actorId: string, targetId: string) {
  if (!canManageUser(actorId, isAdmin(db, actorId), targetId)) {
    throw new Error("Управлять пользователями может только администратор, и только не своим аккаунтом.");
  }
}

/** Выдаёт или снимает роль куратора или администратора. */
export function setRole(db: Db, env: Env, actorId: string, targetId: string, role: "curator" | "admin", grant: boolean) {
  requireManage(db, actorId, targetId);
  const has = db.roles.some((r) => r.user_id === targetId && r.role === role);
  if (grant && !has) db.roles.push({ id: env.id(), user_id: targetId, role });
  if (!grant) db.roles = db.roles.filter((r) => !(r.user_id === targetId && r.role === role));
}

/** Удаляет аккаунт вместе с его ролями, регистрациями и заметками о нём. */
export function removeUser(db: Db, actorId: string, targetId: string) {
  requireManage(db, actorId, targetId);
  db.users = db.users.filter((u) => u.id !== targetId);
  db.roles = db.roles.filter((r) => r.user_id !== targetId);
  db.registrations = db.registrations.filter((r) => r.student_id !== targetId);
  db.notes = db.notes.filter((n) => n.student_id !== targetId);
}

/** Поток меняет сам ученик или куратор. */
export function setCohort(db: Db, env: Env, actorId: string, studentId: string, cohortId: string | null) {
  if (actorId !== studentId) requireStaff(db, actorId);
  const user = db.users.find((u) => u.id === studentId);
  if (!user) throw new Error("Пользователь не найден.");
  if (cohortId !== null && !db.cohorts.some((c) => c.id === cohortId)) throw new Error("Поток не найден.");
  user.cohort_id = cohortId;
  user.updated_at = env.now();
}

/** Сохраняет регистрации ученика; чужие регистрации менять нельзя. */
export function saveRegistrations(db: Db, env: Env, actorId: string, studentId: string, rows: readonly Reg[]) {
  if (actorId !== studentId) throw new Error("Свои регистрации отмечает только сам ученик.");
  const now = env.now();
  for (const row of rows) {
    const existing = db.registrations.find((r) => r.student_id === studentId && r.task_id === row.task_id);
    if (existing) Object.assign(existing, row, { updated_at: now });
    else db.registrations.push({ ...row, id: env.id(), student_id: studentId, created_at: now, updated_at: now });
  }
}

export function saveNote(
  db: Db,
  env: Env,
  actorId: string,
  input: { student_id: string; task_id: TaskId; comment: string; last_contact_on: string | null },
) {
  requireStaff(db, actorId);
  const now = env.now();
  const existing = db.notes.find((n) => n.student_id === input.student_id && n.task_id === input.task_id);
  if (existing) Object.assign(existing, input, { updated_at: now, updated_by: actorId });
  else db.notes.push({ ...input, id: env.id(), updated_at: now, updated_by: actorId });
}

export function addCohort(db: Db, env: Env, actorId: string, name: string, startsOn: string | null) {
  requireStaff(db, actorId);
  const clean = name.trim();
  if (!clean) throw new Error("Укажите название потока.");
  if (db.cohorts.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error("Поток с таким названием уже есть.");
  }
  db.cohorts.push({ id: env.id(), name: clean, starts_on: startsOn, created_at: env.now() });
}

export function saveTaskSetting(
  db: Db,
  env: Env,
  actorId: string,
  taskId: TaskId,
  values: { long_wait_days: number | null; lesson_url: string | null },
) {
  requireStaff(db, actorId);
  const now = env.now();
  const existing = db.settings.find((s) => s.task_id === taskId);
  if (existing) Object.assign(existing, values, { updated_at: now });
  else db.settings.push({ task_id: taskId, ...values, updated_at: now });
}
