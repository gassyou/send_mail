import type { AppConfig } from "../config.ts";
import { readConfig } from "../config.ts";
import { sendMail } from "../mailer.ts";
import { errorJson, json, type RouteContext } from "../router.ts";

export async function postTest(_ctx: RouteContext, configPath: string): Promise<Response> {
  const cfg = await readConfig(configPath);
  if (!cfg.smtp.host || !cfg.smtp.username || !cfg.smtp.password) {
    return errorJson(400, "SMTP 尚未配置");
  }
  try {
    await sendMail({
      host: cfg.smtp.host,
      port: cfg.smtp.port,
      secure: cfg.smtp.secure,
      username: cfg.smtp.username,
      password: cfg.smtp.password,
      fromName: cfg.smtp.fromName,
      to: [cfg.smtp.username],
      subject: "[send_mail] Test",
      html: "<p>This is a test email from <b>send_mail</b>.</p>",
      attachments: [],
    });
    return json({ success: true, message: `测试邮件已发送到 ${cfg.smtp.username}` });
  } catch (e) {
    return errorJson(502, (e as Error).message);
  }
}
