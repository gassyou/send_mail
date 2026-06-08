# send_mail

Deno + Vue 3 mail-sending tool. Compiles to a single executable.

## Quick start

```bash
# 1. Build
deno task build
deno task compile

# 2. Run
./send_mail
# → auto-opens http://127.0.0.1:8000 in your browser
```

Configure SMTP in the Settings page, then compose and send.

## CLI

```bash
./send_mail --port 9000
./send_mail --no-open
./send_mail --config /path/to/config.json
```

## Development

```bash
deno task dev          # backend
deno task dev:web      # frontend (separate terminal)
deno task test
```
