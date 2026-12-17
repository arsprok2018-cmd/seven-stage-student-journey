import {
  addUser,
  findUserByEmail,
  seedDb,
  toProfile,
  type Db,
  type Env,
  type ProfileRow,
} from "./local-db";

// Все данные приложения лежат в хранилище этого браузера (localStorage).
// Вызывать только в браузере: из обработчиков, эффектов и загрузчиков страниц без SSR.
const DB_KEY = "krisele-tracker:data:v1";
const SESSION_KEY = "krisele-tracker:session";

export const DEFAULT_ADMIN = { email: "admin2018@gmail.com", password: "12345678", full_name: "Администратор" };

export const env: Env = {
  id: () => crypto.randomUUID(),
  now: () => new Date().toISOString(),
};

async function hashPassword(password: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function read(): Db | null {
  const raw = window.localStorage.getItem(DB_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Db;
    return parsed.version === 1 && Array.isArray(parsed.users) ? parsed : null;
  } catch {
    return null;
  }
}

function write(db: Db) {
  window.localStorage.setItem(DB_KEY, JSON.stringify(db));
}

let seeding: Promise<Db> | null = null;

/** Текущие данные; при первом запуске создаёт начальный набор. */
export async function loadDb(): Promise<Db> {
  const existing = read();
  if (existing) return existing;
  seeding ??= (async () => {
    const salt = env.id();
    const db = seedDb(env, {
      email: DEFAULT_ADMIN.email,
      full_name: DEFAULT_ADMIN.full_name,
      salt,
      password_hash: await hashPassword(DEFAULT_ADMIN.password, salt),
    });
    write(db);
    return db;
  })();
  try {
    return await seeding;
  } finally {
    seeding = null;
  }
}

/** Читает данные, применяет изменение и сохраняет результат. */
export async function mutate<T>(change: (db: Db) => T): Promise<T> {
  const db = await loadDb();
  const result = change(db);
  write(db);
  return result;
}

const listeners = new Set<() => void>();

function setSession(userId: string | null) {
  if (userId) window.localStorage.setItem(SESSION_KEY, userId);
  else window.localStorage.removeItem(SESSION_KEY);
  for (const listener of listeners) listener();
}

/** Сообщает о входе и выходе, в том числе в другой вкладке. */
export function onAuthChange(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_KEY || event.key === DB_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Вошедший пользователь или null. */
export async function currentUser(): Promise<ProfileRow | null> {
  const id = window.localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  const db = await loadDb();
  const user = db.users.find((u) => u.id === id);
  return user ? toProfile(user) : null;
}

export async function signIn(email: string, password: string): Promise<void> {
  const db = await loadDb();
  const user = findUserByEmail(db, email);
  if (!user || (await hashPassword(password, user.salt)) !== user.password_hash) {
    throw new Error("Не удалось войти. Проверьте email и пароль.");
  }
  setSession(user.id);
}

export async function signUp(fullName: string, email: string, password: string): Promise<void> {
  if (password.length < 8) throw new Error("Пароль должен быть не короче 8 символов.");
  const salt = env.id();
  const password_hash = await hashPassword(password, salt);
  const user = await mutate((db) => addUser(db, env, { email, full_name: fullName, salt, password_hash }));
  setSession(user.id);
}

export function signOut() {
  setSession(null);
}

/** Стирает все данные трекера в этом браузере. */
export function clearAllData() {
  window.localStorage.removeItem(DB_KEY);
  setSession(null);
}
