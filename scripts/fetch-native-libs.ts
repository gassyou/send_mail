// Downloads the SQLite native libraries used by @db/sqlite@0.12.0 from
// github.com/denodrivers/sqlite3 and copies them into the release folders so
// the compiled executables can boot without network access.
//
// Run from the project root:
//   deno task release:fetch-libs
//
// Idempotent: re-running just overwrites the local files.
//
// We shell out to `curl` because Deno's fetch on some networks times out on
// the GitHub → release-assets redirect chain, where curl handles it fine.
//
// On macOS we also strip the `com.apple.quarantine` xattr and ad-hoc codesign
// each dylib. Without this, a freshly-downloaded dylib carries the browser's
// "downloaded from the internet" quarantine, and macOS refuses to load it
// into the hardened Deno process ("library load disallowed by system policy").
// The end user shouldn't have to right-click → Open to clear this.

const VERSION = "0.12.0";
const BASE = `https://github.com/denodrivers/sqlite3/releases/download/${VERSION}`;

interface Target {
  url: string;
  dest: string;
  label: string;
}

const targets: Target[] = [
  { url: `${BASE}/sqlite3.dll`, dest: "release/windows-x64/sqlite3.dll", label: "windows-x64" },
  { url: `${BASE}/libsqlite3.dylib`, dest: "release/macos-x64/libsqlite3.dylib", label: "macos-x64" },
  { url: `${BASE}/libsqlite3_aarch64.dylib`, dest: "release/macos-arm64/libsqlite3_aarch64.dylib", label: "macos-arm64" },
];

function die(msg: string): never {
  console.error(`❌ ${msg}`);
  Deno.exit(1);
}

async function run(cmd: string, args: string[]): Promise<void> {
  const c = new Deno.Command(cmd, { args });
  const out = await c.output();
  if (!out.success) {
    const stderr = new TextDecoder().decode(out.stderr).trim();
    die(`${cmd} ${args.join(" ")} failed: ${stderr}`);
  }
}

async function downloadWithCurl(url: string, dest: string): Promise<void> {
  console.log(`↓ ${url}`);
  const parent = dest.substring(0, dest.lastIndexOf("/"));
  if (parent) await Deno.mkdir(parent, { recursive: true });

  const c = new Deno.Command("curl", {
    args: [
      "-L",
      "-f",
      "-sS",
      "--connect-timeout", "30",
      "--max-time", "300",
      "-o", dest,
      url,
    ],
  });
  const out = await c.output();
  if (!out.success) {
    const stderr = new TextDecoder().decode(out.stderr);
    die(`curl failed for ${url}: ${stderr.trim()}`);
  }
  const stat = await Deno.stat(dest);
  const size = (stat.size / 1024 / 1024).toFixed(2);
  console.log(`  ✓ wrote ${dest} (${size} MB)`);
}

async function finalizeMacDylib(path: string): Promise<void> {
  // Strip quarantine (added by browsers / curl on download).
  await run("xattr", ["-dr", "com.apple.quarantine", path]);
  // Strip any "provenance" / "where-froms" leftovers for cleanliness (best-effort).
  await run("xattr", ["-d", "com.apple.provenance", path]).catch(() => {});
  // Ad-hoc sign so macOS lets the hardened Deno binary load it.
  await run("codesign", ["--force", "--sign", "-", path]);
  console.log(`  ✓ finalized ${path} (quarantine stripped, ad-hoc signed)`);
}

console.log("========================================");
console.log("  Fetching SQLite native libraries");
console.log("  (one-time, on the build machine only)");
console.log("========================================");
console.log("");

for (const t of targets) {
  try {
    await downloadWithCurl(t.url, t.dest);
    if (t.label.startsWith("macos-")) {
      await finalizeMacDylib(t.dest);
    }
  } catch (e) {
    die(`Error fetching ${t.label}: ${(e as Error).message}`);
  }
}

console.log("");
console.log("✓ Done. The release folders are now self-contained.");
console.log("  Re-run `deno task build && deno task compile` and zip the folders.");
