// Embedded static files. After `deno task embed`, STATIC_FILES is populated.
// In DEV mode (DEV=1), we fall back to reading from web/dist on disk so
// frontend iteration doesn't require a rebuild.

import { STATIC_FILES } from "./static.generated.ts";

const DEV = Deno.env.get("DEV") === "1";
const DEV_DIR = "./web/dist";

export function serveStatic(pathname: string): Promise<Response> | Response {
  // Normalize: default to "/"
  let p = pathname === "/" ? "/" : pathname;

  // Try embedded first.
  const embedded = STATIC_FILES[p] || (p === "/" ? STATIC_FILES["/index.html"] : undefined);
  if (embedded) {
    return new Response(decode(embedded) as BodyInit, {
      headers: { "content-type": embedded.contentType, "cache-control": "no-cache" },
    });
  }

  // SPA fallback: any path that doesn't look like a file → "/"
  if (!p.includes(".")) {
    const root = STATIC_FILES["/index.html"];
    if (root) {
      return new Response(decode(root) as BodyInit, {
        headers: { "content-type": root.contentType, "cache-control": "no-cache" },
      });
    }
  }

  // Dev fallback: read from disk.
  if (DEV) {
    const filePath = DEV_DIR + (p === "/" ? "/index.html" : p);
    return Deno.readFile(filePath).then(
      (bytes) =>
        new Response(bytes, {
          headers: { "content-type": guessType(p), "cache-control": "no-cache" },
        }),
      () => new Response("Not found", { status: 404 }),
    );
  }

  return new Response("Not found", { status: 404 });
}

function decode(f: { data: string; encoding: "utf8" | "base64" }): Uint8Array | string {
  return f.encoding === "base64" ? base64ToBytes(f.data) : f.data;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function guessType(p: string): string {
  if (p.endsWith(".html")) return "text/html; charset=utf-8";
  if (p.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (p.endsWith(".css")) return "text/css; charset=utf-8";
  if (p.endsWith(".json")) return "application/json; charset=utf-8";
  if (p.endsWith(".svg")) return "image/svg+xml";
  if (p.endsWith(".woff2")) return "font/woff2";
  if (p.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}
