# 小红书正文与风格 MCP：设计、实施与验证

日期：2026-12-05。范围：正文优先，不实现任何图片/OCR 能力。功能依据：[SPEC.md](./SPEC.md)。

2026-12-06 补充：手机端已接入 1.2.0 测试包，默认使用现有 Cloudflare 在线浏览器，不依赖开发电脑。完整手机联网闭环尚未验收，用户已选择先保留测试包。以下第 7 节保留最初 MCP 阶段记录，最新状态以第 8 节为准。

状态：程序已实现，34 项 MCP 测试、现有 App 的 112 项测试及构建通过；用户提供的真实笔记已通过 MCP 成功提取。真实风格分析当前因网络不可达失败，手机 App 新接入尚未实施。

## 1. 选择与架构

采用 Python＋官方 MCP Python SDK＋Playwright。MCP 提供真实读取和分析工具；Skill 更适合规则说明，单独 HTTP 服务不能证明编码代理调用过扩展，因此本次选择 MCP。

```text
Codex / MCP 客户端 → 本机 stdio MCP → 隔离浏览器 → 标题与正文
                             └→ 现有 AI relay → DeepSeek → 风格描述
未来 App → 业务 HTTP 接口 → 同一个正文提取模块（本轮未接入）
```

自行编写链接校验、页面解析、浏览器编排、风格适配、MCP 工具和测试；依赖 SDK 和浏览器。参考此前提供的 GitHub 项目思路，不复制其实现代码或声称拥有其成果。

## 2. 工具

### extract_xiaohongshu_note(input)

接收链接或完整分享文字；返回 `status`、`title`、`bodyText`、`content`、`sourceUrl`、`noteId`、`method`、`warnings`。成功状态为 `complete`；超限明确 `partial`；无正文或目标不确定返回业务错误。

只读取网页原本的正文，图片内文字不属于本轮结果。工具不会保存 App 样本，也不会自动发起 AI 分析。

### analyze_writing_style(samples)

接收 1–5 条已经确认的样本文字，通过现有 relay `/v1/ai/style` 调用 DeepSeek，返回描述、样本数量、提示词版本和局限。MCP 不直接持有 DeepSeek Key，不新增付费 API。

用户明确发起分析才发送文案。返回描述不能自动保存或替换 App 当前风格。

### 错误

工具失败通过 MCP `isError: true` 返回 JSON `{status:"failed", error:{code,message,retryable}}`；不暴露 Cookie、堆栈或网页源码。stdout 仅承载 MCP 协议，诊断仅 stderr。

## 3. 实施文件

仓库根目录为 `D:\桌面\Connect Your Dots`。

```text
mcp/xiaohongshu/
  requirements.txt              已验证的直接依赖版本
  server.py                     两个 MCP 工具与 stdio 启动
  urls.py                       分享链接与公共目标检查
  extractor.py                  浏览器和正文提取
  page-extract.js               目标正文定位，不使用全页最长文字
  style_client.py               现有 relay 适配
  prompts/style-analysis.md     实际发送的补充提示词
  login.py                      维护者手动登录，只保存 Cookie
  check.py                      真实 MCP 客户端检查/读取/分析
  codex-config.example.toml     连接模板，不含密钥
  tests/                        URL、页面、重定向、风格和协议测试
```

开发环境放在 `.tools/xhs-mcp-venv`，浏览器资源和专用 Cookie 也在忽略的 `.tools` 范围内。它们不是可分发源码，不包含在 APK 或 App 备份中。

直接依赖已锁定：MCP SDK 1.30.0（受维护的 1.x 版本）、Playwright 1.65.3、httpx 0.29.0；本机 Python 3.12.10。没有复制参考仓库源码。

## 4. 执行计划

### 阶段 1：链接与页面识别

- 先添加 `tests/test_urls.py`：分享输入、查询参数、标点、多链接、私网、短链接目标检查。运行并确认功能缺失导致失败，再实现 `urls.py`。
- 再添加 `tests/test_extractor.py`：真实浏览器内固定页面，结构化数据/DOM、短正文、段落、评论隔离、错误页、延迟内容和截断。先失败后实现 `page-extract.js`、`extractor.py`。
- 页面解析只认目标 ID。浏览器请求限制精确域名及公共地址；图片/媒体/字体直接阻断。没有正文不拿标题补作正文。

### 阶段 2：风格适配

- 添加 `tests/test_style.py`：用本机假 relay 核对真正的 HTTP 请求、样本边界、prompt、额度和错误响应。
- 失败后实现 `style_client.py` 和提示词。继续使用旧纯文本 API；最多 2,000 UTF-16 描述，既有 relay 30 秒 provider 超时之外，MCP HTTP 等待设 45 秒。
- 对既有模型调用限制如实提示，不增加未经部署的新接口或假造结构化依据。

### 阶段 3：MCP 与实际验证

- 添加 `tests/test_protocol.py`，通过官方 MCP 客户端真实启动 stdio 子进程、握手、列工具、调用并检查错误。
- 失败后实现 `server.py`；工具错误明确 `isError`，不能只测试 Python 函数。
- 添加维护者登录和命令行检查入口，连接模板采用绝对路径。
- 运行全部新测试、现有 `pnpm test` 和 `pnpm build`。真实链接和真实 DeepSeek 另做联网检查，分别记录通过/未通过。
- 如果真实读取需要登录或验证码，调用官方登录页面由维护者手动完成，不读取系统浏览器 Cookie 或绕过验证。

每阶段失败先定位修复，不删除测试、跳过测试或降低验收标准。该目录不是 Git 仓库，直接新增独立 MCP 目录，不初始化仓库、不创建无效 worktree、不提交其他改动。

## 5. 本机连接与使用

本机独立环境和 Chromium 已安装。Windows PowerShell 进入项目后可以直接运行：

```powershell
Set-Location -LiteralPath 'D:\桌面\Connect Your Dots'
$env:PYTHONUTF8 = '1'

# 真正连接 MCP 服务，列出两个工具
.\.tools\xhs-mcp-venv\Scripts\python.exe mcp\xiaohongshu\check.py list

# 交互粘贴分享文案；只显示标题、状态和长度
.\.tools\xhs-mcp-venv\Scripts\python.exe mcp\xiaohongshu\check.py extract --summary

# 交互输入已确认可发送给 AI 的文案
.\.tools\xhs-mcp-venv\Scripts\python.exe mcp\xiaohongshu\check.py style

# 可选：读取遇到登录要求时，打开专用浏览器人工登录
.\.tools\xhs-mcp-venv\Scripts\python.exe mcp\xiaohongshu\login.py

# 运行新 MCP 的全部自动化测试
.\.tools\xhs-mcp-venv\Scripts\python.exe -m unittest discover -s mcp/xiaohongshu/tests -v
```

`check.py` 是真正 MCP 客户端，不是直接调用 Python 提取函数。去掉 `--summary` 会在终端输出完整结果（含来源链接），展示或录屏时注意隐藏分享参数。也可用 `--input-file` 读取自己保存的 UTF-8 分享文案；风格输入文件格式是 JSON 字符串数组。程序默认不写文案文件。

换一台电脑时先创建独立环境、安装依赖和浏览器：

```powershell
python -m venv .tools\xhs-mcp-venv
.\.tools\xhs-mcp-venv\Scripts\python.exe -m pip install -r mcp\xiaohongshu\requirements.txt
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.tools\xhs-browsers'
.\.tools\xhs-mcp-venv\Scripts\python.exe -m playwright install chromium
```

连接模板见 `mcp/xiaohongshu/codex-config.example.toml`。本轮另新增项目级 `.codex/config.toml`，没有改全局配置。模板和项目配置已通过 TOML/路径检查；当前 CLI 的 `codex mcp get` 尚未发现项目条目，因此不声称本聊天已自动加载工具。需在当前 Codex 客户端按其设置方式加载该配置，或手动添加同样的启动命令后重新连接。已通过的 stdio 握手和调用证明程序本身可连接，不替代客户端加载状态。

- 只读工具可先尝试匿名读取；登录必要时运行管理入口。
- 登录由用户在专用浏览器手动完成，只保存域名匹配的小红书 Cookie；不保存 origins/localStorage 等可能含正文的内容。
- 每次读取使用新上下文，退出释放，避免持久浏览器目录缓存文案。
- 可选代理通过 `CYD_BROWSER_PROXY` 显式配置；不会自动宣称已经解决现有 workers.dev 的网络可达性问题。
- MCP 连接需要客户端实际加载配置。程序测试成功与当前聊天已经出现新工具是两个状态；通常需在客户端重新加载连接。

### 已修复的审阅问题

- Playwright 的路由不会为 HTTP 重定向每一跳重新调用 handler，因此短链接采用 `max_redirects=0` 手动解析，每一跳先校验再访问；循环、超 5 次和不支持目标拒绝。
- 初始直链的笔记 ID 固定，不允许跳到其他笔记后返回成功。浏览器本身收到额外 HTTP 重定向时保守拒绝；资源请求同样禁用自动跟随重定向。
- 请求清理有独立上限，浏览器关闭失败仍停止驱动。所有资源处理回调捕获 Playwright 错误，避免未处理异常把请求头或 Cookie 输出到 stderr。
- `tests/test_redirects.py` 和资源异常回归测试均先看到失败，再修正实现并运行全部测试。

## 6. 安全、部署与课程说明

本机 MCP 仅 stdio，不开放公网端口；仅接受固定小红书域名和笔记路径。浏览器子请求允许的平台资源域名仍需真实读取验证。DNS 检查不能替代生产网络出口隔离，因此不将本机程序直接当作无保护公共服务部署。

App 正式接入需独立持续运行环境、HTTP 入口、后台访问控制、并发/超时/限额、HTTPS、App 预览保存与真机验证。这些不随本机 MCP 一起假定完成。

课程展示：列出两个工具 → 读取一篇笔记 → 对照原标题/正文 → 经确认调用风格工具 → 展示测试与失败处理。明确依赖、参考来源和自行编写部分；分享链接的 token 与登录 Cookie 不出现在公开报告中。

参考：[MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)、[Playwright](https://playwright.dev/python/)、[参考小红书项目](https://github.com/chenningling/Redbook-Search-Comment-MCP2.0)。

## 7. 验证记录

| 项目 | 实际结果 |
| --- | --- |
| 新 MCP 自动化 | 34/34 通过：URL 10、浏览器 10、重定向/清理 6、风格 5、真实 stdio 协议 3 |
| 既有 App/relay 自动化 | `pnpm test`：mobile 85/85，relay 27/27，通过 |
| 既有构建 | `pnpm build` 通过；保留依赖 Zod 的 PURE 注释构建提示，不影响成功 |
| 真实正文提取 | 用户提供的图文笔记，通过正式 `server.py`＋真正 MCP 客户端提取成功；标题对应产品营销实习笔记，正文 740 个 Python Unicode 字符，方式 `initial-state`，状态 complete |
| 重定向修复后复测 | 再次取得同篇笔记 740 字正文，且资源关闭异常不再输出请求头 |
| 真实风格分析 | 已通过 MCP 发起现有 relay 调用，结果为 `AI_UNAVAILABLE`；健康接口独立检查显示本机网络连接不可达（WinError 10051），未取得真实 DeepSeek 分析结果 |
| Codex 工具加载 | 已提供模板及项目配置，程序的 MCP 协议验证通过；当前聊天/CLI 自动加载尚未验证成功 |
| 登录维护 | 管理入口已编写；本次匿名读取成功，未运行人工登录，未创建会话 Cookie 文件 |
| 手机 App 接入 | 未改 App 源码、已部署 Worker 或 APK；后续仍需业务 API、部署和真机验证 |

本机测试输出仅保存在忽略的 `.tools` 目录。文档没有保存完整分享 token、用户笔记正文或 Cookie。网络恢复后可运行 `check.py style` 重做真实 AI 验证；没有实测成功前仍标记为未完成。

## 8. 手机测试包接入（2026-12-06）

- 本机 MCP 风格工具随后已成功真实调用 DeepSeek，原来的网络失败不表示代码永久不可用。
- Android 内置网页读取的试验会被要求登录，未将其结果冒充成功；手机默认改为请求现有 Worker 的 `/v1/ai/extract-reference`。
- 该接口对小红书调用 Cloudflare 官方 Playwright 浏览器绑定，对普通网页保留既有读取。`scripts/sync-xhs-parser.mjs` 在测试/构建/部署时复制 MCP 的正文脚本为 Worker Text module，保证同一套提取规则。
- Cloudflare 官方浏览器 REST 可行性实测曾返回目标笔记完整 HTML，包含正文数据；这不等于新的业务接口和 APK 整条流程已完成实测。
- App 支持预览、校对、确认保存、样本编辑、选择分析样本、保存并使用；激活风格在数据库事务内完成，下一次生成通过既有生成链路读取当前风格。
- 取消读取会传递 AbortSignal；离开页面后，已经确认的保存可完成，但不会把用户强制导航回旧页面。服务端统一总时限和清理覆盖取消。
- 当前自动化：mobile 101、relay 31、MCP 34、Java 8（含原有示例测试），共 174 项；最终结果以 releases/README.md 的交付记录为准。
- 不新增服务商密钥或访问码，不升级 Cloudflare 套餐。在线浏览器受账号用量限制，当前 AI 和读取地址仍为 workers.dev，需要手机网络可访问该地址。
- 用户已明确选择“现在不方便，先保留测试包”；不继续要求切换网络，不把未运行成功的手机真实闭环写成已通过。
- 在线读取初版部署成功（版本 `5ef6c310-e337-4599-83f7-92dd8c4d1468`）；随后服务端统一取消/55秒超时补丁在本地测试通过，但发布时 Cloudflare 登录令牌到期且网络无法刷新，因此该补丁尚未上线。App 取消信号已打入测试包；服务端更新和真实闭环仍待网络恢复，不将本地源码与线上版本混为一谈。
