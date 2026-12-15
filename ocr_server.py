#!/usr/bin/env python3
"""智账中枢本地网页服务：静态页面 + Qwen3-VL 视觉识别 + DeepSeek 财务顾问。

用法：
    python ocr_server.py
    浏览器打开 http://127.0.0.1:8080/

- GET  /api/status      查看视觉模型、DeepSeek 财务顾问与凭据是否就绪
- POST /api/recognize   接收 data URL 图片，调用 SiliconFlow 兼容接口识别发票字段
- POST /api/chat        把问题和本期账簿摘要发给 DeepSeek，返回财务顾问回答
视觉密钥和 DeepSeek API Key 都从 DSH 凭据库 (~/.dsh/.credentials.yaml 的 refs)
读取，DeepSeek Key 也可来自环境变量 DEEPSEEK_API_KEY 或同目录 deepseek_key.txt，
均不下发到浏览器；
服务不可用或失败时，前端会自动回退到本地 OCR / 本地规则回答。
"""

from __future__ import annotations

import base64
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
DSH_HOME = Path(os.environ.get("DSH_HOME", Path.home() / ".dsh"))
CREDENTIALS = DSH_HOME / ".credentials.yaml"
PROFILE_PATCH = DSH_HOME / "profiles" / "desktop" / "cordis.patch.yml"
DEEPSEEK_KEY_FILE = HERE / "deepseek_key.txt"

HOST = os.environ.get("WORKBENCH_HOST", "127.0.0.1")
PORT = int(os.environ.get("WORKBENCH_PORT", "8080"))
MAX_BODY = 30 * 1024 * 1024

DEFAULT_MODEL = "Qwen/Qwen3-VL-32B-Instruct"
DEFAULT_BASE_URL = "https://api.siliconflow.cn/v1"

# 财务顾问使用 DeepSeek 官方 Messages 接口。DSH 的 API Key 已保存在本机凭据库中。
CHAT_MODEL = os.environ.get("DEEPSEEK_CHAT_MODEL", "deepseek-flash").strip() or "deepseek-flash"
CHAT_BASE_URL = (
    os.environ.get("DEEPSEEK_CHAT_BASE_URL")
    or os.environ.get("DEEPSEEK_BASE_URL")
    or "https://api.deepseek.com/anthropic"
).strip().rstrip("/")
CHAT_MAX_BODY = 2 * 1024 * 1024
CHAT_SYSTEM_PROMPT = """你是“智账中枢”演示账套的财务顾问，由 DeepSeek 模型驱动。
用户会提出关于本期账簿的问题，你会同时收到一段 JSON 格式的本期账簿数据（来自浏览器中的演示账套）。

回答规则：
1. 只依据提供的账簿数据回答，所有金额与比例必须与数据一致，禁止编造数据；数据不足时明确说明，并指出还需要什么信息。
2. 使用简体中文，直接回答问题，条理清晰；金额保留两位小数并带 ¥，比例保留一位小数。
3. 遇到“为什么亏损”“坏账风险”“预算”“现金流”等问题时，结合利润表、资产负债表、预算、账龄和凭证给出分析和可执行建议。
4. 这是演示账套的虚构数据，不构成真实财务、税务或投资建议；不要声称拥有过账、签字、审批或投资决策权限。
5. 回答尽量控制在一屏以内，重点突出；除非用户明确要求，不要输出 JSON 或代码块。
"""

PROMPT = """你是中国发票识别引擎。读取这张中国发票（增值税专用发票、普通发票或电子发票），只输出一个 JSON 对象，不要输出任何解释或代码块标记。
字段与类型：
{
  "invoice_type": "专用发票" 或 "普通发票"（票面为「电子发票（增值税专用发票）」「增值税专用发票」等一律填 "专用发票"；其他票据填 "其他"）,
  "invoice_no": "发票号码（完整数字，逐位核对，不要截断）",
  "date": "YYYY-MM-DD",
  "seller_name": "销售方名称",
  "seller_tax_id": "销售方税号",
  "buyer_name": "购买方名称",
  "buyer_tax_id": "购买方税号",
  "item": "项目名称汇总（简短）",
  "items": [
    {
      "name": "项目名称（保留 *类别* 前缀，如 *办公用品*A4打印纸）",
      "unit": "单位",
      "qty": 数量(数字),
      "unit_price": 单价(数字),
      "amount": 该行不含税金额(数字),
      "tax_rate": 该行税率(数字，如 0.13 或 "13%"),
      "tax": 该行税额(数字)
    }
  ],
  "total_in_words": "价税合计（大写）原样抄录",
  "amount": 全部项目的不含税金额合计(数字),
  "tax_rate": 主税率(数字，如 0.06 或 "6%"),
  "tax": 税额合计(数字),
  "total": 价税合计（含税）(数字),
  "remark": "备注",
  "warnings": ["票面可见的异常或缺失，如购买方税号空白、测试样票字样等"]
}
识别规则（务必遵守）：
1. 项目明细逐行列出：票面有几个项目/商品行，「items」就有几条，不要只取第一行；折扣行、负数红字行也照实列出。
2. 金额口径：「amount」「unit_price」是不含税口径，「total」是价税合计（含税）口径，「tax」是税额；不要把价税合计填进 amount，也不要把不含税金额填进 total。
3. 数字书写：千分位逗号（如 1,060.00）只是分隔符，不是小数点；保留全部整数位与两位小数，不要截断或改写整数位（如 12,345.60 不能写成 2345.60 或 1,234.00）。
4. 税率校验：每行税率与「税额 ÷ 金额」互相印证（如 60.00 ÷ 1000.00 = 6%），不一致时以票面印刷的 % 数字为准并在 warnings 说明；免税行 tax_rate 填 0。
5. 看不清或票面没有的字段用 null，不要编造；金额用数字，不带货币符号和千分位。"""


def load_credentials() -> dict[str, str]:
    refs: dict[str, str] = {}
    if not CREDENTIALS.exists():
        return refs
    inside = False
    for line in CREDENTIALS.read_text(encoding="utf-8").splitlines():
        if re.match(r"^refs:\s*$", line):
            inside = True
            continue
        if inside:
            if not line.startswith((" ", "\t")):
                break
            m = re.match(r"^\s+([A-Za-z0-9_./-]+):\s*(.+?)\s*$", line)
            if m:
                refs[m.group(1)] = m.group(2)
    return refs


def read_key_file(path: Path) -> str:
    try:
        text = path.read_text(encoding="utf-8-sig").strip()
    except OSError:
        return ""
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" in line:
            name, _, value = line.partition("=")
            if name.strip().upper() not in ("DEEPSEEK_API_KEY", "DEEPSEEK-CHAT-KEY"):
                continue
            line = value
        return line.strip().strip("\"'")
    return ""


def deepseek_api_key() -> str:
    """Read the DeepSeek key from the local DSH credential refs, the environment, then deepseek_key.txt next to this file."""
    key = load_credentials().get("DEEPSEEK_API_KEY", "").strip().strip("\"'")
    if not key:
        key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if not key:
        key = read_key_file(DEEPSEEK_KEY_FILE)
    return key


def load_vision_config() -> dict[str, str]:
    cfg = {"baseUrl": DEFAULT_BASE_URL, "model": DEFAULT_MODEL, "apiKeyEnv": "DSH_VISION_API_KEY"}
    if PROFILE_PATCH.exists():
        text = PROFILE_PATCH.read_text(encoding="utf-8")
        block = re.search(r"- id: qinghui-vision\b(.*?)(?:\n\s*-\s*id:|\Z)", text, re.S)
        if block:
            body = block.group(1)
            for key in ("baseUrl", "model", "apiKeyEnv"):
                m = re.search(rf"^\s+{key}:\s*(\S+)\s*$", body, re.M)
                if m:
                    cfg[key] = m.group(1).strip("\"'")
    return cfg


def parse_json_block(text: str) -> dict:
    cleaned = re.sub(r"^\s*```(?:json)?\s*", "", text.strip())
    cleaned = re.sub(r"\s*```\s*$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start >= 0 and end > start:
            return json.loads(cleaned[start:end + 1])
        raise


def call_vision(image_bytes: bytes, cfg: dict[str, str], key: str) -> dict:
    url = cfg["baseUrl"].rstrip("/") + "/chat/completions"
    b64 = base64.b64encode(image_bytes).decode()
    payload = {
        "model": cfg["model"],
        "max_tokens": 2000,
        "temperature": 0,
        "messages": [{
            "role": "user",
            "content": [
                {"type": "image_url", "image_url": {"url": "data:image/png;base64," + b64}},
                {"type": "text", "text": PROMPT},
            ],
        }],
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + key},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120, context=ssl.create_default_context()) as resp:
        body = json.loads(resp.read().decode())
    text = body["choices"][0]["message"]["content"]
    return {"text": text, "usage": body.get("usage"), "model": body.get("model", cfg["model"])}


def chat_completions_url() -> str:
    base = CHAT_BASE_URL.rstrip("/")
    if base.endswith("/messages"):
        return base
    if base.endswith("/v1"):
        return base + "/messages"
    return base + "/v1/messages"


def call_deepseek_chat(history: list[dict], context: dict) -> dict:
    key = deepseek_api_key()
    if not key:
        raise RuntimeError("缺少 DEEPSEEK_API_KEY")

    context_text = json.dumps(context, ensure_ascii=False, separators=(",", ":"))
    if len(context_text) > 120_000:
        raise ValueError("本期账簿数据过大，无法发送给 DeepSeek")

    system = CHAT_SYSTEM_PROMPT + "\n\n本期账簿数据（JSON）：\n" + context_text
    payload = {
        "model": CHAT_MODEL,
        "max_tokens": 1400,
        "temperature": 0.2,
        "thinking": {"type": "disabled"},
        "system": system,
        "messages": history,
    }
    req = urllib.request.Request(
        chat_completions_url(),
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90, context=ssl.create_default_context()) as resp:
        body = json.loads(resp.read().decode("utf-8"))

    content = body.get("content")
    if isinstance(content, str):
        reply = content.strip()
    else:
        reply = "".join(
            block.get("text", "")
            for block in (content or [])
            if isinstance(block, dict) and block.get("type") == "text"
        ).strip()
    if not reply:
        raise RuntimeError("DeepSeek 返回了空回复")
    return {"reply": reply, "model": body.get("model", CHAT_MODEL), "usage": body.get("usage")}


def number(value):
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return round(float(value), 2)
    raw = str(value).strip()
    negative = raw.startswith("-") or (raw.startswith(("（", "(")) and raw.endswith(("）", ")")))
    cleaned = re.sub(r"[^\d.,]", "", raw)
    if not cleaned:
        return None
    if "," in cleaned and "." in cleaned:
        if cleaned.rfind(",") > cleaned.rfind("."):
            cleaned = cleaned.replace(".", "").replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        groups = cleaned.split(",")
        if len(groups) == 2 and len(groups[1]) in (1, 2):
            cleaned = groups[0] + "." + groups[1]
        else:
            cleaned = "".join(groups)
    elif cleaned.count(".") > 1:
        parts = cleaned.split(".")
        cleaned = "".join(parts[:-1]) + "." + parts[-1] if len(parts[-1]) != 3 else "".join(parts)
    if cleaned in ("", "."):
        return None
    try:
        v = round(float(cleaned), 2)
        return -v if negative else v
    except ValueError:
        return None


def normalize_items(fields: dict) -> list[dict]:
    raw = fields.get("items")
    items = []
    if isinstance(raw, list):
        for entry in raw:
            if isinstance(entry, str):
                entry = {"name": entry}
            if not isinstance(entry, dict):
                continue
            name = str(entry.get("name") or entry.get("item") or "").strip()
            if not name:
                continue
            items.append({
                "name": name,
                "unit": entry.get("unit"),
                "qty": number(entry.get("qty") if entry.get("qty") is not None else entry.get("quantity")),
                "unit_price": number(entry.get("unit_price") if entry.get("unit_price") is not None else entry.get("price")),
                "amount": number(entry.get("amount")),
                "tax_rate": entry.get("tax_rate"),
                "tax": number(entry.get("tax")),
            })
    if not items and fields.get("item"):
        items.append({
            "name": str(fields.get("item")),
            "unit": None, "qty": None, "unit_price": None,
            "amount": None, "tax_rate": fields.get("tax_rate"), "tax": None,
        })
    return items


class Handler(SimpleHTTPRequestHandler):
    server_version = "ZhiZhangCenter/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(HERE), **kwargs)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def _json(self, status: int, obj: dict) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/status":
            cfg = load_vision_config()
            refs = load_credentials()
            return self._json(200, {
                "ok": True,
                "model": cfg["model"],
                "baseUrl": cfg["baseUrl"],
                "hasKey": bool(refs.get(cfg.get("apiKeyEnv", "DSH_VISION_API_KEY"))),
                "chat": {
                    "provider": "deepseek",
                    "model": CHAT_MODEL,
                    "ready": bool(deepseek_api_key()),
                },
            })
        return super().do_GET()

    def handle_chat(self, payload: dict) -> None:
        if not isinstance(payload, dict):
            return self._json(400, {"ok": False, "error": "请求格式不正确"})
        message = str(payload.get("message") or "").strip()
        if not message:
            return self._json(400, {"ok": False, "error": "问题不能为空"})
        if len(message) > 4000:
            return self._json(413, {"ok": False, "error": "问题过长，请控制在 4000 字以内"})
        if not deepseek_api_key():
            return self._json(503, {"ok": False, "error": "未配置 DEEPSEEK_API_KEY（DSH 凭据库 / 环境变量 / deepseek_key.txt），前端将使用本地规则回答"})

        context = payload.get("context")
        if not isinstance(context, dict):
            context = {}
        history = []
        for item in (payload.get("history") or [])[-12:]:
            if not isinstance(item, dict):
                continue
            role = item.get("role")
            content = item.get("content")
            if role not in ("user", "assistant") or not isinstance(content, str):
                continue
            content = content.strip()
            if content:
                history.append({"role": role, "content": content[:8000]})
        history.append({"role": "user", "content": message})

        try:
            result = call_deepseek_chat(history, context)
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", "ignore")[:300]
            sys.stderr.write(f"[chat] DeepSeek HTTP {exc.code}: {detail}\n")
            return self._json(502, {"ok": False, "error": "DeepSeek 接口暂时不可用，前端将使用本地规则回答"})
        except Exception as exc:  # noqa: BLE001 - surface a friendly message to the page
            sys.stderr.write(f"[chat] {type(exc).__name__}: {exc}\n")
            return self._json(502, {"ok": False, "error": "DeepSeek 暂不可用，前端将使用本地规则回答"})
        return self._json(200, {
            "ok": True,
            "reply": result["reply"],
            "model": result["model"],
            "usage": result.get("usage"),
        })

    def do_POST(self):
        origin = self.headers.get("Origin")
        if origin:
            host = (self.headers.get("Host") or "").lower()
            if origin.rstrip("/").lower() not in (f"http://{host}", f"https://{host}"):
                return self._json(403, {"ok": False, "error": "只允许本站页面调用"})
        if self.path == "/api/chat":
            try:
                length = int(self.headers.get("Content-Length") or 0)
                if length <= 0 or length > CHAT_MAX_BODY:
                    return self._json(413, {"ok": False, "error": "问题内容为空或过大"})
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
            except (ValueError, UnicodeDecodeError, json.JSONDecodeError):
                return self._json(400, {"ok": False, "error": "请求格式不正确"})
            return self.handle_chat(payload)
        if self.path != "/api/recognize":
            return self._json(404, {"ok": False, "error": "not found"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                return self._json(413, {"ok": False, "error": "图片为空或超过 30MB"})
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            data_url = payload.get("image") or ""
            image_b64 = data_url.split(",", 1)[-1]
            image_bytes = base64.b64decode(image_b64)
            if not image_bytes:
                return self._json(400, {"ok": False, "error": "没有收到图片内容"})

            cfg = load_vision_config()
            key = load_credentials().get(cfg.get("apiKeyEnv", "DSH_VISION_API_KEY"), "")
            if not key:
                return self._json(503, {"ok": False, "error": "凭据库缺少 DSH_VISION_API_KEY，前端将回退本地 OCR"})
            if not re.match(r"^https://", cfg.get("baseUrl", ""), re.I):
                return self._json(400, {"ok": False, "error": "视觉服务地址必须是 https"})

            result = call_vision(image_bytes, cfg, key)
            fields = parse_json_block(result["text"])
            fields["items"] = normalize_items(fields)
            fields["amount"] = number(fields.get("amount"))
            fields["tax"] = number(fields.get("tax"))
            fields["total"] = number(fields.get("total"))
            if fields["total"] is None and fields["amount"] is not None and fields["tax"] is not None:
                fields["total"] = round(fields["amount"] + fields["tax"], 2)
            return self._json(200, {
                "ok": True,
                "model": result.get("model"),
                "usage": result.get("usage"),
                "fields": fields,
            })
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", "ignore")[:300]
            return self._json(502, {"ok": False, "error": f"视觉接口返回 {exc.code}: {detail}"})
        except Exception as exc:  # noqa: BLE001 - surface reason to the page
            return self._json(500, {"ok": False, "error": f"{type(exc).__name__}: {exc}"})


def main() -> None:
    cfg = load_vision_config()
    print(f"智账中枢 · 本地网页服务  http://{HOST}:{PORT}", flush=True)
    print(f"视觉模型 {cfg['model']} @ {cfg['baseUrl']}", flush=True)
    print(f"财务顾问 DeepSeek 模型 {CHAT_MODEL}：{'已就绪' if deepseek_api_key() else '未配置 DEEPSEEK_API_KEY（可写入同目录 deepseek_key.txt），将使用本地规则回答'}", flush=True)
    print("未配置凭据或接口失败时，页面会自动回退到浏览器本地 Tesseract / 本地规则回答。", flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
