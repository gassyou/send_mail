import type { AppConfig } from "../config.ts";
import { publicConfig, readConfig, writeConfig } from "../config.ts";
import { errorJson, json, type RouteContext } from "../router.ts";

export async function getConfig(_ctx: RouteContext, configPath: string): Promise<Response> {
  const c = await readConfig(configPath);
  return json(publicConfig(c));
}

export async function putConfig(ctx: RouteContext, configPath: string): Promise<Response> {
  let body: { smtp?: Partial<AppConfig["smtp"]> };
  try {
    body = await ctx.req.json();
  } catch {
    return errorJson(400, "Invalid JSON body");
  }
  if (!body.smtp) return errorJson(400, "Missing 'smtp' field");

  const current = await readConfig(configPath);
  // Treat masked password as "do not change". Empty string is allowed to clear the password.
  const incomingPassword = body.smtp.password;
  const password = incomingPassword === "********"
    ? current.smtp.password
    : incomingPassword ?? current.smtp.password;

  const next: AppConfig = {
    smtp: {
      host: body.smtp.host ?? current.smtp.host,
      port: Number(body.smtp.port ?? current.smtp.port),
      secure: body.smtp.secure ?? current.smtp.secure,
      username: body.smtp.username ?? current.smtp.username,
      password,
      fromName: body.smtp.fromName ?? current.smtp.fromName,
      sendMode: (body.smtp.sendMode ?? current.smtp.sendMode) as "separate" | "combined",
    },
    server: current.server,
  };
  await writeConfig(configPath, next);
  return json(publicConfig(next));
}
