import { assertEquals, assertExists } from "jsr:@std/assert@^1.0";
import "../_test_native_lib.ts";
import { openDb, listHistory } from "../../server/db.ts";
import { defaultConfig, writeConfig, readConfig } from "../../server/config.ts";
import { matchRoute, parseQuery, type Route } from "../../server/router.ts";
import { getConfig, putConfig } from "../../server/api/config.ts";
import { postTest } from "../../server/api/test.ts";
import { postSend } from "../../server/api/send.ts";
import { deleteAll, getHistory } from "../../server/api/history.ts";

// Helper: build a Request, run it through the route dispatcher.
async function dispatch(
  method: string,
  path: string,
  body: BodyInit | null,
  configPath: string,
  db: ReturnType<typeof openDb>,
  contentType?: string,
) {
  const routes: Route[] = [
    { method: "GET", path: "/api/config", handler: (ctx) => getConfig(ctx, configPath) },
    { method: "PUT", path: "/api/config", handler: (ctx) => putConfig(ctx, configPath) },
    { method: "POST", path: "/api/test", handler: (ctx) => postTest(ctx, configPath) },
    { method: "POST", path: "/api/send", handler: (ctx) => postSend(ctx, configPath, db) },
    { method: "GET", path: "/api/history", handler: (ctx) => getHistory(ctx, db) },
    { method: "DELETE", path: "/api/history", handler: (ctx) => deleteAll(ctx, db) },
  ];
  const headers: HeadersInit = contentType ? { "content-type": contentType } : {};
  const req = new Request(`http://localhost${path}`, { method, body, headers });
  const url = new URL(req.url);
  const m = matchRoute(method, url.pathname, routes);
  if (!m) throw new Error("no route");
  return await m.route.handler({ req, url, params: m.params, search: parseQuery(url.searchParams.toString()) });
}

async function fixtures() {
  const cfgPath = await Deno.makeTempFile({ suffix: ".json" });
  const dbPath = await Deno.makeTempFile({ suffix: ".db" });
  const cfg = defaultConfig();
  cfg.smtp.host = "smtp.example.com";
  cfg.smtp.username = "user@example.com";
  cfg.smtp.password = "secret";
  await writeConfig(cfgPath, cfg);
  const db = openDb(dbPath);
  return { cfgPath, dbPath, db, cleanup: async () => { db.close(); await Deno.remove(cfgPath); await Deno.remove(dbPath); } };
}

Deno.test("integration: GET /api/config returns masked password", async () => {
  const f = await fixtures();
  try {
    const res = await dispatch("GET", "/api/config", null, f.cfgPath, f.db);
    assertEquals(res.status, 200);
    const j = await res.json();
    assertEquals(j.smtp.password, "********");
    assertEquals(j.configured, true);
  } finally { await f.cleanup(); }
});

Deno.test("integration: PUT /api/config with masked password keeps existing", async () => {
  const f = await fixtures();
  try {
    const body = JSON.stringify({ smtp: { host: "smtp.new.com", port: 465, secure: true, username: "u@x", password: "********", fromName: "X" } });
    const res = await dispatch("PUT", "/api/config", body, f.cfgPath, f.db, "application/json");
    assertEquals(res.status, 200);
    const onDisk = await readConfig(f.cfgPath);
    assertEquals(onDisk.smtp.password, "secret"); // unchanged
    assertEquals(onDisk.smtp.host, "smtp.new.com");
  } finally { await f.cleanup(); }
});

Deno.test("integration: POST /api/send with invalid email returns 400", async () => {
  const f = await fixtures();
  try {
    const form = new FormData();
    form.append("to", "not-an-email");
    form.append("html", "<p>hi</p>");
    const res = await dispatch("POST", "/api/send", form, f.cfgPath, f.db);
    assertEquals(res.status, 400);
  } finally { await f.cleanup(); }
});

Deno.test("integration: POST /api/send records failed history when SMTP unreachable", async () => {
  const f = await fixtures();
  // Override to an unreachable host with bad port so the SMTP call fails quickly.
  const cfg = await readConfig(f.cfgPath);
  cfg.smtp.host = "127.0.0.1";
  cfg.smtp.port = 1;
  cfg.smtp.secure = false;
  await writeConfig(f.cfgPath, cfg);
  try {
    const form = new FormData();
    form.append("to", "ok@example.com");
    form.append("subject", "Test");
    form.append("html", "<p>hi</p>");
    const res = await dispatch("POST", "/api/send", form, f.cfgPath, f.db);
    assertEquals(res.status, 502);
    const j = await res.json();
    assertEquals(j.success, false);
    const list = listHistory(f.db, { page: 1, pageSize: 10 });
    assertEquals(list.total, 1);
    assertEquals(list.items[0].success, 0);
    assertExists(list.items[0].errorMessage);
  } finally { await f.cleanup(); }
});

Deno.test("integration: GET /api/history filters by success", async () => {
  const f = await fixtures();
  try {
    // Inject two history rows directly
    const { insertHistory } = await import("../../server/db.ts");
    insertHistory(f.db, { fromAddr: "a", toAddrs: "b", subject: "ok", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: true, errorMessage: null });
    insertHistory(f.db, { fromAddr: "a", toAddrs: "b", subject: "bad", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: false, errorMessage: "x" });
    const ok = await dispatch("GET", "/api/history?success=1", null, f.cfgPath, f.db);
    const okJ = await ok.json();
    assertEquals(okJ.total, 1);
    assertEquals(okJ.items[0].subject, "ok");
  } finally { await f.cleanup(); }
});

Deno.test("integration: DELETE /api/history clears all", async () => {
  const f = await fixtures();
  try {
    const { insertHistory } = await import("../../server/db.ts");
    insertHistory(f.db, { fromAddr: "a", toAddrs: "b", subject: "x", bodySize: 0, attachmentCount: 0, attachmentNames: "", success: true, errorMessage: null });
    const res = await dispatch("DELETE", "/api/history", null, f.cfgPath, f.db);
    assertEquals(res.status, 200);
    const list = listHistory(f.db, { page: 1, pageSize: 10 });
    assertEquals(list.total, 0);
  } finally { await f.cleanup(); }
});
