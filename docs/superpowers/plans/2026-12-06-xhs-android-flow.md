# Android 正文导入到风格创作 Implementation Plan

Goal：提供可覆盖安装的 APK，跑通小红书正文读取、预览校对、本地保存、提炼并启用风格、灵感生成笔记。

Architecture：开发时保留已验证的 Python MCP。手机运行时采用独立 Android WebView，直接复用 MCP 的 page-extract.js，不在 APK 运行 Python，不依赖开发电脑或另购浏览器服务。AI 继续使用现有 Cloudflare/DeepSeek；不做图片下载/OCR。普通公开网页保留原后台提取入口。

Spec：docs/specs/xiaohongshu-import/SPEC.md、MCP_DESIGN.md，本计划细化手机接入方式。无 Git 仓库，原地增量修改，不创建 worktree。现有样本与风格字段足以存储链接/确认文本，无需破坏备份或清库。

## Global Constraints

- 第一版只读标题和正文，不含图片/OCR；样本在确认后保存，失败不留空样本。
- App 无账号、无密钥/访问码；不会把已保存样本自动上传。提炼时说明发送所选样本到 AI。
- Android 网页读取器与 App 主 WebView 隔离，无原生 JS bridge、无任意文件读取、仅 HTTPS 小红书和必要资源域名；页面不持久缓存。
- 风格输入最多 5 篇、每篇 8,000 UTF-16，总 JSON 48,000 UTF-8 字节；描述最多 2,000 UTF-16。
- 每阶段先运行有效失败测试，再实现并回归；最终全量测试、构建、APK 签名/版本和模拟器真实闭环。

## Review Focus

分享文案/短链参数保留；直链跳到别的笔记不能成功；关闭/取消及资源异常释放读取器；失败/重复点击不写空或重复样本；激活风格与持久化原子成功；覆盖安装与备份保持旧数据。

## Task 1：手机读取桥接与 Java URL 策略

Files：新增 features/style/referenceReader.ts、Android XhsReaderPlugin.java/XhsUrlPolicy.java、相关 TS/JUnit 测试；注册 MainActivity 插件。

- [ ] 添加分享文本、短链、路径、越权域名和不同笔记目标测试，观察失败。
- [ ] 引入 MCP 同一 JS 脚本，Capacitor 原生读取结果保持目标 ID、正文和警告契约；原生读取总超时 60 秒。
- [ ] Android 独立 WebView 关闭文件/内容访问、混合内容、网络图片；JS 执行只能查询页面，不向网页注入 App 能力。
- [ ] 运行定向 TS 和 Java 单元测试，再构建验证桥接。

## Task 2：预览、保存与风格启用

Files：StyleLibrary、StyleExtraction、App、db.ts、aiClient.ts 和相应测试。

- [ ] 新增测试证明读取只预览；失败保留输入和手动粘贴；确认仅写一次。
- [ ] 样本先过滤空内容再取最近 5 篇；提示超限，不静默截断。
- [ ] 增加“保存并使用”，用数据库事务保存风格及当前选择；测试回滚与随后生成使用该风格。
- [ ] 现有 AI 接口复用 MCP 提示词，保持旧格式兼容；无服务端密钥进入 APK。
- [ ] 运行全部 mobile/relay/MCP 测试和构建。

## Task 3：APK 与真实验证

- [ ] 版本提升到 1.2.0 / code 4，沿用原调试签名，保留覆盖安装数据。
- [ ] 构建 APK、核验签名和版本；Android 模拟器覆盖安装，不清库。
- [ ] 用用户给定笔记真实读取、保存样本、真实风格提炼并启用、输入灵感生成笔记；核验本地 SQLite 与当前风格。
- [ ] 记录实际限制、测试数量、哈希，交付 releases/Connect-Your-Dots-1.2.0.apk。

## 执行记录

Ruling：Android 本机读取试验被平台要求登录，不能保证无需登录；Cloudflare 官方浏览器 REST 已实测取得目标正文 HTML，因此默认路径调整为现有 Worker 的在线浏览器绑定，App 不依赖开发电脑。原生试验分支保留测试但不作为默认成功路径。未升级套餐、不新增 AI 密钥。

已完成：手机 UI/数据接入、共享提取脚本、在线后台部署、自动化测试和 APK 构建。审阅指出的取消、长样本无编辑入口、离开页面后保存强制导航问题均通过失败回归测试后修复。

用户选择：当前不方便切换代理网络，先保留测试包。因此真实手机完整联网验收未通过/未完成，交付明确为测试版，不能标记整项计划已验收完成。覆盖安装、签名和持久化等不依赖该联网链路的检查继续执行。

发布限制：在线读取初版已部署；后续服务端取消/统一时限补丁发布失败，原因是 Cloudflare OAuth 到期且网络无法刷新。凭据未更改，线上初版保留。该补丁仅本地通过测试，未声明线上生效。
