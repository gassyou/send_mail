export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  /** "separate" = one email per recipient; "combined" = single email to all. */
  sendMode: "separate" | "combined";
}

export interface ServerConfig {
  host: string;
  port: number;
}

export interface AppConfig {
  smtp: SmtpConfig;
  server: ServerConfig;
}

export function defaultConfig(): AppConfig {
  return {
    smtp: {
      host: "",
      port: 465,
      secure: true,
      username: "",
      password: "",
      fromName: "",
      sendMode: "separate",
    },
    server: { host: "127.0.0.1", port: 8000 },
  };
}

export async function readConfig(path: string): Promise<AppConfig> {
  let raw: string;
  try {
    raw = await Deno.readTextFile(path);
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) {
      return defaultConfig();
    }
    throw err;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new Error(`Config file is not valid JSON: ${(e as Error).message}`);
  }
  return mergeConfig(defaultConfig(), parsed);
}

export async function writeConfig(path: string, config: AppConfig): Promise<void> {
  await Deno.writeTextFile(path, JSON.stringify(config, null, 2));
}

function mergeConfig(base: AppConfig, raw: unknown): AppConfig {
  const r = (raw ?? {}) as { smtp?: Partial<SmtpConfig>; server?: Partial<ServerConfig> };
  return {
    smtp: { ...base.smtp, ...(r.smtp ?? {}) },
    server: { ...base.server, ...(r.server ?? {}) },
  };
}

export function maskPassword(_pw: string): string {
  return "********";
}

export function publicConfig(c: AppConfig): Omit<AppConfig, "smtp"> & {
  smtp: Omit<SmtpConfig, "password"> & { password: string };
  configured: boolean;
} {
  return {
    smtp: { ...c.smtp, password: maskPassword(c.smtp.password) },
    server: c.server,
    configured: Boolean(c.smtp.host && c.smtp.username && c.smtp.password),
  };
}
