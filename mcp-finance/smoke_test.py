#!/usr/bin/env python3
"""End-to-end stdio smoke test for finance-tools MCP server."""

import json
import subprocess
import sys
from pathlib import Path

SERVER = Path(__file__).with_name("server.py")


class Client:
    def __init__(self):
        self.proc = subprocess.Popen(
            [sys.executable, "-X", "utf8", "-u", str(SERVER)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        self.next_id = 0

    def send(self, payload):
        self.proc.stdin.write((json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8"))
        self.proc.stdin.flush()

    def request(self, method, params=None):
        self.next_id += 1
        self.send({"jsonrpc": "2.0", "id": self.next_id, "method": method, "params": params or {}})
        while True:
            line = self.proc.stdout.readline()
            if not line:
                raise RuntimeError("server closed: " + self.proc.stderr.read().decode("utf-8", "ignore"))
            msg = json.loads(line.decode("utf-8"))
            if msg.get("id") == self.next_id:
                return msg

    def notify(self, method, params=None):
        self.send({"jsonrpc": "2.0", "method": method, "params": params or {}})

    def call(self, name, arguments):
        msg = self.request("tools/call", {"name": name, "arguments": arguments})
        result = msg.get("result", {})
        payload = json.loads(result["content"][0]["text"])
        return payload, result.get("isError", False)

    def close(self):
        self.proc.stdin.close()
        self.proc.wait(timeout=5)


CHECKS = []


def check(label, condition, detail=""):
    CHECKS.append((label, bool(condition), detail))
    print(("PASS " if condition else "FAIL ") + label + ((" | " + str(detail)) if detail and not condition else ""))


def main():
    client = Client()
    init = client.request("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "smoke"}})
    check("initialize", init["result"]["protocolVersion"] == "2025-06-18")
    client.notify("notifications/initialized")

    tools = client.request("tools/list")["result"]["tools"]
    names = {t["name"] for t in tools}
    check("tools/list has 10 tools", len(tools) == 10, names)

    voucher, err = client.call("finance_invoice_to_voucher", {
        "invoice": {
            "invoice_type": "普通发票",
            "invoice_no": "26312000007888762741",
            "date": "2026-12-07",
            "seller_name": "上海喻柚贸易有限公司",
            "seller_tax_id": "91310117MR7BCLLB6D",
            "buyer_name": "中央财经大学",
            "buyer_tax_id": "121000004000018468",
            "item": "软饮料*农夫山泉饮用纯净水",
            "amount": 15.13,
            "tax_rate": "13%",
            "tax": 1.97,
            "total": 17.10,
            "warnings": ["购买方税号在票面局部模糊"],
        },
        "category": "office",
        "pay_method": "bank",
        "budget": {"name": "办公费", "budget": 2500, "used": 0},
    })
    check("voucher generated", not err, voucher)
    check("voucher balanced", voucher["voucher"]["balanced"])
    check("普票全额费用化", voucher["voucher"]["lines"][0]["debit"] == 17.10)
    check("no input VAT for 普票", voucher["vatTreatment"]["inputVat"] == 0)
    check("VAT_NON_DEDUCTIBLE flagged", any(f["code"] == "VAT_NON_DEDUCTIBLE" for f in voucher["compliance"]["flags"]))
    check("budget 0.7%", voucher["budgetImpact"]["executionPercentText"] == "0.7%", voucher["budgetImpact"]["executionPercentText"])

    special, _ = client.call("finance_invoice_to_voucher", {
        "invoice": {
            "invoice_type": "专用发票", "invoice_no": "X1", "date": "2026-12-07",
            "seller_name": "云启传媒", "seller_tax_id": "S1", "buyer_name": "示例科技", "buyer_tax_id": "B1",
            "amount": 3000, "tax_rate": 0.06, "tax": 180, "total": 3180,
        },
        "category": "mkt",
    })
    check("专票抵扣 180", special["vatTreatment"]["inputVat"] == 180)
    check("专票费用净额 3000", special["voucher"]["lines"][0]["debit"] == 3000)

    bad, _ = client.call("finance_journal_entry_check", {
        "lines": [
            {"account": "6602", "debit": 100, "credit": 0},
            {"account": "1002", "debit": 0, "credit": 90},
        ],
        "prepared_by": "张三", "approved_by": "张三",
    })
    check("unbalanced detected", not bad["balanced"] and any(f["code"] == "UNBALANCED" for f in bad["blockingFlags"]))
    check("SoD flag", any(f["code"] == "SOD_SAME_PERSON" for f in bad["reviewFlags"]))
    check("not ready", bad["readyForReview"] is False and bad["postingAuthorized"] is False)

    recon, _ = client.call("finance_reconciliation_snapshot", {
        "book_balance": 100000, "counter_balance": 99000,
        "counter_label": "银行对账单", "as_of": "2026-12-31",
        "items": [
            {"ref": "BNK-1", "description": "在途存款", "amount": 1000, "side": "counter", "status": "open", "date": "2026-12-30", "owner": "李四"},
            {"ref": "BNK-2", "description": "未兑现支票", "amount": 0, "side": "book", "status": "cleared", "date": "2026-12-01", "owner": "李四"},
        ],
    })
    check("reconciliation balanced", recon["reconciled"] and recon["difference"] == 0)
    check("reconciliation signoff ready", recon["signoffReady"] and recon["signoffAuthorized"] is False)

    bridge, _ = client.call("finance_variance_bridge", {
        "baseline": 30000, "actual": 33000,
        "drivers": [{"label": "量的增加", "amount": 1000}, {"label": "价格上涨", "amount": 2000}],
    })
    check("bridge residual 0", bridge["reconciled"] and bridge["residual"] == 0)
    check("bridge material 10%", bridge["materiality"]["material"])

    aging, _ = client.call("finance_ar_aging", {
        "as_of": "2026-12-31",
        "customers": [
            {"name": "南风零售有限公司", "amount": 100000, "due_date": "2027-01-24"},
            {"name": "晨曦商贸有限公司", "amount": 33000, "due_date": "2026-11-16"},
            {"name": "恒远科技有限公司", "amount": 20000, "due_date": "2026-09-27"},
        ],
    })
    check("AR provision 8650", aging["totals"]["provision"] == 8650, aging["totals"])
    check("AR concentration high", aging["concentration"]["level"] == "高" and any(f["code"] == "CONCENTRATION_HIGH" for f in aging["flags"]))

    budget, _ = client.call("finance_budget_check", {"name": "差旅费", "budget": 3000, "used": 2900, "this_amount": 200})
    check("budget over", budget["status"] == "OVER" and budget["overBy"] == 100, budget)

    budget100, _ = client.call("finance_budget_check", {"name": "差旅费", "budget": 3000, "used": 2800, "this_amount": 200})
    check("budget exactly 100% is OVER red", budget100["status"] == "OVER" and budget100["level"] == "red", budget100)

    sod, _ = client.call("finance_journal_entry_check", {
        "lines": [
            {"account": "6602", "debit": 100, "credit": 0},
            {"account": "1002", "debit": 0, "credit": 100},
        ],
        "prepared_by": "张三", "approved_by": "张三",
    })
    check("balanced but same-person SoD not ready",
          sod["balanced"] and sod["readyForReview"] is False
          and any(f["code"] == "SOD_SAME_PERSON" for f in sod["reviewFlags"]), sod)

    err_payload, is_err = client.call("finance_journal_entry_check", {"lines": [{"account": "1002"}]})
    check("tool error surfaced", is_err and "error" in err_payload)

    rules, _ = client.call("finance_rules", {})
    check("rules chart size 17", len(rules["rules"]["chartOfAccounts"]) == 17)

    research, _ = client.call("finance_research_workflow", {
        "target": "贵州茅台", "workflow": "investment_memo", "requireCurrentSources": True,
    })
    check("research workflow built", research["workflow"] == "investment_memo"
          and len(research["steps"]) >= 5 and research["disclaimer"])

    portfolio, _ = client.call("portfolio_risk_snapshot", {
        "positions": [
            {"symbol": "A", "marketValue": 300000, "sector": "Tech"},
            {"symbol": "B", "marketValue": 100000, "sector": "Tech"},
        ],
        "cash": 100000,
    })
    check("portfolio concentration flagged", any("above maximum" in f for f in portfolio["flags"]), portfolio)

    kingdee, _ = client.call("kingdee_mock_ar_query", {})
    check("kingdee mock AR data", kingdee["source"] == "mock" and len(kingdee["customers"]) == 2, kingdee)

    uris = {r["uri"] for r in client.request("resources/list")["result"]["resources"]}
    check("skill resources listed",
          "finance://rules" in uris and "finance-skill://dsh-finance-journal-entry" in uris, uris)
    skill_text = client.request("resources/read", {"uri": "finance-skill://dsh-finance-journal-entry"})["result"]["contents"][0]["text"]
    check("skill resource readable", "Journal Entry" in skill_text)

    client.close()
    failed = [c for c in CHECKS if not c[1]]
    print(f"\n{len(CHECKS) - len(failed)}/{len(CHECKS)} passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
