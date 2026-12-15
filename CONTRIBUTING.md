# 参与贡献 · 权限与流程

## 访问与权限模型

| 角色 | 是谁 | 能做什么 |
|---|---|---|
| 站点访客 | 所有人（公开站点） | 打开线上站点，只读 |
| 维护者 Owner | 仓库所有者（GitHub 账号） | 仓库全部权限：合并 PR、邀请成员、配置 Pages、设置分支保护 |
| 团队成员 Collaborator | 被邀请的 GitHub 账号（Write 权限） | 克隆、推送分支、开 PR；`main` 受保护时不能直接推 |
| 外部贡献者 / 任意 AI 工具 | 任何人、任何平台或模型 | Fork 或临时分支 → PR；CI 通过后由维护者合并 |

- **公开站点本身不开放编辑**：GitHub Pages 是只读的发布产物，页面改动必须改源码、合并到 `main`，由 `Deploy site` 工作流自动上线。
- **Qoder Sites 镜像**（`https://smart-ledger-2rk1yepgirx.qoder.zone/`）绑定维护者的 Qoder 账号，平台只支持分享查看、不支持协作者编辑或外部写入；需要更新时由维护者在 Qoder 中重新发布。Qoder Sites 当前对所有访客公开（`public`），也可用 `selected` 模式邀请最多 50 位指定邮箱查看。
- **邀请团队成员**：仓库 → Settings → Collaborators → Add people → 选择账号并给 **Write** 权限（或在有 admin 权限的令牌下用 API 批量添加）。
- **建议开启 `main` 分支保护**：Settings → Branches → Require a pull request before merging、Require status checks（选 `PR check / check`）、Disallow force pushes。

## 仓库结构

```
.
├── index.html / styles.css / app.js   # 站点全部前端（零构建）
├── vendor/                            # 本地化离线依赖（jsQR、pdf.js、tesseract.js、中英文模型）
├── ocr_server.py                      # 本地演示服务：静态页面 + 视觉识别 + 财务顾问代理
├── mcp-finance/                       # finance-tools MCP 服务（server.py / smoke_test.py / skills/）
├── AGENTS.md                          # 跨模型协作约定（AI 工具先读它）
├── CONTRIBUTING.md                    # 本文件
└── .github/
    ├── workflows/pr-check.yml         # PR 检查
    ├── workflows/deploy.yml           # push main → 检查 → 发布 GitHub Pages
    └── PULL_REQUEST_TEMPLATE.md
```

## 日常流程（任意系统 / 任意模型通用）

```sh
git clone https://github.com/YXRc1111/smart-ledger.git
cd smart-ledger
git checkout -b feat/your-change
# 用你习惯的编辑器或 AI 工具修改；模型请先读 AGENTS.md
node --check app.js
python3 -m py_compile ocr_server.py mcp-finance/server.py
python3 mcp-finance/smoke_test.py
git add -A && git commit -m "feat: 简述改动"
git push origin feat/your-change
# 在 GitHub 开 PR → PR check 通过 → 维护者合并 → 自动部署
```

- Windows 用 `py -X utf8` 代替 `python3`；`node` 未安装时语法检查交给 CI。
- AI / 自动化工具：先读 `AGENTS.md`（`CLAUDE.md`、`GEMINI.md` 都指向同一份约定）；令牌用 fine-grained PAT（仅本仓库 Contents、Pull requests 读写），不要写进仓库、提交信息或日志。

## 提交检查

1. 零构建：只改 `index.html`、`styles.css`、`app.js`（以及 `ocr_server.py`、`mcp-finance/`），不引入打包器。
2. 修改 `app.js` / `styles.css` 后在 `index.html` 递增 `?v=` 版本号。
3. 不提交密钥、口令、个人数据或本机绝对路径（`deepseek_key.txt`、`token.txt`、`.env` 已在 `.gitignore`，也不要 `git add -f`）。
4. 演示数据明显标注为虚构；外部依赖固定在 `vendor/`，不用 CDN。
5. 会计规则与 MCP 输出结构不破坏，`python3 mcp-finance/smoke_test.py` 29 项全绿。

## 合并之后

- push / 合并到 `main` 自动触发 `Deploy site`：先跑 JS / Python 语法检查与 MCP 冒烟，再只把 `index.html`、`styles.css`、`app.js`、`vendor/` 打包发布到 GitHub Pages（`ocr_server.py`、`mcp-finance/` 与文档不会出现在公开站点）。
- 首次部署：管理员在 Settings → Pages → Build and deployment → Source 选择 **GitHub Actions**（或在有 admin 权限的令牌下通过 API 开启）。
- Pages 有缓存，验证时先强制刷新；回滚用 `git revert` 后再合并，不要强推 `main`。
