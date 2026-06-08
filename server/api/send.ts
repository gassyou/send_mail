import type { Database } from "@db/sqlite";
import type { AppConfig } from "../config.ts";
import { readConfig } from "../config.ts";
import { sendMail } from "../mailer.ts";
import { insertHistory } from "../db.ts";
import { errorJson, json, type RouteContext } from "../router.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Base64 encoding expands data by ~37%, so18 MB raw allows ~25 MB after encoding.
// SMTP servers typically cap DATA content at 25 MB.
const MAX_TOTAL_BYTES = 18 * 1024 * 1024;
// Individual attachment: allow up to 20 MB raw, becomes ~27 MB after base64.
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

export async function postSend(ctx: RouteContext, configPath: string, db: Database): Promise<Response> {
  let form: FormData;
  try {
    form = await ctx.req.formData();
  } catch {
    return errorJson(400, "Expected multipart/form-data body");
  }

  const toRaw = String(form.get("to") ?? "").trim();
  const subject = String(form.get("subject") ?? "");
  const html = String(form.get("html") ?? "");
  const files = form.getAll("attachments").filter((f): f is File => f instanceof File);
  const htmlBytes = new TextEncoder().encode(html);
  const htmlSize = htmlBytes.byteLength;

  if (!toRaw) return errorJson(400, "收件人不能为空");
  if (!html) return errorJson(400, "正文不能为空");

  const recipients = toRaw.split(";").map((s) => s.trim()).filter(Boolean);
  if (recipients.length === 0) return errorJson(400, "收件人不能为空");
  if (recipients.length > 50) return errorJson(400, "收件人数量超过 50 上限");
  for (const r of recipients) {
    if (!EMAIL_RE.test(r)) return errorJson(400, `收件人邮箱格式不合法: ${r}`);
  }

  const totalBytes = htmlSize +
    files.reduce((s, f) => s + f.size, 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    return errorJson(413, `邮件总大小超过 25MB 上限 (${(totalBytes / 1024 / 1024).toFixed(1)} MB)`);
  }

  const cfg = await readConfig(configPath);
  if (!cfg.smtp.host || !cfg.smtp.username || !cfg.smtp.password) {
    return errorJson(400, "SMTP 尚未配置");
  }

  const attachments: Array<{ filename: string; content: Uint8Array; contentType?: string }> = [];
  for (const f of files) {
    if (f.size > MAX_ATTACHMENT_BYTES) {
      return errorJson(400, `附件 ${f.name} 超过 20MB 上限 (${(f.size / 1024 / 1024).toFixed(1)} MB)`);
    }
    attachments.push({
      filename: f.name,
      content: new Uint8Array(await f.arrayBuffer()),
      contentType: f.type || undefined,
    });
  }

  let success = false;
  let errorMessage: string | null = null;
  const sendMode = cfg.smtp.sendMode ?? "separate";
  try {
    if (sendMode === "separate") {
      // Send one email per recipient.
      for (const recipient of recipients) {
        await sendMail({
          host: cfg.smtp.host,
          port: cfg.smtp.port,
          secure: cfg.smtp.secure,
          username: cfg.smtp.username,
          password: cfg.smtp.password,
          fromName: cfg.smtp.fromName,
          to: [recipient],
          subject,
          html,
          attachments,
        });
      }
    } else {
      // Combined: single email to all recipients.
      await sendMail({
        host: cfg.smtp.host,
        port: cfg.smtp.port,
        secure: cfg.smtp.secure,
        username: cfg.smtp.username,
        password: cfg.smtp.password,
        fromName: cfg.smtp.fromName,
        to: recipients,
        subject,
        html,
        attachments,
      });
    }
    success = true;
  } catch (e) {
    errorMessage = (e as Error).message;
  }

  let id = 0;
  try {
    id = insertHistory(db, {
      fromAddr: cfg.smtp.username,
      toAddrs: recipients.join(";"),
      subject,
      bodySize: htmlSize,
      attachmentCount: attachments.length,
      attachmentNames: attachments.map((a) => a.filename).join(";"),
      success,
      errorMessage,
    });
  } catch (e) {
    console.warn("Failed to write history:", (e as Error).message);
  }

  if (success) {
    return json({ success: true, id, message: "发送成功" });
  }
  return errorJson(502, errorMessage ?? "Unknown error");
}
