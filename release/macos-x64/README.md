# send_mail 发布包

Deno + Vue 3 邮件发送工具，**单文件可执行** + **双击启动**。

## 选择对应你电脑的文件夹

| 你的电脑 | 文件夹 |
|---|---|
| Mac（M1/M2/M3 等 Apple Silicon） | `macos-arm64/` |
| Mac（Intel 处理器） | `macos-x64/` |
| Windows（10/11，64 位） | `windows-x64/` |

不知道选哪个？
- Mac：左上角  → 关于本机 → 芯片一行 → "Apple M1/M2/..." 选 `macos-arm64`；"Intel" 选 `macos-x64`
- Windows：基本都是 64 位，选 `windows-x64` 即可

## 启动方法

### macOS

1. 进入对应文件夹（`macos-arm64` 或 `macos-x64`）
2. **双击 `start.command`**

第一次运行若弹出提示：
> "无法打开 'start.command'，因为它来自身份不明的开发者"

处理：
- 打开 **系统设置 → 隐私与安全性**
- 滚到最下面点 **"仍要打开"**
- 再双击一次 `start.command` 即可

### Windows

1. 进入 `windows-x64` 文件夹
2. **双击 `start.bat`**

第一次运行若 SmartScreen 拦截：
- 点 **"更多信息"**
- 点 **"仍要运行"**

## 启动后会发生什么

- 终端窗口显示启动日志（不要关）
- 默认浏览器自动打开 `http://127.0.0.1:8000`
- 在网页的 **设置** 页面填入 SMTP 信息（QQ/Gmail/163/企业邮箱等）
- 回到 **发件** 页写邮件、添加附件、发送
- **历史** 页查看发送记录

## 停止服务

终端窗口按 `Ctrl + C`。

## 文件说明

```
macos-arm64/   或   macos-x64/   或   windows-x64/
├── send_mail (或 send_mail_x64 / send_mail.exe)   ← 主程序
├── start.command (或 start.bat)                   ← 启动脚本
└── README.md                                       ← 本文件副本
```

启动后会在**同目录**自动创建：
- `config.json` —— SMTP 配置（首次运行自动生成默认值）
- `data/send_mail.db` —— 发送历史 SQLite 数据库

## 高级：自定义参数

启动脚本支持透传所有参数到主程序：

**macOS** —— 在终端运行：
```bash
cd macos-arm64
./start.command --port 9000 --no-open
```

**Windows** —— 在 cmd 中运行：
```cmd
cd windows-x64
start.bat --port 9000 --no-open
```

可用参数：
- `--port <number>` 改端口（默认 8000）
- `--host <string>` 绑定地址（默认 127.0.0.1，改为 0.0.0.0 可被局域网访问）
- `--no-open` 不自动打开浏览器
- `--config <path>` 用别的配置文件
- `--help` 查看完整帮助

## 数据安全

- `config.json` 以明文保存 SMTP 密码（邮箱授权码，不是登录密码）
- 历史记录只存元信息（发件人/收件人/主题/时间/成败），**不存邮件正文和附件**
- 默认只监听 `127.0.0.1`，**仅本机可访问**
- 不要把整个文件夹拷给别人，里面可能已经有你的密码
