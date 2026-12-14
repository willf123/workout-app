import { describe, expect, it } from "vitest";
import { capsFor, decideCap, DEFAULT_GLOBAL_CAPS, globalCapFor, USER_CAPS } from "@/lib/limits/caps";

describe("capsFor", () => {
  it("uses the spec's per-user caps", () => {
    expect(capsFor("analyze", true, {}).userCap).toBe(5);
    expect(capsFor("analyze", false, {}).userCap).toBe(30);
    expect(capsFor("chat", true, {}).userCap).toBe(10);
    expect(capsFor("chat", false, {}).userCap).toBe(50);
  });

  it("keeps the chat kill-switch below the analyze one", () => {
    expect(DEFAULT_GLOBAL_CAPS.chat).toBeLessThan(DEFAULT_GLOBAL_CAPS.analyze);
  });

  it("gives guests lower caps than members", () => {
    for (const kind of ["analyze", "chat"] as const) {
      expect(USER_CAPS[kind].guest).toBeLessThan(USER_CAPS[kind].member);
    }
  });
});

describe("globalCapFor", () => {
  it("falls back to the default when unset or blank", () => {
    expect(globalCapFor("analyze", {})).toBe(DEFAULT_GLOBAL_CAPS.analyze);
    expect(globalCapFor("analyze", { AI_GLOBAL_CAP_ANALYZE: "  " })).toBe(DEFAULT_GLOBAL_CAPS.analyze);
  });

  it("reads a valid override", () => {
    expect(globalCapFor("analyze", { AI_GLOBAL_CAP_ANALYZE: "800" })).toBe(800);
    expect(globalCapFor("chat", { AI_GLOBAL_CAP_CHAT: "120" })).toBe(120);
  });

  it("accepts 0 as the kill-switch", () => {
    expect(globalCapFor("chat", { AI_GLOBAL_CAP_CHAT: "0" })).toBe(0);
  });

  it("ignores invalid overrides instead of failing open", () => {
    for (const bad of ["-5", "1.5", "lots", "Infinity"]) {
      expect(globalCapFor("analyze", { AI_GLOBAL_CAP_ANALYZE: bad })).toBe(DEFAULT_GLOBAL_CAPS.analyze);
    }
  });
});

describe("decideCap", () => {
  it("reports how many calls are left", () => {
    const d = decideCap({ allowed: true, user_count: 2, global_count: 9, reason: null }, "analyze", true, 5);
    expect(d).toEqual({ allowed: true, remaining: 3 });
  });

  it("explains a user cap to a guest, with the sign-up nudge and manual fallback", () => {
    const d = decideCap({ allowed: false, user_count: 5, global_count: null, reason: "user_cap" }, "analyze", true, 5);
    expect(d.allowed).toBe(false);
    if (d.allowed) return;
    expect(d.reason).toBe("user_cap");
    expect(d.message).toContain("all 5 AI logs");
    expect(d.message).toContain("Create a free account");
    expect(d.message).toContain("by hand");
  });

  it("tells a guest at the chat cap how many coach messages they had", () => {
    const d = decideCap({ allowed: false, user_count: 10, global_count: null, reason: "user_cap" }, "chat", true, 10);
    expect(d).toMatchObject({ allowed: false, reason: "user_cap" });
    expect(!d.allowed && d.message).toContain("all 10 coach messages");
    expect(!d.allowed && d.message).toContain("Create a free account");
  });

  it("doesn't nudge members to sign up", () => {
    const d = decideCap({ allowed: false, user_count: 30, global_count: null, reason: "user_cap" }, "analyze", false, 30);
    expect(!d.allowed && d.message).not.toContain("Create a free account");
  });

  it("explains the global kill-switch without blaming the user", () => {
    const d = decideCap({ allowed: false, user_count: 1, global_count: 150, reason: "global_cap" }, "chat", false, 50);
    expect(d).toMatchObject({ allowed: false, reason: "global_cap" });
    expect(!d.allowed && d.message).toContain("coach is resting");
  });
});
