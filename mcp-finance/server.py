#!/usr/bin/env python3
"""Finance tools MCP server (stdio, stdlib only).

把已验证的财务规则工具化：发票转凭证、凭证校验、对账快照、差异桥、
应收账龄与预算预警。所有工具只生成或校验底稿，不授权过账、签字、
审批或投资决策。
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

SERVER_INFO = {"name": "finance-tools", "version": "1.1.0"}
PROTOCOL_FALLBACK = "2024-11-05"
SKILLS_DIR = Path(__file__).resolve().parent / "skills"

ACCOUNTS = {
    "1002": "银行存款",
    "1122": "应收账款",
    "1231": "坏账准备",
    "1403": "原材料",
    "1405": "库存商品",
    "1601": "固定资产",
    "1602": "累计折旧",
    "2202": "应付账款",
    "2211": "应付职工薪酬",
    "2221": "应交税费",
    "4001": "实收资本",
    "4103": "未分配利润",
    "6001": "主营业务收入",
    "6401": "主营业务成本",
    "6601": "销售费用",
    "6602": "管理费用",
    "6702": "信用减值损失",
}

CATEGORIES = {
    "office": {"account": "6602", "sub": "办公费", "label": "办公费"},
    "travel": {"account": "6602", "sub": "差旅费", "label": "差旅费"},
    "mkt": {"account": "6601", "sub": "广告推广", "label": "市场推广"},
    "salary": {"account": "6602", "sub": "职工薪酬", "label": "职工薪酬"},
    "rd": {"account": "6602", "sub": "研发费", "label": "研发投入"},
}

PAY_METHODS = {
    "bank": {"account": "1002", "name": "银行存款", "verb": "支付"},
    "credit": {"account": "2202", "name": "应付账款", "verb": "应付"},
}

AGING_POLICY = [
    {"maxDays": 30, "rate": 0.01, "label": "未到期 / 0–30 天"},
    {"maxDays": 90, "rate": 0.05, "label": "逾期 31–90 天"},
    {"maxDays": 180, "rate": 0.30, "label": "逾期 91–180 天"},
    {"maxDays": 360, "rate": 0.50, "label": "逾期 181–360 天"},
    {"maxDays": None, "rate": 1.00, "label": "逾期 360 天以上"},
]

RULES = {
    "chartOfAccounts": ACCOUNTS,
    "expenseCategories": CATEGORIES,
    "paymentMethods": PAY_METHODS,
    "invoiceRules": {
        "专用发票": "进项税额可抵扣：借 费用（不含税）+ 借 2221 进项税额，贷 支付科目（价税合计）",
        "普通发票": "进项税额不得抵扣：价税合计全额费用化，借 费用，贷 支付科目",
        "其他或未确认": "按保守口径视同普通发票，价税合计全额费用化",
    },
    "agingPolicy": AGING_POLICY,
    "materiality": {"absolute": 500, "ratio": 0.05},
    "controls": {
        "postingAuthorized": False,
        "note": "工具只准备/校验底稿；过账、对账签字、控制审批仍由授权人员执行。",
    },
}


class ToolError(Exception):
    pass


# ---------- helpers ----------
def r2(value: float) -> float:
    return round(float(value) + 1e-9, 2)


def money(value: float) -> str:
    return f"{value:,.2f}"


def pct(value: float | None, digits: int = 1) -> str:
    if value is None:
        return "—"
    return f"{value * 100:.{digits}f}%"


def num(value, name: str = "金额") -> float:
    if value is None or value == "":
        raise ToolError(f"参数「{name}」必填且必须是数字")
    if isinstance(value, bool):
        raise ToolError(f"参数「{name}」必须是数字")
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "").replace("¥", "").replace("￥", "")
    try:
        return float(text)
    except ValueError as exc:
        raise ToolError(f"参数「{name}」无法解析为数字：{value!r}") from exc


def opt_num(value):
    if value is None or value == "":
        return None
    try:
        return num(value)
    except ToolError:
        return None


def parse_rate(value):
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        rate = float(value)
    else:
        text = str(value).strip().replace("％", "%")
        match = re.search(r"(\d+(?:\.\d+)?)", text)
        if not match:
            return None
        rate = float(match.group(1))
    if rate > 1:
        rate = rate / 100.0
    return round(rate, 6)


def parse_date(value, name: str = "日期"):
    if not value:
        return None
    if isinstance(value, date):
        return value
    text = str(value).strip().replace("/", "-").replace(".", "-")
    try:
        return date.fromisoformat(text[:10])
    except ValueError as exc:
        raise ToolError(f"参数「{name}」日期格式应为 YYYY-MM-DD：{value!r}") from exc


def flag(code: str, severity: str, message: str) -> dict:
    return {"code": code, "severity": severity, "message": message}


def account_name(code: str, explicit=None) -> str:
    if explicit:
        return str(explicit)
    base = str(code or "")[:4]
    return ACCOUNTS.get(base, "未登记科目")


# ---------- journal check ----------
def check_journal(lines, prepared_by=None, approved_by=None) -> dict:
    if not isinstance(lines, list) or len(lines) < 2:
        raise ToolError("lines 至少需要两条分录行")

    blocking, review = [], []
    rows, debit_total, credit_total = [], 0.0, 0.0

    for index, raw in enumerate(lines, start=1):
        if not isinstance(raw, dict):
            raise ToolError(f"第 {index} 行分录必须是对象")
        account = str(raw.get("account") or "").strip()
        debit = opt_num(raw.get("debit")) or 0.0
        credit = opt_num(raw.get("credit")) or 0.0
        summary = str(raw.get("summary") or "").strip()
        label = f"第 {index} 行"

        if not account:
            blocking.append(flag("ACCOUNT_MISSING", "red", f"{label}缺少会计科目"))
        if debit < 0 or credit < 0:
            blocking.append(flag("NEGATIVE_AMOUNT", "red", f"{label}金额为负，请调整方向"))
        if debit > 0 and credit > 0:
            blocking.append(flag("BOTH_SIDES", "red", f"{label}同时填写借方和贷方"))
        if debit == 0 and credit == 0:
            blocking.append(flag("ZERO_AMOUNT", "red", f"{label}借贷金额均为 0"))

        base = account[:4]
        if account and base not in ACCOUNTS:
            review.append(flag("UNKNOWN_ACCOUNT", "amber", f"{label}科目 {account} 不在科目表中，请确认明细科目"))
        if not summary:
            review.append(flag("MEMO_MISSING", "info", f"{label}缺少摘要"))

        debit_total += debit
        credit_total += credit
        rows.append({
            "account": account,
            "accountName": account_name(account, raw.get("account_name")),
            "debit": r2(debit),
            "credit": r2(credit),
            "summary": summary,
        })

    debit_total, credit_total = r2(debit_total), r2(credit_total)
    difference = r2(debit_total - credit_total)
    balanced = abs(difference) < 0.005

    if not balanced:
        blocking.append(flag("UNBALANCED", "red", f"借贷不平衡：借方 {money(debit_total)}，贷方 {money(credit_total)}，差额 {money(difference)}"))

    if prepared_by and approved_by and str(prepared_by).strip() == str(approved_by).strip():
        review.append(flag("SOD_SAME_PERSON", "red", "制单人与审批人为同一人，违反职责分离"))
    if debit_total >= 50000:
        review.append(flag("LARGE_AMOUNT", "amber", f"凭证金额 {money(debit_total)} 达到 50,000 元复核线，建议主管复核"))

    ready = balanced and not any(f["severity"] == "red" for f in blocking + review)

    return {
        "balanced": balanced,
        "debitTotal": debit_total,
        "creditTotal": credit_total,
        "difference": difference,
        "lineCount": len(rows),
        "lines": rows,
        "blockingFlags": blocking,
        "reviewFlags": review,
        "readyForReview": ready,
        "postingAuthorized": False,
        "note": "校验通过仅表示可提交复核，不构成过账授权。",
    }


# ---------- tools ----------
def invoice_to_voucher(args: dict) -> dict:
    inv = args.get("invoice")
    if not isinstance(inv, dict):
        raise ToolError("缺少 invoice 对象（发票字段）")

    def pick(*names):
        for name in names:
            value = inv.get(name)
            if value not in (None, ""):
                return value
        return None

    invoice_type_raw = str(pick("invoice_type", "type") or "").strip()
    existing = {str(x).strip() for x in (args.get("existing_invoice_nos") or []) if str(x).strip()}

    category_key = str(args.get("category") or "office").strip()
    category = CATEGORIES.get(category_key)
    flags = []
    if not category:
        category_key = "office"
        category = CATEGORIES["office"]
        flags.append(flag("CATEGORY_DEFAULTED", "amber", f"费用类别 {args.get('category')!r} 未登记，已按办公费处理"))

    pay_key = str(args.get("pay_method") or "bank").strip()
    pay = PAY_METHODS.get(pay_key)
    if not pay:
        raise ToolError("pay_method 仅支持 bank（银行存款）或 credit（应付账款）")

    if "专用" in invoice_type_raw:
        invoice_type = "专用发票"
    elif "普通" in invoice_type_raw:
        invoice_type = "普通发票"
    else:
        invoice_type = "普通发票"
        flags.append(flag("INVOICE_TYPE_UNCERTAIN", "amber", "票种未确认（非专票/普票），已按普通发票保守处理"))

    rate = parse_rate(pick("tax_rate", "rate"))
    tax = opt_num(pick("tax", "tax_amount"))
    net = opt_num(pick("amount", "net", "net_amount"))
    total = opt_num(pick("total", "total_amount"))

    if total is None and net is not None and tax is not None:
        total = r2(net + tax)
    if tax is None and net is not None and total is not None:
        tax = r2(total - net)
    if net is None and total is not None and tax is not None:
        net = r2(total - tax)
    if net is None and total is not None and rate is not None and rate > 0:
        net = r2(total / (1 + rate))
        tax = r2(total - net)
    if total is None and net is not None and rate is not None and rate > 0:
        total = r2(net * (1 + rate))
        tax = r2(total - net)
    if total is None and net is not None:
        total, tax = net, tax or 0.0
    if total is None or total <= 0:
        raise ToolError("发票金额缺失：total / amount / tax 至少提供其一且大于 0")
    net = r2(net if net is not None else (r2(total / (1 + rate)) if rate and rate > 0 else total))
    tax = r2(tax if tax is not None else max(total - net, 0.0))

    invoice_no = str(pick("invoice_no", "number") or "").strip()
    inv_date = pick("date", "invoice_date")
    seller = str(pick("seller_name", "seller") or "").strip()
    buyer = str(pick("buyer_name", "buyer") or "").strip()
    seller_tax = str(pick("seller_tax_id", "seller_tax_no") or "").strip()
    buyer_tax = str(pick("buyer_tax_id", "buyer_tax_no") or "").strip()
    item = str(pick("item", "project", "items") or "").strip()
    remark = str(pick("remark", "note") or "").strip()
    warnings = [str(x) for x in (inv.get("warnings") or []) if str(x).strip()]
    blob = " ".join([item, remark, seller, buyer, *warnings])

    if re.search(r"测试|样票|非真实|样例|TEST", blob, re.I):
        flags.append(flag("TEST_MARKER", "red", "票面含「测试/样票/非真实」字样，不得报销入账"))
    if not buyer:
        flags.append(flag("BUYER_NAME_MISSING", "amber", "购买方（付款方）名称缺失，请人工补录核对"))
    if not buyer_tax:
        flags.append(flag("BUYER_TAX_ID_MISSING", "red", "购买方税号空白，不得作为进项抵扣凭证"))
    if not seller:
        flags.append(flag("SELLER_NAME_MISSING", "amber", "销售方（收款方）名称缺失，请人工核对"))
    if not seller_tax:
        flags.append(flag("SELLER_TAX_ID_MISSING", "amber", "销售方税号缺失，建议补录以便查验"))
    if not invoice_no:
        flags.append(flag("INVOICE_NO_MISSING", "amber", "发票号码缺失，无法做重复报销检查"))
    if invoice_no and invoice_no in existing:
        flags.append(flag("DUPLICATE_INVOICE", "red", f"发票号码 {invoice_no} 已入账，请核对是否重复报销"))
    if not inv_date:
        flags.append(flag("DATE_MISSING", "amber", "开票日期缺失"))
    if invoice_type != "专用发票":
        flags.append(flag("VAT_NON_DEDUCTIBLE", "amber", "普通发票进项税额不得抵扣，价税合计全额费用化"))
    if rate is not None and net > 0 and tax > 0 and abs(tax - net * rate) > max(0.05, net * 0.002):
        flags.append(flag("TAX_RATE_MISMATCH", "amber", f"税额 {money(tax)} 与 不含税金额×税率（{money(net)} × {pct(rate)}）不一致，请复核票面"))

    blocked = any(f["severity"] == "red" for f in flags)
    deductible = invoice_type == "专用发票" and tax > 0.004

    exp_amount = net if deductible else total
    summary_exp = f"{category['label']}（{seller or '销方未知'}）"
    summary_pay = f"{pay['verb']}{seller or '供应商'} {money(total)}"
    lines = [
        {"account": category["account"], "account_name": category["label"], "debit": exp_amount, "credit": 0,
         "summary": summary_exp, "budgetKey": category_key},
    ]
    if deductible:
        lines.append({"account": "2221", "account_name": "应交税费-进项税额", "debit": tax, "credit": 0,
                      "summary": f"进项税额（专票抵扣 {pct(rate)}）"})
    lines.append({"account": pay["account"], "account_name": pay["name"], "debit": 0, "credit": total,
                  "summary": summary_pay})

    journal = check_journal(lines, prepared_by=args.get("prepared_by"), approved_by=args.get("approved_by"))
    ready = journal["readyForReview"] and not blocked

    result = {
        "invoice": {
            "invoice_type": invoice_type,
            "invoice_type_raw": invoice_type_raw or None,
            "invoice_no": invoice_no or None,
            "date": str(inv_date) if inv_date else None,
            "seller_name": seller or None,
            "seller_tax_id": seller_tax or None,
            "buyer_name": buyer or None,
            "buyer_tax_id": buyer_tax or None,
            "item": item or None,
            "amount_excl_tax": net,
            "tax_rate": rate,
            "tax": tax,
            "total": total,
            "remark": remark or None,
            "warnings": warnings,
        },
        "voucher": {
            "voucherNo": str(args.get("voucher_no") or f"JE-{inv_date or date.today().isoformat()}-AUTO"),
            "date": str(inv_date) if inv_date else date.today().isoformat(),
            "title": f"{category['label']}（发票入账）",
            "lines": journal["lines"],
            "debitTotal": journal["debitTotal"],
            "creditTotal": journal["creditTotal"],
            "balanced": journal["balanced"],
        },
        "vatTreatment": {
            "deductible": deductible,
            "rule": RULES["invoiceRules"][invoice_type],
            "expenseAmount": r2(exp_amount),
            "inputVat": tax if deductible else 0.0,
        },
        "compliance": {
            "passed": not any(f["severity"] == "red" for f in flags),
            "flags": flags,
            "blockingCount": sum(1 for f in flags if f["severity"] == "red"),
            "warningCount": sum(1 for f in flags if f["severity"] == "amber"),
        },
        "journalCheck": {
            "balanced": journal["balanced"],
            "blockingFlags": journal["blockingFlags"],
            "reviewFlags": journal["reviewFlags"],
            "readyForReview": ready,
            "postingAuthorized": False,
        },
        "postingAuthorized": False,
        "summary": (
            f"发票 {invoice_no or '（无号码）'} 已生成凭证底稿：借 {category['label']} {money(r2(exp_amount))}"
            + (f" + 进项税 {money(tax)}" if deductible else "（普票全额费用化）")
            + f"，贷 {pay['name']} {money(total)}；借贷{'平衡' if journal['balanced'] else '不平衡'}，"
            + (f"存在 {sum(1 for f in flags if f['severity'] == 'red')} 项阻断性合规问题，暂不可入账。" if any(f["severity"] == "red" for f in flags) else "合规校验通过，可提交人工复核。")
        ),
    }

    budget = args.get("budget")
    if isinstance(budget, dict):
        result["budgetImpact"] = budget_check({
            "name": budget.get("name") or category["label"],
            "budget": budget.get("budget"),
            "used": budget.get("used", 0),
            "this_amount": total,
        })
    return result


def journal_entry_check(args: dict) -> dict:
    lines = args.get("lines")
    return check_journal(lines, args.get("prepared_by"), args.get("approved_by"))


def reconciliation_snapshot(args: dict) -> dict:
    book = num(args.get("book_balance"), "book_balance")
    counter = num(args.get("counter_balance"), "counter_balance")
    counter_label = str(args.get("counter_label") or "对方账")
    as_of = parse_date(args.get("as_of") or date.today().isoformat(), "as_of")
    items = args.get("items") or []
    if not isinstance(items, list):
        raise ToolError("items 必须是数组")

    open_items, adjusted_book, adjusted_counter = [], book, counter
    stale_count, missing_owner = 0, 0
    categories: dict[str, dict] = {}

    for raw in items:
        if not isinstance(raw, dict):
            raise ToolError("items 的每一项必须是对象")
        amount = num(raw.get("amount"), "items[].amount")
        side = str(raw.get("side") or "book").strip().lower()
        if side not in ("book", "counter"):
            raise ToolError("items[].side 只能是 book 或 counter")
        if side == "book":
            adjusted_book += amount
        else:
            adjusted_counter += amount
        status = str(raw.get("status") or "open").strip().lower()
        if status != "open":
            continue
        item_date = parse_date(raw.get("date")) if raw.get("date") else None
        days_open = (as_of - item_date).days if item_date else None
        if days_open is not None and days_open > 30:
            stale_count += 1
        if not str(raw.get("owner") or "").strip():
            missing_owner += 1
        category = str(raw.get("category") or "未分类")
        bucket = categories.setdefault(category, {"category": category, "count": 0, "amount": 0.0})
        bucket["count"] += 1
        bucket["amount"] = r2(bucket["amount"] + amount)
        open_items.append({
            "ref": raw.get("ref") or raw.get("id"),
            "description": raw.get("description"),
            "amount": r2(amount),
            "side": side,
            "date": str(item_date) if item_date else None,
            "daysOpen": days_open,
            "stale": bool(days_open is not None and days_open > 30),
            "owner": raw.get("owner"),
            "category": category,
        })

    adjusted_book, adjusted_counter = r2(adjusted_book), r2(adjusted_counter)
    difference = r2(adjusted_book - adjusted_counter)
    reconciled = abs(difference) < 0.005
    signoff_ready = reconciled and stale_count == 0 and missing_owner == 0

    flags = []
    if not reconciled:
        flags.append(flag("UNRECONCILED", "red", f"调节后余额仍相差 {money(difference)}"))
    if stale_count:
        flags.append(flag("STALE_ITEMS", "amber", f"{stale_count} 项未清项超过 30 天，需升级处理"))
    if missing_owner:
        flags.append(flag("OWNER_MISSING", "amber", f"{missing_owner} 项未清项未指派负责人"))

    return {
        "asOf": as_of.isoformat(),
        "counterLabel": counter_label,
        "bookBalance": r2(book),
        "counterBalance": r2(counter),
        "adjustedBook": adjusted_book,
        "adjustedCounter": adjusted_counter,
        "difference": difference,
        "reconciled": reconciled,
        "openItemCount": len(open_items),
        "openItems": open_items,
        "categories": sorted(categories.values(), key=lambda c: -c["amount"]),
        "staleCount": stale_count,
        "signoffReady": signoff_ready,
        "signoffAuthorized": False,
        "flags": flags,
        "note": "signoffReady 仅表示底稿齐备，对账签字仍由授权人员执行。",
    }


def variance_bridge(args: dict) -> dict:
    baseline = num(args.get("baseline"), "baseline")
    actual = num(args.get("actual"), "actual")
    threshold_abs = num(args.get("threshold_abs", 500), "threshold_abs")
    threshold_pct = num(args.get("threshold_pct", 0.05), "threshold_pct")
    if threshold_pct > 1:
        threshold_pct /= 100.0
    drivers = args.get("drivers") or []
    if not isinstance(drivers, list):
        raise ToolError("drivers 必须是数组")

    rows, driver_total = [], 0.0
    for raw in drivers:
        if isinstance(raw, dict):
            label = str(raw.get("label") or raw.get("name") or "驱动因素")
            amount = num(raw.get("amount", raw.get("value")), "drivers[].amount")
        else:
            label, amount = "驱动因素", num(raw, "drivers[]")
        driver_total += amount
        rows.append({"label": label, "amount": r2(amount)})
    driver_total = r2(driver_total)

    explained = r2(baseline + driver_total)
    residual = r2(actual - explained)
    reconciled = abs(residual) < 0.01
    variance = r2(actual - baseline)
    variance_pct = (variance / baseline) if baseline else None
    material = abs(variance) > threshold_abs or (variance_pct is not None and abs(variance_pct) > threshold_pct)
    coverage = (driver_total / variance) if abs(variance) > 0.005 else None

    formula = f"{money(baseline)} + {money(driver_total)} = {money(explained)}；实际 {money(actual)}，残差 {money(residual)}"
    flags = []
    if not reconciled:
        flags.append(flag("RESIDUAL_UNEXPLAINED", "red", f"驱动因素未完整解释差异，残差 {money(residual)}"))
    if material and reconciled:
        flags.append(flag("MATERIAL_VARIANCE", "amber", "差异达到重要性标准，需在说明中展开"))
    if not material:
        flags.append(flag("BELOW_MATERIALITY", "info", "差异低于 500 元且 5% 重要性阈值"))

    return {
        "baseline": r2(baseline),
        "actual": r2(actual),
        "explained": explained,
        "residual": residual,
        "reconciled": reconciled,
        "variance": variance,
        "variancePct": variance_pct,
        "drivers": rows,
        "driverCoverage": coverage,
        "materiality": {"absolute": threshold_abs, "ratio": threshold_pct, "material": material},
        "flags": flags,
        "summary": formula + f"；差异 {money(variance)}（{pct(variance_pct)}），"
        + ("达到重要性标准" if material else "未触发重要性阈值")
        + ("。" if reconciled else "，且存在未解释残差。"),
    }


def ar_aging(args: dict) -> dict:
    customers = args.get("customers")
    if not isinstance(customers, list) or not customers:
        raise ToolError("customers 至少需要一项应收余额")
    as_of = parse_date(args.get("as_of") or date.today().isoformat(), "as_of")
    policy = args.get("policy") or AGING_POLICY
    policy = sorted(policy, key=lambda p: p.get("maxDays") or 10**9)

    rows, total, provision_total, overdue_total = [], 0.0, 0.0, 0.0
    for raw in customers:
        if not isinstance(raw, dict):
            raise ToolError("customers 的每一项必须是对象")
        name = str(raw.get("name") or "未命名客户").strip()
        amount = num(raw.get("amount"), "customers[].amount")
        if amount <= 0:
            raise ToolError("customers[].amount 必须大于 0")

        if raw.get("days_overdue") is not None:
            days = int(num(raw.get("days_overdue"), "days_overdue"))
            due = None
        else:
            due_date = parse_date(raw.get("due_date"), "due_date")
            if not due_date:
                raise ToolError(f"客户 {name} 需要 due_date 或 days_overdue")
            days = (as_of - due_date).days
            due = due_date.isoformat()

        rate, bucket_label = 0.0, ""
        for entry in policy:
            limit = entry.get("maxDays")
            if limit is None or days <= int(limit):
                rate = float(entry.get("rate") or 0)
                bucket_label = "未到期" if days < 0 else (entry.get("label") or "")
                break

        provision = r2(amount * rate)
        total += amount
        provision_total += provision
        if days > 0:
            overdue_total += amount

        if days <= 0:
            risk, advice = "正常", "到期前 5 个工作日预提醒对账，并把该客户新增赊销纳入信用额度复核"
        elif days <= 30:
            risk, advice = "关注", "电话+邮件跟催，确认付款计划"
        elif days <= 90:
            risk, advice = "中风险", "发送正式催收函，暂停新增赊销"
        elif days <= 180:
            risk, advice = "高风险", "催收函+暂停赊销，约谈客户财务负责人"
        else:
            risk, advice = "严重", "移交法务评估，逾期 360 天以上启动核销评估"

        rows.append({
            "customer": name,
            "amount": r2(amount),
            "dueDate": due,
            "daysOverdue": days,
            "bucket": bucket_label,
            "provisionRate": rate,
            "provision": provision,
            "risk": risk,
            "advice": advice,
        })

    total, provision_total, overdue_total = r2(total), r2(provision_total), r2(overdue_total)
    rows.sort(key=lambda r: (-r["daysOverdue"], -r["amount"]))
    top = max(rows, key=lambda r: r["amount"])
    concentration = top["amount"] / total if total else 0
    weighted_rate = provision_total / total if total else 0

    flags = []
    if concentration >= 0.6:
        flags.append(flag("CONCENTRATION_HIGH", "red", f"{top['customer']} 占总应收 {pct(concentration)}，集中度偏高"))
    elif concentration >= 0.4:
        flags.append(flag("CONCENTRATION_WATCH", "amber", f"第一大客户占总应收 {pct(concentration)}"))
    if any(r["daysOverdue"] > 90 for r in rows):
        flags.append(flag("OVERDUE_90_PLUS", "red", "存在逾期 90 天以上应收，需重点催收"))

    return {
        "asOf": as_of.isoformat(),
        "customers": rows,
        "totals": {
            "receivable": total,
            "overdue": r2(overdue_total),
            "provision": provision_total,
            "weightedRate": weighted_rate,
        },
        "concentration": {"topCustomer": top["customer"], "share": concentration, "level": "高" if concentration >= 0.6 else "中" if concentration >= 0.4 else "低"},
        "journalSuggestion": {
            "lines": [
                {"account": "6702", "accountName": "信用减值损失", "debit": provision_total, "credit": 0},
                {"account": "1231", "accountName": "坏账准备", "debit": 0, "credit": provision_total},
            ],
            "note": "按账龄法自动补提，过账前需人工复核账龄与计提比例。",
        },
        "policy": policy,
        "flags": flags,
        "note": "计提比例按假设政策（未到期/0–30 天 1%、31–90 天 5%、91–180 天 30%、181–360 天 50%、360 天以上 100%），可按企业实际政策覆盖。",
    }


def budget_check(args: dict) -> dict:
    name = str(args.get("name") or "费用")
    budget = num(args.get("budget"), "budget")
    used = num(args.get("used", 0), "used")
    this_amount = num(args.get("this_amount", 0), "this_amount")
    if budget < 0:
        raise ToolError("budget 不能为负数")

    cumulative = r2(used + this_amount)
    rate = (cumulative / budget) if budget > 0 else None
    over = r2(cumulative - budget) if budget > 0 else cumulative
    remaining = r2(budget - cumulative) if budget > 0 else 0.0

    if budget == 0:
        status, level = "NO_BUDGET", "red"
        advice = "未设预算但已发生支出，请立即补设额度并按超支处理"
    elif rate is not None and rate >= 1:
        status, level = "OVER", "red"
        advice = "已超支：暂停该类支出，要求责任部门出具超支说明；下月起改为事前申请、80% 预警、100% 拦截"
    elif rate is not None and rate >= 0.9:
        status, level = "NEAR_LIMIT", "amber"
        advice = "逼近上限：后续报销逐笔审批，提前确认下月额度"
    elif rate is not None and rate >= 0.8:
        status, level = "WATCH", "amber"
        advice = "已过 80% 预警线：关注剩余额度，非必要支出延后"
    else:
        status, level = "OK", "green"
        advice = "执行率处于控制线内"

    absolute = abs(this_amount) > 500
    ratio = budget > 0 and this_amount / budget > 0.05
    material = absolute or ratio
    bridge = f"{money(used)} + {money(this_amount)} = {money(cumulative)}，残差 0.00，reconciled=true"

    return {
        "name": name,
        "budget": r2(budget),
        "used": r2(used),
        "thisAmount": r2(this_amount),
        "cumulative": cumulative,
        "executionRate": rate,
        "executionPercentText": pct(rate),
        "status": status,
        "level": level,
        "overBy": over if over > 0 else 0.0,
        "remaining": remaining if remaining > 0 else 0.0,
        "marks": [0.8, 1.0],
        "bridge": bridge,
        "materiality": {"absolute": absolute, "ratio": ratio, "material": material, "thresholds": {"abs": 500, "pct": 0.05}},
        "advice": advice,
    }


def finance_rules(_args: dict) -> dict:
    return {
        "rules": RULES,
        "usage": [
            "finance_invoice_to_voucher：先由模型识别发票字段，再交给本工具生成凭证底稿",
            "finance_journal_entry_check：任何凭证入账前做借贷平衡与职责分离校验",
            "finance_ar_aging：季度末按账龄法补提坏账准备",
            "finance_budget_check：报销或采购前检查预算执行率",
        ],
    }


# ---------- research workflow / portfolio risk / kingdee mock ----------
RESEARCH_WORKFLOWS = [
    "company_brief", "investment_memo", "valuation_snapshot", "risk_assessment",
    "earnings_quality", "catalyst_monitor", "sector_map", "macro_country",
]
DEFAULT_DATA_SOURCES = [
    "latest company filings or exchange disclosures",
    "earnings transcripts and investor presentations",
    "price, estimates, and peer data with explicit timestamps",
    "reputable news and primary regulator releases",
]
COMMON_SOURCE_POLICY = [
    "Do not state current prices, market caps, estimates, ratings, or ownership data unless a dated source is available in the current session.",
    "Separate source-backed facts from analysis, inference, and recommendation language.",
    "Carry stale, missing, or unavailable data forward as an explicit limitation instead of filling gaps from memory.",
    "Cite every material claim with a link or a local source path when the final answer is user-facing.",
]
QUALITY_GATES = [
    "Entity is resolved unambiguously before analysis starts.",
    "The data timestamp is visible for every market-sensitive input.",
    "The conclusion names the two or three drivers that matter most.",
    "Risks include a falsifiable condition that would change the view.",
    "The output includes the informational-use disclaimer.",
]
RESEARCH_DISCLAIMER = (
    "For research assistance only. This is not investment, legal, tax, or accounting advice "
    "and is not a recommendation to buy, sell, or hold any security."
)


def _normalize_workflow(value) -> str:
    if value is None or not str(value).strip():
        return "company_brief"
    normalized = str(value).strip().lower().replace("-", "_")
    if normalized not in RESEARCH_WORKFLOWS:
        raise ToolError(f"Unsupported research workflow: {value}")
    return normalized


def _workflow_steps(workflow: str) -> list[str]:
    steps = {
        "investment_memo": [
            "Resolve the company or security and record the exact identifier used.",
            "Build the factual base from filings, transcripts, financial statements, price context, and relevant news.",
            "Identify the variant perception: where the view differs from consensus and why it matters.",
            "Assess earnings quality, balance sheet risk, moat durability, governance, and capital allocation before valuation.",
            "Select valuation methods that fit the business model, then cross-check with peers, history, and implied expectations.",
            "Build bull, base, and bear scenarios with probabilities, value ranges, catalysts, and risks.",
        ],
        "valuation_snapshot": [
            "Resolve the security and confirm the share class, exchange, and currency.",
            "Collect current multiples, historical range, peer group, estimates, margins, and free cash flow context.",
            "Choose business-appropriate multiples and avoid generic P/E when a sector-specific metric is needed.",
            "State what the current price appears to embed, then compare that expectation with evidence.",
            "Return a cheap, fair, or rich verdict with the conditions that would change it.",
        ],
        "risk_assessment": [
            "Resolve the entity and gather recent filings, risk factors, material events, and balance sheet data.",
            "Rate financial, competitive, operational, regulatory, macro, and governance risks by likelihood and impact.",
            "Run a distress screen when leverage, liquidity, coverage, or cash flow is stretched.",
            "Rank the two or three risks most likely to move intrinsic value or portfolio exposure.",
            "Name mitigants, warning indicators, and the next evidence to monitor.",
        ],
        "earnings_quality": [
            "Collect income statement, cash flow, balance sheet, and segment data for comparable periods.",
            "Compare reported earnings with operating cash flow, accruals, receivables, inventory, margins, and one-time items.",
            "Identify accounting policy changes, unusual adjustments, and management language that needs verification.",
            "Classify the print as clean, mixed, or aggressive and explain the drivers.",
        ],
        "catalyst_monitor": [
            "Resolve the target and build a forward calendar of earnings, product, regulatory, macro, and capital market events.",
            "Rank catalysts by likely impact, confidence, and date certainty.",
            "Explain what each event could confirm or invalidate about the current thesis.",
            "Define the watch list: numbers, dates, filings, transcripts, and market reactions to revisit.",
        ],
        "sector_map": [
            "Define the sector boundary, geography, value chain, and investable universe.",
            "Map demand drivers, supply constraints, pricing power, regulation, substitution risk, and capital cycle position.",
            "Separate structural themes from cyclical noise and identify the companies most exposed to each driver.",
            "Return a ranked set of research questions and data sources for deeper work.",
        ],
        "macro_country": [
            "Define the country, horizon, currency context, and market instruments affected.",
            "Collect growth, inflation, fiscal, monetary, external balance, credit, and political risk data.",
            "Connect macro conditions to sector or asset implications with explicit transmission channels.",
            "Name the data releases and policy events that would update the view.",
        ],
        "company_brief": [
            "Resolve the company or security and record the exact identifier used.",
            "Collect material developments over the requested horizon across filings, earnings, products, partnerships, legal, regulatory, and management changes.",
            "Classify each development by source type, date, and business materiality.",
            "Explain the so-what for revenue, margins, balance sheet, competitive position, valuation, and risk.",
            "End with unresolved questions and the next source to check.",
        ],
    }
    return steps.get(workflow, steps["company_brief"])


def _output_sections(workflow: str) -> list[str]:
    sections = {
        "investment_memo": ["Executive view", "Variant perception", "Business quality", "Valuation", "Scenarios", "Risks", "Catalysts", "Recommendation boundary", "Sources"],
        "valuation_snapshot": ["Verdict", "Key value drivers", "Peer and history context", "Implied expectations", "What would change the view", "Sources"],
        "risk_assessment": ["Top risks", "Risk matrix", "Financial health", "Governance and controls", "Mitigants", "Monitoring plan", "Sources"],
        "earnings_quality": ["Verdict", "Cash conversion", "Accruals and working capital", "Adjustments", "Red flags", "Sources"],
        "catalyst_monitor": ["Catalyst calendar", "Impact ranking", "Thesis link", "Watch points", "Sources"],
        "sector_map": ["Sector boundary", "Value chain", "Structural drivers", "Cyclical drivers", "Company exposure map", "Research queue", "Sources"],
        "macro_country": ["Macro snapshot", "Policy mix", "External balance", "Market transmission", "Release calendar", "Sources"],
        "company_brief": ["Summary", "Material developments", "So what", "Risks and unknowns", "Next checks", "Sources"],
    }
    return sections.get(workflow, sections["company_brief"])


def research_workflow(args: dict) -> dict:
    target = str(args.get("target") or "").strip()
    if not target:
        raise ToolError("target is required")
    workflow = _normalize_workflow(args.get("workflow"))
    raw_sources = args.get("dataSources")
    data_sources = [str(s) for s in raw_sources if str(s).strip()] if isinstance(raw_sources, list) else []
    if not data_sources:
        data_sources = list(DEFAULT_DATA_SOURCES)
    horizon = str(args.get("horizon") or "").strip() or "user-specified or most recent material period"
    region = str(args.get("region") or "").strip() or "global unless the request narrows it"
    policy = COMMON_SOURCE_POLICY if args.get("requireCurrentSources") is not False else COMMON_SOURCE_POLICY[1:]
    return {
        "target": target,
        "workflow": workflow,
        "horizon": horizon,
        "region": region,
        "dataSources": data_sources,
        "sourcePolicy": policy,
        "steps": _workflow_steps(workflow),
        "outputSections": _output_sections(workflow),
        "qualityGates": QUALITY_GATES,
        "disclaimer": RESEARCH_DISCLAIMER,
    }


PORTFOLIO_POLICY = {
    "maxPositionPct": 20, "maxSectorPct": 35, "maxGrossExposurePct": 125, "minCashPct": 5,
}


def _exceeds(value: float, threshold: float) -> bool:
    noise = 4 * sys.float_info.epsilon * max(abs(value), abs(threshold))
    return value - threshold > noise


def _display_pct(value: float) -> float:
    return float(f"{value:.12g}")


def portfolio_risk_snapshot(args: dict) -> dict:
    raw_positions = args.get("positions")
    if not isinstance(raw_positions, list) or not raw_positions:
        raise ToolError("positions must contain at least one position")
    positions = []
    for index, raw in enumerate(raw_positions):
        if not isinstance(raw, dict):
            raise ToolError(f"positions[{index}] must be an object")
        symbol = str(raw.get("symbol") or "").strip()
        if not symbol:
            raise ToolError(f"positions[{index}].symbol is required")
        market_value = num(raw.get("marketValue"), f"positions[{index}].marketValue")
        positions.append({
            "symbol": symbol,
            "marketValue": market_value,
            "sector": str(raw.get("sector") or "").strip() or "Unclassified",
            "assetClass": str(raw.get("assetClass") or "").strip() or "Equity",
        })
    cash = 0.0 if args.get("cash") is None else num(args.get("cash"), "cash")
    net_position_value = sum(p["marketValue"] for p in positions)
    gross_exposure = sum(abs(p["marketValue"]) for p in positions)
    net_liquidation = (net_position_value + cash) if args.get("netLiquidation") is None else num(args.get("netLiquidation"), "netLiquidation")
    if net_liquidation <= 0:
        raise ToolError("netLiquidation must be positive")
    policy = {
        key: (default if args.get(key) is None else num(args.get(key), key))
        for key, default in PORTFOLIO_POLICY.items()
    }
    for key, value in policy.items():
        if value < 0:
            raise ToolError(f"{key} must be non-negative")

    position_map: dict[str, dict] = {}
    sector_map: dict[str, float] = {}
    for position in positions:
        entry = position_map.setdefault(position["symbol"], {"marketValue": 0.0, "grossValue": 0.0})
        entry["marketValue"] += position["marketValue"]
        entry["grossValue"] += abs(position["marketValue"])
        sector_map[position["sector"]] = sector_map.get(position["sector"], 0.0) + abs(position["marketValue"])

    def pct(value: float) -> float:
        return value / net_liquidation * 100.0

    position_exposures = sorted(
        ({"name": name, "marketValue": e["marketValue"], "pct": pct(e["grossValue"])} for name, e in position_map.items()),
        key=lambda x: -x["pct"],
    )
    sector_exposures = sorted(
        ({"name": name, "marketValue": mv, "pct": pct(mv)} for name, mv in sector_map.items()),
        key=lambda x: -x["pct"],
    )
    cash_pct = pct(cash)
    gross_pct = pct(gross_exposure)
    net_pct = pct(net_position_value)
    largest_position = position_exposures[0] if position_exposures else None

    flags = []
    if _exceeds(policy["minCashPct"], cash_pct):
        flags.append(f"Cash {_display_pct(cash_pct)}% is below minimum {policy['minCashPct']}%.")
    if _exceeds(gross_pct, policy["maxGrossExposurePct"]):
        flags.append(f"Gross exposure {_display_pct(gross_pct)}% is above maximum {policy['maxGrossExposurePct']}%.")
    for position in position_exposures:
        if _exceeds(position["pct"], policy["maxPositionPct"]):
            flags.append(f"{position['name']} is {_display_pct(position['pct'])}% of NAV, above maximum {policy['maxPositionPct']}%.")
    for sector in sector_exposures:
        if _exceeds(sector["pct"], policy["maxSectorPct"]):
            flags.append(f"{sector['name']} sector exposure is {_display_pct(sector['pct'])}% of NAV, above maximum {policy['maxSectorPct']}%.")

    return {
        "netLiquidation": r2(net_liquidation),
        "cash": r2(cash),
        "cashPct": r2(cash_pct),
        "grossExposure": r2(gross_exposure),
        "grossExposurePct": r2(gross_pct),
        "netExposure": r2(net_position_value),
        "netExposurePct": r2(net_pct),
        "largestPosition": ({"name": largest_position["name"], "marketValue": r2(largest_position["marketValue"]), "pct": r2(largest_position["pct"])} if largest_position else None),
        "sectorExposures": [{"name": s["name"], "marketValue": r2(s["marketValue"]), "pct": r2(s["pct"])} for s in sector_exposures],
        "flags": flags,
        "notes": [
            "Market values must come from user-provided or explicitly sourced portfolio data.",
            "Gross exposure uses absolute market value. Short positions should be entered as negative marketValue.",
            "Repeated symbols are aggregated. Position marketValue is net; concentration percentages use gross absolute value without netting long and short lots.",
            "Limits are checked before percentages are rounded for display.",
            "This snapshot is a control check, not investment advice.",
        ],
    }


KINGDEE_MOCK_CUSTOMERS = [
    {"name": "客户A", "amount": 50000, "days_overdue": 120},
    {"name": "客户B", "amount": 10000, "days_overdue": 45},
]


def kingdee_mock_ar_query(args: dict) -> dict:
    return {
        "source": "mock",
        "provider": "dsh-kingdee",
        "as_of": str(args.get("as_of") or date.today().isoformat()),
        "customers": [dict(c) for c in KINGDEE_MOCK_CUSTOMERS],
        "note": "金蝶云星空 mock 模式的固定演示数据（非真实账套）；用于演示从金蝶取数到账龄计提链路，请勿作为审计证据。",
    }


TOOLS = [
    {
        "name": "finance_invoice_to_voucher",
        "description": "把发票字段转换为记账凭证底稿：按专票/普票抵扣规则生成借贷分录，输出合规校验、借贷平衡检查与可选预算影响。只准备底稿，不授权过账。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "invoice": {
                    "type": "object",
                    "description": "发票字段，可由视觉模型从图片中提取；至少提供 total 或 amount",
                    "properties": {
                        "invoice_type": {"type": "string", "description": "普通发票 / 专用发票 / 其他"},
                        "invoice_no": {"type": "string"},
                        "date": {"type": "string", "description": "YYYY-MM-DD"},
                        "seller_name": {"type": "string"},
                        "seller_tax_id": {"type": "string"},
                        "buyer_name": {"type": "string"},
                        "buyer_tax_id": {"type": "string"},
                        "item": {"type": "string"},
                        "amount": {"type": ["number", "string"], "description": "不含税金额"},
                        "tax_rate": {"type": ["number", "string"], "description": "如 0.13 或 \"13%\""},
                        "tax": {"type": ["number", "string"]},
                        "total": {"type": ["number", "string"], "description": "价税合计"},
                        "remark": {"type": "string"},
                        "warnings": {"type": "array", "items": {"type": "string"}},
                    },
                },
                "category": {"type": "string", "enum": list(CATEGORIES.keys()), "description": "费用类别，默认 office"},
                "pay_method": {"type": "string", "enum": ["bank", "credit"], "description": "bank=银行存款，credit=应付账款；默认 bank"},
                "voucher_no": {"type": "string"},
                "existing_invoice_nos": {"type": "array", "items": {"type": "string"}, "description": "已入账发票号，用于重复报销检查"},
                "prepared_by": {"type": "string"},
                "approved_by": {"type": "string"},
                "budget": {
                    "type": "object",
                    "description": "可选：提供后附带预算执行预警",
                    "properties": {"name": {"type": "string"}, "budget": {"type": "number"}, "used": {"type": "number"}},
                    "required": ["budget"],
                },
            },
            "required": ["invoice"],
        },
    },
    {
        "name": "finance_journal_entry_check",
        "description": "校验记账凭证：借贷平衡、分录行结构、制单/审批职责分离与重要性复核，返回 blockingFlags / reviewFlags / readyForReview，不授权过账。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "lines": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "account": {"type": "string"},
                            "account_name": {"type": "string"},
                            "debit": {"type": ["number", "string"]},
                            "credit": {"type": ["number", "string"]},
                            "summary": {"type": "string"},
                        },
                        "required": ["account"],
                    },
                },
                "prepared_by": {"type": "string"},
                "approved_by": {"type": "string"},
            },
            "required": ["lines"],
        },
    },
    {
        "name": "finance_reconciliation_snapshot",
        "description": "总账与银行对账单/子分类账调节：计算调整后余额、未清项账龄与分类汇总，判断签字准备状态；不授权签字。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "book_balance": {"type": ["number", "string"]},
                "counter_balance": {"type": ["number", "string"]},
                "counter_label": {"type": "string", "description": "如 银行对账单 / 子分类账"},
                "as_of": {"type": "string"},
                "items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "ref": {"type": "string"},
                            "description": {"type": "string"},
                            "amount": {"type": ["number", "string"], "description": "有符号金额，side 决定加到哪一侧"},
                            "side": {"type": "string", "enum": ["book", "counter"]},
                            "status": {"type": "string", "enum": ["open", "cleared"]},
                            "date": {"type": "string"},
                            "owner": {"type": "string"},
                            "category": {"type": "string"},
                        },
                        "required": ["amount"],
                    },
                },
            },
            "required": ["book_balance", "counter_balance"],
        },
    },
    {
        "name": "finance_variance_bridge",
        "description": "验证驱动因素是否从基准值完整桥接到实际值，显式暴露残差，并按 500 元/5% 判断重要性。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "baseline": {"type": ["number", "string"]},
                "actual": {"type": ["number", "string"]},
                "drivers": {
                    "type": "array",
                    "items": {
                        "anyOf": [
                            {"type": "number"},
                            {"type": "object", "properties": {"label": {"type": "string"}, "amount": {"type": "number"}}},
                        ],
                    },
                },
                "threshold_abs": {"type": "number", "description": "默认 500"},
                "threshold_pct": {"type": "number", "description": "默认 0.05"},
            },
            "required": ["baseline", "actual"],
        },
    },
    {
        "name": "finance_ar_aging",
        "description": "按账龄政策计算应收账龄、坏账准备、风险等级、集中度与处置建议，并给出计提分录建议。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "as_of": {"type": "string"},
                "customers": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {"type": "string"},
                            "amount": {"type": ["number", "string"]},
                            "due_date": {"type": "string"},
                            "days_overdue": {"type": "number"},
                        },
                        "required": ["name", "amount"],
                    },
                },
                "policy": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "maxDays": {"type": ["number", "null"]},
                            "rate": {"type": "number"},
                            "label": {"type": "string"},
                        },
                    },
                },
            },
            "required": ["customers"],
        },
    },
    {
        "name": "finance_budget_check",
        "description": "预算执行预警：计算执行率、80%/100% 阈值状态、剩余额度、超支金额与管理建议。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {"type": "string", "description": "预算科目，如 差旅费"},
                "budget": {"type": ["number", "string"]},
                "used": {"type": ["number", "string"], "description": "本期已发生"},
                "this_amount": {"type": ["number", "string"], "description": "本笔待入账金额"},
            },
            "required": ["budget"],
        },
    },
    {
        "name": "finance_rules",
        "description": "返回本工具的会计科目表、发票抵扣规则、账龄计提政策与重要性标准，便于其他步骤引用同一口径。",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "finance_research_workflow",
        "description": "为上市公司、证券、行业或宏观主题生成有来源约束的研究工作流（步骤、输出章节、质量门与免责声明），不捏造行情数据。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "target": {"type": "string", "description": "公司、代码、证券、行业、主题或国家"},
                "workflow": {"type": "string", "description": "工作流名称，可选：company_brief、investment_memo、valuation_snapshot、risk_assessment、earnings_quality、catalyst_monitor、sector_map、macro_country；默认 company_brief"},
                "horizon": {"type": "string"},
                "region": {"type": "string"},
                "dataSources": {"type": "array", "items": {"type": "string"}},
                "requireCurrentSources": {"type": "boolean"},
            },
            "required": ["target"],
        },
    },
    {
        "name": "portfolio_risk_snapshot",
        "description": "根据用户提供的持仓市值计算组合敞口、集中度、现金比例与风险控制阈值提示；仅做风控检查，不构成投资建议。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "positions": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "symbol": {"type": "string"},
                            "marketValue": {"type": "number"},
                            "sector": {"type": "string"},
                            "assetClass": {"type": "string"},
                        },
                        "required": ["symbol", "marketValue"],
                    },
                },
                "netLiquidation": {"type": "number"},
                "cash": {"type": "number"},
                "maxPositionPct": {"type": "number"},
                "maxSectorPct": {"type": "number"},
                "maxGrossExposurePct": {"type": "number"},
                "minCashPct": {"type": "number"},
            },
            "required": ["positions"],
        },
    },
    {
        "name": "kingdee_mock_ar_query",
        "description": "用 dsh-kingdee 的 mock 模式查询应收账款演示数据（固定样例：客户A 50,000 元/逾期 120 天，客户B 10,000 元/逾期 45 天），结果可交给 finance_ar_aging；非真实账套数据。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "as_of": {"type": "string", "description": "YYYY-MM-DD，默认当天"},
            },
        },
    },
]

DISPATCH = {
    "finance_invoice_to_voucher": invoice_to_voucher,
    "finance_journal_entry_check": journal_entry_check,
    "finance_reconciliation_snapshot": reconciliation_snapshot,
    "finance_variance_bridge": variance_bridge,
    "finance_ar_aging": ar_aging,
    "finance_budget_check": budget_check,
    "finance_rules": finance_rules,
    "finance_research_workflow": research_workflow,
    "portfolio_risk_snapshot": portfolio_risk_snapshot,
    "kingdee_mock_ar_query": kingdee_mock_ar_query,
}


# ---------- JSON-RPC / MCP stdio loop ----------
def send(message: dict) -> None:
    data = json.dumps(message, ensure_ascii=False).encode("utf-8")
    sys.stdout.buffer.write(data + b"\n")
    sys.stdout.buffer.flush()


def result(msg_id, payload: dict) -> None:
    send({"jsonrpc": "2.0", "id": msg_id, "result": payload})


def error(msg_id, code: int, message: str) -> None:
    send({"jsonrpc": "2.0", "id": msg_id, "error": {"code": code, "message": message}})


def text_content(payload: dict, is_error: bool = False) -> dict:
    return {
        "content": [{"type": "text", "text": json.dumps(payload, ensure_ascii=False, indent=2)}],
        "isError": is_error,
    }


def handle_call(msg_id, params: dict) -> None:
    name = params.get("name")
    arguments = params.get("arguments") or {}
    handler = DISPATCH.get(name)
    if handler is None:
        result(msg_id, text_content({"error": f"未知工具：{name}"}, True))
        return
    try:
        result(msg_id, text_content(handler(arguments)))
    except ToolError as exc:
        result(msg_id, text_content({"error": str(exc)}, True))
    except Exception as exc:  # noqa: BLE001
        result(msg_id, text_content({"error": f"{type(exc).__name__}: {exc}"}, True))


def skill_resources() -> list[dict]:
    items = []
    if SKILLS_DIR.is_dir():
        for directory in sorted(SKILLS_DIR.iterdir()):
            if directory.is_dir() and (directory / "SKILL.md").is_file():
                items.append({
                    "uri": f"finance-skill://{directory.name}",
                    "name": directory.name,
                    "description": f"dsh-finance 技能：{directory.name}",
                    "mimeType": "text/markdown",
                })
    return items


def read_skill(uri: str) -> str:
    name = uri[len("finance-skill://"):]
    if not re.fullmatch(r"[A-Za-z0-9_-]+", name):
        raise ToolError("资源不存在")
    path = SKILLS_DIR / name / "SKILL.md"
    if not path.is_file():
        raise ToolError("资源不存在")
    return path.read_text(encoding="utf-8")


def handle(msg: dict) -> None:
    method = msg.get("method")
    msg_id = msg.get("id")
    params = msg.get("params") or {}
    if method == "initialize":
        requested = params.get("protocolVersion") or PROTOCOL_FALLBACK
        result(msg_id, {
            "protocolVersion": requested,
            "capabilities": {
                "tools": {"listChanged": False},
                "resources": {"listChanged": False, "subscribe": False},
            },
            "serverInfo": SERVER_INFO,
            "instructions": "财务核算与预警工具集。识别发票后调用 finance_invoice_to_voucher 生成凭证底稿；入账前用 finance_journal_entry_check 校验；所有输出只供人工复核，不授权过账、签字或审批。",
        })
    elif method in ("notifications/initialized", "notifications/cancelled"):
        return
    elif method == "ping":
        result(msg_id, {})
    elif method == "tools/list":
        result(msg_id, {"tools": TOOLS})
    elif method == "tools/call":
        handle_call(msg_id, params)
    elif method == "resources/list":
        result(msg_id, {"resources": [{
            "uri": "finance://rules",
            "name": "财务规则口径",
            "description": "科目表、发票抵扣规则、账龄政策与重要性标准",
            "mimeType": "application/json",
        }, *skill_resources()]})
    elif method == "resources/read":
        uri = params.get("uri")
        if uri == "finance://rules":
            result(msg_id, {"contents": [{
                "uri": "finance://rules",
                "mimeType": "application/json",
                "text": json.dumps(RULES, ensure_ascii=False, indent=2),
            }]})
        elif isinstance(uri, str) and uri.startswith("finance-skill://"):
            try:
                content = read_skill(uri)
            except ToolError as exc:
                error(msg_id, -32002, str(exc))
            else:
                result(msg_id, {"contents": [{
                    "uri": uri,
                    "mimeType": "text/markdown",
                    "text": content,
                }]})
        else:
            error(msg_id, -32002, "资源不存在")
    elif method == "prompts/list":
        result(msg_id, {"prompts": []})
    elif method is not None and msg_id is not None:
        error(msg_id, -32601, f"Method not found: {method}")


def main() -> None:
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    while True:
        raw = sys.stdin.buffer.readline()
        if not raw:
            break
        line = raw.strip()
        if not line:
            continue
        try:
            msg = json.loads(line.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            error(None, -32700, f"JSON 解析失败：{exc}")
            continue
        if isinstance(msg, dict):
            handle(msg)


if __name__ == "__main__":
    main()
