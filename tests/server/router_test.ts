import { assertEquals } from "jsr:@std/assert@^1.0";
import { matchRoute, json, errorJson, parseQuery, type RouteContext } from "../../server/router.ts";

Deno.test("matchRoute: exact method+path", () => {
  const m = matchRoute("GET", "/api/config", [
    { method: "GET", path: "/api/config", handler: () => new Response() },
  ]);
  assertEquals(m !== null, true);
});

Deno.test("matchRoute: wrong method returns null", () => {
  const m = matchRoute("POST", "/api/config", [
    { method: "GET", path: "/api/config", handler: () => new Response() },
  ]);
  assertEquals(m, null);
});

Deno.test("matchRoute: parametric path extracts id", () => {
  const m = matchRoute("DELETE", "/api/history/42", [
    { method: "DELETE", path: "/api/history/:id", handler: () => new Response() },
  ]);
  assertEquals(m !== null, true);
  assertEquals(m!.params.id, "42");
});

Deno.test("matchRoute: not found returns null", () => {
  const m = matchRoute("GET", "/api/nope", [
    { method: "GET", path: "/api/config", handler: () => new Response() },
  ]);
  assertEquals(m, null);
});

Deno.test("json: returns Response with JSON body", async () => {
  const r = json({ a: 1 });
  assertEquals(r.status, 200);
  assertEquals(r.headers.get("content-type"), "application/json; charset=utf-8");
  assertEquals(await r.json(), { a: 1 });
});

Deno.test("errorJson: status 400 + message", async () => {
  const r = errorJson(400, "bad");
  assertEquals(r.status, 400);
  assertEquals(await r.json(), { success: false, error: "bad" });
});

Deno.test("parseQuery: extracts page=2&pageSize=10", () => {
  const q = parseQuery("page=2&pageSize=10&q=hi");
  assertEquals(q.page, "2");
  assertEquals(q.pageSize, "10");
  assertEquals(q.q, "hi");
});
