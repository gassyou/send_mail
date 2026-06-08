import { SMTPClient } from "denomailer";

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
    await client.send({
      from: input.fromName
        ? `${input.fromName} <${input.username}>`
        : input.username,
      to: input.to,
      subject: input.subject,
      content: input.html,
      html: input.html,
      // deno-lint-ignore no-explicit-any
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
