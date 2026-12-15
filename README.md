# 智账中枢 · 财务核算与预警演示智能体

发票 / 原始凭证 → 自动做账 → 报表 → 预算与坏账预警 → 管理建议。纯静态前端（零构建）+ 本地 Python 演示服务 + finance-tools MCP 服务。复核工作台支持复制 / 下载与 `finance_invoice_to_voucher` 同构的凭证 JSON，可直接交给其他软件或模型复算。

> 演示数据均为虚构，会计处理按企业会计准则简化模拟，不构成真实财务建议。

## 线上地址

- Qoder Sites（主站）：https://smart-ledger-2rk1yepgirx.qoder.zone/
- GitHub Pages（团队自动部署入口）：https://yxrc1111.github.io/smart-ledger/
- GitHub 仓库：https://github.com/YXRc1111/smart-ledger

## 功能一览

- **凭证收件箱与一键智能入账**：借贷平衡校验、凭证详情（原始单据 + 记账凭证）、历史存档与回退
- **票据复核工作台**：上传 JPG / PNG / 截图 / PDF → 二维码解码 + 视觉模型（失败回退本地 Tesseract）→ 字段校验、多项目逐行做账、专票可抵扣、税率多信源投票、大写金额勾稽 → 确认入账
- **财务报表、预警中心、管理建议**：预算执行 80% / 100% 阈值预警、应收账龄与坏账计提、集中度分析
- **财务顾问**：「问财务顾问」由本地后端代理 DeepSeek（未配置密钥或离线时自动回退本地规则）
- **`mcp-finance/`**：10 个 MCP 工具 + 10 份技能资源（详见 [mcp-finance/README.md](./mcp-finance/README.md)）

## 目录结构

```
.
├── index.html / styles.css / app.js   # 站点全部前端（零构建）
├── vendor/                            # 本地化离线依赖：jsQR、pdf.js、tesseract.js 与中英文语言模型
├── ocr_server.py                      # 本地演示服务：静态页面 + 视觉识别 + DeepSeek 财务顾问代理
├── mcp-finance/                       # finance-tools MCP 服务（server.py / smoke_test.py / skills/）
├── AGENTS.md                          # 跨模型协作约定（AI 工具先读它）
├── CONTRIBUTING.md                    # 权限模型、分支流程、评审与发布
└── .github/workflows/                 # PR check（检查）+ Deploy site（自动发布 Pages）
```

## 本地运行

```sh
python ocr_server.py        # Windows: py -X utf8 ocr_server.py
# 打开 http://127.0.0.1:8080/
```

纯静态预览用 `python -m http.server 8899`（没有 `/api/*`，页面自动回退浏览器本地 Tesseract 与本地规则回答）；不要直接双击 `index.html`。

财务顾问 DeepSeek 密钥读取顺序：DSH 凭据库 `~/.dsh/.credentials.yaml` → 环境变量 `DEEPSEEK_API_KEY` → 同目录 `deepseek_key.txt`（一行 `sk-...` 或 `DEEPSEEK_API_KEY=sk-...`）。密钥只在本地后端读取，不写入仓库、不下发浏览器，`/api/status` 只返回 `chat.ready` 布尔值。

验证 MCP：`python mcp-finance/smoke_test.py`（拉起真实 stdio 会话，29 项断言）。

## 团队协作（跨平台 · 跨模型）

- **文件访问**：`git clone` 本仓库即可获得全部项目文件；Windows / macOS / Linux 与任意编辑器或 AI 模型（Qoder / Claude / Codex / Cursor / Gemini 等）都通过 Git 同步。
- **编辑权限**：团队成员由维护者邀请为 Collaborator（Write 权限）；`main` 分支受保护，所有改动走分支 + PR，CI 检查通过后合并。
- **自动更新站点**：合并进 `main` 后 `Deploy site` 自动检查并发布 GitHub Pages；Qoder Sites 作为独立镜像由维护者账号发布。
- 权限细节、邀请方式与评审规则见 [CONTRIBUTING.md](./CONTRIBUTING.md)；AI 工具请先读 [AGENTS.md](./AGENTS.md)（`CLAUDE.md` / `GEMINI.md` 指向同一份约定）。

## 关键规则（与演示站、MCP 一致）

- **专用发票**：借 费用（不含税）+ 借 2221 进项税额，贷 支付科目（价税合计）
- **普通发票**：进项税额不得抵扣，价税合计全额费用化
- **账龄政策**：未到期 / 0–30 天 1%、31–90 天 5%、91–180 天 30%、181–360 天 50%、360 天以上 100%
- **预算阈值**：执行率 ≥80% 黄色预警、≥100% 红色预警
- **重要性**：绝对金额 500 元、相对比例 5%
- **控制边界**：`postingAuthorized`、`signoffAuthorized` 恒为 `false`

## 版本

- **2.2 集合版**：合并 DeepSeek 财务顾问（`/api/status`、`/api/chat`、引擎徽标、失败回退本地规则）与 2.1 识别修复（多信源税率投票、专票可抵扣、含税 / 不含税口径、多项目逐行做账、逗号 / 小数点混写、大写金额校验与数字救援）。
- **2.1**：针对实票测试问题的识别升级。
