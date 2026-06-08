// Test-only helper. Sets DENO_SQLITE_PATH if the native lib is locatable, so
// `deno test` works offline (no GitHub download) once the release/<platform>/
// folder contains the .dll/.dylib. If no lib is found, does nothing — tests
// will then hit the original download path.

import { dirname, fromFileUrl, join } from "jsr:@std/path@^1.0";

function libNameFor(os: typeof Deno.build.os, arch: typeof Deno.build.arch): string {
  if (os === "windows") return "sqlite3.dll";
  if (os === "darwin") {
    return arch === "aarch64" ? "libsqlite3_aarch64.dylib" : "libsqlite3.dylib";
  }
  return arch === "aarch64" ? "libsqlite3_aarch64.so" : "libsqlite3.so";
}

function platformReleaseDir(os: typeof Deno.build.os, arch: typeof Deno.build.arch): string {
  if (os === "windows") return "windows-x64";
  if (os === "darwin") return arch === "aarch64" ? "macos-arm64" : "macos-x64";
  return "linux";
}

// tests/ is at <project>/tests/, this file is <project>/tests/_test_native_lib.ts
// Walk up to the project root.
const projectRoot = dirname(dirname(fromFileUrl(import.meta.url)));

const candidates: string[] = [
  // 1. release/<platform>/<libname>  (preferred; matches shipped release)
  join(projectRoot, "release", platformReleaseDir(Deno.build.os, Deno.build.arch), libNameFor(Deno.build.os, Deno.build.arch)),
  // 2. cwd
  join(Deno.cwd(), libNameFor(Deno.build.os, Deno.build.arch)),
];

for (const c of candidates) {
  try {
    const stat = await Deno.stat(c);
    if (stat.isFile) {
      Deno.env.set("DENO_SQLITE_PATH", c);
      // eslint-disable-next-line no-console
      console.log(`[test] DENO_SQLITE_PATH=${c}`);
      break;
    }
  } catch {
    // not found here
  }
}
