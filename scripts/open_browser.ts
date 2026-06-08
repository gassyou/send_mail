// Cross-platform: open the given URL in the user's default browser.
// Best-effort: returns true on success, false (with warn) on failure.

export async function openBrowser(url: string): Promise<boolean> {
  try {
    const cmd = buildCommand(url);
    const child = new Deno.Command(cmd[0], { args: cmd[1], stdout: "null", stderr: "null" });
    const out = await child.output();
    return out.success;
  } catch (e) {
    console.warn(`Could not auto-open browser: ${(e as Error).message}`);
    return false;
  }
}

function buildCommand(url: string): [string, string[]] {
  if (Deno.build.os === "darwin") return ["open", [url]];
  if (Deno.build.os === "windows") return ["cmd", ["/c", "start", "", url]];
  // linux + others
  return ["xdg-open", [url]];
}
