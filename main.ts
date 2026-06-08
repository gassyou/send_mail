#!/usr/bin/env -S deno run --allow-net --allow-read --allow-write --allow-env --allow-run
// MUST be the first import. Sets DENO_SQLITE_PATH so @db/sqlite can find
// the native library without downloading it. See server/native_lib.ts.
import "./server/native_lib.ts";
import { parseCli, printHelp, resolveHost, resolvePort } from "./server/cli.ts";
import { openDb } from "./server/db.ts";
import type { Database } from "@db/sqlite";
import { defaultConfig, readConfig, writeConfig } from "./server/config.ts";
import { matchRoute, parseQuery, type Route } from "./server/router.ts";
import { serveStatic } from "./server/static.ts";
import { getConfig, putConfig } from "./server/api/config.ts";
import { postTest } from "./server/api/test.ts";
import { postSend } from "./server/api/send.ts";
import { deleteAll, deleteOne, getHistory } from "./server/api/history.ts";
import { openBrowser } from "./scripts/open_browser.ts";

async function main() {
  let cli;
  try {
    cli = parseCli(Deno.args);
  } catch (e) {
    if ((e as Error).message === "--help handled") {
      Deno.exit(0);
    }
    console.error(`Error: ${(e as Error).message}`);
    printHelp();
    Deno.exit(1);
  }

  const configPath = cli.config ?? "./config.json";
  const host = resolveHost(cli.host);
  // env override for port
  const envPort = Deno.env.get("SEND_MAIL_PORT");
  const port = resolvePort(cli.port, envPort);

  // Ensure config.json exists with at least defaults.
  let cfg;
  try {
    cfg = await readConfig(configPath);
  } catch (e) {
    console.error(`Failed to read config: ${(e as Error).message}`);
    Deno.exit(1);
  }
  // Persist defaults only if the file truly does not exist.
  let persisted = false;
  try {
    await Deno.stat(configPath);
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) {
      await writeConfig(configPath, defaultConfig());
      persisted = true;
    } else {
      throw e;
    }
  }
  if (persisted) {
    console.log(`Created default config at ${configPath}`);
  }
  if (!cfg.smtp.host) {
    console.warn("⚠ SMTP not configured. Open the Settings page in the UI to set it up.");
  }

  // Database lives next to the executable / cwd.
  await Deno.mkdir("./data", { recursive: true });
  const db: Database = openDb("./data/send_mail.db");

  // Build routes.
  const routes: Route[] = [
    { method: "GET", path: "/api/config", handler: (ctx) => getConfig(ctx, configPath) },
    { method: "PUT", path: "/api/config", handler: (ctx) => putConfig(ctx, configPath) },
    { method: "POST", path: "/api/test", handler: (ctx) => postTest(ctx, configPath) },
    { method: "POST", path: "/api/send", handler: (ctx) => postSend(ctx, configPath, db) },
    { method: "GET", path: "/api/history", handler: (ctx) => getHistory(ctx, db) },
    { method: "DELETE", path: "/api/history", handler: (ctx) => deleteAll(ctx, db) },
    { method: "DELETE", path: "/api/history/:id", handler: (ctx) => deleteOne(ctx, db, ctx.params.id) },
  ];

  const handler = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const path = url.pathname;
    const search = parseQuery(url.searchParams.toString());

    if (path.startsWith("/api/")) {
      const m = matchRoute(req.method, path, routes);
      if (!m) {
        return new Response(JSON.stringify({ success: false, error: "Not found" }), {
          status: 404,
          headers: { "content-type": "application/json; charset=utf-8" },
        });
      }
      try {
        return await m.route.handler({
          req,
          url,
          params: m.params,
          search,
        });
      } catch (e) {
        console.error("Handler error:", e);
        return new Response(
          JSON.stringify({ success: false, error: (e as Error).message }),
          { status: 500, headers: { "content-type": "application/json; charset=utf-8" } },
        );
      }
    }

    // Static / SPA fallback.
    return await serveStatic(path);
  };

  const server = Deno.serve({ hostname: host, port, onListen: ({ hostname, port }) => {
    const url = `http://${hostname}:${port}`;
    console.log(`✓ send_mail listening on ${url}`);
    if (cli.open && (hostname === "127.0.0.1" || hostname === "localhost")) {
      openBrowser(url);
    }
  } }, handler);

  // Graceful shutdown
  Deno.addSignalListener("SIGINT", () => { server.shutdown(); db.close(); });
  Deno.addSignalListener("SIGTERM", () => { server.shutdown(); db.close(); });
}

if (import.meta.main) {
  await main();
}
