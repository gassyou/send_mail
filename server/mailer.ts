import { SMTPClient } from "denomailer";

/**
 * Encode a string as raw base64 (not a mime-word), suitable for use as a
 * Content-Transfer-Encoding: base64 body.
 */
function toBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

export interface SendInput {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  to: string[];
  subject: string;
  html: string;
  attachments: Array<{ filename: string; content: Uint8Array; contentType?: string }>;
}

export interface SendOptions {
  /** Inject a custom client factory (used by tests). */
  factory?: () => SMTPClient | null;
}

/**
 * RFC 2047 encode a header value when it contains non-ASCII characters.
 *
 * Returns the input unchanged when it is pure ASCII (so addresses like
 * `user@example.com` are emitted verbatim and don't get wrapped in
 * `=?utf-8?B?...?=`). Non-ASCII text (Chinese, Japanese, accented Latin,
 * etc.) is wrapped in `=?utf-8?B?…?=` — base64 is denser than the QP
 * alternative for multi-byte characters and avoids escaping edge cases.
 *
 * The wrapper `=?...?=` makes the value look like an already-encoded
 * "mime-word" to downstream consumers, so they pass it through unchanged
 * rather than re-encoding.
 */
export function encodeHeader(value: string): string {
  // deno-lint-ignore no-control-regex
  if (/^[\x00-\x7f]*$/.test(value)) return value;
  const b64 = btoa(new TextEncoder().encode(value)
    .reduce((s, b) => s + String.fromCharCode(b), ""));
  return `=?utf-8?B?${b64}?=`;
}

export async function sendMail(input: SendInput, opts: SendOptions = {}): Promise<void> {
  const client = opts.factory
    ? opts.factory()
    : new SMTPClient({
      connection: {
        hostname: input.host,
        port: input.port,
        // secure=true uses TLS (e.g. port 465); false uses STARTTLS or plain
        tls: input.secure,
        auth: {
          username: input.username,
          password: input.password,
        },
      },
    });
  if (!client) throw new Error("SMTP client not available");
  try {
    // Bypass denomailer's quotedPrintableEncode (which has a replaceAll bug:
    // data.replaceAll("=", "=3D") returns a new string but discards it, so bare
    // "=" characters in HTML are never escaped). Instead, provide mimeContent
    // with base64-encoded HTML directly so no QP encoding happens.
    //
    // Subject is sent via the headers parameter so it bypasses denomailer's
    // own quotedPrintableEncodeInline (which would QP-encode it, and QP
    // encoding produces soft line breaks that some mail clients mishandle,
    // breaking multi-byte UTF-8 sequences). Our B-base64 pre-encoded Subject
    // is written after the standard Subject line via the headers parameter;
    // the second occurrence takes precedence per RFC 5322.
    //
    // From display name: passed raw UTF-8 — denomailer's parseSingleEmail
    // handles it correctly (short strings have no soft-break issues).
    //
    // Only attachment filenames are pre-encoded because denomailer does NOT
    // mime-encode them at all (it writes filename=... raw into headers).
    const b64Html = toBase64(input.html);
    await client.send({
      from: input.fromName
        ? `${input.fromName} <${input.username}>`
        : input.username,
      to: input.to,
      subject: " ",
      mimeContent: [
        {
          mimeType: "text/html; charset=utf-8",
          content: b64Html,
          transferEncoding: "base64",
        },
      ],
      headers: {
        Subject: encodeHeader(input.subject),
      },
      // deno-lint:ignore no-explicit-any
      attachments: input.attachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        encoding: "binary" as const,
        ...(a.contentType ? { contentType: a.contentType } : {}),
      })) as any,
    });
  } catch (e) {
    throw new Error(classifyError(e));
  } finally {
    try { await client.close(); } catch { /* ignore */ }
  }
}

export function classifyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/535|Authentication failed|Invalid credentials/i.test(raw)) {
    return `SMTP 认证失败: 账号或授权码错误 (${raw})`;
  }
  if (/ECONNECTION|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|Connection refused|cannot connect/i.test(raw)) {
    return `无法连接 SMTP 服务器，请检查 host/port/网络 (${raw})`;
  }
  return raw;
}