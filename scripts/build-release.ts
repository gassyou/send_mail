#!/usr/bin/env -S deno run --allow-net --allow-read --allow-write --allow-env --allow-run --allow-ffi

/**
 * scripts/build-release.ts
 *
 * Full build pipeline: frontend → embed → SQLite libs → cross-compile three platforms → zip.
 *
 * Usage:
 *   deno task release (via deno.json tasks)
 *   deno run --allow-all scripts/build-release.ts
 *
 * Platforms built:
 *   macOS ARM64  → release/macos-arm64/send_mail
 *   macOS x64    → release/macos-x64/send_mail
 *   Windows x64  → release/windows-x64/send_mail.exe
 */

import { emptyDir, ensureDir } from "jsr:@std/fs@^1.0";
import { join, dirname } from "jsr:@std/path@^1.0";

// ─── config ───────────────────────────────────────────────────────────────────────

// Resolve project root from this script's location, regardless of cwd.
const SCRIPT_URL = new URL(import.meta.url);
const ROOT = dirname(dirname(SCRIPT_URL.pathname.replace(/^\/([A-Z]:)/, "$1")));
const RELEASE = join(ROOT, "release");
const WEB_DIST = join(ROOT, "web", "dist");
const STATIC_OUT = join(ROOT, "server", "static.generated.ts");

const PLATFORMS = [
  {
    name: "macos-arm64",
    target: "aarch64-apple-darwin",
    exeOut: "send_mail",
    zipOut: "macos-arm64.zip",
    sqliteLib: "libsqlite3_aarch64.dylib",
  },
  {
    name: "macos-x64",
    target: "x86_64-apple-darwin",
    exeOut: "send_mail",
    zipOut: "macos-x64.zip",
    sqliteLib: "libsqlite3.dylib",
  },
  {
    name: "windows-x64",
    target: "x86_64-pc-windows-msvc",
    exeOut: "send_mail.exe",
    zipOut: "windows-x64.zip",
    sqliteLib: "sqlite3.dll",
  },
];

const SQLITE_VERSION = "0.12.0";
const SQLITE_BASE = `https://github.com/denodrivers/sqlite3/releases/download/${SQLITE_VERSION}`;

// ─── helpers ────────────────────────────────────────────────────────────────────

function ok(msg: string) { console.log(`  ✓ ${msg}`); }
function info(msg: string) { console.log(` → ${msg}`); }
function die(msg: string): never { console.error(`\n❌ ${msg}`); Deno.exit(1); }

async function run(args: string[], opts?: { cwd?: string } & Omit<Deno.CommandOptions, "cwd">): Promise<void> {
  const cmd = new Deno.Command(args[0], { args: args.slice(1), cwd: opts?.cwd, ...opts });
  const out = await cmd.output();
  if (!out.success) {
    const stderr = new TextDecoder().decode(out.stderr).trim();
    die(`Command failed: ${args.join(" ")}\n${stderr}`);
  }
}

async function runQuiet(args: string[]): Promise<void> {
  const cmd = new Deno.Command(args[0], { args: args.slice(1) });
  const out = await cmd.output();
  if (!out.success) {
    // swallow stderr — only fail if truly needed
  }
}

// ─── step 1: build frontend ──────────────────────────────────────────────────

async function stepBuildFrontend(): Promise<void> {
  console.log("\n📦 Step 1: Building frontend (web/dist)");
  const hasNpm = await runQuiet(["npm", "--version"]).then(() => true).catch(() => false);
  if (!hasNpm) die("npm not found — install Node.js to build the frontend");

  // Build the Vue app
  await run(["npm", "run", "build"], { cwd: join(ROOT, "web") });
  ok("Frontend built");

  // Embed into server/
  await run(["deno", "run", "--allow-read", "--allow-write", "scripts/build-frontend.ts"], { cwd: ROOT });
  ok(`Embedded in server/static.generated.ts`);
}

// ─── step 2: fetch SQLite libs ───────────────────────────────────────────────

async function stepFetchSqliteLibs(): Promise<void> {
  console.log("\n📥 Step 2: Fetching SQLite native libraries");
  for (const p of PLATFORMS) {
    const dest = join(RELEASE, p.name, p.sqliteLib);
    const url = `${SQLITE_BASE}/${p.sqliteLib}`;

    // Skip download if file already exists and is non-empty (prevents re-download on network issues)
    try {
      const stat = await Deno.stat(dest);
      if (stat.size > 0) {
        ok(`${p.name}: ${p.sqliteLib} already present (${(stat.size / 1024 / 1024).toFixed(1)} MB), skipping`);
        if (p.name.startsWith("macos")) {
          await run(["xattr", "-dr", "com.apple.quarantine", dest]).catch(() => {});
          await run(["xattr", "-d", "com.apple.provenance", dest]).catch(() => {});
          await run(["codesign", "--force", "--sign", "-", dest]).catch(() => {});
          ok(`${p.name}: dylib finalized`);
        }
        continue;
      }
    } catch {
      // File doesn't exist yet — proceed with download
    }

    console.log(`  ↓ ${url}`);
    await ensureDir(dirname(dest));
    try {
      await run([
        "curl", "-L", "-f", "-sS",
        "--connect-timeout", "30", "--max-time", "300",
        "-o", dest, url,
      ]);
      ok(`${p.name}: ${p.sqliteLib}`);

      if (p.name.startsWith("macos")) {
        // Strip quarantine + ad-hoc sign on macOS
        await run(["xattr", "-dr", "com.apple.quarantine", dest]).catch(() => {});
        await run(["xattr", "-d", "com.apple.provenance", dest]).catch(() => {});
        await run(["codesign", "--force", "--sign", "-", dest]).catch(() => {});
        ok(`${p.name}: dylib finalized (quarantine stripped, ad-hoc signed)`);
      }
    } catch (e) {
      die(`Failed to download ${p.sqliteLib}: ${(e as Error).message}`);
    }
  }
}

// ─── step 3: compile each platform ───────────────────────────────────────────

const COMPILE_FLAGS = [
  "--allow-net", "--allow-read", "--allow-write",
  "--allow-env", "--allow-run", "--allow-ffi",
];

async function stepCompile(): Promise<void> {
  console.log("\n🔨 Step 3: Cross-compiling executables");
  for (const p of PLATFORMS) {
    console.log(`  Compiling ${p.name}...`);
    const outPath = join(RELEASE, p.name, p.exeOut);
    const targetFlag = ["--target", p.target];
    const outFlag = ["--output", outPath];
    const mainPath = join(ROOT, "main.ts");

    await run(["deno", "compile", ...targetFlag, ...outFlag, ...COMPILE_FLAGS, mainPath]);
    ok(`${p.name}: ${p.exeOut}`);
  }
}

// ─── step 4: zip each platform ───────────────────────────────────────────────

async function stepZip(): Promise<void> {
  console.log("\n📦 Step 4: Packaging release zip archives");
  for (const p of PLATFORMS) {
    const srcDir = join(RELEASE, p.name);
    const zipPath = join(RELEASE, p.zipOut);
    info(`Zipping ${p.name}/ → ${p.zipOut}`);

    // Remove old zip first so we don't accumulate stale content
    try { await Deno.remove(zipPath); } catch { /* ignore */ }

    // Use ditto on macOS (preserves resource forks / macOS metadata)
    const hasDitto = await runQuiet(["ditto", "--version"]).then(() => true).catch(() => false);
    if (hasDitto) {
      await run(["ditto", "-c", "-k", "--sequesterRsrc", srcDir, zipPath]);
    } else {
      // Fallback: zip -r (Linux/Windows Git Bash)
      await run(["zip", "-r", "-9", zipPath, p.name + "/"], { cwd: RELEASE });
    }
    ok(`${p.zipOut}`);
  }
}

// ─── main ─────────────────────────────────────────────────────────────────────

async function main() {
  const start = Date.now();

  console.log("========================================");
  console.log("  send_mail release build pipeline");
  console.log("========================================");

  await stepBuildFrontend();
  await stepFetchSqliteLibs();
  await stepCompile();
  await stepZip();

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n✅ All done in ${elapsed}s`);
  console.log("  release/macos-arm64/send_mail");
  console.log("  release/macos-x64/send_mail");
  console.log("  release/windows-x64/send_mail.exe");
}

if (import.meta.main) {
  await main();
}