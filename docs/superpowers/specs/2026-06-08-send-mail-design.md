# Send Mail — Design Spec

**Date:** 2026-06-08
**Status:** Approved
**Goal:** 一个使用 Deno + Vue 3 构建的轻量邮件发送工具，可编译为单文件可执行程序，发送结果可视化，历史持久化在 SQLite 中。

---

## 1. 概述

### 1.1 目标
提供"双击 exe 即可使用"的邮件发送桌面体验：
- 配置 SMTP 账号（host/port/账号/授权码/加密方式）
- 撰写富文本（HTML）邮件，支持多收件人（`;` 分隔）与附件
- 实时反馈发送成功 / 失败
- 查看与管理发送历史
- 历史持久化在本地 SQLite

### 1.2 非目标（YAGNI）
不做：多 SMTP profile 切换、定时发送、邮件模板、用户登录鉴权、IMAP 收件、邮件队列与重试。

### 1.3 部署形态
- **单文件可执行**：通过 `deno compile` 打包为 `send_mail`（macOS/Linux）或 `send_mail.exe`（Windows）。
- 启动后用系统默认浏览器自动打开 `http://127.0.0.1:<port>`。
- 配置文件 `config.json` 与 SQLite 数据库 `data/send_mail.db` 存放在 exe 同级目录。

---

## 2. 技术栈

| 层 | 选型 | 理由 |
|---|---|---|
| 运行时 | Deno 2.x | 自带 TS、内建 `Deno.serve`、支持 `compile` |
| HTTP 框架 | Deno 标准库 + 手写路由 | 体量小、单文件友好 |
| SMTP 客户端 | `denomailer` | 纯 Deno 原生、支持 TLS/STARTTLS 与附件 |
| 数据库 | `@db/sqlite` | 官方推荐，原生支持 deno compile |
| 前端框架 | Vue 3 + Vite + TypeScript | 用户要求 |
| UI 库 | Naive UI | 纯 Vue 3、TS 友好 |
| 富文本 | TinyMCE | 用户要求 |
| 前端路由 | vue-router | 单页面应用 |

---

## 3. 目录结构

```
send_mail/
├── deno.json                       # 任务、imports、compilerOptions
├── main.ts                         # 入口：解析参数、初始化 DB、启动 HTTP、自动开浏览器
├── server/
│   ├── api/
│   │   ├── config.ts               # GET/PUT /api/config
│   │   ├── test.ts                 # POST /api/test
│   │   ├── send.ts                 # POST /api/send
│   │   └── history.ts              # GET/DELETE /api/history[/:id]
│   ├── db.ts                       # SQLite 初始化与 CRUD
│   ├── mailer.ts                   # denomailer 封装
│   ├── config.ts                   # config.json 读写
│   ├── static.ts                   # 静态资源路由
│   ├── static.generated.ts         # 自动生成：内嵌的 dist/ 文件
│   └── cli.ts                      # 启动参数解析
├── web/
│   ├── package.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── main.ts
│       ├── App.vue
│       ├── router.ts
│       └── views/
│           ├── ComposeView.vue     # 发件页
│           ├── SettingsView.vue    # SMTP 配置
│           └── HistoryView.vue     # 历史记录
├── scripts/
│   └── build-frontend.ts           # 把 dist/ 内嵌进 server/static.generated.ts
├── config.json                     # 运行期创建（不存在则用默认）
├── data/
│   └── send_mail.db                # 运行期创建
└── docs/superpowers/specs/
    └── 2026-06-08-send-mail-design.md
```

---

## 4. 配置文件

`config.json` 与 exe 同目录，首次运行若无则创建并填入默认值：

```json
{
  "smtp": {
    "host": "",
    "port": 465,
    "secure": true,
    "username": "",
    "password": "",
    "fromName": ""
  },
  "server": {
    "host": "127.0.0.1",
    "port": 8000
  }
}
```

字段说明：
- `smtp.secure`：`true` 使用 SSL/TLS（端口通常 465），`false` 使用 STARTTLS（端口通常 587）。
- `smtp.password`：邮箱授权码，不是登录密码。
- `server.host`：默认 `127.0.0.1`，可改为 `0.0.0.0` 暴露到局域网。
- `server.port`：默认 8000，可被 CLI/环境变量覆盖。

---

## 5. 端口与启动参数

### 5.1 端口优先级
1. CLI `--port` 参数
2. 环境变量 `SEND_MAIL_PORT`
3. `config.json` 的 `server.port`
4. 默认 `8000`

### 5.2 CLI 参数
```
send_mail [options]

Options:
  --port <number>      HTTP 服务端口
  --host <string>      HTTP 绑定地址（默认 127.0.0.1）
  --config <path>      配置文件路径（默认 ./config.json）
  --no-open            启动后不自动打开浏览器
  --help               显示帮助
```

### 5.3 自动打开浏览器
- 仅当 `--host` 解析后为 `127.0.0.1` / `localhost` 且未传 `--no-open` 时触发。
- 跨平台命令：
  - macOS：`open <url>`
  - Linux：`xdg-open <url>`
  - Windows：`start "" <url>`（通过 `cmd /c start`）
- 端口监听成功后再调用（避免竞态）。
- 命令失败仅 warn 日志，不影响服务运行。

---

## 6. 数据模型

### 6.1 SQLite 表 `mail_history`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | INTEGER | PK AUTOINCREMENT | 主键 |
| created_at | TEXT | NOT NULL | ISO 8601 UTC 时间戳 |
| from_addr | TEXT | NOT NULL | 发件人邮箱 |
| to_addrs | TEXT | NOT NULL | 收件人列表（`;` 连接） |
| subject | TEXT | | 主题（可空） |
| body_size | INTEGER | NOT NULL | HTML 正文字节长度 |
| attachment_count | INTEGER | NOT NULL | 附件数量 |
| attachment_names | TEXT | | 附件文件名（`;` 连接） |
| success | INTEGER | NOT NULL | 1=成功，0=失败 |
| error_message | TEXT | | 失败时的错误信息 |

索引：
- `idx_mail_history_created_at` on `(created_at DESC)` —— 历史列表按时间倒序
- `idx_mail_history_success` on `(success)` —— 按成功/失败筛选

**不存数据库的内容**：
- HTML 正文（可能含敏感信息、体积大）
- 附件文件本身（体积大）

---

## 7. API 设计

所有 `/api/*` 返回 JSON。错误统一格式：
```json
{ "success": false, "error": "人类可读的错误信息" }
```

### 7.1 `GET /api/config`
返回 SMTP 配置（密码字段脱敏为 `********`）。
```json
{
  "smtp": {
    "host": "smtp.qq.com",
    "port": 465,
    "secure": true,
    "username": "xxx@qq.com",
    "password": "********",
    "fromName": "My Name"
  },
  "configured": true
}
```

### 7.2 `PUT /api/config`
更新 SMTP 配置，请求体为完整 smtp 对象（密码若为 `********` 表示不修改）。
```json
{ "smtp": { "host": "...", "port": 465, "secure": true, "username": "...", "password": "新密码或留空", "fromName": "..." } }
```

### 7.3 `POST /api/test`
用当前配置向 `username` 自身发送一封测试邮件。
```json
// 200
{ "success": true, "message": "测试邮件已发送到 xxx@qq.com" }
```

### 7.4 `POST /api/send`
发送邮件，**`multipart/form-data`** 以支持附件。

表单字段：
- `to`（必填）：收件人列表，`;` 分隔
- `subject`：主题
- `html`（必填）：HTML 正文
- `attachments`：附件文件，可多个

成功响应：
```json
{ "success": true, "id": 42, "message": "发送成功" }
```

失败响应（HTTP 400/500/502）：
```json
{ "success": false, "error": "SMTP 认证失败: 535 ..." }
```

业务约束：
- `to` 中邮箱数量上限 50
- 单封邮件总大小（HTML + 附件）上限 25MB
- 未配置 SMTP 时返回 400

### 7.5 `GET /api/history?page=1&pageSize=20&success=all|0|1&q=`
分页查询历史。`q` 在 `subject` / `to_addrs` 中模糊匹配。
```json
{
  "total": 128,
  "page": 1,
  "pageSize": 20,
  "items": [
    {
      "id": 42,
      "createdAt": "2026-06-08T10:23:45.000Z",
      "fromAddr": "xxx@qq.com",
      "toAddrs": "a@x.com;b@y.com",
      "subject": "Hello",
      "bodySize": 1234,
      "attachmentCount": 1,
      "attachmentNames": "report.pdf",
      "success": 1,
      "errorMessage": null
    }
  ]
}
```

### 7.6 `DELETE /api/history/:id`
删除单条历史。

### 7.7 `DELETE /api/history`
清空所有历史（前端二次确认）。

---

## 8. 前端

### 8.1 路由
- `/` → `ComposeView`（发件页，默认进入）
- `/settings` → `SettingsView`
- `/history` → `HistoryView`

### 8.2 ComposeView
- Naive UI 表单：
  - 收件人 `<n-input>` 配合说明文字 "多个收件人以 `;` 分隔"
  - 主题 `<n-input>`
  - 附件 `<n-upload multiple :max="10">`（文件名 + 大小展示）
- TinyMCE 编辑器（API key 走 TinyMCE 开源版自托管，零成本）
- "发送"按钮，点击后 `POST /api/send`：
  - 成功：`n-message.success` 提示，自动刷新历史
  - 失败：`n-alert type="error"` 在表单上方展示
- 发送中按钮 loading 状态

### 8.3 SettingsView
- 表单字段：host / port / secure（switch）/ username / password / fromName
- "保存" → `PUT /api/config`
- "测试连接" → `POST /api/test`，结果以 `n-alert` 展示
- 密码字段加载时为 `********`，留空表示不修改

### 8.4 HistoryView
- 顶部筛选：成功/失败 radio、关键字输入
- `<n-data-table>` 展示，列：时间、发件人、收件人、主题、附件数、状态（成功/失败 tag）、操作（查看错误 / 删除）
- 分页 `<n-pagination>`
- "清空全部" 二次确认

---

## 9. SMTP 发送（`server/mailer.ts`）

```ts
import { SmtpClient } from "denomailer";

export interface SendInput {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  fromName: string;
  to: string[];          // 解析后的多个收件人
  subject: string;
  html: string;
  attachments: Array<{ filename: string; content: Uint8Array; contentType?: string }>;
}

export async function sendMail(input: SendInput): Promise<void> {
  const client = new SmtpClient();
  try {
    await client.connectTLS({ ... })   // secure=true
    // 或 await client.connect({ ... }) // secure=false，由 denomailer 内部 STARTTLS
    await client.auth({ username, password });
    await client.send({
      from: `${fromName} <${username}>`,
      to: to.map(addr => addr.trim()),
      subject,
      content: html,
      html: html,
      attachments,
    });
  } finally {
    await client.close();
  }
}
```

异常分类：
- 认证失败（`EAUTH`）→ 错误信息提示"账号或授权码错误"
- 连接失败（`ECONNECTION`）→ 错误信息提示"无法连接 SMTP 服务器，请检查 host/port/网络"
- 其它 → 透传原始错误

---

## 10. 静态资源嵌入与打包

### 10.1 前端构建
- `web/` 下运行 `npm run build`（或 `pnpm build`），产出 `web/dist/`
- 内容：`index.html`、`assets/index-<hash>.js`、`assets/index-<hash>.css`、TinyMCE 静态资源（可走 CDN 或本地化）

### 10.2 内嵌进 Deno
- `scripts/build-frontend.ts` 扫描 `web/dist/`，对每个文件：
  - 文本类（html/css/js/svg）→ 作为 `string` 字面量
  - 二进制类（woff2/woff/图片）→ 作为 base64 `string`
- 生成 `server/static.generated.ts`：
  ```ts
  export const STATIC_FILES: Record<string, { contentType: string; data: string; encoding: "utf8" | "base64" }> = {
    "/": { contentType: "text/html; charset=utf-8", data: "<!doctype html>...", encoding: "utf8" },
    "/assets/index-abc.js": { contentType: "application/javascript; charset=utf-8", data: "...", encoding: "utf8" },
  };
  ```
- `server/static.ts` 提供 `serveStatic(path: string): Response | null`。

### 10.3 静态资源查找顺序（`server/static.ts`）
1. 优先读 `STATIC_FILES`（内嵌字面量）→ 单文件 exe 走这条
2. 兜底读磁盘 `./web/dist/<path>` → 仅 `DEV=1` 环境变量开启，便于本地热更

### 10.4 编译为 exe
```bash
deno task compile
# 等价于
deno compile \
  --allow-net --allow-read --allow-write --allow-env --allow-run \
  --output send_mail \
  main.ts
```

> 关键点：`server/static.generated.ts` 全部为字面量，`deno compile` 会原样打包进二进制；不需要 `--include`。本地开发时设 `DEV=1` 走磁盘读取以避免每次改前端都要重新 compile。

---

## 11. 错误处理与边界

| 场景 | 行为 |
|---|---|
| 配置文件不存在 | 用默认配置启动 + 在终端 warn 提示"未配置 SMTP" |
| 配置文件 JSON 损坏 | 启动失败，终端打印错误并退出码 1 |
| SQLite 写入失败 | 发送结果不入库但不影响 SMTP 发送（最佳努力），warn 日志 |
| SMTP 发送失败 | 返回 502 + 详细错误；前端 `n-alert` 展示；历史记录为失败状态 |
| 附件超大 | API 层校验，单封 >25MB 返回 413 |
| 收件人格式非法 | API 层正则校验，单个不合法返回 400 |
| 浏览器无法打开 | warn 日志，服务继续运行 |
| 端口被占用 | 启动失败，终端报错退出 |

---

## 12. 安全考虑

- **不暴露公网**：默认绑 `127.0.0.1`，避免任何人通过网络访问到本机邮件账号
- **密码本地保存**：`config.json` 以明文保存（用户期望"可直接编辑的配置文件"），文档中提示"该文件不要分享"
- **历史记录不存正文与附件**：减少敏感信息落盘
- **CORS**：默认同源（`http://127.0.0.1:<port>`），不开放跨域
- **未来扩展**：若加 `--host 0.0.0.0`，建议后续加简单 token 鉴权中间件（本期不做）

---

## 13. 测试策略

- **单元测试**（`server/`）：
  - `db.ts`：建表、插入、查询、分页
  - `mailer.ts`：通过依赖注入的 `SmtpClient` 抽象做 mock，验证参数透传与错误分类
  - `config.ts`：JSON 读写
  - `cli.ts`：参数解析
- **集成测试**：
  - 启动服务 → `fetch /api/config` → `fetch /api/send` (mock SMTP) → `fetch /api/history` 端到端验证
- **不写**：前端单测（端到端人工验证即可）

测试运行：
```bash
deno test --allow-all
```

---

## 14. 开发任务（`deno task`）

```jsonc
// deno.json
{
  "tasks": {
    "dev": "deno run --watch --allow-net --allow-read --allow-write --allow-env --allow-run main.ts",
    "dev:web": "cd web && npm run dev",
    "build:web": "cd web && npm run build",
    "embed": "deno run --allow-read --allow-write --allow-net scripts/build-frontend.ts",
    "build": "deno task build:web && deno task embed",
    "compile": "deno task build && deno compile --allow-net --allow-read --allow-write --allow-env --allow-run --output send_mail main.ts",
    "test": "deno test --allow-all"
  }
}
```

---

## 15. 后续可扩展（明确不在本期）

- 多个 SMTP 账号 profile
- 邮件草稿
- 定时发送
- 邮件模板（变量替换）
- 简单登录密码保护（`--host 0.0.0.0` 场景下）
- 国际化（i18n）
- 主题切换（深色 / 浅色）
