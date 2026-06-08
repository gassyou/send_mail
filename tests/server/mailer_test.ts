import { assertEquals, assertRejects, assertStringIncludes } from "jsr:@std/assert@^1.0";
import { sendMail, classifyError, type SendInput } from "../../server/mailer.ts";

// We use the seam: sendMail accepts a `clientFactory` in tests; in production
// the default factory creates a real SmtpClient. We rebuild the public function
// with a mock factory by re-exporting through a test seam.

// To keep the API simple, we test `classifyError` directly and call
// `sendMail` against a fake server later in integration tests.

Deno.test("classifyError: auth failure", () => {
  const msg = classifyError(new Error("535 Authentication failed"));
  assertStringIncludes(msg, "账号或授权码错误");
});

Deno.test("classifyError: connection failure", () => {
  const msg = classifyError(new Error("ECONNECTION refused to smtp.x.com:465"));
  assertStringIncludes(msg, "无法连接 SMTP 服务器");
});

Deno.test("classifyError: unknown passes through", () => {
  const msg = classifyError(new Error("weird thing"));
  assertEquals(msg, "weird thing");
});

Deno.test("classifyError: non-Error returns string unchanged", () => {
  const msg = classifyError("oops");
  assertEquals(msg, "oops");
});

// Smoke test of the seam factory — verify the export accepts overrides.
Deno.test("sendMail: rejects when factory returns null client", async () => {
  const input: SendInput = {
    host: "x", port: 465, secure: true, username: "u", password: "p", fromName: "n",
    to: ["a@b.com"], subject: "s", html: "<p>h</p>", attachments: [],
  };
  await assertRejects(
    () => sendMail(input, { factory: () => null }),
    Error,
    "SMTP client not available",
  );
});
