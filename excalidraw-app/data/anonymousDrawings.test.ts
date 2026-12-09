import { createClient } from "@supabase/supabase-js";

describe("anonymous drawings query", () => {
  it("sends the publishable key and no user bearer token", async () => {
    const calls: { apikey: string | null; authorization: string | null }[] = [];
    const fetchMock = async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({
        apikey: headers.get("apikey"),
        authorization: headers.get("Authorization"),
      });
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const client = createClient(
      "https://example.supabase.co",
      "sb_publishable_test",
      {
        auth: { persistSession: false, detectSessionInUrl: false },
        global: { fetch: fetchMock },
      },
    );

    const { data, error } = await client
      .from("drawings")
      .select("id")
      .order("updated_at", { ascending: false });

    expect(error).toBeNull();
    expect(data).toEqual([]);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.at(-1)?.apikey).toBe("sb_publishable_test");
    expect(calls.at(-1)?.authorization ?? "").not.toMatch(/^Bearer ey/);
  });
});
