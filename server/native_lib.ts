// Locate the SQLite native library and point @db/sqlite at it via the
// DENO_SQLITE_PATH env var. This must run as a side-effect BEFORE any module
// that imports @db/sqlite is evaluated, so the env var is set the moment
// @db/sqlite's ffi.ts top-level code calls Deno.dlopen.
//
// Why: @db/sqlite@0.12.0 normally downloads sqlite3.dll / libsqlite3.dylib
// from github.com/denodrivers/sqlite3 via @denosaurs/plug on first use, which
// fails on machines with no GitHub access. We ship the library file in the
// release folder and tell @db/sqlite to load it from disk.
//
// CRITICAL: This module's top-level code MUST be fully synchronous. ES module
// evaluation walks the import graph in order, but if this module hits an
// `await` it yields and the next import (which transitively imports
// @db/sqlite) is evaluated in parallel. By the time @db/sqlite's ffi.ts reads
// the env var, this module may not have set it yet — and the program falls
// back to the GitHub download. Use only sync APIs (Deno.statSync etc.).
//
// Search order:
//   1. Sibling of the running executable (release/<platform>/<libname>).
//   2. Current working directory.
//
// Reference: @db/sqlite@0.12.0/src/ffi.ts honours DENO_SQLITE_PATH:
//   } else if (customPath) {
//     lib = Deno.dlopen(customPath, symbols).symbols;
//   }

function libNameFor(os: typeof Deno.build.os, arch: typeof Deno.build.arch): string {
  if (os === "windows") return "sqlite3.dll";
  if (os === "darwin") {
    return arch === "aarch64" ? "libsqlite3_aarch64.dylib" : "libsqlite3.dylib";
  }
  return arch === "aarch64" ? "libsqlite3_aarch64.so" : "libsqlite3.so";
}

function joinPath(dir: string, file: string): string {
  const sep = Deno.build.os === "windows" ? "\\" : "/";
  const cleanDir = dir.replace(/[\\/]+$/, "");
  return cleanDir + sep + file;
}

function normalizeForLog(p: string): string {
  if (Deno.build.os === "windows") return p.replace(/\//g, "\\");
  return p;
}

const libName = libNameFor(Deno.build.os, Deno.build.arch);

const tried: string[] = [];
let resolved: string | null = null;
let exeDir = "";

// Strategy 1: next to the executable.
try {
  const exePath = Deno.execPath();
  // On Windows paths may use either separator, or both. Split on either.
  const lastSep = Math.max(exePath.lastIndexOf("/"), exePath.lastIndexOf("\\"));
  exeDir = lastSep >= 0 ? exePath.substring(0, lastSep + 1) : "";
  const candidate = joinPath(exeDir, libName);
  tried.push(candidate);
  try {
    const stat = Deno.statSync(candidate);
    if (stat.isFile) resolved = candidate;
  } catch {
    // not found there, fall through
  }
} catch {
  // Deno.execPath() can fail in some edge cases; ignore.
}

// Strategy 2: cwd.
if (!resolved) {
  const candidate = joinPath(Deno.cwd(), libName);
  tried.push(candidate);
  try {
    const stat = Deno.statSync(candidate);
    if (stat.isFile) resolved = candidate;
  } catch {
    // not found there either
  }
}

if (!resolved) {
  const list = tried.map((p, i) => `    ${i + 1}. ${normalizeForLog(p)}`).join("\n");
  console.error(
    `[native_lib] ERROR: Could not find the SQLite native library (${libName}).\n` +
      `  Looked in:\n${list}\n` +
      `  Make sure the release folder is complete (it should ship ${libName} next to the executable).\n` +
      `  If you are running from source, run \`deno task release:fetch-libs\` to download the libraries.`,
  );
  Deno.exit(1);
}

try {
  Deno.env.set("DENO_SQLITE_PATH", resolved);
} catch (e) {
  console.error(
    `[native_lib] ERROR: Found ${libName} at ${normalizeForLog(resolved)} but failed to set DENO_SQLITE_PATH: ${(e as Error).message}`,
  );
  Deno.exit(1);
}

console.log(`[native_lib] DENO_SQLITE_PATH=${normalizeForLog(resolved)}`);
