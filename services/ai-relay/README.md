# DeepSeek AI 转发服务

转发服务供项目所有者和固定测试者安装使用。App 内置转发服务地址，用户无需填写 API 密钥或测试访问码。Worker 检查配置、执行全局限额计数并转发到 DeepSeek；实现不会把请求正文写入持久存储。Cloudflare Observability 默认关闭，部署后也不要启用请求正文捕获或把素材内容写进日志。

## 配置

先登录 Cloudflare、部署 Worker，再设置仅服务端可读的密钥。仓库根目录的 PowerShell：

```powershell
$env:XDG_CONFIG_HOME = Join-Path (Get-Location) '.tools\wrangler-config'
pnpm --filter @connect/ai-relay exec wrangler login
pnpm --filter @connect/ai-relay exec wrangler deploy
pnpm --filter @connect/ai-relay exec wrangler secret put AI_PROVIDER_KEY
```

- `AI_PROVIDER_KEY`：DeepSeek API 密钥。交互式命令仅在本机输入；也可以在 Cloudflare 的 Worker → Settings → Variables and Secrets 添加同名 Secret，不能放在普通 Variable 里。不要发到聊天中。
- `AI_PROVIDER_URL`、`AI_MODEL`：已在 `wrangler.toml` 配置为官方 `https://api.deepseek.com/chat/completions` 和 `deepseek-flash`。接口依据 [DeepSeek 官方文档](https://api-docs.deepseek.com/)；关闭思考模式用于短文案输出。
- `APP_ORIGINS`：允许的客户端来源，用逗号分隔。Capacitor Android 通常使用 `https://localhost`；本地开发使用实际 Vite 来源。不要使用 `*`。
- `DAILY_REQUEST_LIMIT`、`MINUTE_REQUEST_LIMIT`：所有安装共享每日和每分钟上限，默认 60 和 12。日额度以 UTC 重置；这是次数限制，不是金额预算。服务不验证用户身份；知道地址的外部请求也计入总额度，CORS 不构成身份验证。

部署前检查 TypeScript 和 Worker dry run：

```powershell
pnpm --filter @connect/ai-relay test
pnpm --filter @connect/ai-relay build
pnpm --filter @connect/ai-relay exec wrangler deploy --dry-run
```

部署命令：

```powershell
pnpm --filter @connect/ai-relay exec wrangler deploy
```

部署地址写入构建环境的 `VITE_AI_RELAY_URL`，然后重新生成 APK。不要把 Wrangler secret 或 `.dev.vars` 提交到版本管理。

## 检查和维护

1. `GET /v1/health`：配置齐全时返回 `{ "status": "ok" }`；未填密钥返回 503。该检查不验证余额和密钥有效性，不产生 DeepSeek 调用。
2. 使用少量虚构素材请求 `/v1/ai/generate` 完成一次真实生成，确认密钥有效且额度可用。
3. 后台更新 `AI_PROVIDER_KEY` 即可更换密钥；应用无需重新安装。服务地址变更则需要重建 APK。

限额计数器 Durable Object 使用固定分区 `app-global-v1`，仅保留当前日期和当前分钟两个计数记录，不存身份、正文、样本文案、主题或生成结果。计数器不可用时停止转发。引用链接读取只允许公开 HTTP(S) 页面，并限制响应大小、重定向次数和超时；无法读取时客户端应提示用户粘贴文案。
