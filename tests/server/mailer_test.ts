import { assertEquals, assertRejects, assertStringIncludes, assertMatch, assertNotMatch } from "jsr:@std/assert@^1.0";
import { sendMail, classifyError, encodeHeader, type SendInput } from "../../server/mailer.ts";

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

Deno.test("encodeHeader: ASCII passes through unchanged", () => {
  assertEquals(encodeHeader("Hello, world!"), "Hello, world!");
  assertEquals(encodeHeader("user@example.com"), "user@example.com");
  assertEquals(encodeHeader(""), "");
  assertEquals(encodeHeader("Plain text subject"), "Plain text subject");
});

Deno.test("encodeHeader: Chinese (中文) is mime-word B-encoded", () => {
  const out = encodeHeader("中文测试");
  assertMatch(out, /=\?utf-8\?B\?[A-Za-z0-9+/=]+\?=/);
  // Round-trip: decode the base64 part and check it matches the input.
  const m = out.match(/=\?utf-8\?B\?(.+)\?=/);
  const decoded = m?.[1] ? atob(m[1]) : "";
  const bytes = Uint8Array.from(decoded, (c) => c.charCodeAt(0));
  assertEquals(new TextDecoder().decode(bytes), "中文测试");
});

Deno.test("encodeHeader: Japanese (日本語) is mime-word B-encoded", () => {
  const out = encodeHeader("日本語の件名");
  assertMatch(out, /=\?utf-8\?B\?[A-Za-z0-9+/=]+\?=/);
  const m = out.match(/=\?utf-8\?B\?(.+)\?=/);
  const decoded = m?.[1] ? atob(m[1]) : "";
  const bytes = Uint8Array.from(decoded, (c) => c.charCodeAt(0));
  assertEquals(new TextDecoder().decode(bytes), "日本語の件名");
});

Deno.test("encodeHeader: mixed CJK + ASCII is encoded as a single mime-word", () => {
  const out = encodeHeader("Re: 你好 Project X");
  assertMatch(out, /=\?utf-8\?B\?[A-Za-z0-9+/=]+\?=/);
  const m = out.match(/=\?utf-8\?B\?(.+)\?=/);
  const decoded = m?.[1] ? atob(m[1]) : "";
  const bytes = Uint8Array.from(decoded, (c) => c.charCodeAt(0));
  assertEquals(new TextDecoder().decode(bytes), "Re: 你好 Project X");
});

Deno.test("encodeHeader: already-encoded mime-word is not double-encoded", () => {
  // If someone re-uses an already-encoded header, we should leave it alone
  // (it's pure ASCII so this naturally falls through the ASCII pass).
  const pre = "=?utf-8?B?5rWL6K+V?=";
  assertEquals(encodeHeader(pre), pre);
});

Deno.test("encodeHeader: special characters get B-encoded (no =? in body)", () => {
  // The base64 alphabet excludes ?, =, and _, so the encoded body must
  // contain none of those — important so the mime-word parses unambiguously.
  const out = encodeHeader("中?文=test_名");
  const m = out.match(/=\?utf-8\?B\?(.+)\?=/);
  const decoded = m?.[1] ? atob(m[1]) : "";
  const bytes = Uint8Array.from(decoded, (c) => c.charCodeAt(0));
  assertEquals(new TextDecoder().decode(bytes), "中?文=test_名");
  // After the charset marker `?B?` and before the closing `?=`, the body
  // must be a clean base64 string.
  assertNotMatch(m?.[1] ?? "", /[?]/);
});
