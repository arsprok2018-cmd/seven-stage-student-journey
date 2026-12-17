import { describe, expect, it } from "vitest";

import { emptyReg } from "@/lib/tracker/logic";
import {
  addUser,
  isStaff,
  removeUser,
  rolesOf,
  saveNote,
  saveRegistrations,
  seedDb,
  setCohort,
  setRole,
  type Env,
} from "@/lib/tracker/local-db";

function setup() {
  let n = 0;
  const env: Env = { id: () => `id-${++n}`, now: () => "2027-01-10T10:00:00.000Z" };
  const cred = (email: string) => ({ email, full_name: "Имя", salt: "s", password_hash: "h" });
  const db = seedDb(env, cred("admin2018@gmail.com"));
  const admin = db.users[0]!;
  const student = addUser(db, env, cred("Student@Example.com"));
  return { db, env, admin, student, cred };
}

describe("local data rules", () => {
  it("starts with the default administrator, the first cohort and a 28-day threshold", () => {
    const { db, admin } = setup();
    expect(admin.email).toBe("admin2018@gmail.com");
    expect(rolesOf(db, admin.id)).toEqual(["admin"]);
    expect(db.cohorts.map((c) => c.starts_on)).toEqual(["2027-01-05"]);
    expect(db.settings.every((s) => s.long_wait_days === 28)).toBe(true);
  });

  it("registers everyone as a student and rejects a repeated email", () => {
    const { db, env, student, cred } = setup();
    expect(rolesOf(db, student.id)).toEqual(["student"]);
    expect(() => addUser(db, env, cred("student@example.com"))).toThrow();
  });

  it("lets only an administrator grant roles, and never on their own account", () => {
    const { db, env, admin, student, cred } = setup();
    const other = addUser(db, env, cred("other@example.com"));
    expect(() => setRole(db, env, student.id, other.id, "curator", true)).toThrow();
    expect(() => setRole(db, env, admin.id, admin.id, "admin", false)).toThrow();
    setRole(db, env, admin.id, student.id, "admin", true);
    expect(rolesOf(db, student.id)).toContain("admin");
    setRole(db, env, admin.id, other.id, "curator", true);
    expect(isStaff(db, other.id)).toBe(true);
  });

  it("deletes a user together with their registrations and notes, but not the administrator's own account", () => {
    const { db, env, admin, student } = setup();
    saveRegistrations(db, env, student.id, student.id, [{ ...emptyReg("elster"), status: "in_progress" }]);
    saveNote(db, env, admin.id, { student_id: student.id, task_id: "elster", comment: "c", last_contact_on: null });
    expect(() => removeUser(db, admin.id, admin.id)).toThrow();
    expect(() => removeUser(db, student.id, admin.id)).toThrow();
    removeUser(db, admin.id, student.id);
    expect(db.users.map((u) => u.id)).toEqual([admin.id]);
    expect(db.registrations).toEqual([]);
    expect(db.notes).toEqual([]);
    expect(db.roles.some((r) => r.user_id === student.id)).toBe(false);
  });

  it("keeps a student's data out of other students' hands", () => {
    const { db, env, student, cred } = setup();
    const other = addUser(db, env, cred("other@example.com"));
    expect(() => saveRegistrations(db, env, other.id, student.id, [emptyReg("lucid")])).toThrow();
    expect(() => setCohort(db, env, other.id, student.id, null)).toThrow();
    expect(() =>
      saveNote(db, env, other.id, { student_id: student.id, task_id: "lucid", comment: "", last_contact_on: null }),
    ).toThrow();
  });
});
