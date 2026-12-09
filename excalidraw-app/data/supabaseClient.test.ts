import { isPublishableSupabaseKey, isSafeSupabaseUrl } from "./supabaseClient";

const jwt = (role: string) => {
  const payload = btoa(JSON.stringify({ role }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  return `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
};

describe("supabase client credentials", () => {
  it("accepts a publishable key and an anon jwt", () => {
    expect(isPublishableSupabaseKey("sb_publishable_test")).toBe(true);
    expect(isPublishableSupabaseKey(jwt("anon"))).toBe(true);
  });

  it("rejects a secret key and a service-role jwt", () => {
    expect(isPublishableSupabaseKey("sb_secret_test")).toBe(false);
    expect(isPublishableSupabaseKey(jwt("service_role"))).toBe(false);
  });

  it("requires https without embedded credentials", () => {
    expect(isSafeSupabaseUrl("https://example.supabase.co")).toBe(true);
    expect(isSafeSupabaseUrl("http://example.supabase.co")).toBe(false);
    expect(isSafeSupabaseUrl("https://user:pass@example.supabase.co")).toBe(
      false,
    );
  });
});
