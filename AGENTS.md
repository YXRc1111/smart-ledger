# AGENTS.md · 跨模型协作约定

本仓库是「智账中枢」财务演示智能体的唯一事实来源。任何平台、任何模型（Qoder、Claude、Codex、Cursor、Gemini 等）在本仓库工作时都遵循以下约定。

## 项目形态

- 零构建静态站点：`index.html` + `styles.css` + `app.js`，无 npm、无打包器；离线依赖固定在 `vendor/`（jsQR、pdf.js、tesseract.js 与中英文语言模型），不要改回 CDN。
- `ocr_server.py`：本地预览服务器（纯 Python 标准库），提供 `/api/status`、`/api/recognize`、`/api/chat`。
- `mcp-finance/`：finance-tools MCP 服务（纯标准库 stdio JSON-RPC，10 个工具 + 10 份技能资源）。

## 改哪里

| 需求 | 文件 |
|---|---|
| 页面结构、弹窗、抽屉 | `index.html` |
| 样式、响应式 | `styles.css` |
| 账套 / 凭证 / 报表 / 预警 / OCR 复核逻辑 | `app.js` |
| 视觉识别、DeepSeek 财务顾问代理 | `ocr_server.py` |
| MCP 工具与财务规则 | `mcp-finance/server.py`、`mcp-finance/smoke_test.py` |

## 硬性约束

- 修改 `app.js` 或 `styles.css` 后，把 `index.html` 里的 `app.js?v=N` / `styles.css?v=N` 版本号加 1，避免浏览器继续用缓存旧文件。
- 不引入构建工具、前端框架或新的运行时依赖；不提交 `node_modules/`。
- 演示数据必须明显为虚构；不得写入真实客户、真实金额或真实税号。
- **绝不提交密钥**：`deepseek_key.txt`、`token.txt`、`.env`、PAT、API Key 一律不进仓库。财务顾问密钥只从 DSH 凭据库 / 环境变量 / 本地 `deepseek_key.txt` 读取。
- 会计规则（专票可抵扣、普票价税合计费用化、账龄政策、80% / 100% 预算阈值、500 元 / 5% 重要性）与 MCP 输出结构（`postingAuthorized`、`signoffAuthorized` 恒为 `false`）不得破坏；`mcp-finance/smoke_test.py` 的 29 项断言必须保持全绿。
- 公开站点是只读发布产物：任何界面改动都改源码并合并到 `main`，由 CI 自动发布；不要试图直接编辑线上产物。

## 提交前自检（各平台通用）

```sh
node --check app.js                          # 没有 Node 时可跳过，CI 会兜底
python3 -m py_compile ocr_server.py mcp-finance/server.py
python3 mcp-finance/smoke_test.py            # 29 项断言
python3 ocr_server.py                        # 浏览器打开 http://127.0.0.1:8080/ 走通「一键智能入账」与「上传发票」
```

Windows 下用 `py -X utf8` 代替 `python3`；`python -m http.server 8899` 可做纯静态预览（此时没有 `/api/*`，页面自动回退本地 OCR 与本地规则回答）。

## 提交与发布

- 分支命名：`feat/…`、`fix/…`、`docs/…`；小步提交，说明改了什么、为什么。
- 开 PR 到 `main`，等 `PR check` 通过并由维护者合并；合并后 `Deploy site` 自动检查并发布 GitHub Pages。
- 回滚用 `git revert`，不要强推 `main`。
- 详细权限与流程见 `CONTRIBUTING.md`。
