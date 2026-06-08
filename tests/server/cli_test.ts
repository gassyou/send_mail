import { assertEquals, assertThrows } from "jsr:@std/assert@^1.0";
import { parseCli, resolvePort, resolveHost } from "../../server/cli.ts";

Deno.test("parseCli: defaults", () => {
  const opts = parseCli([]);
  assertEquals(opts.port, undefined);
  assertEquals(opts.host, undefined);
  assertEquals(opts.config, undefined);
  assertEquals(opts.open, true);
});

Deno.test("parseCli: --port", () => {
  const opts = parseCli(["--port", "9000"]);
  assertEquals(opts.port, 9000);
});

Deno.test("parseCli: --host", () => {
  const opts = parseCli(["--host", "0.0.0.0"]);
  assertEquals(opts.host, "0.0.0.0");
});

Deno.test("parseCli: --config", () => {
  const opts = parseCli(["--config", "/tmp/c.json"]);
  assertEquals(opts.config, "/tmp/c.json");
});

Deno.test("parseCli: --no-open", () => {
  const opts = parseCli(["--no-open"]);
  assertEquals(opts.open, false);
});

Deno.test("parseCli: --help exits process", () => {
  assertThrows(() => parseCli(["--help"]), Error, "--help handled");
});

Deno.test("resolvePort: CLI > env > default 8000", () => {
  assertEquals(resolvePort(9000, undefined), 9000);
  assertEquals(resolvePort(undefined, "8888"), 8888);
  assertEquals(resolvePort(undefined, undefined), 8000);
});

Deno.test("resolveHost: CLI > default 127.0.0.1", () => {
  assertEquals(resolveHost("0.0.0.0"), "0.0.0.0");
  assertEquals(resolveHost(undefined), "127.0.0.1");
});
