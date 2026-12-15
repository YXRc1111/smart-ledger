# finance-tools MCP Server

把已经在 Harness 里验证过的财务能力工具化：发票识别完成后，由 MCP 工具完成**做账、校验、预算与坏账预警**。规则和阈值留在本地工具里，Qoder 只负责自然语言编排、看图提取字段和生成说明。

- MCP 服务 `server.py`：纯 Python 标准库，零第三方依赖，不联网，不保存任何密钥
- 演示站服务 `ocr_server.py`：负责静态页面 + 视觉识别 + DeepSeek 财务顾问；密钥只从本机 DSH 凭据库读取，不下发浏览器
- stdio 传输，可接入 Qoder / Claude Desktop / 其他 MCP 客户端
- 所有输出只准备或校验底稿，**不授权过账、对账签字、控制审批或投资决策**

## 工具清单

| 工具 | 作用 | 对应材料中的能力 |
|---|---|---|
| `finance_invoice_to_voucher` | 发票字段 → 借贷分录 + 合规校验 + 借贷平衡 + 可选预算影响 | `invoice-workbench` 的做账环节、dsh-finance 凭证规则 |
| `finance_journal_entry_check` | 借贷平衡、行结构、职责分离、重要性复核 | dsh-finance `finance_journal_entry_check` |
| `finance_reconciliation_snapshot` | 总账与银行/子账调节、未清项账龄、签字准备状态 | dsh-finance `finance_reconciliation_snapshot` |
| `finance_variance_bridge` | 差异桥与残差，500 元 / 5% 重要性判断 | dsh-finance `finance_variance_bridge` |
| `finance_ar_aging` | 账龄、坏账准备、风险等级、集中度、处置建议 | 工作台「应收账龄与坏账预警」 |
| `finance_budget_check` | 执行率、80%/100% 阈值、超支金额与建议 | 工作台「预算执行预警」 |
| `finance_rules` | 科目表、抵扣规则、账龄政策、重要性标准 | 统一口径引用 |
| `finance_research_workflow` | 有来源约束的投研工作流（8 种 workflow，步骤/输出章节/质量门） | dsh-finance `finance_research_workflow` |
| `portfolio_risk_snapshot` | 持仓敞口、集中度、现金比例与阈值检查 | dsh-finance `portfolio_risk_snapshot` |
| `kingdee_mock_ar_query` | 模拟金蝶云星空查询应收账款（固定演示数据） | dsh-kingdee mock 链路 |

另外通过 MCP resources 提供 `finance://rules` 与 10 个 `finance-skill://<技能名>`（dsh-finance 技能文本，位于 `skills/`）。

## 解耦后的分工

```
发票图片/PDF
   │  视觉识别（Qoder 模型 / 演示站 ocr_server.py 的 Qwen3-VL / 浏览器本地 Tesseract）
   ▼
发票字段 JSON ──► finance_invoice_to_voucher ──► 凭证底稿 + 合规告警
                        │
                        ├─ finance_journal_entry_check（入账前复核）
                        ├─ finance_budget_check（预算闸口）
                        └─ finance_ar_aging（期末计提）

调节表 ──► finance_reconciliation_snapshot
差异数据 ──► finance_variance_bridge
```

上传材料里的 `invoice-workbench/server.py` 是**人工上传入口**（局域网 + 访问口令 + 视觉模型）；本 MCP 服务是**智能体入口**，两者共用同一套科目与规则。视觉密钥只留在客户端或工作台进程里，不会进入工具层。

演示站的「票据复核」工作台可直接**复制/下载凭证 JSON**，字段与本服务 `finance_invoice_to_voucher` 的输出同构；把 JSON 粘贴给任意模型或系统即可复用同一套规则。

## 快速验证

```sh
py -X utf8 smoke_test.py
```

会拉起真实 stdio 会话，覆盖 10 个工具、技能资源与错误分支，共 29 项断言。

## 在 MCP 客户端中注册

Qoder 已以 `finance-tools` 名称注册。其他客户端示例（路径按本机替换）：

```json
{
  "mcpServers": {
    "finance-tools": {
      "type": "stdio",
      "command": "C:\\path\\to\\python.exe",
      "args": ["-X", "utf8", "-u", "C:\\path\\to\\mcp-finance\\server.py"]
    }
  }
}
```

## 自然语言用法（注册后直接说）

- “识别这张发票，生成记账凭证，并检查借贷是否平衡。”
- “这张 1,060 元的住宿普通发票能抵扣进项吗？按办公费入账。”
- “校验这张凭证，制单人和审批人不能是同一个人。”
- “按 12 月 31 日对账：账面 100,000，银行 99,000，在途存款 1,000。”
- “恒远 20,000 逾期 95 天、晨曦 33,000 逾期 45 天、南风 100,000 未到期，按账龄法计提坏账并给处置建议。”
- “差旅预算 3,000，已用 2,900，这笔 200 元报销会触发什么预警？”
- “给贵州茅台做一个 investment_memo 的研究工作流，列出需要哪些数据源。”
- “持仓 A 30 万、B 10 万，现金 10 万，看看集中度是否超限。”
- “用金蝶 mock 查一下应收账款，再按账龄计提坏账。”

## 关键规则（与演示站一致）

- **专用发票**：借 费用（不含税）+ 借 2221 进项税额，贷 支付科目（价税合计）
- **普通发票**：进项税额不得抵扣，价税合计全额费用化
- **账龄政策**：未到期/0–30 天 1%、31–90 天 5%、91–180 天 30%、181–360 天 50%、360 天以上 100%（可按企业政策覆盖）
- **预算阈值**：执行率 ≥80% 黄色预警、≥100% 红色预警（100% 整点即红灯）
- **重要性**：绝对金额 500 元、相对比例 5%
- **控制边界**：`postingAuthorized`、`signoffAuthorized` 恒为 `false`
- **制单/审批分离**：制单人与审批人为同一人时 `readyForReview` 为 `false`

## 本地预览演示站

推荐用自带的本地服务启动（静态页面 + 视觉识别接口同源）：

```sh
python ocr_server.py
# 浏览器打开 http://127.0.0.1:8080/
```

`ocr_server.py` 从 DSH 凭据库读取 `DSH_VISION_API_KEY` 和 `DEEPSEEK_API_KEY`，从 desktop profile 的 `qinghui-vision` 配置读取模型（默认 `Qwen/Qwen3-VL-32B-Instruct`），**密钥只在本地后端使用，不下发浏览器**。如果未配置凭据/接口失败/只用了 `python -m http.server`，页面会自动回退到浏览器本地 Tesseract 与本地规则回答，功能不中断。

- 财务顾问「问财务顾问」由 DeepSeek 驱动：入账分析完成后，浏览器把问题和本期账簿摘要（报表、预算、账龄、告警、已过账凭证及其发票明细）发送到本机 `/api/chat`，后端转给 DeepSeek Messages 接口，默认模型 `deepseek-flash`（可用环境变量 `DEEPSEEK_CHAT_MODEL` 切换模型，`DEEPSEEK_CHAT_BASE_URL` / `DEEPSEEK_BASE_URL` 切换兼容网关）；DeepSeek 未就绪、超时或报错时自动回退本地规则，抽屉标题实时显示当前引擎「DeepSeek / 本地规则」
- DeepSeek 密钥读取顺序：DSH 凭据库 `~/.dsh/.credentials.yaml` 的 `DEEPSEEK_API_KEY` → 环境变量 `DEEPSEEK_API_KEY` → 同目录 `deepseek_key.txt`（内容只需 key 一行，或 `DEEPSEEK_API_KEY=sk-...`）；密钥只在本地后端读取，不写入仓库、不下发浏览器，`/api/status` 只返回 `chat.ready` 布尔值
- `/api/chat` 会校验 `Origin` 与 `Host` 同源，只允许本站页面调用；提问时会把本期演示账套摘要发送给 DeepSeek，**不要在这里输入真实敏感财务数据**

- 上传入口支持 JPG / PNG / 截图 / 拍照 / **PDF（取第 1 页转图）**
- 优先调用视觉模型（Qwen3-VL，接口 `/api/recognize`），失败后回退本地 OCR；视觉识别来源会显示在复核界面
- OCR 依赖已本地化在 `vendor/`（jsQR、tesseract.js、tessdata_fast 中英文模型、pdf.js），不再依赖 CDN；首次加载稍慢
- 字段校验：二维码优先于 OCR；发票号位数（20 位 / 8 位）、18 位税号校验位、二维码与 OCR 金额/号码不一致会提示；税率识别不到时不再默认 6%，须人工选择
- 存在阻断性合规提示（如测试样票、购买方税号空白）时，入账前会二次确认

## 整合升级（2.2 · 集合版）

把上传版 `智能体.zip` 的能力与 2.1 识别修复合并为单一集合版，全部功能并存：

| 来源 | 能力 | 合并后位置 |
|---|---|---|
| 上传版 `智能体.zip` | DeepSeek 财务顾问（`/api/status` 的 `chat` 状态、`/api/chat` 代理、前端 `chatContext()` 账簿摘要、引擎徽标、思考态样式、失败回退本地规则） | `ocr_server.py`、`app.js`、`index.html`、`styles.css` |
| 上传版 `智能体.zip` | MCP `initialize` 返回的 `capabilities` 补齐 `resources`（`listChanged/subscribe`） | `server.py` |
| 2.1 | 多信源税率投票、专票可抵扣、含税/不含税口径、多项目逐行做账、逗号/小数点混写、大写金额校验与数字救援 | `ocr_server.py`、`app.js`、`styles.css` |

- 合并时以 2.1 为基线，未回退任何识别修复；`ocr_server.py` 同时保留 2.1 的多项目 PROMPT、`normalize_items()`、`max_tokens=2000` 与上传版的 DeepSeek 接口
- `chatContext()` 额外携带 2.1 新增的信息：已过账识别发票的 `invoice` 明细（票种、税率、不含税/税额/含税、`items[]` 与合规 `flags`）及分录行上的 `item` 项目名，财务顾问可基于多项目明细作答

## 识别升级（2.1 · 针对实票测试问题）

| 实测问题 | 处理方式 |
|---|---|
| 税率识别错误多 | 多信源投票定税率：税额÷金额（权重最高）＋「金额×税率≈税额」自洽的明细行＋票面 % 字符；不一致时给出「税率冲突」提示并展示候选税率来源，识别不到时仍须人工选择（不默认 6%） |
| 应抵扣的增值税专用发票显示不可抵扣 | 票种多信号识别（`电子发票（增值税专用发票）`、`专票` 等一律判为专用发票）；专票按「借 费用（不含税）＋ 借 2221 进项税额，贷 支付科目（价税合计）」入账，复核台显示「可抵扣」 |
| 含税价与不含税价混淆 | 明确口径：明细行「金额」= 不含税，合计行 = 不含税合计 + 税额合计，价税合计 = 含税；字段缺失时由「价税合计 ÷ (1+税率)」反推，票面金额互相勾稽后才采用 |
| 一张发票多个项目只识别第一个 | 逐行解析明细表（项目 / 数量 / 单价 / 金额 / 税率 / 税额），视觉模型 PROMPT 要求 `items` 逐行列全；做账按明细逐项借记（普票按含税额逐项，尾差归最后一行），复核台与凭证详情展示项目明细表 |
| 逗号被识别成小数点 | `parseMoney` 兼容 `1,060.00`、`1.060.00`、`1.060,00`、`1.060`、`0.060` 等混写；行分词把粘连的 `1000.006%` 拆回金额 1000.00 与税率 6% |
| 数字识别不全 | 「价税合计（大写）」作为独立信源（壹仟零陆拾圆整 → 1060）与小写互相校验；大写/小写/合计行/二维码任一冲突都会告警，大写与合计行一致时自动改采大写；OCR 误读的大写（如「这什零陆拾圆整」）会被丢弃而不是采信 |

- `ocr_server.py` 的视觉识别 PROMPT 同步升级：要求逐行 `items`、`total_in_words`、明确不含税/含税口径、千分位逗号规则与税率互证；`max_tokens` 提升到 2000；服务端对金额兼容逗号/小数点混写
- 复核台新增「识别到的项目明细（N 项）」表与票面合计（不含税 / 税额 / 含税）；新增合规提示 `TAX_RATE_CONFLICT`、`TAX_RATE_NONSTANDARD`、`UPPER_TOTAL_MISMATCH`、`FACE_TOTAL_MISMATCH`、`ITEMS_SUM_MISMATCH`
- 凭证 JSON（与 MCP 同构）新增 `invoice.items[]` 明细，`voucher.lines[].accountName / summary` 带明细名称

## 文件

```
mcp-finance/
├── server.py        # MCP stdio 服务（JSON-RPC 2.0，10 个工具 + 技能资源）
├── smoke_test.py    # 端到端冒烟测试
├── ocr_server.py    # 本地演示站 + Qwen3-VL 视觉识别 + DeepSeek 财务顾问接口
├── index.html / app.js / styles.css   # 智账中枢演示站
├── skills/          # dsh-finance 技能文本（MCP resources）
├── vendor/          # 本地化的 pdf.js / jsQR / tesseract.js / 语言模型
└── README.md
```
