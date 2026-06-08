import { assertEquals, assertExists } from "jsr:@std/assert@^1.0";
import { readConfig, writeConfig, defaultConfig, maskPassword } from "../../server/config.ts";

async function withTempConfig<T>(fn: (path: string) => Promise<T>): Promise<T> {
  const path = await Deno.makeTempFile({ suffix: ".json" });
  try {
    return await fn(path);
  } finally {
    await Deno.remove(path).catch(() => {});
  }
}

Deno.test("defaultConfig has empty SMTP and port 8000", () => {
  const c = defaultConfig();
  assertEquals(c.smtp.host, "");
  assertEquals(c.smtp.port, 465);
  assertEquals(c.smtp.secure, true);
  assertEquals(c.smtp.username, "");
  assertEquals(c.smtp.password, "");
  assertEquals(c.server.host, "127.0.0.1");
  assertEquals(c.server.port, 8000);
});

Deno.test("readConfig: returns defaults when file missing", async () => {
  await withTempConfig(async (path) => {
    await Deno.remove(path);
    const c = await readConfig(path);
    assertEquals(c.server.port, 8000);
  });
});

Deno.test("writeConfig + readConfig round-trip", async () => {
  await withTempConfig(async (path) => {
    const original = defaultConfig();
    original.smtp.host = "smtp.qq.com";
    original.smtp.username = "x@y.com";
    original.smtp.password = "secret";
    await writeConfig(path, original);
    const loaded = await readConfig(path);
    assertEquals(loaded.smtp.host, "smtp.qq.com");
    assertEquals(loaded.smtp.username, "x@y.com");
    assertEquals(loaded.smtp.password, "secret");
  });
});

Deno.test("readConfig: corrupted JSON throws", async () => {
  await withTempConfig(async (path) => {
    await Deno.writeTextFile(path, "{ not valid json");
    let threw = false;
    try {
      await readConfig(path);
    } catch {
      threw = true;
    }
    assertEquals(threw, true);
  });
});

Deno.test("maskPassword returns ********", () => {
  assertEquals(maskPassword("secret"), "********");
  assertEquals(maskPassword(""), "********");
});
