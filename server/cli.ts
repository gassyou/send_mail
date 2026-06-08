export interface CliOptions {
  port?: number;
  host?: string;
  config?: string;
  open: boolean;
  help: boolean;
}

export function parseCli(args: string[]): CliOptions {
  const opts: CliOptions = { open: true, help: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--port") {
      const v = args[++i];
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 65535) {
        throw new Error(`Invalid --port value: ${v}`);
      }
      opts.port = n;
    } else if (a === "--host") {
      opts.host = args[++i];
      if (!opts.host) throw new Error("--host requires a value");
    } else if (a === "--config") {
      opts.config = args[++i];
      if (!opts.config) throw new Error("--config requires a value");
    } else if (a === "--no-open") {
      opts.open = false;
    } else if (a === "--help" || a === "-h") {
      printHelp();
      // Surface help as a thrown error so the caller can decide to exit.
      // Tests use this signal; main.ts calls Deno.exit(0) on help.
      throw new Error("--help handled");
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
}

export function resolvePort(cliPort: number | undefined, envPort: string | undefined): number {
  if (cliPort !== undefined) return cliPort;
  if (envPort) {
    const n = Number(envPort);
    if (Number.isInteger(n) && n >= 1 && n <= 65535) return n;
  }
  return 8000;
}

export function resolveHost(cliHost: string | undefined): string {
  return cliHost ?? "127.0.0.1";
}

export function printHelp(): void {
  console.log(`send_mail — Deno + Vue 3 SMTP mail tool

Usage:
  send_mail [options]

Options:
  --port <number>      HTTP port (env: SEND_MAIL_PORT, default 8000)
  --host <string>      HTTP bind address (default 127.0.0.1)
  --config <path>      Config file path (default ./config.json)
  --no-open            Do not auto-open browser on start
  --help, -h           Show this help
`);
}
