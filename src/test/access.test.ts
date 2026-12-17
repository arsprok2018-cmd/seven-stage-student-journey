import { describe, expect, it } from "vitest";

import { canManageUser } from "@/lib/tracker/access";

describe("canManageUser", () => {
  it("lets an administrator manage another user", () => {
    expect(canManageUser("a", true, "b")).toBe(true);
  });
  it("does not let an administrator manage their own account", () => {
    expect(canManageUser("a", true, "a")).toBe(false);
  });
  it("does not let a curator or student manage anyone", () => {
    expect(canManageUser("a", false, "b")).toBe(false);
  });
});
