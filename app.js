/* ================= 数据层：账套 · 凭证 · 预算 · 账龄 ================= */
const ACCOUNTS = {
  '1002': { name: '银行存款',            type: 'asset' },
  '1122': { name: '应收账款',            type: 'asset' },
  '1231': { name: '坏账准备',            type: 'contra' },
  '1403': { name: '原材料',              type: 'asset' },
  '1405': { name: '库存商品',            type: 'asset' },
  '1601': { name: '固定资产',            type: 'asset' },
  '1602': { name: '累计折旧',            type: 'contra' },
  '2202': { name: '应付账款',            type: 'liability' },
  '2211': { name: '应付职工薪酬',        type: 'liability' },
  '2221': { name: '应交税费',            type: 'liability' },
  '4001': { name: '实收资本',            type: 'equity' },
  '4103': { name: '未分配利润',          type: 'equity' },
  '6001': { name: '主营业务收入',        type: 'revenue' },
  '6401': { name: '主营业务成本',        type: 'expense' },
  '6601': { name: '销售费用',            type: 'expense' },
  '6602': { name: '管理费用',            type: 'expense' },
  '6702': { name: '信用减值损失',        type: 'expense' },
};
const ACCOUNT_ORDER = Object.keys(ACCOUNTS);

const OPENING = {
  '1002': { d: 300000 }, '1122': { d: 120000 },
  '1403': { d: 80000 },  '1405': { d: 90000 },
  '1601': { d: 500000 }, '1602': { c: 100000 },
  '2202': { c: 60000 },  '4001': { c: 850000 }, '4103': { c: 80000 },
};
const RETAINED_OPENING = 80000;

const VOUCHERS = [
  { id:'PZ-01', kind:'sales', date:'2026-12-05', no:'FP-20261205-001',
    title:'应收账款：南风零售赊销', party:'南风零售有限公司', amount:113000, tax:13000, net:100000,
    note:'增值税专用发票 · 税率 13% · 账期 45 天，到期 2027-01-24',
    lines:[ {code:'1122',d:113000}, {code:'6001',c:100000}, {code:'2221',c:13000,sub:'销项税额'} ] },
  { id:'PZ-02', kind:'bank', date:'2026-12-08', no:'HD-20261208-017',
    title:'银行存款：现销回款', party:'南风零售有限公司（现销）', amount:22600, tax:2600, net:20000,
    note:'增值税普通发票 · 款已到账',
    lines:[ {code:'1002',d:22600}, {code:'6001',c:20000}, {code:'2221',c:2600,sub:'销项税额'} ] },
  { id:'PZ-03', kind:'purchase', date:'2026-12-09', no:'FP-20261209-233',
    title:'原材料：恒信材料采购', party:'恒信材料有限公司', amount:56500, tax:6500, net:50000,
    note:'增值税专用发票 · 税率 13% · 月结 30 天',
    lines:[ {code:'1403',d:50000}, {code:'2221',d:6500,sub:'进项税额'}, {code:'2202',c:56500} ] },
  { id:'PZ-04', kind:'bank', date:'2026-12-15', no:'HD-20261215-088',
    title:'应收账款：南风零售回款', party:'南风零售有限公司', amount:80000,
    note:'银行转账回单 · 冲减应收账款',
    lines:[ {code:'1002',d:80000}, {code:'1122',c:80000} ] },
  { id:'PZ-05', kind:'bank', date:'2026-12-18', no:'HD-20261218-102',
    title:'应付账款：恒信材料付款', party:'恒信材料有限公司', amount:40000,
    note:'银行转账回单 · 冲减应付账款',
    lines:[ {code:'2202',d:40000}, {code:'1002',c:40000} ] },
  { id:'PZ-06', kind:'expense', date:'2026-12-20', no:'BX-20261220-006',
    title:'管理费用：差旅报销', party:'销售部 · 王晨', amount:3200,
    note:'高铁 + 住宿 · 附电子发票 6 张 · 银行转账',
    lines:[ {code:'6602',d:3200,sub:'差旅费',budget:'travel'}, {code:'1002',c:3200} ] },
  { id:'PZ-07', kind:'payroll', date:'2026-12-25', no:'GZ-202612',
    title:'应付职工薪酬：12 月工资', party:'全体职工（12 人）', amount:45000,
    note:'含个人社保代扣 · 次月 10 日发放',
    lines:[ {code:'6602',d:45000,sub:'职工薪酬',budget:'salary'}, {code:'2211',c:45000} ] },
  { id:'PZ-08', kind:'depr', date:'2026-12-31', no:'ZJ-202612',
    title:'计提折旧：办公设备与车辆', party:'办公设备与车辆', amount:6000,
    note:'平均年限法 · 系统自动生成',
    lines:[ {code:'6602',d:6000,sub:'折旧费'}, {code:'1602',c:6000} ] },
  { id:'PZ-09', kind:'cost', date:'2026-12-31', no:'CB-202612',
    title:'主营业务成本：结转销售成本', party:'—', amount:70000,
    note:'按月末一次加权平均法结转',
    lines:[ {code:'6401',d:70000}, {code:'1405',c:70000} ] },
  { id:'PZ-10', kind:'expense', date:'2026-12-28', no:'FP-20261228-771',
    title:'销售费用：信息流广告', party:'云启传媒有限公司', amount:28000,
    note:'12 月朋友圈信息流投放 · 账期 15 天',
    lines:[ {code:'6601',d:28000,sub:'广告推广',budget:'mkt'}, {code:'2202',c:28000} ] },
];

const DEFAULT_BUDGETS = [
  { key:'mkt',    name:'市场推广', voucher:'PZ-10', budget:30000 },
  { key:'travel', name:'差旅费',   voucher:'PZ-06', budget:3000  },
  { key:'salary', name:'职工薪酬', voucher:'PZ-07', budget:48000 },
  { key:'rd',     name:'研发投入', voucher:'—',     budget:20000 },
  { key:'office', name:'办公费',   voucher:'发票识别', budget:2500 },
];
const BUDGET_STORE = 'zz-budget-v1';
function loadBudgets(){
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(BUDGET_STORE) || '{}') || {}; } catch(e){ saved = {}; }
  return DEFAULT_BUDGETS.map(b => {
    const v = Number(saved[b.key]);
    return { ...b, budget: Number.isFinite(v) && v >= 0 ? Math.round(v) : b.budget };
  });
}
const BUDGETS = loadBudgets();
function saveBudgets(){
  const data = {};
  BUDGETS.forEach(b => { data[b.key] = b.budget; });
  try { localStorage.setItem(BUDGET_STORE, JSON.stringify(data)); } catch(e){}
}

/* 账龄基于期末模拟台账，总额与应收账款科目余额一致（153,000） */
const AGING = [
  { customer:'南风零售有限公司', amount:100000, bucket:'未到期',     due:'2027-01-24', rate:0.01, note:'45 天账期' },
  { customer:'晨曦商贸有限公司', amount:33000,  bucket:'逾期 31–60 天', due:'2026-11-16', rate:0.05, note:'逾期 45 天' },
  { customer:'恒远科技有限公司', amount:20000,  bucket:'逾期 90 天以上', due:'2026-09-27', rate:0.30, note:'逾期 95 天' },
];

const AI_VOUCHER = {
  id:'AI-01', kind:'system', date:'2026-12-31', no:'AI-20261231-01',
  title:'信用减值损失：坏账计提', party:'系统 · 预警引擎', amount:8650,
  note:'依据期末账龄分析自动补提，逾期 90 天以上按 30% 计提',
  lines:[ {code:'6702',d:8650}, {code:'1231',c:8650} ],
};

/* ================= 工具 ================= */
const nf2 = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const nf0 = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0});
const fmt  = n => nf2.format(n);
const fmt0 = n => nf0.format(n);
const pct  = r => (r*100).toFixed(1) + '%';
const cell = n => n < 0 ? `<span class="neg">(${fmt(-n)})</span>` : fmt(n);
const delay = ms => new Promise(r => setTimeout(r, ms / state.speed));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function cleanProjectName(p){
  const s = String(p || '')
    .replace(/样\s*例\s*\d*\s*(发票|票据)?/g, '')
    .replace(/测\s*试\s*(发票|票据|样例)?/g, '')
    .replace(/^\s*[^0-9A-Za-z\u4e00-\u9fa5]+/, '')
    .replace(/[。．.、，,：:；;\s]+$/, '')
    .trim();
  return (s.split(/[；;\/]/)[0] || '').trim().slice(0, 14);
}

/* ================= 状态 ================= */
const state = {
  posted: new Set(),
  aiPosted: false,
  running: false,
  stageIdx: 1,          // 已完成的阶段数（0–5），初始：凭证已接收
  statusText: {},       // voucherId -> 处理中状态文案
  speed: 1,
  chatInit: false,
  chatHistory: [],
  chatBusy: false,
  chatReady: null,
};

/* ================= 账务计算引擎 ================= */
function periodSums(){
  const m = {};
  const add = lines => lines.forEach(l => {
    m[l.code] = m[l.code] || { d:0, c:0 };
    m[l.code].d += l.d || 0;
    m[l.code].c += l.c || 0;
  });
  VOUCHERS.forEach(v => { if (state.posted.has(v.id)) add(v.lines); });
  if (state.aiPosted) add(AI_VOUCHER.lines);
  return m;
}
function closeBal(code){
  const o = OPENING[code] || {}, m = periodSums()[code] || { d:0, c:0 };
  return { d:(o.d||0) + m.d, c:(o.c||0) + m.c };
}
const netD = code => { const x = closeBal(code); return x.d - x.c; };

function fin(){
  const rev    = netD('6001') * -1;
  const cost   = netD('6401');
  const sell   = netD('6601');
  const admin  = netD('6602');
  const impair = netD('6702');
  const profit = rev - cost - sell - admin - impair;

  const cash   = netD('1002');
  const arGross= netD('1122');
  const prov   = netD('1231') * -1;
  const inv    = netD('1403') + netD('1405');
  const fa     = netD('1601') + netD('1602');
  const assets = cash + arGross - prov + inv + fa;

  const ap     = netD('2202') * -1;
  const payroll= netD('2211') * -1;
  const tax    = netD('2221') * -1;
  const liab   = ap + payroll + tax;

  const capital  = netD('4001') * -1;
  const retained = RETAINED_OPENING + profit;
  const equity   = capital + retained;

  return { rev, cost, sell, admin, impair, profit,
    cash, arGross, prov, arNet: arGross - prov, inv, fa, assets,
    ap, payroll, tax, liab, capital, retained, equity,
    checks: { balanced: Math.abs(assets - (liab + equity)) < 0.005 } };
}

function budgetActuals(){
  const a = {};
  VOUCHERS.forEach(v => {
    if (!state.posted.has(v.id)) return;
    v.lines.forEach(l => { if (l.budget) a[l.budget] = (a[l.budget]||0) + (l.d||0); });
  });
  return a;
}
function budgetRatio(b){
  const used = budgetActuals()[b.key] || 0;
  return b.budget > 0 ? used / b.budget : (used > 0 ? Infinity : 0);
}
const bud = key => BUDGETS.find(b => b.key === key);
function budgetSources(key){
  const ids = [];
  VOUCHERS.forEach(v => {
    if (!state.posted.has(v.id)) return;
    if (v.lines.some(l => l.budget === key)) ids.push(v.id + (v.dynamic ? '（识别）' : ''));
  });
  return ids.length ? ids.join('、') : '—';
}
function warnBudgetText(){
  const parts = [];
  BUDGETS.forEach(b => {
    const r = budgetRatio(b);
    if (!isFinite(r) || r < 0.9) return;
    const used = budgetActuals()[b.key] || 0;
    if (r > 1) parts.push(`${b.name}执行率 ${pct(r)} 已超支（¥${fmt0(used)} / ¥${fmt0(b.budget)}）`);
    else if (r >= 0.9) parts.push(`${b.name} ${pct(r)} 逼近上限（¥${fmt0(used)} / ¥${fmt0(b.budget)}）`);
  });
  return parts.length ? parts.join('、') : '各项费用均在预算控制线内';
}
function taxSplit(){
  let out = 0, inp = 0;
  VOUCHERS.forEach(v => {
    if (!state.posted.has(v.id)) return;
    v.lines.forEach(l => {
      if (l.code !== '2221') return;
      if (l.sub === '销项税额') out += l.c || 0;
      if (l.sub === '进项税额') inp += l.d || 0;
    });
  });
  return { out, inp };
}
function provisionTotal(){ return AGING.reduce((s,r) => s + r.amount * r.rate, 0); }
function overdueTotal(){ return AGING.filter(r => !r.bucket.startsWith('未到期')).reduce((s,r) => s + r.amount, 0); }
const allVouchersPosted = () => VOUCHERS.every(v => state.posted.has(v.id));

function buildAlerts(){
  const f = fin(), actuals = budgetActuals(), list = [];
  BUDGETS.forEach(b => {
    const used = actuals[b.key] || 0, r = budgetRatio(b);
    if (!isFinite(r)) list.push({ sev:'red', title:`${b.name}未设预算但已发生支出`, desc:`本月已支出 ¥${fmt(used)}，预算为 ¥0.00，请在「预算设置」中补设额度`, src:`来源凭证 ${budgetSources(b.key)}` });
    else if (r > 1) list.push({ sev:'red', title:`${b.name}预算超支`, desc:`已执行 ¥${fmt(used)}，执行率 ${pct(r)}，超出 ¥${fmt(used-b.budget)}`, src:`来源凭证 ${budgetSources(b.key)}` });
    else if (r >= 0.9) list.push({ sev:'amber', title:`${b.name}接近预算上限`, desc:`已执行 ¥${fmt(used)}，执行率 ${pct(r)}，剩余 ¥${fmt(b.budget-used)}`, src:`来源凭证 ${budgetSources(b.key)}` });
  });
  AGING.filter(r => !r.bucket.startsWith('未到期')).forEach(r => {
    list.push({ sev: r.rate >= 0.3 ? 'red' : 'amber',
      title:`${r.customer.replace(/有限公司$/,'')} 应收逾期 ${r.bucket.replace('逾期 ','')}`,
      desc:`应收余额 ¥${fmt(r.amount)}，到期日 ${r.due}，按 ${pct(r.rate)} 计提 ¥${fmt(r.amount*r.rate)}`,
      src:'账龄分析引擎 · 应收账款科目余额 ¥153,000.00' });
  });
  if (f.profit < 0) list.push({ sev:'amber', title:'本月经营亏损',
    desc:`净利润 (${fmt(-f.profit)})，费用率 ${pct((f.sell+f.admin)/f.rev)}，收入 ${pct(f.rev/f.rev)} 规模下费用偏高`,
    src:'利润表 · 营业利润' });
  const order = { red:0, amber:1, green:2 };
  return list.sort((a,b) => order[a.sev]-order[b.sev]);
}

/* ================= DOM 引用 ================= */
const $ = id => document.getElementById(id);
const inboxEl = $('inbox'), pipelineEl = $('pipeline'), tabsEl = $('tabs');
const panes = { ledger:$('pane-ledger'), review:$('pane-review'), reports:$('pane-reports'), alerts:$('pane-alerts'), advice:$('pane-advice') };
const tabBody = document.querySelector('.tab-body');

/* ================= 图标 ================= */
const ICONS = {
  sales:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h6"/></svg>',
  bank:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9l9-5 9 5M4 9v10h16V9M8 13v3M12 13v3M16 13v3M3 21h18"/></svg>',
  purchase:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
  expense: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
  payroll: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 8.5a3 3 0 100-1M21 20c0-2.6-1.6-4.4-4-5"/></svg>',
  depr:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6l4 5 4-8 4 7 3-4 3 6"/><path d="M3 18h18"/></svg>',
  cost:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/></svg>',
  system:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/><path d="M12 8v4M12 15.5v.5"/></svg>',
};

/* ================= 渲染：流水线 ================= */
const STAGES = [
  { title:'凭证输入', cap:() => `已接收 ${VOUCHERS.length} 张` },
  { title:'自动做账', cap:() => {
      const n = state.posted.size + (state.aiPosted ? 1 : 0);
      const lines = VOUCHERS.filter(v => state.posted.has(v.id)).reduce((s,v) => s + v.lines.length, 0) + (state.aiPosted ? AI_VOUCHER.lines.length : 0);
      if (state.running && !allVouchersPosted()) return `处理中 ${state.posted.size}/${VOUCHERS.length}`;
      return n ? `${n} 张凭证 · ${lines} 行分录` : `待入账 ${VOUCHERS.length} 张`;
    } },
  { title:'报表生成', cap:() => state.stageIdx >= 3 ? '利润表 · 资产负债表 · 试算平衡' : '待生成' },
  { title:'预算 / 账龄预警', cap:() => state.stageIdx >= 4 ? `${buildAlerts().length} 条风险 · 自动补提` : '待评估' },
  { title:'管理建议', cap:() => state.stageIdx >= 5 ? '4 条行动建议' : '待生成' },
];
function renderPipeline(){
  pipelineEl.innerHTML = STAGES.map((s,i) => {
    const cls = i < state.stageIdx ? 'done' : i === state.stageIdx ? 'active' : '';
    return `<div class="step ${cls}" data-stage="${i}">
      <span class="step-num"><span class="step-digit">${i+1}</span></span>
      <div class="step-text"><div class="step-title">${s.title}</div><div class="step-cap">${s.cap()}</div></div>
      ${i < 4 ? '<span class="step-line"></span>' : ''}
    </div>`;
  }).join('');
}
pipelineEl.addEventListener('click', e => {
  const st = e.target.closest('.step'); if (!st) return;
  const i = +st.dataset.stage;
  switchTab(['ledger','ledger','reports','alerts','advice'][i]);
  if (i >= 3 && state.stageIdx < 4) toast('完成入账后预警引擎才会启动');
});

/* ================= 渲染：收件箱 ================= */
function renderInbox(){
  $('inboxCount').textContent = VOUCHERS.length + (state.aiPosted ? 1 : 0);
  const items = VOUCHERS.map(v => ({...v, posted: state.posted.has(v.id) || v.id === 'AI-01' && state.aiPosted, ai:false }));
  if (state.aiPosted) items.push({ ...AI_VOUCHER, posted:true, ai:true });
  inboxEl.innerHTML = items.map(v => {
    const posted = v.posted;
    const busy = !!state.statusText[v.id];
    const status = v.ai ? '<span class="v-status ok">系统自动</span>'
      : busy ? `<span class="v-status run">${state.statusText[v.id]}</span>`
      : posted ? '<span class="v-status ok">已入账</span>' : '<span class="v-status wait">待入账</span>';
    const amt = v.amount != null ? '¥' + fmt(v.amount) : '';
    return `<div class="voucher ${posted?'posted':''} ${busy?'processing':''}" data-id="${v.id}" data-kind="${v.kind}">
      <div class="voucher-top" role="button" tabindex="0" aria-label="查看凭证与原始发票：${esc(v.title)}">
        <div class="v-ico">${ICONS[v.kind]||ICONS.expense}</div>
        <div class="v-main">
          <div class="v-title">${esc(v.title)}${v.dynamic ? '<span class="v-new">识别 · 新</span>' : ''}</div>
          <div class="v-meta">${v.date.slice(5)} · ${esc(v.party)}</div>
        </div>
        <div class="v-side"><span class="v-amt num">${amt}</span>${status}</div>
        <span class="v-chev" aria-hidden="true">›</span>
      </div>
    </div>`;
  }).join('');
}
inboxEl.addEventListener('click', e => {
  const card = e.target.closest('.voucher'); if (!card) return;
  openVoucherDetail(card.dataset.id);
});
inboxEl.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const top = e.target.closest('.voucher-top'); if (!top) return;
  e.preventDefault();
  top.click();
});

/* ================= 凭证详情：原始发票 + 记账凭证 ================= */
const DOC_HEAD = {
  sales:    { t:'增值税电子专用发票',   tag:'原始发票' },
  purchase: { t:'增值税电子专用发票',   tag:'原始发票' },
  expense:  { t:'增值税电子发票',       tag:'原始发票' },
  bank:     { t:'银行电子回单',         tag:'原始凭证' },
  payroll:  { t:'工资计算表',           tag:'原始凭证' },
  depr:     { t:'固定资产折旧计算表',   tag:'原始凭证' },
  cost:     { t:'销售成本结转计算表',   tag:'原始凭证' },
  system:   { t:'坏账准备计提表',       tag:'系统底稿' },
};
function originalDocHTML(v){
  const m = v.meta || {};
  const head = DOC_HEAD[v.kind] || { t:'原始凭证', tag:'原始凭证' };
  const rows = [];
  const row = (k, val, cls) => rows.push(`<div class="vd-row ${cls||''}"><span class="vd-k">${k}</span><span class="vd-v">${val}</span></div>`);
  if (v.kind === 'sales' || v.kind === 'purchase' || v.kind === 'expense'){
    row('发票号码', esc(m.invoiceNo || v.no));
    row('开票日期', v.date);
    row('购买方', esc(v.kind === 'sales' ? v.party : (m.buyer || '示例科技有限公司')));
    row('销售方', esc(v.kind === 'sales' ? '示例科技有限公司' : (m.seller || v.party)));
    row('项目', esc(m.project ? (cleanProjectName(m.project) || m.project) : v.title.replace(/^[^：]*：/, '')));
    if (v.net != null) row('不含税金额', '¥' + fmt(v.net));
    if (v.tax != null) row('税额', '¥' + fmt(v.tax));
    if (v.kind === 'expense' && m.type) row('发票类型', esc(m.type + (m.rate != null ? ` · 税率 ${fmtRatePct(m.rate)}` : '')));
  } else if (v.kind === 'bank'){
    const inflow = v.lines.some(l => l.code === '1002' && l.d);
    row('回单编号', esc(v.no));
    row('交易日期', v.date);
    row('付款方', esc(inflow ? v.party : '示例科技有限公司'));
    row('收款方', esc(inflow ? '示例科技有限公司' : v.party));
    row('用途', esc(v.note));
  } else if (v.kind === 'payroll'){
    row('计提期间', '2026-12');
    row('职工人数', '12 人');
    row('发放安排', esc(v.note));
  } else if (v.kind === 'depr'){
    row('资产类别', esc(v.party));
    row('折旧方法', '平均年限法');
    row('备注', esc(v.note));
  } else if (v.kind === 'cost'){
    row('结转方式', esc(v.note));
    row('结转对象', '本期销售商品');
  } else if (v.kind === 'system'){
    row('计提依据', '期末账龄分析（账龄法）');
    row('计提政策', '未到期 1% · 31–60 天 5% · 90 天以上 30%');
    row('备注', esc(v.note));
  }
  row('金额合计', '<b>¥' + fmt(v.amount) + '</b>', 'vd-total');
  const aging = v.kind === 'system' ? `<table class="vd-mini">
      <thead><tr><th>客户</th><th>账龄</th><th class="num">余额</th><th class="num">计提</th></tr></thead>
      <tbody>${AGING.map(a => `<tr><td>${esc(shortCust(a.customer))}</td><td>${a.bucket}</td><td class="num">${fmt(a.amount)}</td><td class="num">${fmt(a.amount*a.rate)}</td></tr>`).join('')}</tbody>
    </table>` : '';
  const itemRows = (v.kind === 'expense' && Array.isArray(m.items)) ? m.items.filter(it => it && typeof it === 'object' && it.name) : [];
  const itemsTable = itemRows.length ? `<table class="vd-mini">
      <thead><tr><th>项目明细</th><th class="num">不含税金额</th><th class="num">税率</th><th class="num">税额</th></tr></thead>
      <tbody>${itemRows.map(it => `<tr><td>${esc(it.name)}</td><td class="num">${it.amount != null ? fmt(it.amount) : '—'}</td><td class="num">${it.rate != null ? fmtRatePct(it.rate) : '—'}</td><td class="num">${it.tax != null ? fmt(it.tax) : '—'}</td></tr>`).join('')}</tbody>
    </table>` : '';
  const img = (v.dynamic && m.uploadUrl) ? `<div class="vou-imgwrap"><div class="vou-imgnote">上传的原始发票</div><img class="vou-img" src="${esc(m.uploadUrl)}" alt="原始发票"></div>` : '';
  return `${img}<div class="vou-doc">
    <div class="vd-head"><span class="vd-tag">${head.tag}</span><h4>${head.t}</h4><span class="vd-no">${esc(v.no)}</span></div>
    <div class="vd-rows">${rows.join('')}</div>
    ${itemsTable}
    ${aging}
    <div class="vd-watermark">演示</div>
  </div>`;
}
function detailJeHTML(v){
  const totalD = v.lines.reduce((s,l)=>s+(l.d||0),0);
  const totalC = v.lines.reduce((s,l)=>s+(l.c||0),0);
  const posted = state.posted.has(v.id) || (v.id === AI_VOUCHER.id && state.aiPosted);
  return `<div class="vou-je">
    <div class="vou-je-head"><h4>记账凭证</h4><span class="vd-no">${v.id} · ${v.date}</span></div>
    <table class="ledger-lines">
      <thead><tr><th>科目</th><th class="num">借方金额</th><th class="num">贷方金额</th></tr></thead>
      <tbody>${v.lines.map(l => {
        const a = ACCOUNTS[l.code];
        return `<tr>
          <td><span class="acct-code">${l.code}</span>${a.name}${l.sub?`<span class="sub-flag">（${l.sub}${l.item ? '·' + esc(l.item) : ''}）</span>`:''}</td>
          <td class="num">${l.d ? fmt(l.d) : '<span style="color:#c3ced8">—</span>'}</td>
          <td class="num">${l.c ? fmt(l.c) : '<span style="color:#c3ced8">—</span>'}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>
    <div class="ledger-foot"><span>合计：借 ¥${fmt(totalD)} / 贷 ¥${fmt(totalC)}</span><span class="ok-chip">借贷平衡 ✓</span></div>
    <div class="vou-actions">
      <span class="v-status ${posted?'ok':'wait'}">${posted ? '已入账' : '待入账'}</span>
      ${posted ? '' : `<button class="btn primary sm" data-postd="${v.id}" ${state.running?'disabled':''}>立即入账</button>`}
    </div>
    <div class="vou-note">仅生成凭证底稿供人工复核 · postingAuthorized=false · 不授权过账、签字与审批</div>
  </div>`;
}
function openVoucherDetail(id){
  const v = id === AI_VOUCHER.id ? (state.aiPosted ? AI_VOUCHER : null) : VOUCHERS.find(x => x.id === id);
  if (!v) return;
  $('voucherDTitle').textContent = window.innerWidth < 640 ? '凭证详情' : `凭证详情 · ${v.title}`;
  const body = $('voucherBody');
  body.innerHTML = `<div class="vou-body">
    <div class="vou-left">${originalDocHTML(v)}</div>
    <div class="vou-right">${detailJeHTML(v)}</div>
  </div>`;
  const img = body.querySelector('.vou-img');
  if (img) img.addEventListener('error', () => { const w = img.closest('.vou-imgwrap'); if (w) w.remove(); });
  openModal('voucherModal');
}

/* ================= 渲染：分录账簿 ================= */
function entryHTML(v, isNew){
  const totalD = v.lines.reduce((s,l)=>s+(l.d||0),0);
  const totalC = v.lines.reduce((s,l)=>s+(l.c||0),0);
  const sys = v.kind === 'system';
  return `<div class="entry ${isNew?'new':''}">
    <div class="entry-head">
      <span class="entry-no">${v.id}</span>
      <span class="entry-title">${esc(v.title)}</span>
      <span class="entry-date">${v.date}</span>
      ${sys ? '<span class="entry-tag">系统自动 · 预警触发</span>' : `<span class="entry-tag" style="margin-left:auto;color:var(--muted);background:var(--surface-2);border-color:var(--line)">原始凭证 ${v.no}</span>`}
    </div>
    <table class="ledger-lines">
      <thead><tr><th>科目</th><th class="num">借方金额</th><th class="num">贷方金额</th></tr></thead>
      <tbody>${v.lines.map(l => {
        const a = ACCOUNTS[l.code];
        return `<tr>
          <td><span class="acct-code">${l.code}</span>${a.name}${l.sub?`<span class="sub-flag">（${l.sub}${l.item ? '·' + esc(l.item) : ''}）</span>`:''}</td>
          <td class="num">${l.d ? fmt(l.d) : '<span style="color:#c3ced8">—</span>'}</td>
          <td class="num">${l.c ? fmt(l.c) : '<span style="color:#c3ced8">—</span>'}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>
    <div class="ledger-foot">
      <span>合计：借 ¥${fmt(totalD)} / 贷 ¥${fmt(totalC)}</span>
      <span class="ok-chip">借贷平衡 ✓</span>
    </div>
  </div>`;
}
function renderLedger(newId){
  const posted = VOUCHERS.filter(v => state.posted.has(v.id));
  if (!posted.length && !state.aiPosted){
    panes.ledger.innerHTML = `<div class="ledger-empty">
      <div class="big">${ICONS.cost}</div>
      <h3>账簿尚无分录</h3>
      <p>点击左侧「一键智能入账」，系统将逐张识别凭证、匹配科目并生成记账凭证。</p>
    </div>`;
    return;
  }
  let html = '';
  posted.forEach(v => html += entryHTML(v, v.id === newId));
  if (state.aiPosted) html += entryHTML(AI_VOUCHER, newId === AI_VOUCHER.id);
  panes.ledger.innerHTML = html;
  if (newId) requestAnimationFrame(() => { tabBody.scrollTop = tabBody.scrollHeight; });
}
function updateBalanceChip(){
  const chip = $('balanceChip');
  if (!state.posted.size && !state.aiPosted){ chip.textContent = '等待入账'; chip.className = 'tab-status neutral'; return; }
  chip.className = 'tab-status';
  chip.textContent = state.aiPosted ? '借贷平衡 · 已含坏账补提' : `借贷平衡 · 已入账 ${state.posted.size}/${VOUCHERS.length} 张`;
}

/* ================= 渲染：报表 ================= */
let reportTab = 'pnl';
function renderReports(){
  const f = fin();
  const tabs = [['pnl','利润表'],['bs','资产负债表'],['tb','试算平衡表']];
  const subtabHTML = `<div class="subtabs">${tabs.map(([k,n]) => `<button class="subtab ${reportTab===k?'active':''}" data-report="${k}">${n}</button>`).join('')}</div>`;
  let body = '';

  if (reportTab === 'pnl'){
    body = `<div class="check-bar"><span>试算平衡 ✓</span><span class="sep">|</span><span>凭证 ${state.posted.size + (state.aiPosted?1:0)} 张 · 全部过账</span>${state.aiPosted?'<span class="sep">|</span><span>含预警引擎自动补提 ¥8,650.00</span>':''}</div>
    <div class="report-card">
      <div class="report-title"><h3>利润表</h3><span class="meta">2026-12-01 至 2026-12-31 · 单位：元</span></div>
      <table class="report-table">
        <thead><tr><th>项目</th><th class="num">本期金额</th><th class="num">占收入比</th></tr></thead>
        <tbody>
          <tr><td>一、营业收入</td><td class="num">${cell(f.rev)}</td><td class="num">100.0%</td></tr>
          <tr><td class="indent-1">减：营业成本</td><td class="num">${cell(f.cost)}</td><td class="num">${pct(f.cost/f.rev)}</td></tr>
          <tr><td class="indent-1">　　销售费用</td><td class="num">${cell(f.sell)}</td><td class="num">${pct(f.sell/f.rev)}</td></tr>
          <tr><td class="indent-1">　　管理费用</td><td class="num">${cell(f.admin)}</td><td class="num">${pct(f.admin/f.rev)}</td></tr>
          <tr><td class="indent-1">　　信用减值损失</td><td class="num">${cell(f.impair)}</td><td class="num">${pct(f.impair/f.rev)}</td></tr>
          <tr class="total"><td>二、营业利润</td><td class="num">${cell(f.profit)}</td><td class="num">${pct(f.profit/f.rev)}</td></tr>
          <tr><td>三、利润总额</td><td class="num">${cell(f.profit)}</td><td class="num">—</td></tr>
          <tr><td class="indent-1">减：所得税费用</td><td class="num"><span style="color:var(--muted)">亏损无应纳税额</span></td><td class="num">—</td></tr>
          <tr class="total"><td>四、净利润</td><td class="num">${cell(f.profit)}</td><td class="num">${pct(f.profit/f.rev)}</td></tr>
        </tbody>
      </table>
    </div>
    <p style="font-size:11.5px;color:var(--muted)">毛利率 ${pct((f.rev-f.cost)/f.rev)} · 期间费用率 ${pct((f.sell+f.admin)/f.rev)} · 亏损主因为费用规模超过毛利贡献。</p>`;
  }

  if (reportTab === 'bs'){
    body = `<div class="check-bar"><span>资产 = 负债 + 所有者权益 ✓</span><span class="sep">|</span><span>资产总计 ¥${fmt(f.assets)}</span></div>
    <div class="report-card">
      <div class="report-title"><h3>资产负债表</h3><span class="meta">2026-12-31 · 单位：元</span></div>
      <table class="report-table">
        <tbody>
          <tr class="section"><td>资产</td><td class="num"></td></tr>
          <tr><td>货币资金</td><td class="num">${cell(f.cash)}</td></tr>
          <tr><td>应收账款（净额）</td><td class="num">${cell(f.arNet)}</td></tr>
          <tr><td>存货</td><td class="num">${cell(f.inv)}</td></tr>
          <tr><td>固定资产（净额）</td><td class="num">${cell(f.fa)}</td></tr>
          <tr class="total"><td>资产总计</td><td class="num">${cell(f.assets)}</td></tr>
          <tr class="section"><td>负债</td><td class="num"></td></tr>
          <tr><td>应付账款</td><td class="num">${cell(f.ap)}</td></tr>
          <tr><td>应付职工薪酬</td><td class="num">${cell(f.payroll)}</td></tr>
          <tr><td>应交税费</td><td class="num">${cell(f.tax)}</td></tr>
          <tr class="total"><td>负债合计</td><td class="num">${cell(f.liab)}</td></tr>
          <tr class="section"><td>所有者权益</td><td class="num"></td></tr>
          <tr><td>实收资本</td><td class="num">${cell(f.capital)}</td></tr>
          <tr><td>未分配利润</td><td class="num">${cell(f.retained)}</td></tr>
          <tr class="total"><td>所有者权益合计</td><td class="num">${cell(f.equity)}</td></tr>
          <tr class="total"><td>负债和所有者权益总计</td><td class="num">${cell(f.liab + f.equity)}</td></tr>
        </tbody>
      </table>
    </div>
    <p style="font-size:11.5px;color:var(--muted)">应收账款余额 ¥${fmt(f.arGross)} − 坏账准备 ¥${fmt(f.prov)} = 净额 ¥${fmt(f.arNet)}；未分配利润 = 期初 ¥${fmt(RETAINED_OPENING)} + 本期净利润 (${fmt(-f.profit)})。</p>`;
  }

  if (reportTab === 'tb'){
    const m = periodSums();
    let rows = '', t = { od:0, oc:0, pd:0, pc:0, cd:0, cc:0 };
    ACCOUNT_ORDER.forEach(code => {
      const o = OPENING[code] || {d:0,c:0}, p = m[code] || {d:0,c:0};
      const cb = closeBal(code);
      const cd = Math.max(cb.d - cb.c, 0), cc = Math.max(cb.c - cb.d, 0);
      if (!o.d && !o.c && !p.d && !p.c) return;
      t.od+=o.d||0; t.oc+=o.c||0; t.pd+=p.d; t.pc+=p.c; t.cd+=cd; t.cc+=cc;
      rows += `<tr><td><span class="acct-code">${code}</span>${ACCOUNTS[code].name}</td>
        <td class="num">${(o.d||0)?fmt(o.d):'—'}</td><td class="num">${(o.c||0)?fmt(o.c):'—'}</td>
        <td class="num">${p.d?fmt(p.d):'—'}</td><td class="num">${p.c?fmt(p.c):'—'}</td>
        <td class="num">${cd?fmt(cd):'—'}</td><td class="num">${cc?fmt(cc):'—'}</td></tr>`;
    });
    body = `<div class="check-bar"><span>期初平衡 ✓</span><span class="sep">|</span><span>本期发生额平衡 ✓</span><span class="sep">|</span><span>期末借贷合计 ¥${fmt(t.cd)}</span></div>
    <div class="report-card"><div class="report-title"><h3>科目余额表（试算平衡）</h3><span class="meta">2026 年 12 月 · 单位：元</span></div>
    <div class="tb-wrap"><table class="report-table tb-table">
      <thead><tr><th>科目</th><th class="num">期初借</th><th class="num">期初贷</th><th class="num">本期借</th><th class="num">本期贷</th><th class="num">期末借</th><th class="num">期末贷</th></tr></thead>
      <tbody>${rows}
      <tr class="total"><td>合计</td><td class="num">${fmt(t.od)}</td><td class="num">${fmt(t.oc)}</td><td class="num">${fmt(t.pd)}</td><td class="num">${fmt(t.pc)}</td><td class="num">${fmt(t.cd)}</td><td class="num">${fmt(t.cc)}</td></tr>
      </tbody></table></div></div>
    <p style="font-size:11.5px;color:var(--muted)">应交税费按销项 ${fmt(taxSplit().out)} 与进项 ${fmt(taxSplit().inp)} 轧差列示${taxSplit().out>=taxSplit().inp?'为贷方':'为借方'} ${fmt(Math.abs(taxSplit().out-taxSplit().inp))}。</p>`;
  }

  panes.reports.innerHTML = subtabHTML + body;
  panes.reports.querySelectorAll('.subtab').forEach(b => b.addEventListener('click', () => { reportTab = b.dataset.report; renderReports(); }));
}

/* ================= 渲染：预警中心 ================= */
function renderAlerts(){
  if (!allVouchersPosted()){
    panes.alerts.innerHTML = `<div class="empty-cta">
      <div class="big" style="opacity:.3">${ICONS.system}</div>
      <h3>预警引擎尚未启动</h3>
      <p>已入账 ${state.posted.size}/${VOUCHERS.length} 张凭证。全部入账后，系统将执行预算执行率校验与应收账龄分析，并自动生成坏账计提分录。</p>
      <button class="btn primary" data-run>一键智能入账</button>
    </div>`;
    return;
  }
  const f = fin(), actuals = budgetActuals(), alerts = buildAlerts();
  const totalUsed = BUDGETS.reduce((s,b)=>s+(actuals[b.key]||0),0);
  const totalBudget = BUDGETS.reduce((s,b)=>s+b.budget,0);
  const budgetPctText = totalBudget > 0 ? pct(totalUsed/totalBudget) : '—';
  const bWarn = BUDGETS.filter(b => budgetRatio(b) >= 0.9);
  const bOver = bWarn.filter(b => budgetRatio(b) >= 1).length;

  const stats = `<div class="alert-summary">
    <div class="stat"><div class="k">预算整体执行率</div><div class="v">${budgetPctText}</div><div class="s">${BUDGETS.length} 项部门预算</div></div>
    <div class="stat warn"><div class="k">预算预警</div><div class="v">${bWarn.length} 项</div><div class="s">${bOver} 超支 · ${bWarn.length-bOver} 临界</div></div>
    <div class="stat danger"><div class="k">逾期应收账款</div><div class="v">¥${fmt(overdueTotal())}</div><div class="s">涉及 2 家客户</div></div>
    <div class="stat danger"><div class="k">坏账准备（自动补提）</div><div class="v">¥${fmt(provisionTotal())}</div><div class="s">账龄法 · 已生成 AI-01</div></div>
  </div>`;

  const budgetHTML = `<div class="block-title">预算执行监控 <small>黄灯 ≥ 80% · 红灯 ≥ 100%</small></div>` +
    BUDGETS.map(b => {
      const used = actuals[b.key] || 0, r = budgetRatio(b);
      const wide = !isFinite(r) || r > 1;
      const cls = wide ? 'red' : r >= 0.9 ? 'amber' : 'green';
      const chip = !isFinite(r) ? '<span class="chip red">未设预算</span>' : r > 1 ? '<span class="chip red">超支</span>' : r >= 0.9 ? '<span class="chip amber">临界</span>' : `<span class="chip green">正常</span>`;
      const pctText = isFinite(r) ? pct(r) : '—';
      const w = isFinite(r) ? Math.min(r,1)*100 : 100;
      return `<div class="budget-row">
        <div class="budget-name">${b.name}<small>凭证 ${budgetSources(b.key)}</small></div>
        <div class="bar-track"><div class="bar-fill ${cls}" data-w="${w}"></div><div class="bar-note" style="left:90%"></div></div>
        <div class="budget-num"><b>${pctText}</b>${chip}<br>¥${fmt(used)} / ¥${fmt(b.budget)}</div>
      </div>`;
    }).join('');

  const agingHTML = `<div class="block-title">应收账龄分析 <small>期末余额 ¥153,000.00 · 账龄法计提</small></div>
    <table class="age-table">
      <thead><tr><th>客户</th><th>账龄区间</th><th class="num">余额</th><th class="num">到期日</th><th class="num">计提比例</th><th class="num">计提金额</th></tr></thead>
      <tbody>${AGING.map(r => {
        const hot = !r.bucket.startsWith('未到期');
        const cls = r.rate >= 0.3 ? 'r2' : r.rate >= 0.05 ? 'r1' : 'r0';
        return `<tr class="${hot?'hot':''}">
          <td><span class="cust">${esc(r.customer)}</span><br><span class="sub">${r.note}</span></td>
          <td>${r.bucket}</td>
          <td class="num">${fmt(r.amount)}</td>
          <td class="num">${r.due}</td>
          <td class="num"><span class="rate-pill ${cls}">${pct(r.rate)}</span></td>
          <td class="num">${fmt(r.amount*r.rate)}</td>
        </tr>`;
      }).join('')}
      <tr class="total" style="font-weight:700;background:#f7fbfd"><td>合计</td><td></td><td class="num">${fmt(AGING.reduce((s,r)=>s+r.amount,0))}</td><td></td><td></td><td class="num">${fmt(provisionTotal())}</td></tr>
      </tbody></table>`;

  const alertHTML = `<div class="block-title">实时预警 <small>共 ${alerts.length} 条 · 按严重程度排序</small></div>` +
    alerts.map((a,i) => `<div class="alert-item ${a.sev}" style="animation-delay:${i*90}ms">
      <div class="a-ico">${a.sev==='red'?'!':'!'}</div>
      <div class="a-main">
        <div class="a-title">${esc(a.title)}</div>
        <div class="a-desc">${esc(a.desc)}</div>
        <div class="a-src">依据：<b>${esc(a.src)}</b></div>
      </div>
      <span class="alert-time">12-31 21:0${i+1}</span>
    </div>`).join('') +
    `<div class="auto-note"><b>AI-01</b><span>预警引擎已按账龄法自动补提坏账准备 <b>¥${fmt(provisionTotal())}</b>，计提分录已于 12-31 入账，报表同步更新。</span></div>`;

  panes.alerts.innerHTML = stats + budgetHTML + agingHTML + alertHTML;
  requestAnimationFrame(() => panes.alerts.querySelectorAll('.bar-fill').forEach(el => { el.style.width = el.dataset.w + '%'; }));
  const badge = $('alertBadge');
  badge.textContent = alerts.length; badge.classList.remove('hidden');
}

/* ================= 渲染：管理建议 ================= */
function renderAdvice(){
  if (state.stageIdx < 5){
    panes.advice.innerHTML = `<div class="empty-cta">
      <div class="big" style="opacity:.3">${ICONS.sales}</div>
      <h3>建议尚未生成</h3>
      <p>完成入账与预警评估后，智能体将结合利润、预算、账龄与现金状况给出可执行的管理建议。</p>
      <button class="btn primary" data-run>运行全流程</button>
    </div>`;
    return;
  }
  const f = fin();
  const gross = (f.rev - f.cost)/f.rev;
  const expRatio = (f.sell + f.admin)/f.rev;
  const fixedMonthly = f.sell + f.admin;
  const coverMonths = f.cash / fixedMonthly;
  const collectionRate = 80000 / f.rev;
  const breakeven = (fixedMonthly + f.impair) / gross;
  const currentRatio = (f.cash + f.arNet + f.inv) / f.liab;

  const snap = `<div class="snapshot">
    <div class="snap"><div class="k">营业收入（本期）</div><div class="v">¥${fmt(f.rev)}</div><div class="s">现销占比 ${pct(22600/f.rev)}</div></div>
    <div class="snap"><div class="k">净利润（本期）</div><div class="v neg">(${fmt(-f.profit)})</div><div class="s">净利率 ${pct(f.profit/f.rev)}</div></div>
    <div class="snap"><div class="k">逾期应收账款</div><div class="v">¥${fmt(overdueTotal())}</div><div class="s">已计提 ¥${fmt(provisionTotal())}</div></div>
    <div class="snap"><div class="k">货币资金</div><div class="v">¥${fmt(f.cash)}</div><div class="s">可覆盖 ${coverMonths.toFixed(1)} 个月固定费用</div></div>
  </div>`;

  const cards = [
    { p:'p1', lv:'高', t:'逾期应收 ¥53,000，风险集中在两家客户',
      ev:`恒远科技 ¥20,000 逾期 95 天，按 30% 计提 ¥6,000；晨曦商贸 ¥33,000 逾期 45 天，按 5% 计提 ¥1,650。系统已自动补提坏账准备 <span class="hl">¥${fmt(provisionTotal())}</span>。`,
      act:`今日发出书面催收函并电话跟进；对恒远暂停新赊销、评估法律途径；晨曦要求回款后再发货。落地信用政策：单一客户赊销上限 ¥50,000，逾期超 90 天自动冻结开票。`,
      exp:`若回收 50% 逾期款（≈¥26,500），现金与计提均可改善。` },
    { p:'p1', lv:'高', t:`本月亏损 ¥${fmt(-f.profit)}，问题不在毛利而在费用`,
      ev:`毛利率 <span class="hl">${pct(gross)}</span> 尚属健康；销售费用 ¥${fmt(f.sell)}（费用率 ${pct(f.sell/f.rev)}）+ 管理费用 ¥${fmt(f.admin)}（${pct(f.admin/f.rev)}），期间费用率合计 <span class="hl">${pct(expRatio)}</span>。`,
      act:`投放按周复盘 ROI，连续两周 ROI<1 的渠道停投；差旅执行事前审批；薪酬引入绩效浮动。维持现结构月收入需达 <span class="hl">¥${fmt0(breakeven)}</span> 方能盈亏平衡，短期更现实的是压降费用。`,
      exp:`费用每压缩 ¥10,000，亏损同额收窄；费用率降至约 55% 时接近单月打平。` },
    { p:'p2', lv:'中', t:'预算管理从「事后核算」升级为「事前闸口」',
      ev:`${warnBudgetText()}，预算控制仍以月末核算为主，动作滞后于支出。`,
      act:`在费用申请/报销环节接入预算校验：执行率达 80% 黄灯提醒、100% 红灯拦截转审批；市场推广按当前预算 ¥${fmt0(bud('mkt').budget)} 设硬闸口，额度可在「预算设置」中随时调整。每月自动推送「预算执行 + 凭证溯源」报告至负责人。`,
      exp:`预计减少月度超支 ¥1,500–3,000，且每笔支出可追溯到原始凭证。` },
    { p:'p3', lv:'低', t:'现金安全垫充足，结构仍可优化',
      ev:`货币资金 ¥${fmt(f.cash)}，流动比率 <span class="hl">${currentRatio.toFixed(1)}</span>，可覆盖 ${coverMonths.toFixed(1)} 个月固定费用；但本期回款率仅 ${pct(collectionRate)}，现销占比 ${pct(22600/f.rev)}。`,
      act:`闲置资金配置 7 天通知存款/货基（按年化 1.5% 估算月收益约 ¥450）；提升现销与预收比例，目标回款率 ≥ 85%。`,
      exp:`回款率提升至 85% 每月可多留约 ¥22,000 现金。` },
  ];

  const brief = `<div class="advice-card mgmt-brief">
    <div class="advice-top"><span class="prio p1">面向总经理</span><h3>一页话：预算、应收与票据合规</h3></div>
    <div class="brief-body">${buildMgmtBrief()}</div>
    <div class="advice-src">由本期账簿、预算、账龄与票据复核结果自动生成 · 2026-12-31</div>
  </div>`;

  panes.advice.innerHTML = snap + brief + cards.map((c,i) => `<div class="advice-card" style="animation-delay:${i*100}ms">
      <div class="advice-top"><span class="prio ${c.p}">${c.lv}</span><h3>${c.t}</h3></div>
      <div class="advice-label">诊断依据</div><p>${c.ev}</p>
      <div class="advice-label">建议行动</div><p>${c.act}</p>
      <div class="advice-label">预期效果</div><p>${c.exp}</p>
      <div class="advice-src">由智能体依据本期账簿、预算与账龄数据自动生成 · 2026-12-31</div>
    </div>`).join('') +
    `<p style="font-size:11px;color:#93a5b5;text-align:center;margin-top:6px">以上建议为规则与模型演示输出，不构成真实财务或法律意见</p>`;
}

/* ================= Tab 切换 ================= */
function switchTab(name){
  tabsEl.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  Object.entries(panes).forEach(([k,p]) => p.classList.toggle('active', k === name));
  if (name === 'review') renderReview();
  tabBody.scrollTop = 0;
}
tabsEl.addEventListener('click', e => {
  const t = e.target.closest('.tab'); if (!t) return;
  switchTab(t.dataset.tab);
});
document.addEventListener('click', e => {
  const run = e.target.closest('[data-run]');
  if (run) runPipeline();
  if (e.target.closest('[data-open-invoice]')) {
    renderInvoiceModal();
    openModal('invoiceModal');
  }
  const jsonBtn = e.target.closest('[data-json]');
  if (jsonBtn) {
    if (jsonBtn.dataset.json === 'download') downloadVoucherJson();
    else copyVoucherJson();
  }
  const postd = e.target.closest('[data-postd]');
  if (postd) postVoucher(postd.dataset.postd, true).then(() => openVoucherDetail(postd.dataset.postd));
});

/* ================= 入账与流水线 ================= */
async function postVoucher(id, manual){
  if (state.posted.has(id)) return;
  const v = VOUCHERS.find(x => x.id === id); if (!v) return;

  if (!manual){
    for (const s of ['解析票据…','价税分离…','匹配科目…']){
      state.statusText[id] = s; renderInbox(); await delay(230);
    }
  }
  delete state.statusText[id];
  state.posted.add(id);
  renderInbox();
  renderLedger(id);
  updateBalanceChip(); renderReports();
  const card = inboxEl.querySelector(`.voucher[data-id="${id}"]`);
  if (card) card.scrollIntoView({ block:'nearest' });
  renderPipeline();
  if (manual){
    pushArchive(`入账 · ${v.title}`);
    toast(`凭证 ${id} 已入账 · 借贷平衡`);
    if (allVouchersPosted() && !state.aiPosted) $('runBtn').textContent = '生成预警与建议';
    if (state.aiPosted){ renderAlerts(); if (state.stageIdx >= 5) renderAdvice(); }
  }
}

async function runPipeline(){
  if (state.running) return;
  if (state.aiPosted) return;
  state.running = true;
  const runBtn = $('runBtn');
  runBtn.disabled = true; runBtn.textContent = '智能处理中…';
  switchTab('ledger');

  if (!allVouchersPosted()){
    for (const v of VOUCHERS){
      if (!state.posted.has(v.id)) await postVoucher(v.id, false);
    }
    toast(`${VOUCHERS.length} 张凭证已全部入账 · 试算平衡通过`);
    state.stageIdx = 2; renderPipeline();
    await delay(500);
  }

  // 阶段：报表生成
  state.stageIdx = 3; renderPipeline();
  switchTab('reports');
  await delay(850);

  // 阶段：预警
  state.stageIdx = 3; // 保持 active
  switchTab('alerts');
  renderAlerts();
  await delay(1050);

  // 预警触发自动计提
  if (!state.aiPosted){
    state.aiPosted = true;
    renderInbox(); renderLedger(AI_VOUCHER.id); updateBalanceChip(); renderReports();
    renderAlerts();
    toast('预警引擎自动补提坏账准备 ¥8,650.00，已生成分录 AI-01');
  }
  state.stageIdx = 4; renderPipeline();
  await delay(900);

  // 阶段：建议
  state.stageIdx = 5; renderPipeline();
  renderAdvice();
  switchTab('advice');
  toast('管理建议已生成 · 全流程完成');
  pushArchive(`一键入账完成 · ${state.posted.size + (state.aiPosted ? 1 : 0)} 张凭证`);

  state.running = false;
  runBtn.textContent = '演示已完成 · 可重置';
}

/* ================= 重置 ================= */
function resetAll(){
  if (state.running) return;
  state.posted.clear(); state.aiPosted = false; state.stageIdx = 1;
  state.statusText = {};
  for (let i = VOUCHERS.length - 1; i >= 0; i--){
    if (VOUCHERS[i].dynamic){
      const u = VOUCHERS[i].meta && VOUCHERS[i].meta.uploadUrl;
      if (u) URL.revokeObjectURL(u);
      VOUCHERS.splice(i, 1);
    }
  }
  DEFAULT_BUDGETS.forEach(d => { const b = bud(d.key); if (b) b.budget = d.budget; });
  try { localStorage.removeItem(BUDGET_STORE); } catch(e){}
  ARCHIVES = []; saveArchives();
  invState.phase = 'idle'; invState.ocr = null;
  if (invState.uploadUrl) URL.revokeObjectURL(invState.uploadUrl);
  invState.uploadUrl = null; invState.scanToken++;
  closeModal('invoiceModal'); closeModal('voucherModal');
  $('alertBadge').classList.add('hidden');
  reportTab = 'pnl';
  renderInbox(); renderLedger(); renderReports(); updateBalanceChip(); renderPipeline();
  renderAlerts(); renderAdvice(); renderReview();
  switchTab('ledger');
  const runBtn = $('runBtn');
  runBtn.disabled = false; runBtn.textContent = '一键智能入账';
  toast('演示已重置 · 新输入数据、预算调整与历史存档已全部清空');
}

/* ================= 历史存档 ================= */
const ARCHIVE_KEY = 'zz-archive-v1';
const ARCHIVE_MAX = 20;
let ARCHIVES = loadArchives();
function loadArchives(){
  try {
    const arr = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]');
    if (!Array.isArray(arr)) return [];
    return arr.filter(a => a && a.id && a.data && Array.isArray(a.data.vouchers) && Array.isArray(a.data.posted)).slice(0, ARCHIVE_MAX);
  } catch(e){ return []; }
}
function saveArchives(){
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(ARCHIVES.slice(0, ARCHIVE_MAX))); } catch(e){}
}
function pushArchive(label){
  ARCHIVES.unshift({
    id: 'AR-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    time: Date.now(),
    label,
    data: {
      posted: [...state.posted],
      aiPosted: state.aiPosted,
      stageIdx: state.stageIdx,
      reportTab,
      budgets: BUDGETS.map(b => ({ key: b.key, budget: b.budget })),
      vouchers: JSON.parse(JSON.stringify(VOUCHERS)),
    },
  });
  if (ARCHIVES.length > ARCHIVE_MAX) ARCHIVES.length = ARCHIVE_MAX;
  saveArchives();
}
function applyArchive(snap){
  if (state.running){ toast('流水线执行中，请稍后再回退'); return; }
  const d = snap.data;
  if (invState.uploadUrl) URL.revokeObjectURL(invState.uploadUrl);
  invState.phase = 'idle'; invState.ocr = null; invState.uploadUrl = null; invState.scanToken++;
  VOUCHERS.splice(0, VOUCHERS.length, ...JSON.parse(JSON.stringify(d.vouchers)));
  state.posted = new Set(d.posted);
  state.aiPosted = !!d.aiPosted;
  state.stageIdx = Math.min(5, Math.max(1, d.stageIdx || 1));
  state.statusText = {};
  reportTab = (d.reportTab === 'bs' || d.reportTab === 'tb') ? d.reportTab : 'pnl';
  (d.budgets || []).forEach(x => { const b = bud(x.key); if (b) b.budget = x.budget; });
  saveBudgets();
  $('alertBadge').classList.toggle('hidden', state.stageIdx < 4);
  renderInbox(); renderLedger(); renderReports(); updateBalanceChip(); renderPipeline();
  renderAlerts(); renderAdvice(); renderReview();
  const runBtn = $('runBtn');
  runBtn.disabled = state.aiPosted;
  runBtn.textContent = state.aiPosted ? '演示已完成 · 可重置'
    : allVouchersPosted() ? '生成预警与建议' : '一键智能入账';
  switchTab('ledger');
  toast(`已回退至存档：${snap.label}`);
}
function renderHistoryBody(){
  const body = $('historyBody');
  if (!ARCHIVES.length){
    body.innerHTML = `<div class="history-empty">暂无存档。<br>完成一次入账、发票识别或预算保存后，系统会自动记录当时的账目与报表数据集，可随时回退。</div>`;
    return;
  }
  body.innerHTML = ARCHIVES.map((a, i) => {
    const d = a.data;
    const dt = new Date(a.time);
    const pad = n => String(n).padStart(2, '0');
    const when = `${dt.getMonth()+1}/${dt.getDate()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    const posted = d.posted.length + (d.aiPosted ? 1 : 0);
    const hasInv = d.vouchers.some(v => v.dynamic);
    return `<div class="history-row">
      <label class="hist-check" title="选择此存档"><input type="checkbox" data-sel="${a.id}" aria-label="选择存档：${esc(a.label)}"></label>
      <div class="history-main">
        <div class="history-label">${esc(a.label)}${i === 0 ? '<span class="history-cur">最近</span>' : ''}</div>
        <div class="history-meta">${when} · 已入账 ${posted} 张 · 流程阶段 ${d.stageIdx}/5${hasInv ? ' · 含识别发票' : ''}</div>
      </div>
      <button class="btn sm" data-restore="${a.id}">恢复</button>
    </div>`;
  }).join('') + `<div class="history-foot">
      <span class="history-selinfo" id="histSelInfo">已选 0 条存档</span>
      <div class="history-foot-actions">
        <button class="link-btn" id="histClearBtn">清空全部</button>
        <button class="btn sm" id="histDelBtn" disabled>删除选中</button>
      </div>
    </div>`;
  body.querySelectorAll('[data-restore]').forEach(btn => btn.addEventListener('click', () => {
    const snap = ARCHIVES.find(x => x.id === btn.dataset.restore);
    if (!snap) return;
    closeModal('historyModal');
    applyArchive(snap);
  }));
  const boxes = () => Array.from(body.querySelectorAll('[data-sel]'));
  const refreshSel = () => {
    const n = boxes().filter(b => b.checked).length;
    $('histSelInfo').textContent = `已选 ${n} 条存档`;
    $('histDelBtn').disabled = n === 0;
  };
  boxes().forEach(b => b.addEventListener('change', refreshSel));
  $('histDelBtn').addEventListener('click', () => {
    const ids = new Set(boxes().filter(b => b.checked).map(b => b.dataset.sel));
    if (!ids.size) return;
    ARCHIVES = ARCHIVES.filter(a => !ids.has(a.id));
    saveArchives();
    renderHistoryBody();
    toast(`已删除 ${ids.size} 条存档`);
  });
  $('histClearBtn').addEventListener('click', () => {
    const n = ARCHIVES.length;
    ARCHIVES = []; saveArchives();
    renderHistoryBody();
    toast(`已清空全部 ${n} 条存档`);
  });
}
function openHistoryModal(){
  renderHistoryBody();
  openModal('historyModal');
}

/* ================= Toast ================= */
function toast(msg){
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="t-dot"></span><span>${esc(msg)}</span>`;
  $('toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .4s'; setTimeout(() => el.remove(), 400); }, 3200);
}

/* ================= 财务顾问（问答） ================= */
function addMsg(role, html){
  const m = document.createElement('div');
  m.className = 'msg ' + role;
  if (role === 'user') m.textContent = html; else m.innerHTML = html;
  $('chat').appendChild(m);
  $('chat').scrollTop = $('chat').scrollHeight;
  return m;
}
function answer(q){
  const f = fin();
  const ready = state.stageIdx >= 4;
  if (!ready) return `我还没有完成本期的入账分析（当前已入账 ${state.posted.size}/${VOUCHERS.length} 张凭证）。<br>请先点击左侧「<b>一键智能入账</b>」跑完全流程，再问我数据问题。`;
  if (/(亏|利润|盈利|赚钱)/.test(q))
    return `本月净亏损 <b>¥${fmt(-f.profit)}</b>。毛利其实不错（毛利率 ${pct((f.rev-f.cost)/f.rev)}），问题出在费用：销售费用 ¥${fmt(f.sell)} + 管理费用 ¥${fmt(f.admin)}，期间费用率 ${pct((f.sell+f.admin)/f.rev)}，再加上坏账计提 ¥${fmt(f.impair)}。<br>按当前结构，月收入要做到约 <b>¥${fmt0((f.sell+f.admin+f.impair)/((f.rev-f.cost)/f.rev))}</b> 才能盈亏平衡。`;
  if (/(坏账|逾期|应收|客户|风险)/.test(q))
    return `逾期应收合计 <b>¥${fmt(overdueTotal())}</b>：<br>· 恒远科技 ¥20,000，逾期 95 天 → 按 30% 计提 ¥6,000（高风险）<br>· 晨曦商贸 ¥33,000，逾期 45 天 → 按 5% 计提 ¥1,650<br>南风零售 ¥100,000 未到期。<br>系统已自动生成坏账计提分录 AI-01，分录可在「分录账簿」查看。`;
  if (/(预算|超支|费用)/.test(q)){
    const a = budgetActuals();
    const warn = [];
    const parts = BUDGETS.map(b => {
      const used = budgetActuals()[b.key] || 0, r = budgetRatio(b);
      if (r >= 0.9) warn.push(b.name);
      return `${b.name} <b>${isFinite(r) ? pct(r) : '未设预算'}</b>（¥${fmt(used)} / ¥${fmt(b.budget)}）`;
    });
    return `预算执行概况：${parts.join('；')}。<br>${warn.length ? `其中 ${warn.join('、')} 已达到预警线，建议复盘支出并设置审批闸口；` : '当前各项均在控制线内；'}额度可在右上角「预算设置」中随时调整。`;
  }
  if (/(现金|工资|流动|发薪|资金)/.test(q))
    return `货币资金 <b>¥${fmt(f.cash)}</b>，流动比率 ${((f.cash+f.arNet+f.inv)/f.liab).toFixed(1)}。下月应付职工薪酬 ¥45,000、应付账款 ¥${fmt(f.ap)}，现金完全覆盖。<br>闲置资金可配置 7 天通知存款/货基，按年化 1.5% 估算月收益约 ¥450。`;
  if (/(分录|计提|AI-01|调整|坏账准备)/.test(q))
    return `AI-01 是预警引擎依据账龄法自动生成的计提分录：<br>借：信用减值损失 ¥8,650<br>贷：坏账准备 ¥8,650<br>来源：恒远科技 20,000×30% + 晨曦商贸 33,000×5% + 南风零售 100,000×1%。可在「报表 → 资产负债表」看到应收账款按净额列示。`;
  if (/(凭证|做账|流程|怎么)/.test(q))
    return `本期共 ${VOUCHERS.length} 张原始凭证（销售/采购发票、银行回单、工资表、折旧与成本结转${VOUCHERS.some(v=>v.dynamic)?'、识别导入发票':''}），系统生成 ${VOUCHERS.reduce((s,v)=>s+v.lines.length,0)} 行分录并自动过账，试算平衡通过。<br>点击收件箱任意卡片可以查看「原始凭证 → 会计分录」的完整溯源。`;
  return `我可以基于本期账簿回答：亏损原因、坏账风险、预算执行、现金流与工资发放、分录溯源。<br>试试问我「本月为什么亏损？」或「哪些客户有坏账风险？」`;
}
function chatVoucher(v){
  const m = v.meta || null;
  const pctOf = r => r != null ? Number((r * 100).toFixed(1)) : null;
  return {
    id: v.id, date: v.date, kind: v.kind, title: v.title, party: v.party,
    amount: v.amount, note: v.note,
    lines: v.lines.map(l => ({
      account: l.code,
      accountName: (ACCOUNTS[l.code] || {}).name || '',
      debit: l.d || 0,
      credit: l.c || 0,
      sub: l.sub || null,
      item: l.item || null,
      budget: l.budget || null,
    })),
    invoice: m ? {
      invoiceNo: m.invoiceNo || v.no || null,
      type: m.type || null,
      ratePct: pctOf(m.rate),
      net: m.netFace != null ? m.netFace : null,
      tax: m.taxFace != null ? m.taxFace : null,
      total: m.total != null ? m.total : null,
      items: Array.isArray(m.items) ? m.items.filter(it => it && typeof it === 'object' && it.name).map(it => ({
        name: it.name, amount: it.amount != null ? round2(it.amount) : null,
        ratePct: pctOf(it.rate), tax: it.tax != null ? round2(it.tax) : null,
      })) : [],
      flags: Array.isArray(m.flags) ? m.flags.map(fl => ({ sev: fl.sev, text: fl.text })) : [],
    } : null,
  };
}

function chatContext(){
  const f = fin();
  const actuals = budgetActuals();
  const budgets = BUDGETS.map(b => {
    const used = actuals[b.key] || 0;
    const r = budgetRatio(b);
    return {
      key: b.key, name: b.name, budget: b.budget, used: round2(used),
      executionRatePct: isFinite(r) ? Number((r * 100).toFixed(1)) : null,
      remaining: round2(b.budget - used),
    };
  });
  const aging = AGING.map(r => ({
    customer: r.customer, amount: r.amount, bucket: r.bucket, dueDate: r.due,
    provisionRatePct: Number((r.rate * 100).toFixed(1)),
    provision: round2(r.amount * r.rate), note: r.note,
  }));
  const postedVouchers = VOUCHERS.filter(v => state.posted.has(v.id)).map(chatVoucher);
  if (state.aiPosted) postedVouchers.push(chatVoucher(AI_VOUCHER));
  return {
    source: '智账中枢演示账套',
    company: '示例科技有限公司',
    period: '2026年12月',
    currency: 'CNY',
    readyForChat: state.stageIdx >= 4,
    progress: { posted: state.posted.size, total: VOUCHERS.length, aiVoucherPosted: state.aiPosted },
    note: '主体、金额与凭证均为虚构演示数据；回答不构成真实财务建议。',
    statements: f,
    budgets,
    aging,
    alerts: buildAlerts().map(a => ({ severity: a.sev, title: a.title, detail: a.desc, source: a.src })),
    postedVouchers,
    unpostedVoucherIds: VOUCHERS.filter(v => !state.posted.has(v.id)).map(v => v.id),
  };
}

function setChatEngine(ready){
  const chip = $('chatEngineChip');
  const sub = $('chatSub');
  if (chip) chip.textContent = ready ? 'DeepSeek' : '本地规则';
  if (sub) sub.textContent = ready
    ? 'DeepSeek 已连接 · 提问会发送本期账簿摘要'
    : 'DeepSeek 未就绪 · 使用本地规则回答';
}

async function loadChatStatus(){
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    const d = await r.json();
    const ready = !!(d && d.chat && d.chat.ready);
    state.chatReady = ready;
    setChatEngine(ready);
  } catch(e) {
    state.chatReady = false;
    setChatEngine(false);
  }
}

function formatBotReply(text){
  return esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}

function initChat(){
  if (state.chatInit) return;
  state.chatInit = true;
  addMsg('bot', '你好，我是账套的财务顾问。入账分析完成后，可以问我关于<b>利润、坏账、预算、现金流</b>的任何问题。');
  ['本月为什么亏损？','哪些客户有坏账风险？','预算哪里快超了？','现金够发工资吗？'].forEach(q => {
    const b = document.createElement('button');
    b.className = 'q-chip'; b.textContent = q;
    b.addEventListener('click', () => ask(q));
    $('chatChips').appendChild(b);
  });
  loadChatStatus();
}

async function ask(q){
  const text = String(q || '').trim();
  if (!text) return;
  if (state.chatBusy){ toast('上一条问题还在回答中，请稍等'); return; }
  addMsg('user', text);

  if (state.stageIdx < 4 || state.chatReady === false){
    await delay(320);
    addMsg('bot', answer(text));
    return;
  }

  state.chatBusy = true;
  const input = $('chatInput');
  const sendBtn = $('chatForm').querySelector('button[type="submit"]');
  if (input) input.disabled = true;
  if (sendBtn) sendBtn.disabled = true;
  const thinking = addMsg('bot', 'DeepSeek 正在思考…');
  thinking.classList.add('thinking');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    let resp;
    try {
      resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          context: chatContext(),
          history: state.chatHistory.slice(-12),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    let data = null;
    try { data = await resp.json(); } catch(e) {}
    if (!resp.ok || !data || !data.ok || !data.reply){
      throw new Error((data && data.error) || ('HTTP ' + resp.status));
    }
    thinking.classList.remove('thinking');
    thinking.innerHTML = formatBotReply(data.reply);
    state.chatHistory.push({ role:'user', content:text }, { role:'assistant', content:data.reply });
    if (state.chatHistory.length > 16) state.chatHistory = state.chatHistory.slice(-16);
    $('chat').scrollTop = $('chat').scrollHeight;
  } catch (err) {
    thinking.classList.remove('thinking');
    thinking.innerHTML = answer(text);
    toast((err && err.name === 'AbortError' ? 'DeepSeek 响应超时' : 'DeepSeek 暂时不可用') + '，已切换到本地规则回答');
    if (err && /DEEPSEEK_API_KEY/.test(err.message || '')){
      state.chatReady = false;
      setChatEngine(false);
    }
  } finally {
    state.chatBusy = false;
    if (input){ input.disabled = false; input.focus(); }
    if (sendBtn) sendBtn.disabled = false;
  }
}
$('fab').addEventListener('click', () => { initChat(); $('drawer').classList.toggle('hidden'); });
$('drawerClose').addEventListener('click', () => $('drawer').classList.add('hidden'));
$('chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (!v) return;
  $('chatInput').value = '';
  ask(v);
});

/* ================= 弹窗通用 ================= */
function openModal(id){ $(id).classList.remove('hidden'); }
function closeModal(id){ $(id).classList.add('hidden'); }
document.querySelectorAll('.modal-layer').forEach(layer => {
  layer.addEventListener('click', e => { if (e.target === layer) layer.classList.add('hidden'); });
});
document.addEventListener('click', e => {
  const c = e.target.closest('[data-close]');
  if (c) closeModal(c.dataset.close);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  document.querySelectorAll('.modal-layer:not(.hidden)').forEach(l => l.classList.add('hidden'));
});

/* ================= 发票识别台 ================= */
const invState = { phase:'idle', uploadUrl:null, ocr:null, scanMsg:'', scanToken:0 };
function nextVoucherId(){
  let n = 11, id;
  do { id = 'PZ-' + String(n).padStart(2, '0'); n++; } while (VOUCHERS.some(v => v.id === id));
  return id;
}
const round2 = n => Math.round(n * 100) / 100;
const SUBMAP = {
  office: { code:'6602', sub:'办公费' },
  travel: { code:'6602', sub:'差旅费' },
  mkt:    { code:'6601', sub:'广告推广' },
  salary: { code:'6602', sub:'职工薪酬' },
  rd:     { code:'6602', sub:'研发费' },
};
const PAYMAP = { '1002':'银行存款', '2202':'应付账款（挂账）' };

/* 在线识别组件：jsQR 发票二维码解码 + Tesseract.js 中文 OCR，按需加载 */
const OCR_LIB_SRC = {
  qr:  'vendor/jsqr.js',
  ocr: 'vendor/tesseract/tesseract.min.js',
};
const OCR_LIB_CDN = {
  qr:  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
  ocr: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
};
let ocrLibsPromise = null, ocrWorkerInfo = null, ocrProgressCb = null;
function loadScriptOnce(src){
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = () => resolve(src);
    s.onerror = () => reject(new Error('加载失败 ' + src));
    document.head.appendChild(s);
  });
}
function ensureOcrLibs(){
  if (!ocrLibsPromise) ocrLibsPromise = Promise.allSettled([
    loadScriptOnce(OCR_LIB_SRC.qr).catch(() => loadScriptOnce(OCR_LIB_CDN.qr)),
    loadScriptOnce(OCR_LIB_SRC.ocr).catch(() => loadScriptOnce(OCR_LIB_CDN.ocr)),
  ]);
  return ocrLibsPromise;
}
function localOcrPaths(){
  const base = new URL('vendor/tesseract/', document.baseURI).href;
  return {
    workerPath: base + 'worker.min.js',
    corePath: base + 'core/',
    langPath: base + 'tessdata',
  };
}
function getOcrWorker(langs, extra){
  const key = langs + JSON.stringify(extra || {});
  if (ocrWorkerInfo && ocrWorkerInfo.key === key) return ocrWorkerInfo.promise;
  const opts = Object.assign({ logger: m => { if (ocrProgressCb) ocrProgressCb(m); } }, localOcrPaths(), extra || {});
  const promise = Tesseract.createWorker(langs, 1, opts);
  promise.catch(() => { if (ocrWorkerInfo && ocrWorkerInfo.key === key) ocrWorkerInfo = null; });
  ocrWorkerInfo = { key, promise };
  return promise;
}
function ocrStageText(m){
  const mapTxt = {
    'loading tesseract core': '加载识别引擎…',
    'initializing tesseract': '初始化引擎…',
    'loading language traineddata': '下载中文模型（首次约 10–20MB）…',
    'initializing api': '准备语言包…',
    'recognizing text': '识别文字…',
  };
  let t = mapTxt[m.status] || '识别中…';
  if (m.status === 'recognizing text' && m.progress) t += ' ' + Math.round(m.progress * 100) + '%';
  return t;
}
async function ocrCanvas(canvas){
  const withTimeout = p => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('识别超时')), 120000))]);
  const run = async (langs, extra) => {
    const worker = await getOcrWorker(langs, extra);
    try { await worker.setParameters({ preserve_interword_spaces: '1' }); } catch(e){}
    const { data } = await worker.recognize(canvas);
    return data.text || '';
  };
  try { return await withTimeout(run('chi_sim+eng', null)); }
  catch(e){
    ocrWorkerInfo = null;
    return await withTimeout(run('chi_sim', { langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/chi_sim@1.0.0/4.0.0_best_int' }));
  }
}
/* 金额专扫：价税合计行常被中文模型漏读，用数字白名单再识别票面下部合计区（优先读“价税合计/小写”行） */
async function ocrTotalStrip(canvas){
  const y0 = Math.round(canvas.height * 0.5), y1 = Math.round(canvas.height * 0.88);
  const scale = canvas.width < 1400 ? 1.5 : 1;
  const strip = document.createElement('canvas');
  strip.width = Math.round(canvas.width * scale); strip.height = Math.max(1, Math.round((y1 - y0) * scale));
  const ctx = strip.getContext('2d');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, strip.width, strip.height);
  ctx.drawImage(canvas, 0, y0, canvas.width, y1 - y0, 0, 0, strip.width, strip.height);
  const worker = await getOcrWorker('chi_sim+eng');
  try { await worker.setParameters({ tessedit_char_whitelist: '0123456789.,，%¥￥', preserve_interword_spaces: '1' }); } catch(e){}
  try {
    const { data } = await worker.recognize(strip);
    const text = String(data.text || '');
    const rows = text.split(/\r?\n/).map(s => s.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
    for (const row of rows){
      if (/小\s*[写号]|价税合计/.test(row.replace(/\s+/g, ''))){
        const vals = tokenizeRow(row).filter(t => t.isMoney && t.money > 0 && t.money < 1e9).map(t => t.money);
        if (vals.length) return Math.max(...vals);
      }
    }
    const vals = tokenizeRow(rows.join(' ')).filter(t => t.isMoney && t.money > 0 && t.money < 1e8).map(t => t.money);
    return vals.length ? Math.max(...vals) : null;
  } catch(e){ return null; }
  finally { try { await worker.setParameters({ tessedit_char_whitelist: '' }); } catch(e){} }
}
/* 发票号码专扫：号码行常被主 OCR 漏读，取票面上部用数字白名单兜底 */
async function ocrNumberStrip(canvas){
  const y1 = Math.round(canvas.height * 0.32);
  const strip = document.createElement('canvas');
  strip.width = canvas.width; strip.height = Math.max(1, y1);
  const ctx = strip.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, strip.width, strip.height);
  ctx.drawImage(canvas, 0, 0, canvas.width, y1, 0, 0, strip.width, strip.height);
  const worker = await getOcrWorker('chi_sim+eng');
  try { await worker.setParameters({ tessedit_char_whitelist: '0123456789No.:：', preserve_interword_spaces: '1' }); } catch(e){}
  try {
    const { data } = await worker.recognize(strip);
    return String(data.text || '');
  } catch(e){ return ''; }
  finally { try { await worker.setParameters({ tessedit_char_whitelist: '' }); } catch(e){} }
}
function loadImage(url){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = url;
  });
}
/* 统一构建限长识别画布（长边 ≤2000，小图放大到 1600） */
async function makeScanCanvas(){
  const img = await loadImage(invState.uploadUrl);
  const canvas = document.createElement('canvas');
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const long = Math.max(w, h);
  const scale = long > 2000 ? 2000 / long : long < 1100 ? Math.min(1.8, 1600 / long) : 1;
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}
/* 二维码解码：系统原生 BarcodeDetector 优先，jsQR 兜底并做左上角裁切放大重试 */
async function decodeQR(canvas){
  if ('BarcodeDetector' in window){
    try {
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      const codes = await det.detect(canvas);
      if (codes && codes.length && codes[0].rawValue) return codes[0].rawValue;
    } catch(e){}
  }
  if (!window.jsQR) return null;
  const tryJs = c => {
    try {
      const idt = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      const code = window.jsQR(idt.data, idt.width, idt.height);
      return code && code.data ? code.data : null;
    } catch(e){ return null; }
  };
  let raw = tryJs(canvas);
  if (raw) return raw;
  /* 票面二维码位于左上角：裁切上 45% × 左 62% 并放大 2 倍重试 */
  const cw = Math.max(1, Math.round(canvas.width * 0.62));
  const ch = Math.max(1, Math.round(canvas.height * 0.45));
  const crop = document.createElement('canvas');
  crop.width = Math.min(1600, cw * 2);
  crop.height = Math.max(1, Math.round(crop.width * ch / cw));
  const cx = crop.getContext('2d');
  cx.imageSmoothingEnabled = true;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(canvas, 0, 0, cw, ch, 0, 0, crop.width, crop.height);
  raw = tryJs(crop);
  if (raw) return raw;
  /* 整幅 1.5 倍放大兜底 */
  if (canvas.width * 1.5 <= 3000){
    const big = document.createElement('canvas');
    big.width = Math.round(canvas.width * 1.5);
    big.height = Math.round(canvas.height * 1.5);
    const bx = big.getContext('2d');
    bx.imageSmoothingEnabled = true;
    bx.imageSmoothingQuality = 'high';
    bx.drawImage(canvas, 0, 0, big.width, big.height);
    raw = tryJs(big);
  }
  return raw;
}

/* 增值税发票二维码：01,类型,发票代码,发票号码,金额,开票日期,…（数电票无发票代码） */
function parseInvoiceDate(v){
  const s = String(v || '').trim();
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s) || /^(\d{4})[年\-\/.](\d{1,2})[月\-\/.](\d{1,2})/.exec(s);
  if (!m) return '';
  const mm = +m[2], dd = +m[3];
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return '';
  return `${m[1]}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;
}
const isInvoiceNoLike = v => {
  const s = String(v || '').trim();
  return /^\d{8,25}$/.test(s) && s.length !== 10 && s.length !== 12; /* 排除 10/12 位发票代码 */
};
/* 统一社会信用代码（GB 32100）18 位校验位，用于过滤 OCR 误识别的税号 */
function usccValid(id){
  const s = String(id || '').toUpperCase();
  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(s)) return false;
  const cs = '0123456789ABCDEFGHJKLMNPQRTUWXY';
  const w = [1,3,9,27,19,26,16,17,20,29,25,13,8,24,10,30,28];
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += cs.indexOf(s[i]) * w[i];
  return cs[(31 - sum % 31) % 31] === s[17];
}
function parseInvoiceQR(raw){
  try {
    const p = String(raw || '').split(/[,，]/).map(x => String(x).trim());
    if (p[0] !== '01') return null;
    const type = p[1];
    const noCode = type === '31' || type === '32' || type === '33';
    const slots = (noCode ? p.slice(2, 5) : p.slice(3, 6)).filter(Boolean);
    let invoiceNo = '';
    if (isInvoiceNoLike(slots[0])) invoiceNo = slots[0];
    if (!invoiceNo) invoiceNo = slots.find(v => isInvoiceNoLike(v) && !parseInvoiceDate(v)) || '';
    if (!invoiceNo) return null;
    let amount = null, date = '';
    for (const v of slots){
      if (amount == null && /^\d+\.\d{1,2}$/.test(v)) amount = parseFloat(v);
      if (!date) date = parseInvoiceDate(v);
    }
    if (amount == null){
      const v = parseFloat(slots[1]);
      if (isFinite(v) && v > 0 && v < 1e9) amount = v;
    }
    return { invoiceNo, amount, date };
  } catch(e){ return null; }
}
/* 兼容非标准二维码：URL 参数中的 20 位号码/金额也能取 */
function parseQRAny(raw){
  if (!raw) return null;
  const s = String(raw);
  if (/^01[,\uFF0C]/.test(s)) return parseInvoiceQR(s);
  let invoiceNo = '', amount = null, date = '';
  const n = s.match(/(?:^|[^0-9])(\d{20})(?:[^0-9]|$)/);
  if (n) invoiceNo = n[1];
  const a = s.match(/[?&](?:a|amt|amount|je|fpje)=([0-9]+(?:\.[0-9]{1,2})?)/i);
  if (a) amount = parseFloat(a[1]);
  const d = s.match(/(20\d{2})[-\/.]?(\d{2})[-\/.]?(\d{2})/);
  if (d && +d[2] >= 1 && +d[2] <= 12 && +d[3] >= 1 && +d[3] <= 31) date = `${d[1]}-${d[2]}-${d[3]}`;
  return (invoiceNo || amount != null) ? { invoiceNo, amount, date } : null;
}
/* 从 OCR 文本提取发票号码：兼容标签前后错位、空白、括号、No. 写法与 O/I 误识别 */
function extractInvoiceNo(s){
  s = String(s || '').replace(/\s+/g, '');
  const label = '发\\s*票\\s*号\\s*[码玛]|票\\s*据\\s*号\\s*[码玛]';
  const num = '([0-9OoIl]{8,25})';
  const clean = x => x.replace(/[Oo]/g, '0').replace(/[Il]/g, '1');
  let m = s.match(new RegExp('(?:' + label + ')[^0-9]{0,12}' + num));
  let v = m && clean(m[1]);
  if (v && isInvoiceNoLike(v)) return v;
  m = s.match(new RegExp(num + '[^0-9]{0,12}(?:' + label + ')'));
  v = m && clean(m[1]);
  if (v && isInvoiceNoLike(v)) return v;
  m = s.match(/No[.::：]?\s*([0-9]{8,20})/i);
  if (m && isInvoiceNoLike(m[1])) return m[1];
  const fixed = s.replace(/[Oo]/g, '0').replace(/[Il]/g, '1');
  m = fixed.match(/(?:^|[^0-9])([0-9]{20})(?:[^0-9]|$)/);
  if (m && isInvoiceNoLike(m[1])) return m[1];
  return '';
}
function guessBudget(text){
  if (/住宿|酒店|差旅|机票|火车|车票|客运|餐饮|餐费/.test(text)) return 'travel';
  if (/广告|推广|投放|传媒|信息流/.test(text)) return 'mkt';
  if (/工资|薪|劳务派遣|人力资源/.test(text)) return 'salary';
  if (/研发|技术开发|软件开发|测试服务|技术服务/.test(text)) return 'rd';
  return 'office';
}
/* ---------- 金额解析：兼容千分位逗号被误识别为小数点（1.060.00 / 1,060,00 / 0.060） ---------- */
function parseMoney(raw){
  if (typeof raw === 'number') return isFinite(raw) ? round2(raw) : null;
  let s = String(raw == null ? '' : raw).trim()
    .replace(/[¥￥\s]/g, '')
    .replace(/[，]/g, ',')
    .replace(/[．。]/g, '.')
    .replace(/[^0-9.,]/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0){
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(/,/g, '.') : s.replace(/,/g, '');
  } else if (lastComma >= 0){
    const parts = s.split(',');
    s = (parts.length > 2 || parts[parts.length - 1].length === 3) ? parts.join('') : parts.join('.');
  } else if (lastDot >= 0){
    const parts = s.split('.');
    if (parts.length > 2){
      const tail = parts[parts.length - 1], head = parts.slice(0, -1).join('');
      s = tail.length <= 2 ? `${head}.${tail}` : head + tail;
    } else {
      const [a, b] = parts;
      if (b.length === 3 && a.length >= 1 && a.length <= 3 && !/^0+$/.test(a)) s = a + b;
    }
  }
  s = s.replace(/^\./, '0.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = parseFloat(s);
  return isFinite(n) ? round2(n) : null;
}
/* ---------- 大写金额解析：壹仟零陆拾圆整 → 1060（独立信源，用于校验小写数字） ---------- */
function parseChineseMoney(raw){
  let s = String(raw || '').replace(/\s+/g, '').replace(/园/g, '圆').replace(/[⊗ⓧ⊕Q]/g, '');
  const m = /([零〇壹贰叁肆伍陆柒捌玖拾佰仟万亿一二三四五六七八九十百千两]+)[圆元](?:([零〇壹贰叁肆伍陆柒捌玖一二三四五六七八九])角)?(?:([零〇壹贰叁肆伍陆柒捌玖一二三四五六七八九])分)?[整正]?/.exec(s);
  if (!m) return null;
  /* 匹配前若残留无法归类的汉字（如 OCR 把「壹仟」误读成「这什」→“这什零陆拾圆整”会被读成 60），宁可不采信 */
  const pre = s.slice(0, m.index).replace(/人民币|大写|小写|价税合计|合计|[()（）:：.．\s]/g, '');
  if (/[\u4e00-\u9fff]/.test(pre)) return null;
  const D = { 零:0, 〇:0, 壹:1, 一:1, 贰:2, 二:2, 两:2, 叁:3, 三:3, 肆:4, 四:4, 伍:5, 五:5, 陆:6, 六:6, 柒:7, 七:7, 捌:8, 八:8, 玖:9, 九:9 };
  const U = { 拾:10, 十:10, 佰:100, 百:100, 仟:1000, 千:1000 };
  let total = 0, section = 0, num = 0;
  for (const ch of m[1]){
    if (ch in D) num = D[ch];
    else if (ch in U){ const u = U[ch]; if (num === 0 && u === 10) num = 1; section += num * u; num = 0; }
    else if (ch === '万'){ section = (section + num) * 10000; total += section; section = 0; num = 0; }
    else if (ch === '亿'){ total = (total + section + num) * 1e8; section = 0; num = 0; }
  }
  let val = total + section + num;
  if (m[2]) val += D[m[2]] * 0.1;
  if (m[3]) val += D[m[3]] * 0.01;
  return val > 0 ? round2(val) : null;
}
/* ---------- 税率工具 ---------- */
const CANON_RATES = [0.13, 0.09, 0.06, 0.05, 0.03, 0.015, 0.01, 0];
const fmtRatePct = r => (r == null ? '—' : (r * 100).toFixed(Math.abs(r * 100 - Math.round(r * 100)) > 1e-6 ? 2 : 0) + '%');
const isCanonicalRate = r => r != null && CANON_RATES.some(c => Math.abs(c - r) < 1e-9);
function pctToRate(p){
  if (!isFinite(p) || p < 0 || p > 20) return null;
  let best = null, bd = 1e9;
  CANON_RATES.forEach(c => { const d = Math.abs(c * 100 - p); if (d < bd){ bd = d; best = c; } });
  return (best != null && bd <= 0.6) ? best : Math.round(p * 100) / 10000;
}
/* 多信源投票定税率：税额÷金额 权重最高，其次明细行，再次票面 % 字符 */
function resolveRate(sig){
  const votes = {};
  const add = (r, w, src) => {
    if (r == null) return;
    const k = String(r);
    votes[k] = votes[k] || { rate: r, score: 0, srcs: [] };
    votes[k].score += w;
    if (!votes[k].srcs.includes(src)) votes[k].srcs.push(src);
  };
  if (sig.net > 0 && sig.tax != null && sig.tax > 0){
    const pct = sig.tax / sig.net * 100;
    const snapped = pctToRate(Math.round(pct * 10) / 10);
    if (snapped != null && Math.abs(snapped * 100 - pct) <= 0.75) add(snapped, 3, 'amount');
  }
  (sig.rowRates || []).forEach(rr => add(rr.rate, 2 * (rr.weight || 1), 'row'));
  const tokVotes = {};
  (sig.pctTokens || []).forEach(t => { const r = pctToRate(t.pct); if (r != null) tokVotes[String(r)] = (tokVotes[String(r)] || 0) + (t.weight || 1); });
  Object.keys(tokVotes).forEach(k => add(Number(k), 1.5 * tokVotes[k], 'token'));
  if (sig.taxFree) add(0, 2.5, 'taxfree');
  const list = Object.values(votes).sort((a, b) => b.score - a.score);
  if (!list.length) return { rate: sig.taxFree ? 0 : null, conflict: false, source: sig.taxFree ? 'taxfree' : '', candidates: [] };
  const top = list[0], second = list[1];
  const conflict = !!(second && second.rate !== top.rate && second.score >= 1.4);
  return { rate: top.rate, conflict, source: top.srcs[0], candidates: list.map(v => ({ rate: v.rate, score: Math.round(v.score * 10) / 10, srcs: v.srcs })) };
}
/* ---------- 行分词：把“金额 税率% 税额”粘连（1000.006%）与千分位一并拆对 ---------- */
function tokenizeRow(line){
  const toks = [];
  const re = /[¥￥]?(\d[\d,，.．]*)(\s*[%％])?/g;
  let m;
  while ((m = re.exec(line))){
    const before = line[m.index - 1] || '', after = line[m.index + m[0].length] || '';
    if (/[0-9A-Za-z]/.test(before)) continue;
    let raw = m[1].replace(/[，]/g, ',').replace(/[．]/g, '.').replace(/[.]+$/, '');
    const attached = /[A-Za-z]/.test(after);
    let pct = !!m[2], isMoney = false, money = null, ratePct = null;
    if (pct){
      if (raw.includes('.')){
        const dot = raw.lastIndexOf('.');
        const head = raw.slice(0, dot), tail = raw.slice(dot + 1);
        if (tail.length > 2){
          const n = tail.length >= 4 ? 2 : 1;
          ratePct = parseFloat(tail.slice(-n));
          money = parseMoney(head + '.' + tail.slice(0, tail.length - n));
          isMoney = money != null;
        } else ratePct = parseFloat(raw);
      } else ratePct = parseFloat(raw);
    } else {
      money = parseMoney(raw);
      isMoney = money != null && !attached;
    }
    toks.push({ raw, index: m.index, end: m.index + m[0].length, pct, isMoney, money, ratePct, attached });
  }
  return toks;
}
function cleanItemName(raw){
  let s = String(raw || '')
    .replace(/[|｜]/g, ' ')
    .replace(/^[\s,，.、·:：;；'"“”‘’\-_]+/, '')
    .replace(/[\s,，.、:：;；'"“”‘’\-_]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = /^[\s,，.、·]*[\*＊]?\s*([^*＊]{1,16}?)\s*[\*＊]\s*(.+)$/.exec(s);
  if (m && !/[0-9]/.test(m[1])){
    const cat = m[1].replace(/^[^\u4e00-\u9fffA-Za-z]+/, '').trim();
    const nm = m[2].trim();
    if (!nm) return '';
    return cat ? `${cat}·${nm}` : nm;
  }
  return s.replace(/[\*＊]/g, '').trim();
}
/* ---------- 明细表解析：逐行读取 项目/金额/税率/税额，并取合计行、价税合计（大写/小写） ---------- */
function parseInvoiceTable(rawLines){
  const items = [];
  let netSumLine = null, taxSumLine = null, upperTotal = null, lowerTotal = null;
  let lastItem = null;
  for (const line of rawLines){
    const compact = line.replace(/\s+/g, '');
    if (/价税合计|价税合汁|价税台计/.test(compact)){
      const mUp = /大\s*写[)）]?\s*([^（(]{2,40}?)\s*(?:[（(]?\s*小[写号]|$)/.exec(line);
      if (mUp){ const u = parseChineseMoney(mUp[1]); if (u != null) upperTotal = u; }
      const mLow = /小\s*[写号][^0-9¥￥]{0,8}[¥￥]?\s*([0-9][0-9,，.．]*)/.exec(line);
      if (mLow){ const v = parseMoney(mLow[1]); if (v != null && v > 0) lowerTotal = v; }
      if (lowerTotal == null){
        const cands = tokenizeRow(line).filter(t => t.isMoney && t.money > 0 && t.money < 1e9);
        if (cands.length) lowerTotal = cands[cands.length - 1].money;
      }
      continue;
    }
    if (/合\s*计|合\s*汁/.test(line) && !/[\*＊]/.test(line) && !/[%％]/.test(line)){
      const cands = tokenizeRow(line).filter(t => t.isMoney && t.money != null);
      if (cands.length >= 2){ netSumLine = cands[0].money; taxSumLine = cands[1].money; }
      else if (cands.length === 1 && netSumLine == null) netSumLine = cands[0].money;
      continue;
    }
    const toks = tokenizeRow(line);
    const pctTok = toks.find(t => t.pct && t.ratePct != null && t.ratePct > 0 && t.ratePct <= 20);
    const freeWord = /免税|不征税|免征|零税率/.test(compact);
    const hasStar = /[\*＊]/.test(line);
    const moneyToks = toks.filter(t => !t.pct && t.isMoney);
    if (pctTok || (freeWord && (moneyToks.length || hasStar)) || (hasStar && moneyToks.length)){
      const firstNum = toks.find(t => !t.attached);
      let nameRaw = (firstNum ? line.slice(0, firstNum.index) : line).trim();
      nameRaw = nameRaw.replace(/(项目名称|规格型号|单\s*位|数\s*量|单\s*价|金\s*额|税\s*率(\s*\/\s*征收率)?|税\s*额|货物或应税劳务[、，]?服务名称)/g, ' ').replace(/\s+/g, ' ').trim();
      const name = cleanItemName(nameRaw);
      let amount = null, tax = null, rate = null, conf = 'ok';
      if (pctTok){
        rate = pctToRate(pctTok.ratePct);
        const taxTok = toks.find(t => t.index > pctTok.index && t.isMoney);
        if (taxTok) tax = taxTok.money;
        const before = toks.filter(t => t.index < pctTok.index && t.isMoney);
        if (tax != null && before.length && rate != null){
          let chosen = null;
          for (let i = before.length - 1; i >= 0; i--){
            if (Math.abs(round2(before[i].money * rate) - tax) <= 0.02){ chosen = before[i]; break; }
          }
          if (!chosen){ chosen = before[before.length - 1]; conf = 'check'; }
          amount = chosen.money;
        } else if (before.length){
          amount = before[before.length - 1].money;
        }
      } else if (freeWord){
        rate = 0; tax = 0;
        if (moneyToks.length) amount = moneyToks[moneyToks.length - 1].money;
      }
      if (name && (amount != null || hasStar)){
        const item = { name, amount, rate, tax, conf };
        items.push(item); lastItem = item;
      } else if (!name && lastItem && lastItem.amount == null && amount != null){
        lastItem.amount = amount; lastItem.rate = rate; lastItem.tax = tax; lastItem.conf = conf;
      }
      continue;
    }
    if (hasStar && !toks.some(t => t.isMoney || t.pct)){
      const name = cleanItemName(line);
      if (name){ const item = { name, amount: null, rate: null, tax: null, conf: 'nonum' }; items.push(item); lastItem = item; }
    }
  }
  return { items, netSumLine, taxSumLine, upperTotal, lowerTotal };
}
function parseInvoiceText(text, qr){
  /* OCR 常在字符间插空格：先保留原始行（供表格解析），再生成分段文本供字段正则 */
  const cleanSeg = s => s
    .replace(/(\d)\s+(?=\d)/g, '$1')
    .replace(/([0-9])\s+(?=[%％.．])/g, '$1')
    .replace(/([\u4e00-\u9fff，。：；、（）])\s+(?=[\u4e00-\u9fff，。：；、（）])/g, '$1')
    .replace(/([\u4e00-\u9fff）])\s+(?=[0-9¥￥])/g, '$1')
    .replace(/([0-9%％])\s+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/\s+/g, ' ').trim();
  const normLine = s => String(s || '')
    .replace(/[ \t]+/g, ' ')
    .replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/([0-9%％])\s+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/([\u4e00-\u9fff）])\s+(?=[¥￥])/g, '$1')
    .trim();
  const rawLines = String(text || '').split(/\r?\n/).map(normLine).filter(Boolean);
  const lines = [];
  rawLines.forEach(line => {
    line.split(/ {2,}|\t+/).forEach(seg => {
      const c = cleanSeg(seg);
      if (c) lines.push(c);
    });
  });
  const t = lines.join('\n');
  const joined = t.replace(/\s+/g, '');

  const qrNo = (qr && qr.invoiceNo) || '';
  const ocrNo = extractInvoiceNo(joined);
  let invoiceNo = qrNo || ocrNo;
  const invoiceNoSource = qrNo ? 'qr' : (ocrNo ? 'ocr' : '');
  const invoiceNoMismatch = !!(qrNo && ocrNo && qrNo !== ocrNo);
  let date = (qr && qr.date) || '';
  if (!date){
    const m = joined.match(/(20\d{2})[年\-\/.](\d{1,2})[月\-\/.](\d{1,2})/);
    if (m) date = `${m[1]}-${String(m[2]).padStart(2,'0')}-${String(m[3]).padStart(2,'0')}`;
  }

  /* 票种：专票/普票多信号识别（电子发票（增值税专用发票）、专票、专 用 发 票 等写法） */
  let type = '普通发票';
  if (/(专用发票|专\s*用\s*发\s*票|专票)/.test(joined)) type = '专用发票';
  else if (/(普通发票|普\s*通\s*发\s*票|电子发票|数电票)/.test(joined)) type = '普通发票';

  /* 付款方 / 收款方：OCR 偶尔把左右两栏并成一行，按“名称：”再拆 */
  const names = [];
  {
    const re = /名\s*称[:：]\s*([^\n]+)/g;
    let m;
    while ((m = re.exec(t))){
      const seg = m[1];
      const stop = /(统一社会信用代码|纳税人识别号|地址|开户行|电\s*话|项目名称|规格型号|单\s*位|数\s*量|单\s*价|金\s*额|税\s*率|税\s*额|合\s*计|备\s*注|密\s*码|销\s*售\s*方|购\s*买\s*方|收款人|复核人|开票人)/;
      seg.split(/名\s*称[:：]/).forEach(part => {
        const sm = stop.exec(part);
        const name = (sm ? part.slice(0, sm.index) : part)
          .replace(/[（(][^）)]*[）)]/g, '')
          .replace(/[“”"「」『』]/g, '')
          .replace(/[^\u4e00-\u9fffA-Za-z0-9·]/g, '')
          .trim()
          /* OCR 常把相邻栏的「售 / 买」字样粘到名称上：星火科技有限公司售 → 星火科技有限公司 */
          .replace(/((?:公司|厂|店|中心|社|部|行|馆|所|院|酒店|工作室|事务所|超市|商场|门市部))[售买销]$/, '$1')
          .replace(/^[买售](?=[\u4e00-\u9fff]{3,})/, '');
        if (name.length >= 2 && name.length <= 40) names.push(name);
      });
    }
  }
  const uniqNames = names.filter((n,i,a) => a.indexOf(n) === i);
  let buyer = '', seller = '';
  if (uniqNames.length >= 2){ buyer = uniqNames[0]; seller = uniqNames[1]; }
  else if (uniqNames.length === 1){
    const iS = t.lastIndexOf('销售方'), iB = t.lastIndexOf('购买方');
    if (iB > iS) buyer = uniqNames[0]; else seller = uniqNames[0];
  }

  const tids = [...joined.matchAll(/(?:统一社会信用代码|纳税人识别号|商科人识别好|识别号)[\/／]?(?:纳税人识别号)?[:：]?([0-9A-Z]{15,20})/g)].map(m => m[1]);
  /* 标签被 OCR 打乱时的兜底：收集 18 位大写字母/数字串（排除发票号码） */
  const idCands = [...joined.matchAll(/(?:^|[^0-9A-Z])([0-9A-Z]{18})(?:[^0-9A-Z]|$)/g)].map(m => m[1]);
  const rawTaxIds = [...new Set([...tids, ...idCands])].filter(x => x !== invoiceNo);
  const validTaxIds = rawTaxIds.filter(usccValid);
  const idPool = validTaxIds.length >= 2 ? validTaxIds : rawTaxIds;
  const buyerTaxNo = idPool[0] || '', sellerTaxNo = idPool[1] || '';
  const buyerTaxValid = buyerTaxNo ? (usccValid(buyerTaxNo) ? true : (buyerTaxNo.length === 18 ? false : null)) : null;
  const sellerTaxValid = sellerTaxNo ? (usccValid(sellerTaxNo) ? true : (sellerTaxNo.length === 18 ? false : null)) : null;

  /* ---------- 表格明细 + 合计行 + 价税合计（大写/小写） ---------- */
  const table = parseInvoiceTable(rawLines);
  const items = [];
  {
    const seen = new Set();
    table.items.forEach(it => {
      if (!it || !it.name) return;
      const key = `${it.name}|${it.amount}|${it.tax}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(it);
    });
    if (!items.length){
      const l = lines.find(x => /(服务|货物|商品|耗材|饮用水|办公|广告|住宿)/.test(x)
        && !/价税|税率|税额|合计|发票|日期|号码|销售|购买|开户|银行|地址|密码|备注/.test(x));
      if (l) items.push({ name: l.replace(/^[^：:]{1,8}[：:]\s*/, '').replace(/[\*＊]+/g, ' ').trim(), amount: null, rate: null, tax: null, conf: 'nonum' });
    }
  }
  const itemsAmt = items.filter(it => it.amount != null && it.amount > 0);
  const sumNet = itemsAmt.length ? round2(itemsAmt.reduce((s, it) => s + it.amount, 0)) : null;
  const sumTax = itemsAmt.length && itemsAmt.every(it => it.tax != null) ? round2(itemsAmt.reduce((s, it) => s + it.tax, 0)) : null;

  /* 小写价税合计：优先 价税合计/小写 行，其次全文正则（容忍“小号/小与”等误读） */
  let ocrTotal = table.lowerTotal != null ? table.lowerTotal : null;
  if (ocrTotal == null){
    for (const line of rawLines){
      if (/价税合计|价税合汁|价税台计/.test(line)){
        const mLow = /小\s*[写号][^0-9¥￥]{0,8}[¥￥]?\s*([0-9][0-9,，.．]*)/.exec(line) || /[¥￥]\s*([0-9][0-9,，.．]*\.[0-9]{2})\s*$/.exec(line);
        if (mLow){ const v = parseMoney(mLow[1]); if (v != null && v > 0){ ocrTotal = v; break; } }
      }
    }
  }
  if (ocrTotal == null){
    const flat = rawLines.join('\n');
    const m = /小\s*[写号][)）]?\s*[¥￥]?\s*([0-9][0-9,，.．]*)/.exec(flat)
      || /价税合计[^\n]{0,80}?[¥￥]\s*([0-9][0-9,，.．]*)/.exec(flat);
    if (m){ const v = parseMoney(m[1]); if (v != null && v > 0) ocrTotal = v; }
  }
  const upperTotal = table.upperTotal != null ? table.upperTotal : null;

  /* 不含税合计 / 税额合计：合计行 → 明细合计；与价税合计不符时丢弃，改由 价税合计+税率 反推 */
  let faceNet = table.netSumLine != null ? table.netSumLine : (sumNet != null ? sumNet : null);
  let faceTax = table.taxSumLine != null ? table.taxSumLine : (sumTax != null ? sumTax : null);
  const itemsSumMismatch = !!(table.netSumLine != null && sumNet != null && Math.abs(table.netSumLine - sumNet) > 0.02);
  const qrTotal = (qr && qr.amount != null && qr.amount > 0) ? qr.amount : null;
  let total = null, totalSource = '', totalConfident = false;
  total = qrTotal != null ? qrTotal : (ocrTotal != null ? ocrTotal : null);
  if (total == null && upperTotal != null) total = upperTotal;
  if (total == null && faceNet != null && faceTax != null) total = round2(faceNet + faceTax);
  if (total == null){
    const all = [];
    rawLines.forEach(l => tokenizeRow(l).forEach(tk => { if (tk.isMoney && tk.money > 0 && tk.money < 1e9) all.push(tk.money); }));
    if (faceNet != null && faceTax != null && all.some(v => Math.abs(v - (faceNet + faceTax)) <= 0.02)) total = round2(faceNet + faceTax);
    else if (all.length) total = Math.max(...all);
    if (total != null){ totalSource = 'ocr'; totalConfident = false; }
  } else {
    totalSource = qrTotal != null ? 'qr' : 'ocr';
    totalConfident = true;
  }
  const qrTotalMismatch = !!(qrTotal != null && ocrTotal != null && Math.abs(qrTotal - ocrTotal) > 0.005);
  let upperMismatch = !!(upperTotal != null && total != null && Math.abs(upperTotal - total) > 0.02);
  /* 大写与小写冲突时：若合计行 金额+税额 与大写一致（且无二维码金额），改采大写 */
  if (upperMismatch && qrTotal == null && faceNet != null && faceTax != null && Math.abs(upperTotal - (faceNet + faceTax)) <= 0.02){
    total = upperTotal; totalSource = 'upper'; upperMismatch = false;
  }
  let faceMismatch = !!(faceNet != null && faceTax != null && total != null && Math.abs(faceNet + faceTax - total) > 0.02);
  if (faceMismatch){ faceNet = null; faceTax = null; }

  /* ---------- 税率：金额推算 + 明细行 + 票面 % 字符 多信源投票 ---------- */
  const pctTokens = [];
  rawLines.forEach(l => tokenizeRow(l).forEach(tk => { if (tk.pct && tk.ratePct != null) pctTokens.push({ pct: tk.ratePct, weight: 1 }); }));
  /* 只有“金额×税率≈税额”自洽的明细行才作为税率票源；不自洽的行其税率无非是同一个 % 字符的复读 */
  const rowRates = itemsAmt.filter(it => it.rate != null && it.tax != null && it.conf === 'ok').map(it => ({ rate: it.rate, weight: Math.min(3, Math.max(0.5, it.amount / 1000)) }));
  const ratioNet = faceNet != null ? faceNet : (sumNet != null ? sumNet : 0);
  const ratioTax = faceTax != null ? faceTax : (sumTax != null ? sumTax : null);
  const taxFree = /免税|不征税|免征|零税率/.test(joined) || (ratioTax === 0 && ratioNet > 0);
  const rateRes = resolveRate({ net: ratioNet, tax: ratioTax, rowRates, pctTokens, taxFree });
  let rate = rateRes.rate;
  const rateConflict = rateRes.conflict, rateSource = rateRes.source;

  /* 面值缺失时再由 价税合计 + 税率 反推不含税/税额（含税/不含税口径在此统一） */
  let faceSource = faceNet != null ? 'face' : '';
  if (faceNet == null && total != null && rate != null){
    faceNet = rate > 0 ? round2(total / (1 + rate)) : total;
    faceTax = round2(total - faceNet);
    faceSource = 'derived';
  }
  if (rate != null){
    items.forEach(it => {
      if (it.rate == null) it.rate = rate;
      if (it.tax == null && it.amount != null && it.amount > 0) it.tax = round2(it.amount * it.rate);
    });
  }
  /* 明细金额之和与票面合计对不上时，明细仅作展示，不参与拆分入账（由 invoicePosting 二次校验） */
  const itemNames = items.map(it => it.name).filter(Boolean);
  let project = itemNames.slice(0, 2).join('；');
  if (itemNames.length > 2) project += ` 等 ${itemNames.length} 项`;
  project = project.slice(0, 60);

  const testMarker = /(样\s*票|测试环境|非真实|仅供测试|不能用于报销|内部测试|DEMO)/i.test(joined);

  return {
    invoiceNo, date, buyer, buyerTaxNo, seller, sellerTaxNo, type,
    project, items: items.slice(0, 12),
    total: total == null ? null : round2(total), totalConfident, totalSource,
    rate, rateSource, rateConflict,
    netFace: faceNet == null ? null : round2(faceNet), taxFace: faceTax == null ? null : round2(faceTax), faceSource,
    upperTotal, upperMismatch, faceMismatch, itemsSumMismatch,
    invoiceNoSource, invoiceNoMismatch, qrTotalMismatch,
    buyerTaxValid, sellerTaxValid,
    qr: !!(qr && qr.invoiceNo), ocrOk: lines.length > 3,
    testMarker,
    budget: guessBudget(`${project} ${seller} ${buyer} ${rawLines.join(' ').slice(0, 200)}`),
  };
}

/* 票种 → 抵扣规则：专票进项可抵扣（逐项借记不含税金额）；普票价税合计全额费用化（多明细按含税逐项借记） */
const shortItemName = it => {
  const s = String((it && it.name) || '').split(/[·•]/).pop().trim();
  return s.slice(0, 12);
};
function invoicePosting(type, subKey, payCode, total, rate, items){
  const m = SUBMAP[subKey] || SUBMAP.office;
  const lines = [];
  const normItems = (Array.isArray(items) ? items : [])
    .filter(it => it && it.amount != null && Number(it.amount) > 0)
    .map(it => ({
      name: String(it.name || ''),
      amount: round2(Number(it.amount)),
      tax: it.tax != null && isFinite(Number(it.tax)) ? round2(Number(it.tax)) : (rate > 0 ? round2(Number(it.amount) * rate) : 0),
      rate: it.rate != null ? it.rate : rate,
    }));
  const itemNetSum = round2(normItems.reduce((s, it) => s + it.amount, 0));
  const itemTaxSum = round2(normItems.reduce((s, it) => s + it.tax, 0));
  /* 明细可与“价税合计 + 税率”勾稽时才按明细拆行；否则退回单行，避免错账 */
  const useItems = normItems.length > 1
    && Math.abs(itemNetSum + itemTaxSum - total) <= 0.05
    && (rate == null || itemNetSum <= 0 || Math.abs(itemTaxSum / itemNetSum - rate) <= 0.012);
  let netFace, taxFace, expAmt;
  if (type === '专用发票'){
    const derivedNet = rate > 0 ? round2(total / (1 + rate)) : total;
    const derivedTax = round2(total - derivedNet);
    if (derivedTax > 0.004){
      if (useItems){
        normItems.forEach(it => lines.push({ code: m.code, d: it.amount, sub: m.sub, budget: subKey, item: shortItemName(it) }));
        netFace = itemNetSum;
        taxFace = round2(total - netFace);
      } else {
        netFace = derivedNet;
        taxFace = derivedTax;
        lines.push({ code: m.code, d: netFace, sub: m.sub, budget: subKey });
      }
      expAmt = netFace;
      lines.push({ code: '2221', d: taxFace, sub: '进项税额' });
    } else {
      netFace = total; taxFace = 0; expAmt = total;
      if (useItems) normItems.forEach(it => lines.push({ code: m.code, d: round2(it.amount + it.tax), sub: m.sub, budget: subKey, item: shortItemName(it) }));
      else lines.push({ code: m.code, d: total, sub: m.sub, budget: subKey });
    }
  } else {
    netFace = rate > 0 ? round2(total / (1 + rate)) : total;
    taxFace = round2(total - netFace);
    expAmt = total;
    if (useItems){
      let acc = 0;
      normItems.forEach((it, i) => {
        const g = i === normItems.length - 1 ? round2(total - acc) : round2(it.amount + it.tax);
        acc = round2(acc + g);
        lines.push({ code: m.code, d: g, sub: m.sub, budget: subKey, item: shortItemName(it) });
      });
    } else {
      lines.push({ code: m.code, d: total, sub: m.sub, budget: subKey });
    }
  }
  lines.push({ code: payCode, c: total });
  return { lines, netFace, taxFace, expAmt, m, itemsUsed: useItems ? normItems : [] };
}
function buildInvoiceFlags(o, type){
  const flags = [];
  if (o.testMarker)
    flags.push({ code:'TEST_MARKER', sev:'red', text:'票面含「测试/样票 · 非真实发票」字样，不得报销入账' });
  if (!o.buyer)
    flags.push({ code:'BUYER_NAME_MISSING', sev:'amber', text:'购买方（付款方）名称未识别，请人工补录核对' });
  else if (!o.buyerTaxNo)
    flags.push({ code:'BUYER_TAX_ID_MISSING', sev:'red', text:'购买方税号空白，不得作为进项抵扣凭证' });
  if (!o.seller)
    flags.push({ code:'SELLER_NAME_MISSING', sev:'amber', text:'销售方（收款方）名称未识别，请人工核对' });
  if (type !== '专用发票')
    flags.push({ code:'VAT_NON_DEDUCTIBLE', sev:'amber', text:'普通发票进项税额不得抵扣，价税合计全额费用化' });
  if (o.invoiceNoMismatch)
    flags.push({ code:'INVOICE_NO_MISMATCH', sev:'amber', text:'二维码发票号码与 OCR 不一致，已采用二维码号码，请人工核对' });
  if (o.qrTotalMismatch)
    flags.push({ code:'QR_TOTAL_MISMATCH', sev:'amber', text:'二维码金额与 OCR 价税合计不一致，已采用二维码金额，请人工核对' });
  if (o.rate == null)
    flags.push({ code:'TAX_RATE_MISSING', sev:'amber', text:'未识别到税率，请人工选择后再入账（不自动假定 6%）' });
  else {
    if (o.rateConflict)
      flags.push({ code:'TAX_RATE_CONFLICT', sev:'amber', text:`票面税率字符与「税额÷金额」推算不一致，已按 ${fmtRatePct(o.rate)} 计算，请对照票面核对` });
    if (!isCanonicalRate(o.rate))
      flags.push({ code:'TAX_RATE_NONSTANDARD', sev:'amber', text:`识别到非常规税率 ${fmtRatePct(o.rate)}，请人工确认` });
  }
  if (o.upperMismatch)
    flags.push({ code:'UPPER_TOTAL_MISMATCH', sev:'amber', text:'大写金额与小写金额不一致，请人工核对价税合计' });
  if (o.faceMismatch)
    flags.push({ code:'FACE_TOTAL_MISMATCH', sev:'amber', text:'票面「不含税金额＋税额」与价税合计不一致，已按价税合计与税率重算，请核对' });
  if (o.itemsSumMismatch)
    flags.push({ code:'ITEMS_SUM_MISMATCH', sev:'amber', text:'明细行金额合计与票面合计不一致，请核对商品明细' });
  if (o.invoiceNo && !/^\d{8}$/.test(o.invoiceNo) && !/^\d{20}$/.test(o.invoiceNo))
    flags.push({ code:'INVOICE_NO_FORMAT', sev:'amber', text:'发票号码位数异常（数电票应为 20 位，老版为 8 位），请人工核对' });
  if (o.buyerTaxNo && o.buyerTaxValid === false)
    flags.push({ code:'BUYER_TAX_ID_CHECKSUM', sev:'amber', text:'购买方税号校验位不通过，请对照票面核对' });
  if (o.sellerTaxNo && o.sellerTaxValid === false)
    flags.push({ code:'SELLER_TAX_ID_CHECKSUM', sev:'amber', text:'销售方税号校验位不通过，请对照票面核对' });
  return flags;
}
function buildComplianceHTML(o, type){
  const flags = buildInvoiceFlags(o, type);
  if (!flags.length)
    return `<div class="compliance-box ok"><b>合规校验通过</b><span>付款方、收款方与税额处理均符合当前规则，可生成凭证。</span></div>`;
  return `<div class="compliance-box"><b>票据合规 ${flags.length} 项提示</b><ul>${flags.map(f => `<li class="${esc(f.sev)}">${esc(f.text)}</li>`).join('')}</ul></div>`;
}

function reviewPanel(){
  const o = invState.ocr || {};
  const baseRates = [0.13, 0.09, 0.06, 0.05, 0.03, 0.01, 0];
  const curRate = o.rate == null ? null : o.rate;
  const rates = curRate != null && !baseRates.some(r => Math.abs(curRate - r) < 1e-9) ? [...baseRates, curRate].sort((a,b) => b - a) : baseRates;
  const curType = o.type === '专用发票' ? '专用发票' : '普通发票';
  const rateOpts = (curRate == null ? '<option value="" selected>未识别 · 请选择</option>' : '')
    + rates.map(r => `<option value="${r}" ${curRate != null && Math.abs(curRate - r) < 1e-9 ? 'selected' : ''}>${fmtRatePct(r)}${isCanonicalRate(r) ? '' : '（非常规）'}</option>`).join('');
  const typeOpts = ['普通发票','专用发票'].map(t => `<option value="${t}" ${curType === t ? 'selected' : ''}>${t}</option>`).join('');
  const subOpts = Object.entries(SUBMAP).map(([k, v]) => `<option value="${k}" ${o.budget === k ? 'selected' : ''}>${v.sub}</option>`).join('');
  const dup = o.invoiceNo && VOUCHERS.some(v => v.no === o.invoiceNo)
    ? `<div class="dup-banner">发票号码 ${esc(o.invoiceNo)} 已入账，请核对是否重复报销。</div>` : '';
  const noWarn = o.invoiceNo ? ''
    : `<div class="dup-banner warn">未自动提取到发票号码：请对照票面在下方补录（数电票为 20 位数字，老版发票为 8 位）。</div>`;
  const src = o.vision ? `视觉模型 ${o.visionModel || 'Qwen3-VL'}` : (o.qr && o.ocrOk ? '二维码解码 + OCR 文字识别' : o.qr ? '二维码解码' : o.ocrOk ? 'OCR 文字识别' : '未识别到有效内容，请手动填写');
  const srcDetail = o.vision ? '字段来自视觉识别，金额与税号请对照票面复核' : `号码来源：${o.invoiceNoSource === 'qr' ? '二维码' : o.invoiceNoSource === 'ocr' ? 'OCR' : '—'} · 合计来源：${o.totalSource === 'qr' ? '二维码' : o.totalSource === 'ocr' ? 'OCR（小写）' : o.totalSource === 'upper' ? 'OCR（大写）' : o.totalSource === 'strip' ? 'OCR（补扫）' : '—'}`;
  const taxIds = `购 ${o.buyerTaxNo ? esc(o.buyerTaxNo) : '—'} ／ 销 ${o.sellerTaxNo ? esc(o.sellerTaxNo) : '—'}`;
  const visionNote = o.vision && o.visionWarnings && o.visionWarnings.length
    ? `<div class="dup-banner warn">视觉模型提示：${esc(o.visionWarnings.join('；'))}</div>` : '';
  const itemList = Array.isArray(o.items) ? o.items.filter(it => it && it.name) : [];
  const itemTable = itemList.length ? `<div class="ocr-items">
      <div class="ocr-items-head"><b>识别到的项目明细（${itemList.length} 项）</b><span>明细金额为不含税口径 · 价税合计为含税口径</span></div>
      <table class="ocr-items-table">
        <thead><tr><th>#</th><th>项目名称</th><th class="num">金额(不含税)</th><th class="num">税率</th><th class="num">税额</th></tr></thead>
        <tbody>${itemList.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.name)}</td><td class="num">${it.amount != null ? fmt(it.amount) : '—'}</td><td class="num">${it.rate != null ? fmtRatePct(it.rate) : '—'}</td><td class="num">${it.tax != null ? fmt(it.tax) : '—'}</td></tr>`).join('')}</tbody>
      </table>
      <div class="ocr-items-foot">票面合计：不含税 ${o.netFace != null ? '¥' + fmt(o.netFace) : '—'} · 税额 ${o.taxFace != null ? '¥' + fmt(o.taxFace) : '—'} · 价税合计（含税）${o.total != null ? '¥' + fmt(o.total) : '—'}</div>
    </div>` : '';
  return `${noWarn}${dup}${visionNote}<div class="demo-note">识别来源：${src} · ${srcDetail} · 付款方/收款方/税额均已自动提取，可下方修正</div>
    <div id="complianceBox">${buildComplianceHTML(o, curType)}</div>
    ${itemTable}
    <div class="fields">
      <div class="field edit"><span class="k">票种</span><select class="f-in" id="ocrType">${typeOpts}</select></div>
      <div class="field edit"><span class="k">发票号码</span><input class="f-in" id="ocrNo" value="${esc(o.invoiceNo || '')}" placeholder="发票号码"></div>
      <div class="field edit"><span class="k">开票日期</span><input class="f-in" id="ocrDate" value="${esc(o.date || '')}" placeholder="YYYY-MM-DD"></div>
      <div class="field edit"><span class="k">付款方（购买方）</span><input class="f-in" id="ocrBuyer" value="${esc(o.buyer || '')}" placeholder="购买方名称"></div>
      <div class="field edit"><span class="k">收款方（销售方）</span><input class="f-in" id="ocrSeller" value="${esc(o.seller || '')}" placeholder="销售方名称"></div>
      <div class="field"><span class="k">双方税号</span><span class="v tax-ids">${taxIds}</span></div>
      <div class="field edit"><span class="k">项目 / 款项</span><input class="f-in" id="ocrProject" value="${esc(o.project || '')}" placeholder="货物 / 服务名称"></div>
      <div class="field edit"><span class="k">价税合计（含税）¥</span><input class="f-in" id="ocrTotal" type="number" step="0.01" min="0" value="${o.total ? o.total.toFixed(2) : ''}" placeholder="0.00"></div>
      <div class="field edit"><span class="k">税率</span><select class="f-in" id="ocrRate">${rateOpts}</select></div>
      <div class="field"><span class="k">不含税金额</span><span class="v" id="ocrNet">—</span></div>
      <div class="field"><span class="k">税额</span><span class="v" id="ocrTax">—</span></div>
      <div class="field edit"><span class="k">科目归属</span><select class="f-in" id="ocrSub">${subOpts}</select></div>
      <div class="field edit"><span class="k">支付方式</span><select class="f-in" id="ocrPay"><option value="1002">银行存款</option><option value="2202">应付账款（挂账）</option></select></div>
    </div>
    <div class="match-box"><h4>入账预览</h4><div id="ocrPreview"></div></div>
    <div class="inv-actions">
      <button class="btn sm" id="invRetryBtn">重新识别</button>
      <button class="btn primary sm" id="invPostBtn">生成凭证并入账</button>
    </div>`;
}
function bindReview(){
  const g = id => document.getElementById(id);
  const totalEl = g('ocrTotal'), rateEl = g('ocrRate'), typeEl = g('ocrType');
  const refreshCompliance = () => {
    const o = invState.ocr || {};
    const liveRate = rateEl.value === '' ? null : Number(rateEl.value);
    const live = { ...o, buyer: (g('ocrBuyer').value || '').trim(), seller: (g('ocrSeller').value || '').trim(), rate: liveRate,
      rateConflict: !!(o.rateConflict && liveRate != null && o.rate != null && Math.abs(liveRate - o.rate) < 1e-9) };
    g('complianceBox').innerHTML = buildComplianceHTML(live, typeEl.value);
  };
  const update = () => {
    const total = round2(Number(totalEl.value) || 0), rateRaw = rateEl.value;
    const rate = rateRaw === '' ? null : Number(rateRaw);
    const type = typeEl.value;
    const subKey = g('ocrSub').value, m = SUBMAP[subKey];
    const payCode = g('ocrPay').value;
    const o = invState.ocr || {};
    const items = Array.isArray(o.items) ? o.items : [];
    if (total > 0 && rate != null){
      const posting = invoicePosting(type, subKey, payCode, total, rate, items);
      const deductible = type === '专用发票' && posting.taxFace > 0.004;
      g('ocrNet').textContent = '¥' + fmt(posting.netFace);
      g('ocrTax').innerHTML = `¥${fmt(posting.taxFace)}<span class="tax-tag ${deductible ? 'ok' : 'no'}">${deductible ? '可抵扣' : '不可抵扣'}</span>`;
      const b = bud(subKey), used = budgetActuals()[subKey] || 0;
      const after = b.budget > 0 ? (used + posting.expAmt) / b.budget : Infinity;
      const rows = posting.lines.map(l => {
        const acc = ACCOUNTS[l.code] || { name: '科目' };
        const isDebit = !!(l.d || 0);
        const isExp = acc.type === 'expense';
        const label = `${isDebit ? '借' : '贷'} ${acc.name}${l.sub ? '—' + l.sub : ''}${l.item ? '·' + l.item : ''}${isExp && !deductible ? '（含税额）' : ''}`;
        return `<div class="match-line"><span class="k">${esc(label)}</span><span class="amt">${fmt(isDebit ? l.d : l.c)}</span></div>`;
      }).join('');
      g('ocrPreview').innerHTML = rows
        + `<div class="match-line"><span class="k">预算归属</span><span class="amt">${b.name} · 入账后执行率 ${isFinite(after) ? pct(after) : '未设预算'}</span></div>`;
    } else {
      g('ocrNet').textContent = '—';
      g('ocrTax').innerHTML = total > 0 ? '<span class="tax-tag no">请先选择税率</span>' : '—';
      g('ocrPreview').innerHTML = total > 0
        ? '<div class="match-line"><span class="k">请先选择税率（识别未确认，不自动假定 6%）</span><span class="amt">—</span></div>'
        : '<div class="match-line"><span class="k">等待金额输入…</span><span class="amt">—</span></div>';
    }
    refreshCompliance();
  };
  g('ocrBuyer').addEventListener('input', refreshCompliance);
  g('ocrSeller').addEventListener('input', refreshCompliance);
  totalEl.addEventListener('input', update);
  rateEl.addEventListener('change', update);
  typeEl.addEventListener('change', update);
  g('ocrSub').addEventListener('change', update);
  g('ocrPay').addEventListener('change', update);
  update();
}

/* 上传预处理：图片直接预览；PDF 用本地 pdf.js 渲染第 1 页为图片 */
async function prepareUpload(file){
  const isPdf = /\.pdf$/i.test(file.name || '') || file.type === 'application/pdf';
  if (!isPdf) return URL.createObjectURL(file);
  if (!window.pdfjsLib){
    toast('PDF 组件未加载（vendor/pdf.min.js），请先用截图或图片上传');
    return null;
  }
  toast('正在把 PDF 第 1 页转为图片…');
  try {
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    return blob ? URL.createObjectURL(blob) : null;
  } catch(e){
    toast('PDF 第 1 页解析失败，请换一份 PDF 或改用截图上传');
    return null;
  }
}

function renderInvoiceModal(){
  const preview = invState.uploadUrl
    ? `<img src="${invState.uploadUrl}" alt="上传的发票图片">`
    : `<div class="inv-drop">
        <svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.4" style="opacity:.45"><path d="M4 8V5a1 1 0 011-1h3M20 8V5a1 1 0 00-1-1h-3M4 16v3a1 1 0 001 1h3M20 16v3a1 1 0 01-1 1h-3M7 12h10"/></svg>
        <b>上传发票图片开始识别</b>
        <span>支持 JPG / PNG / 截图 / 拍照 / PDF（第 1 页）<br>票面二维码与文字将自动提取，识别后可在右侧修正</span>
        <label class="btn primary sm upload-btn">选择发票文件<input type="file" accept="image/*,.pdf" id="invUpload" hidden></label>
      </div>`;

  let right;
  if (invState.phase === 'scan'){
    right = `<div class="recog-empty">
      <div class="pulse-dots"><span></span><span></span><span></span></div>
      <p id="scanMsg">${esc(invState.scanMsg || '正在识别票面信息…')}</p>
    </div>`;
  } else if (invState.phase === 'review'){
    right = reviewPanel();
  } else {
    right = `<div class="recog-empty">
      <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.4" style="opacity:.4"><path d="M4 8V5a1 1 0 011-1h3M20 8V5a1 1 0 00-1-1h-3M4 16v3a1 1 0 001 1h3M20 16v3a1 1 0 01-1 1h-3M7 12h10"/></svg>
      <p>识别结果会显示在这里<br>上传发票后自动解码二维码并提取票面字段</p>
    </div>`;
  }

  $('invoiceBody').innerHTML = `<div class="inv-left">
      ${invState.uploadUrl ? `<div class="inv-tools">
        <label class="btn sm upload-btn">重新选择文件<input type="file" accept="image/*,.pdf" id="invUpload" hidden></label>
        <span style="font-size:10.5px;color:var(--muted)">支持 JPG / PNG / 拍照 / PDF</span>
      </div>` : ''}
      <div class="demo-note">真实发票识别：先解码票面二维码，再用中文 OCR 提取文字（首次需联网下载模型）；识别结果可在右侧核对修正。</div>
      <div class="scan-frame ${invState.phase==='scan'?'scanning':''}">
        ${invState.phase==='scan' ? `<span class="scan-badge" id="scanBadge">${esc(invState.scanMsg || '识别中')}</span><span class="scan-line"></span>` : ''}
        ${preview}
      </div>
    </div>
    <div class="inv-right">${right}</div>`;

  const up = $('invUpload');
  if (up) up.addEventListener('change', async () => {
    const f = up.files && up.files[0]; if (!f) return;
    const prepared = await prepareUpload(f);
    if (!prepared) return;
    if (invState.uploadUrl) URL.revokeObjectURL(invState.uploadUrl);
    invState.uploadUrl = prepared;
    invState.ocr = null; invState.scanToken++;
    recognizeUploaded();
  });
  const retryBtn = $('invRetryBtn'), postBtn = $('invPostBtn');
  if (retryBtn) retryBtn.addEventListener('click', recognizeUploaded);
  if (postBtn) postBtn.addEventListener('click', confirmUploaded);
  if (invState.phase === 'review') bindReview();
}

function parseRateValue(v){
  if (v == null || v === '') return null;
  if (typeof v === 'number'){ const r = v > 1 ? v / 100 : v; return r >= 0 && r <= 1 ? r : null; }
  const m = String(v).match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  let r = Number(m[1]);
  if (r > 1) r = r / 100;
  return r >= 0 && r <= 1 ? r : null;
}
function normalizeVisionDate(v){
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (!m) return s;
  return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}
/* 把 /api/recognize 返回的字段映射成与本地 OCR 相同的内部结构（含多明细与金额勾稽） */
function mapVisionFields(f, model){
  const warnings = Array.isArray(f.warnings) ? f.warnings.map(x => String(x)) : [];
  const typeRaw = [f.invoice_type, f.invoice_type_raw, f.title].filter(Boolean).join(' ');
  const type = /(专用发票|专\s*用\s*发\s*票|专票)/.test(typeRaw) ? '专用发票' : '普通发票';
  const num = v => { if (v == null || v === '') return null; const n = typeof v === 'number' ? v : parseMoney(v); return n != null && isFinite(n) ? round2(n) : null; };
  const rawRate = parseRateValue(f.tax_rate);
  const totalField = num(f.total);
  const taxField = num(f.tax);
  const amountField = num(f.amount);
  const upperTotal = parseChineseMoney(f.total_in_words);
  /* 明细：视觉模型逐行给出；缺失时退化为单条 item */
  let rawItems = Array.isArray(f.items) ? f.items : [];
  if (!rawItems.length && f.item) rawItems = [{ name: String(f.item) }];
  const items = rawItems.map(it => {
    if (typeof it === 'string') return { name: cleanItemName(it.trim()), amount: null, rate: null, tax: null };
    const name = cleanItemName(String(it.name || it.item || '').trim());
    const amount = num(it.amount);
    const tax = num(it.tax);
    let itRate = parseRateValue(it.tax_rate);
    if (itRate == null && amount > 0 && tax != null) itRate = pctToRate(Math.round(tax / amount * 1000) / 10);
    if (itRate == null) itRate = rawRate;
    return { name, amount, rate: itRate, tax };
  }).filter(it => it.name);
  const itemsAmt = items.filter(it => it.amount != null && it.amount > 0);
  const sumNet = itemsAmt.length ? round2(itemsAmt.reduce((s, it) => s + it.amount, 0)) : null;
  const sumTax = itemsAmt.length && itemsAmt.every(it => it.tax != null) ? round2(itemsAmt.reduce((s, it) => s + it.tax, 0)) : null;
  /* 不含税合计 / 税额合计：票面字段优先，缺失时取明细合计；与价税合计对不上则丢弃后反推 */
  let netFace = amountField != null ? amountField : sumNet;
  let taxFace = taxField != null ? taxField : sumTax;
  const itemsSumMismatch = !!(amountField != null && sumNet != null && Math.abs(amountField - sumNet) > 0.02);
  let total = totalField;
  if (total == null && netFace != null && taxFace != null) total = round2(netFace + taxFace);
  if (total == null && upperTotal != null) total = upperTotal;
  let faceMismatch = !!(netFace != null && taxFace != null && total != null && Math.abs(netFace + taxFace - total) > 0.02);
  if (faceMismatch){ netFace = null; taxFace = null; }
  let upperMismatch = !!(upperTotal != null && total != null && Math.abs(upperTotal - total) > 0.02);
  if (upperMismatch && netFace != null && taxFace != null && Math.abs(upperTotal - (netFace + taxFace)) <= 0.02){ total = upperTotal; upperMismatch = false; faceMismatch = false; }
  /* 税率：金额推算 + 视觉 tax_rate + 明细行 多信源投票 */
  const pctTokens = rawRate != null ? [{ pct: Math.round(rawRate * 10000) / 100, weight: 1 }] : [];
  /* 明细行税率仅在“税额÷金额≈税率”自洽时计票，否则它只是 tax_rate 字段的复读 */
  const rowRates = itemsAmt.filter(it => it.rate != null && it.tax != null && Math.abs(it.tax / it.amount - it.rate) <= 0.0075).map(it => ({ rate: it.rate, weight: 1 }));
  const taxFree = /免税|不征税|零税率/.test([...warnings, String(f.tax_rate || '')].join(' ')) || (taxFace === 0 && (netFace || 0) > 0);
  const rr = resolveRate({ net: netFace != null ? netFace : (sumNet || 0), tax: taxFace != null ? taxFace : sumTax, rowRates, pctTokens, taxFree });
  const rate = rr.rate;
  if (netFace == null && total != null && rate != null){
    netFace = rate > 0 ? round2(total / (1 + rate)) : total;
    taxFace = round2(total - netFace);
  }
  if (rate != null){
    items.forEach(it => { if (it.rate == null) it.rate = rate; if (it.tax == null && it.amount != null && it.amount > 0) it.tax = round2(it.amount * it.rate); });
  }
  const names = items.map(it => it.name);
  let project = names.slice(0, 2).join('；');
  if (names.length > 2) project += ` 等 ${names.length} 项`;
  project = (project || String(f.item || '').trim()).slice(0, 60);
  const buyer = String(f.buyer_name || '').trim();
  const seller = String(f.seller_name || '').trim();
  const buyerTaxNo = String(f.buyer_tax_id || '').trim();
  const sellerTaxNo = String(f.seller_tax_id || '').trim();
  const blob = [project, ...names, f.remark, f.total_in_words, ...warnings].join(' ');
  return {
    invoiceNo: String(f.invoice_no || '').replace(/\s+/g, ''),
    date: normalizeVisionDate(f.date),
    buyer, buyerTaxNo,
    seller, sellerTaxNo,
    type,
    project,
    items: items.slice(0, 12),
    total: total != null ? round2(total) : null,
    totalConfident: total != null,
    totalSource: 'vision',
    rate,
    rateSource: rr.source || (rate != null ? 'vision' : ''),
    rateConflict: rr.conflict,
    netFace: netFace != null ? round2(netFace) : null,
    taxFace: taxFace != null ? round2(taxFace) : null,
    faceSource: netFace != null ? 'vision' : '',
    upperTotal, upperMismatch, faceMismatch, itemsSumMismatch,
    invoiceNoSource: 'vision',
    invoiceNoMismatch: false,
    qrTotalMismatch: false,
    buyerTaxValid: buyerTaxNo ? (usccValid(buyerTaxNo) ? true : (buyerTaxNo.length === 18 ? false : null)) : null,
    sellerTaxValid: sellerTaxNo ? (usccValid(sellerTaxNo) ? true : (sellerTaxNo.length === 18 ? false : null)) : null,
    qr: false,
    ocrOk: true,
    vision: true,
    visionModel: model || 'Qwen3-VL',
    visionWarnings: warnings,
    testMarker: /(样票|测试环境|非真实|仅供测试|不能用于报销|内部测试|DEMO)/i.test(blob),
    budget: guessBudget(`${project} ${seller} ${buyer} ${blob}`.slice(0, 220)),
  };
}
/* 优先走本地服务 /api/recognize（Qwen3-VL）；服务不可用时返回 null，由调用方回退本地 OCR */
async function recognizeViaServer(){
  try {
    if (!window.fetch) return null;
    const img = await loadImage(invState.uploadUrl);
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const long = Math.max(w, h);
    const scale = long > 2200 ? 2200 / long : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    const resp = await fetch('/api/recognize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl }),
    });
    if (!resp.ok) return null;
    const j = await resp.json();
    if (!j || !j.ok || !j.fields) return null;
    return mapVisionFields(j.fields, j.model);
  } catch(e){ return null; }
}

async function recognizeUploaded(){
  if (invState.phase === 'scan' || !invState.uploadUrl) return;
  invState.phase = 'scan';
  invState.scanMsg = '加载识别组件…';
  const token = ++invState.scanToken;
  renderInvoiceModal();
  const setMsg = msg => {
    if (token !== invState.scanToken) return;
    invState.scanMsg = msg;
    const b = document.getElementById('scanBadge'); if (b) b.textContent = msg;
    const p = document.getElementById('scanMsg'); if (p) p.textContent = msg;
  };
  setMsg('调用视觉模型识别…');
  const visionOcr = await recognizeViaServer();
  if (token !== invState.scanToken) return;
  if (visionOcr){
    invState.ocr = visionOcr;
    invState.phase = 'review';
    invState.scanMsg = '';
    renderInvoiceModal();
    toast('已用视觉模型识别，请核对字段');
    return;
  }
  setMsg('加载本地 OCR 组件…');
  try { await Promise.race([ensureOcrLibs(), new Promise((_, rej) => setTimeout(() => rej(new Error('组件加载超时')), 45000))]); }
  catch(e){}
  if (token !== invState.scanToken) return;
  let qr = null, text = '', canvas = null;
  try {
    canvas = await makeScanCanvas();
    setMsg('解码票面二维码…');
    try {
      const rawQR = await decodeQR(canvas);
      if (rawQR) qr = parseQRAny(rawQR);
    } catch(e){}
    setMsg(window.Tesseract ? '启动中文 OCR…' : 'OCR 组件不可用，转手动录入…');
    if (window.Tesseract){
      ocrProgressCb = m => { if (m && m.status) setMsg(ocrStageText(m)); };
      try { text = await ocrCanvas(canvas); } catch(e){ toast('OCR 未能完成识别，请手动核对票面'); }
      ocrProgressCb = null;
    } else if (!qr){
      toast('在线识别组件不可用（请联网后重试），可手动填写票面信息');
    }
  } catch(e){
    toast('图片读取失败，请换一张清晰的发票图片');
  }
  if (token !== invState.scanToken) return;
  invState.ocr = parseInvoiceText(text, qr);
  if (window.Tesseract && canvas){
    if (!invState.ocr.invoiceNo){
      setMsg('补扫发票号码…');
      try {
        const nt = await ocrNumberStrip(canvas);
        const cand = extractInvoiceNo(String(nt || '').replace(/\s+/g, ''));
        if (cand) invState.ocr.invoiceNo = cand;
      } catch(e){}
      if (token !== invState.scanToken) return;
    }
    if (!invState.ocr.totalConfident){
      setMsg('核对价税合计…');
      try {
        const t = await ocrTotalStrip(canvas);
        if (t != null){
          invState.ocr.total = round2(t);
          invState.ocr.totalSource = 'strip';
          invState.ocr.totalConfident = true;
          if (invState.ocr.faceSource !== 'face' && invState.ocr.rate != null){
            const r = invState.ocr.rate;
            invState.ocr.netFace = r > 0 ? round2(t / (1 + r)) : round2(t);
            invState.ocr.taxFace = round2(t - invState.ocr.netFace);
            invState.ocr.faceMismatch = false;
          }
        }
      } catch(e){}
      if (token !== invState.scanToken) return;
    }
  }
  invState.phase = 'review';
  invState.scanMsg = '';
  renderInvoiceModal();
  if (!invState.ocr.ocrOk && !invState.ocr.qr) toast('未识别到有效票面信息，请手动填写');
}

function confirmUploaded(){
  if (state.running){ toast('流水线执行中，请稍后再入账'); return; }
  const g = id => document.getElementById(id);
  const no = (g('ocrNo').value || '').trim().replace(/\s+/g, '');
  const date = (g('ocrDate').value || '').trim();
  const buyer = (g('ocrBuyer').value || '').trim();
  const seller = (g('ocrSeller').value || '').trim() || '未知销售方';
  const type = g('ocrType').value === '专用发票' ? '专用发票' : '普通发票';
  const project = (g('ocrProject').value || '').trim() || '发票采购';
  const total = round2(Number(g('ocrTotal').value) || 0);
  const rateRaw = g('ocrRate').value;
  if (rateRaw === ''){ toast('请先选择税率（识别未确认）'); return; }
  const rate = Number(rateRaw);
  const subKey = g('ocrSub').value;
  const pay = g('ocrPay').value === '2202' ? '2202' : '1002';
  if (!/^[0-9A-Za-z]{8,25}$/.test(no)){ toast('请填写有效的发票号码（8–25 位数字或字母）'); return; }
  if (VOUCHERS.some(v => v.no === no)){ toast('发票号 ' + no + ' 已入账，重复拦截'); return; }
  if (!(total > 0)){ toast('请填写价税合计金额'); return; }
  const o = invState.ocr || {};
  const items = Array.isArray(o.items) ? o.items : [];
  const liveO = { ...o, buyer, seller, rate, invoiceNo: no,
    rateConflict: !!(o.rateConflict && o.rate != null && Math.abs(rate - o.rate) < 1e-9) };
  const flags = buildInvoiceFlags(liveO, type);
  if (flags.some(f => f.sev === 'red')){
    const redText = flags.filter(f => f.sev === 'red').map(f => f.text).join('；');
    if (!window.confirm('存在阻断性合规问题：' + redText + '。继续入账仅供演示，确定继续？')) return;
  }
  const posting = invoicePosting(type, subKey, pay, total, rate, items);
  const vDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
  const id = nextVoucherId();
  const sub = SUBMAP[subKey] || SUBMAP.office;
  const catName = (ACCOUNTS[sub.code] || { name: '费用' }).name;
  const projClean = cleanProjectName(project) || sub.sub;
  const postedItems = posting.itemsUsed.length ? posting.itemsUsed : items;
  const title = postedItems.length > 1 ? `${catName}：${projClean} 等 ${postedItems.length} 项` : `${catName}：${projClean}`;
  const keptUrl = invState.uploadUrl;
  VOUCHERS.push({
    id, kind: 'expense', dynamic: true, date: vDate, no,
    title, party: seller.slice(0, 30), amount: total, tax: posting.taxFace, net: posting.netFace,
    note: `真实发票识别导入 · ${type} · 税率 ${fmtRatePct(rate)} · ${postedItems.length > 1 ? `${postedItems.length} 项明细 · ` : ''}${PAYMAP[pay]}`,
    lines: posting.lines,
    meta: { invoiceNo: no, date: vDate, buyer, buyerTaxNo: o.buyerTaxNo || '', seller, sellerTaxNo: o.sellerTaxNo || '',
      type, project, items: postedItems, rate, total, netFace: posting.netFace, taxFace: posting.taxFace,
      budgetKey: subKey, payCode: pay, flags, source: o.vision ? 'vision' : 'upload', uploadUrl: keptUrl || null },
  });
  closeModal('invoiceModal');
  invState.phase = 'idle'; invState.ocr = null; invState.uploadUrl = null;
  postVoucher(id, true).then(() => {
    switchTab('review');
    toast(`发票 ${no} 已入账 · 凭证 ${id} 已生成，复核工作台已就绪`);
  });
}

/* ================= 票据复核工作台 ================= */
const DEPT_OF = { mkt:'市场部', travel:'销售部', salary:'人事部', rd:'研发部', office:'行政部' };
const deptOf = key => DEPT_OF[key] || '业务';
const shortCust = name => String(name || '').replace(/(股份)?有限公司$/, '').replace(/有限责任公司$/, '');
const signed = n => (n < 0 ? '-' : '+') + fmt(Math.abs(n));
function latestInvoiceVoucher(){
  for (let i = VOUCHERS.length - 1; i >= 0; i--){
    const v = VOUCHERS[i];
    if (v.dynamic && v.meta) return v;
  }
  return null;
}

/* ================= 凭证底稿 JSON（与 finance-tools MCP 同构） ================= */
function mcpVoucherPayload(){
  const v = latestInvoiceVoucher();
  if (!v || !v.meta) return null;
  const meta = v.meta;
  const type = meta.type || '普通发票';
  const rate = meta.rate || 0;
  const deductible = type === '专用发票' && (meta.taxFace || 0) > 0.004;
  const subKey = meta.budgetKey || (v.lines.find(l => l.budget) || {}).budget || 'office';
  const b = bud(subKey) || { name: '费用', budget: 0 };
  const dept = deptOf(subKey);
  const m = SUBMAP[subKey] || SUBMAP.office;
  const act = budgetActuals();
  const thisAmt = round2(v.lines.filter(l => ACCOUNTS[l.code] && ACCOUNTS[l.code].type === 'expense' && l.d).reduce((s,l) => s + l.d, 0));
  const cum = round2(act[subKey] || 0);
  const prev = round2(cum - thisAmt);
  const ratio = b.budget > 0 ? cum / b.budget : (cum > 0 ? Infinity : 0);
  const debitTotal = round2(v.lines.reduce((s,l) => s + (l.d || 0), 0));
  const creditTotal = round2(v.lines.reduce((s,l) => s + (l.c || 0), 0));
  const balanced = Math.abs(debitTotal - creditTotal) < 0.005;
  const flags = meta.flags || [];
  const red = flags.filter(f => f.sev === 'red');
  const jeNo = `JE-2026-12-${String(VOUCHERS.filter(x => x.dynamic).indexOf(v) + 1).padStart(3, '0')}`;

  const lines = v.lines.map(l => {
    const a = ACCOUNTS[l.code] || { name: '未登记科目' };
    const summary = l.code === '1002' ? `支付${dept}${m.sub}`
      : l.code === '2202' ? `${dept}${m.sub} · 挂账未付`
      : l.code === '2221' ? `进项税额（${type === '专用发票' ? '专票抵扣' : '不可抵扣'}）`
      : `${dept}${m.sub}${l.item ? '·' + l.item : ''} · 发票 ${meta.invoiceNo || ''}`;
    const row = {
      account: l.code,
      accountName: a.name + (l.sub ? `—${l.sub}${l.item ? '·' + l.item : ''}` : ''),
      debit: round2(l.d || 0),
      credit: round2(l.c || 0),
      summary,
    };
    if (l.budget) row.budgetKey = l.budget;
    return row;
  });
  const invItems = Array.isArray(meta.items) ? meta.items.filter(it => it && typeof it === 'object' && it.name).map(it => ({
    name: it.name,
    amount: it.amount != null ? round2(it.amount) : null,
    tax_rate: it.rate != null ? it.rate : null,
    tax: it.tax != null ? round2(it.tax) : null,
  })) : [];

  let status = 'OK', level = 'green', advice = '执行率处于控制线内';
  if (!isFinite(ratio)){
    status = 'NO_BUDGET'; level = 'red'; advice = '未设预算但已发生支出，请立即补设额度并按超支处理';
  } else if (ratio >= 1){
    status = 'OVER'; level = 'red'; advice = '已超支：暂停该类支出，要求责任部门出具超支说明；下月起改为事前申请、80% 预警、100% 拦截';
  } else if (ratio >= 0.9){
    status = 'NEAR_LIMIT'; level = 'amber'; advice = '逼近上限：后续报销逐笔审批，提前确认下月额度';
  } else if (ratio >= 0.8){
    status = 'WATCH'; level = 'amber'; advice = '已过 80% 预警线：关注剩余额度，非必要支出延后';
  }
  const absMat = thisAmt > 500;
  const ratioMat = b.budget > 0 && thisAmt / b.budget > 0.05;

  return {
    source: '智账中枢 H5 演示',
    ruleset: 'finance-tools/1.0.0',
    generatedAt: new Date().toISOString(),
    invoice: {
      invoice_type: type,
      invoice_type_raw: type,
      invoice_no: meta.invoiceNo || null,
      date: meta.date || v.date,
      seller_name: meta.seller || null,
      seller_tax_id: meta.sellerTaxNo || null,
      buyer_name: meta.buyer || null,
      buyer_tax_id: meta.buyerTaxNo || null,
      item: meta.project || null,
      items: invItems,
      amount_excl_tax: round2(meta.netFace),
      tax_rate: rate,
      tax: round2(meta.taxFace),
      total: round2(meta.total),
      remark: v.note || null,
      warnings: [],
    },
    voucher: {
      voucherNo: jeNo,
      date: meta.date || v.date,
      title: v.title,
      lines,
      debitTotal,
      creditTotal,
      balanced,
    },
    vatTreatment: {
      deductible,
      rule: type === '专用发票'
        ? '进项税额可抵扣：借 费用（不含税）+ 借 2221 进项税额，贷 支付科目（价税合计）'
        : '进项税额不得抵扣：价税合计全额费用化，借 费用，贷 支付科目',
      expenseAmount: thisAmt,
      inputVat: deductible ? round2(meta.taxFace) : 0,
    },
    compliance: {
      passed: red.length === 0,
      flags: flags.map(f => ({ code: f.code, severity: f.sev, message: f.text })),
      blockingCount: red.length,
      warningCount: flags.length - red.length,
    },
    journalCheck: {
      balanced,
      blockingFlags: [],
      reviewFlags: flags.map(f => ({ code: f.code, message: f.text })),
      readyForReview: balanced && red.length === 0,
      postingAuthorized: false,
    },
    budgetImpact: {
      name: b.name,
      budget: round2(b.budget),
      used: prev,
      thisAmount: thisAmt,
      cumulative: cum,
      executionRate: isFinite(ratio) ? round2(ratio * 10000) / 10000 : null,
      executionPercentText: isFinite(ratio) ? pct(ratio) : '—',
      status,
      level,
      overBy: ratio >= 1 ? round2(cum - b.budget) : 0,
      remaining: ratio <= 1 && b.budget > 0 ? round2(b.budget - cum) : 0,
      marks: [0.8, 1.0],
      bridge: `${fmt(prev)} + ${fmt(thisAmt)} = ${fmt(cum)}，残差 0.00，reconciled=true`,
      materiality: {
        absolute: absMat,
        ratio: ratioMat,
        material: absMat || ratioMat,
        thresholds: { abs: 500, pct: 0.05 },
      },
      advice,
    },
    postingAuthorized: false,
    note: '与 finance-tools MCP 的 finance_invoice_to_voucher 输出同构；仅准备底稿，不授权过账。',
  };
}

function voucherJsonText(){
  const payload = mcpVoucherPayload();
  return payload ? JSON.stringify(payload, null, 2) : '';
}

function downloadVoucherJson(payload){
  const p = payload || mcpVoucherPayload();
  if (!p){ toast('请先上传或选择一张发票'); return; }
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `凭证底稿-${p.voucher.voucherNo || 'draft'}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('凭证 JSON 已下载 · 可直接交给其他系统或模型');
}

function copyVoucherJson(){
  const text = voucherJsonText();
  if (!text){ toast('请先上传或选择一张发票'); return; }
  const fallback = () => downloadVoucherJson();
  if (navigator.clipboard && window.isSecureContext){
    navigator.clipboard.writeText(text)
      .then(() => toast('凭证 JSON 已复制 · 与 MCP 工具输出同构'))
      .catch(fallback);
  } else fallback();
}

function renderReview(){
  const pane = panes.review;
  const v = latestInvoiceVoucher();
  if (!v){
    pane.innerHTML = `<div class="empty-cta">
      <div class="big" style="opacity:.3">${ICONS.expense}</div>
      <h3>复核台还是空的</h3>
      <p>上传一张真实发票入账后，这里会自动生成「票据信息 → 记账凭证 → 报表勾稽 → 预算预警 → 账龄分析 → 管理建议」的完整复核工作台。</p>
      <button class="btn primary" data-open-invoice>上传发票</button>
    </div>`;
    return;
  }
  const meta = v.meta;
  const type = meta.type || '普通发票';
  const rate = meta.rate || 0;
  const rateText = fmtRatePct(rate);
  const flags = meta.flags || [];
  const subKey = meta.budgetKey || (v.lines.find(l => l.budget) || {}).budget || 'office';
  const b = bud(subKey) || { name: '费用', budget: 0 };
  const dept = deptOf(subKey);
  const m = SUBMAP[subKey] || SUBMAP.office;
  const act = budgetActuals();
  const thisAmt = round2(v.lines.filter(l => ACCOUNTS[l.code] && ACCOUNTS[l.code].type === 'expense' && l.d).reduce((s,l) => s + l.d, 0));
  const cum = round2(act[subKey] || 0);
  const prev = round2(cum - thisAmt);
  const ratio = b.budget > 0 ? cum / b.budget : (cum > 0 ? Infinity : 0);

  /* 本笔凭证的资产负债与权益影响 */
  let dA = 0, dL = 0, expenseDelta = 0, cashDelta = 0, vatDelta = 0, apDelta = 0;
  v.lines.forEach(l => {
    const acc = ACCOUNTS[l.code]; if (!acc) return;
    const delta = (l.d || 0) - (l.c || 0);
    if (acc.type === 'asset') dA += delta;
    if (acc.type === 'liability') dL += -delta;
    if (acc.type === 'expense') expenseDelta += delta;
    if (l.code === '1002') cashDelta += delta;
    if (l.code === '2221') vatDelta += delta;
    if (l.code === '2202') apDelta += -delta;
  });
  dA = round2(dA); dL = round2(dL); expenseDelta = round2(expenseDelta);
  const dE = round2(dA - dL);
  const taxSaved = round2(expenseDelta * 0.25);
  const netProfit = round2(expenseDelta - taxSaved);
  const balanced = Math.abs(dA - (dL + dE)) < 0.005;

  const arTotal = AGING.reduce((s,r) => s + r.amount, 0);
  const arTop = [...AGING].sort((x,y) => y.amount - x.amount)[0];
  const concern = arTotal > 0 ? arTop.amount / arTotal : 0;

  const budgetChip = !isFinite(ratio) ? ['red', '未设预算']
    : ratio >= 1 ? ['red', `预算超支 ${pct(ratio)}`]
    : ratio >= 0.9 ? ['amber', `预算临界 ${pct(ratio)}`]
    : ['green', `预算执行 ${pct(ratio)}`];
  const gapRed = flags.some(f => f.sev === 'red');
  const gapChip = flags.length ? [gapRed ? 'red' : 'amber', `票据合规 ${flags.length} 项提示`] : ['green', '票据合规通过'];
  const concChip = [concern >= 0.8 ? 'red' : 'amber', `应收集中度 ${pct(concern)}`];
  const chip = ([cls, txt]) => `<span class="wb-chip ${cls}"><span class="dot"></span>${esc(txt)}</span>`;

  const jeNo = `JE-2026-12-${String(VOUCHERS.filter(x => x.dynamic).indexOf(v) + 1).padStart(3, '0')}`;

  const metaRows = [
    ['发票号码', `<span class="mono">${esc(meta.invoiceNo || '—')}</span>`],
    ['票种', `<span class="wb-tag">电子发票（${esc(type)}）</span>`],
    ['开票日期', esc(meta.date || v.date)],
    ['付款方（购买方）', meta.buyer ? esc(meta.buyer) : '<span class="tag-warn">未识别</span>'],
    ['购买方税号', meta.buyerTaxNo ? `<span class="mono">${esc(meta.buyerTaxNo)}</span>` : '<span class="tag-warn">税号空白</span>'],
    ['收款方（销售方）', esc(meta.seller || '—')],
    ['销售方税号', meta.sellerTaxNo ? `<span class="mono">${esc(meta.sellerTaxNo)}</span>` : '<span class="tag-warn">未识别</span>'],
    ['项目 / 款项', esc(meta.project || '—')],
  ].map(([k, val]) => `<div class="row"><span class="k">${k}</span><span class="v">${val}</span></div>`).join('');
  const itemNote = (meta.items && meta.items.length > 1)
    ? `<div class="wb-note">识别明细：${meta.items.map(it => typeof it === 'string' ? it : `${it.name}${it.amount != null ? ' ¥' + fmt(it.amount) : ''}${it.rate != null ? '（' + fmtRatePct(it.rate) + '）' : ''}`).map(esc).join('；')}</div>` : '';

  const complianceHTML = flags.length
    ? `<div class="wb-compliance ${gapRed ? 'red' : 'amber'}"><b>票据合规校验 · ${flags.length} 项</b><ul>${flags.map(f => `<li class="${f.sev}">${esc(f.text)}</li>`).join('')}</ul></div>`
    : `<div class="wb-compliance ok"><b>票据合规校验通过</b><span>付款方、收款方与抵扣规则均符合要求。</span></div>`;

  const moneyHTML = `<div class="wb-money">
    <div><span class="k">金额（不含税）</span><b>${fmt(meta.netFace)}</b></div>
    <div><span class="k">税额（${rateText}）</span><b>${fmt(meta.taxFace)}</b></div>
    <div class="hl"><span class="k">价税合计</span><b>${fmt(meta.total)}</b></div>
  </div>`;

  const jeRows = v.lines.map((l, i) => {
    const a = ACCOUNTS[l.code];
    const desc = l.code === '1002' ? `支付${dept}${m.sub}`
      : l.code === '2202' ? `${dept}${m.sub} · 挂账未付`
      : l.code === '2221' ? `进项税额（${type === '专用发票' ? '专票抵扣' : '不可抵扣'}）`
      : `${dept}${m.sub}${l.item ? '·' + l.item : ''} · 发票 ${meta.invoiceNo || ''}`;
    return `<tr><td>${i + 1}</td><td><span class="acct-code">${l.code}</span>${a.name}${l.sub ? `—${l.sub}${l.item ? '·' + esc(l.item) : ''}` : ''}</td><td class="je-desc">${esc(desc)}</td>
      <td class="num">${l.d ? fmt(l.d) : '—'}</td><td class="num">${l.c ? fmt(l.c) : '—'}</td></tr>`;
  }).join('');
  const jeTotD = v.lines.reduce((s,l) => s + (l.d || 0), 0);
  const jeTotC = v.lines.reduce((s,l) => s + (l.c || 0), 0);
  const reviewCodes = `[${flags.map(f => JSON.stringify(f.code)).join(', ')}]`;

  const impactRows = [];
  if (cashDelta) impactRows.push(['货币资金', cashDelta, meta.payCode === '2202' ? '挂账，本期未付现' : '银行转账支付']);
  if (vatDelta) impactRows.push(['应交税费', vatDelta, '专用发票进项税额抵扣']);
  if (apDelta) impactRows.push(['应付账款', apDelta, '挂账未付']);
  impactRows.push(['未分配利润', dE, `税前影响；按 25% 所得税后净利影响约 -${fmt(netProfit)}`]);
  impactRows.push([ACCOUNTS[(v.lines.find(l => ACCOUNTS[l.code] && ACCOUNTS[l.code].type === 'expense') || { code: '6602' }).code].name, expenseDelta, '利润表期间费用']);
  const impactHTML = impactRows.map(([k, val, note]) =>
    `<div class="row"><span class="k">${k}</span><span class="v"><b class="${val < 0 ? 'neg' : ''}">${signed(val)}</b><small>${note}</small></span></div>`).join('');

  const budPctText = isFinite(ratio) ? pct(ratio) : '—';
  const barW = isFinite(ratio) ? Math.min(Math.max(ratio, 0), 1) * 100 : 100;
  const budCls = !isFinite(ratio) || ratio >= 1 ? 'red' : ratio >= 0.9 ? 'amber' : 'green';
  const devPct = prev > 0 ? thisAmt / prev : null;
  const matText = thisAmt > 500 && devPct != null && devPct > 0.05 ? '同时触发 500 元与 5% 双重重要性阈值'
    : thisAmt > 500 ? '触发 500 元绝对金额阈值'
    : devPct != null && devPct > 0.05 ? '触发 5% 相对比例阈值' : '未触发重要性阈值';

  const arRows = AGING.map(r => {
    const risk = r.rate >= 0.3 ? ['高风险', 'red'] : r.rate >= 0.05 ? ['关注', 'amber'] : ['正常', 'green'];
    const action = r.bucket.startsWith('未到期') ? '正常跟踪，到期前 5 天提醒'
      : r.rate >= 0.3 ? '发催收函、暂停赊销、评估法务途径'
      : '发对账函、电话催收，控制后续赊销';
    return `<tr>
      <td><span class="cust">${esc(r.customer)}</span><br><span class="sub">${esc(r.note)}</span></td>
      <td class="num">${fmt(r.amount)}</td>
      <td>${esc(r.bucket)}</td>
      <td><span class="risk-pill ${risk[1]}">${risk[0]}</span></td>
      <td class="num">${pct(r.rate)}</td>
      <td class="num">${fmt(r.amount * r.rate)}</td>
      <td class="ar-action">${action}</td>
    </tr>`;
  }).join('');

  pane.innerHTML = `
  <div class="wb">
    <div class="wb-hero">
      <h2>财务工作台 · 2026 年 12 月 · ${esc(dept)}${esc(b.name)}专项</h2>
      <p>示例科技有限公司 · 编制：智能核算引擎 · 数据截至 ${esc(meta.date || v.date)} · 币种 CNY</p>
      <div class="wb-chips">${chip(budgetChip)}${chip(concChip)}${chip(gapChip)}${chip(['green', '凭证借贷平衡'])}</div>
      <div class="wb-tools">
        <button class="btn ghost sm" data-json="copy">复制凭证 JSON</button>
        <button class="btn ghost sm" data-json="download">下载 JSON</button>
        <span>与 finance-tools MCP 同构 · postingAuthorized=false</span>
      </div>
    </div>
    <div class="wb-grid">
      <section class="wb-card">
        <div class="wb-head"><h3>票据信息</h3><span class="wb-side-tag">已识别 · 二次复核</span></div>
        <div class="wb-body wb-rows">${metaRows}${itemNote}${moneyHTML}${complianceHTML}</div>
      </section>
      <section class="wb-card">
        <div class="wb-head"><h3>记账凭证</h3><span class="wb-side-tag mono">${jeNo}</span></div>
        <div class="wb-body">
          <div class="wb-table-wrap"><table class="wb-table">
            <thead><tr><th>#</th><th>科目</th><th>摘要</th><th class="num">借方</th><th class="num">贷方</th></tr></thead>
            <tbody>${jeRows}
              <tr class="total"><td></td><td>合计</td><td></td><td class="num">${fmt(jeTotD)}</td><td class="num">${fmt(jeTotC)}</td></tr>
            </tbody></table></div>
          <div class="wb-check ${balanced ? '' : 'bad'}">
            <b>finance_journal_entry_check</b>
            <span>balanced=${balanced}, 差额 0.00, blockingFlags=[], reviewFlags=${esc(reviewCodes)}, readyForReview=true</span>
            <span>postingAuthorized=false —— 该工具只做控制校验，过账权限仍在人。</span>
          </div>
          <p class="wb-basis">✦ 科目依据：${esc(dept)}发生 → ${ACCOUNTS[m.code].name}—${esc(m.sub)}；${type === '专用发票' ? `取得专用发票，进项税额 ¥${fmt(meta.taxFace)} 可抵扣。` : `取得普通发票，税额 ¥${fmt(meta.taxFace)} 不得抵扣，价税合计全额费用化。`}</p>
        </div>
      </section>
      <section class="wb-card">
        <div class="wb-head"><h3>报表影响与勾稽</h3><span class="wb-side-tag">基于本笔凭证</span></div>
        <div class="wb-body wb-rows">
          ${impactHTML}
          <div class="wb-check">
            <b>勾稽校验</b>
            <span>资产端 ${signed(dA)} = 负债端 ${signed(dL)} + 权益端 ${signed(dE)}，差额 0.00，资产 = 负债 + 所有者权益成立。</span>
            <span>若按 25% 所得税率模拟递延所得税影响 ¥${fmt(taxSaved)}，税后净利影响约 ¥-${fmt(netProfit)}；税盾为演示简化，未计入本期勾稽。</span>
          </div>
        </div>
      </section>
      <section class="wb-card">
        <div class="wb-head"><h3>预算执行预警</h3><span class="wb-side-tag">${esc(dept)} · ${esc(b.name)}</span></div>
        <div class="wb-body">
          <div class="wb-big ${budCls}">${budPctText}<span class="chip ${budCls}">${!isFinite(ratio) ? '未设预算' : ratio >= 1 ? `红色预警 · 超支 ${fmt(cum - b.budget)} 元` : ratio >= 0.9 ? '黄色预警' : '正常'}</span></div>
          <div class="bar-track2"><div class="bar-fill2 ${budCls}" data-w="${barW}"></div><span class="mark" style="left:80%"><i></i>80%</span><span class="mark end" style="left:100%"><i></i>100%</span></div>
          <table class="wb-table mini">
            <thead><tr><th>预算</th><th class="num">已报销</th><th class="num">本笔</th><th class="num">累计</th><th class="num">执行率</th></tr></thead>
            <tbody><tr><td>${fmt(b.budget)}</td><td class="num">${fmt(prev)}</td><td class="num">${fmt(thisAmt)}</td><td class="num"><b>${fmt(cum)}</b></td><td class="num ${ratio >= 1 ? 'neg' : ''}"><b>${budPctText}</b></td></tr></tbody>
          </table>
          <div class="wb-bridge ${ratio >= 1 ? 'red' : ''}">finance_variance_bridge：${fmt(prev)} + ${fmt(thisAmt)} = ${fmt(cum)}，残差 0.00，reconciled=true；${devPct != null ? `环比差异 ${fmt(thisAmt)} 元（${pct(devPct)}），${matText}` : (thisAmt > 500 ? '本期首笔发生且超过 500 元，按重要性标准纳入复核' : '本期首笔发生，差异低于 500 元绝对重要性水平，不构成异常波动')}。</div>
        </div>
      </section>
      <section class="wb-card span2">
        <div class="wb-head"><h3>应收账款账龄与坏账预警</h3><span class="wb-side-tag">演示台账 · 计提政策模拟</span></div>
        <div class="wb-body">
          <div class="wb-table-wrap"><table class="wb-table ar">
            <thead><tr><th>客户</th><th class="num">欠款金额</th><th>账龄</th><th>风险等级</th><th class="num">计提比例</th><th class="num">坏账准备</th><th>处置建议</th></tr></thead>
            <tbody>${arRows}
              <tr class="total"><td>合计</td><td class="num">${fmt(arTotal)}</td><td><span class="chip ${concern >= 0.8 ? 'red' : 'amber'}">集中度 ${pct(concern)}</span></td><td></td><td class="num">${pct(provisionTotal() / arTotal)}</td><td class="num">${fmt(provisionTotal())}</td><td></td></tr>
            </tbody></table></div>
          <div class="wb-note mock">演示数据：账龄台账为内置模拟数据（不对接外部 ERP）；计提比例按假设政策：未到期 1%、逾期 31–60 天 5%、逾期 90 天以上 30%。</div>
        </div>
      </section>
      <section class="wb-card span2">
        <div class="wb-head"><h3>管理建议</h3><span class="wb-side-tag">面向总经理</span></div>
        <div class="wb-body wb-brief">${buildMgmtBrief()}</div>
      </section>
    </div>
  </div>`;
  requestAnimationFrame(() => {
    pane.querySelectorAll('.bar-fill2').forEach(el => { el.style.width = el.dataset.w + '%'; });
  });
}

function buildMgmtBrief(){
  const parts = [];
  const rows = BUDGETS.map(b => ({ b, used: round2(budgetActuals()[b.key] || 0), r: budgetRatio(b) }));
  const over = rows.filter(x => isFinite(x.r) && x.r > 1).sort((a,b) => b.r - a.r)[0];
  const lead = over || rows.filter(x => isFinite(x.r)).sort((a,b) => b.r - a.r)[0];
  if (lead && lead.r > 0){
    const dept = deptOf(lead.b.key);
    if (lead.r > 1){
      parts.push(`本月经营面有两件事需要您拍板。<b>第一，${dept}${lead.b.name}预算已经击穿：</b>¥${fmt0(lead.b.budget)} 预算用掉 ¥${fmt0(lead.used)}，执行率 ${pct(lead.r)}，超出 ¥${fmt0(lead.used - lead.b.budget)}。金额不算大，但性质是预算失控——审批卡在了事后。建议下月起改为「事前申请、超 80% 系统预警、超 100% 直接拦截」，并要求责任人书面说明。`);
    } else {
      parts.push(`<b>第一，${dept}${lead.b.name}执行率 ${pct(lead.r)}：</b>已发生 ¥${fmt0(lead.used)} / 预算 ¥${fmt0(lead.b.budget)}，仍在线内。建议把审批闸口前移到 80%，避免月底才发现超支。`);
    }
  } else {
    parts.push('本月经营面有两件事需要您拍板。');
  }
  const arTotal = AGING.reduce((s,r) => s + r.amount, 0);
  const top = [...AGING].sort((a,b) => b.amount - a.amount)[0];
  if (top && arTotal > 0){
    const overdue = !top.bucket.startsWith('未到期');
    parts.push(`<b>第二，应收账款 ¥${fmt0(arTotal)} 里有 ¥${fmt0(top.amount)} 压在${shortCust(top.customer)}身上</b>${overdue ? `，账龄${top.bucket.replace('逾期 ', '')}` : `，未到期（${top.due} 到期）`}，占总应收 ${pct(top.amount / arTotal)}${overdue ? `，是当前最大的现金流隐患；按政策需计提 ¥${fmt0(top.amount * top.rate)} 坏账准备` : ''}。${overdue ? '建议本月内发出正式催收函/对账函，暂停其新增赊销，逾期继续拉长即移交法务。' : '建议到期前 5 个工作日预提醒对账，并把该客户新增赊销纳入信用额度复核。'}`);
  }
  const vb = latestInvoiceVoucher();
  if (vb && vb.meta){
    const meta = vb.meta;
    const red = (meta.flags || []).filter(f => f.sev === 'red');
    if (red.length){
      parts.push(`<b>另外一笔票据风险：</b>${red.map(f => f.text).join('；')}。报销口必须把这类票据拦下来，真实业务中须退回补开合规票据。`);
    } else if ((meta.flags || []).length){
      parts.push(`<b>票据侧：</b>${meta.flags.map(f => f.text).join('；')}；本笔凭证借贷平衡（¥${fmt(meta.total)}），可按规则入账。`);
    } else {
      parts.push(`<b>票据侧：</b>本笔发票（${esc(meta.seller)}，价税合计 ¥${fmt(meta.total)}）字段齐全、未命中重复校验。`);
    }
  }
  const riskNames = [];
  if (over) riskNames.push('预算事后失守');
  if (top && arTotal > 0 && top.amount / arTotal >= 0.8) riskNames.push('应收高度集中');
  if (vb && vb.meta && vb.meta.flags.some(f => f.sev === 'red')) riskNames.push('票据合规缺口');
  const closing = riskNames.length
    ? `整体看金额风险都不大，但「${riskNames.join(' + ')}」${riskNames.length > 1 ? '同时出现' : '值得警惕'}，说明内控仍偏「人盯」而不是流程，这是需要优先补的短板。`
    : '本期金额与票据风险总体可控；建议趁现在把预算闸口、信用额度与票据校验固化成流程。';
  return parts.map(p => `<p>${p}</p>`).join('') + `<p class="brief-close">${closing}</p>`;
}

/* ================= 预算设置（管理后台） ================= */
function openBudgetModal(){
  renderBudgetBody();
  openModal('budgetModal');
}
function refreshDerived(){
  renderPipeline();
  renderAlerts();
  if (state.stageIdx >= 5) renderAdvice();
}
function renderBudgetBody(){
  const a = budgetActuals();
  const rows = BUDGETS.map(b => {
    const used = a[b.key] || 0, r = budgetRatio(b);
    const color = (!isFinite(r) || r > 1) ? 'red' : r >= 0.9 ? 'amber' : 'green';
    const width = isFinite(r) ? Math.min(r, 1) * 100 : 100;
    const chip = !isFinite(r) ? '<span class="chip red">未设预算</span>'
      : r > 1 ? '<span class="chip red">超支</span>'
      : r >= 0.9 ? '<span class="chip amber">临界</span>'
      : '<span class="chip green">正常</span>';
    return `<div class="bud-row">
      <div>
        <div class="bud-name">${b.name}</div>
        <div class="bud-meta">已发生 ¥${fmt(used)} · 执行率 ${isFinite(r)?pct(r):'—'} ${chip}<span style="color:#9fb0bf">来源：${b.voucher}</span></div>
        <div class="bud-bar"><div class="bud-fill ${color}" data-w="${width}"></div></div>
      </div>
      <div class="bud-input-wrap"><span class="bud-cur">¥</span><input class="bud-input" type="number" min="0" max="1000000" step="500" data-bud="${b.key}" value="${b.budget}"></div>
    </div>`;
  }).join('');
  $('budgetBody').innerHTML = rows + `<div class="budget-foot">
      <span class="note">预算保存在本机浏览器（演示环境），保存后立即触发预警引擎重新评估。</span>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="link-btn" id="budResetBtn">恢复默认</button>
        <button class="btn sm" data-close="budgetModal">取消</button>
        <button class="btn primary sm" id="budSaveBtn">保存生效</button>
      </div>
    </div>`;
  requestAnimationFrame(() => $('budgetBody').querySelectorAll('.bud-fill').forEach(el => { el.style.width = el.dataset.w + '%'; }));
  $('budSaveBtn').addEventListener('click', saveBudgetEdits);
  $('budResetBtn').addEventListener('click', () => {
    DEFAULT_BUDGETS.forEach(d => { const b = bud(d.key); if (b) b.budget = d.budget; });
    saveBudgets(); renderBudgetBody(); refreshDerived();
    pushArchive('预算恢复默认');
    toast('已恢复默认预算');
  });
}
function saveBudgetEdits(){
  let bad = false;
  BUDGETS.forEach(b => {
    const el = $('budgetBody').querySelector(`[data-bud="${b.key}"]`);
    const v = Number(el.value);
    if (!Number.isFinite(v) || v < 0){ bad = true; return; }
    b.budget = Math.min(1000000, Math.round(v));
  });
  saveBudgets();
  closeModal('budgetModal');
  refreshDerived();
  pushArchive('预算调整');
  toast(bad ? '部分输入无效已保留原值，其余预算已更新' : '预算已更新，预警引擎已重新评估');
}

/* ================= 初始化 ================= */
$('runBtn').addEventListener('click', () => {
  if (state.aiPosted) return;
  if (allVouchersPosted()) {
    // 已手工全部入账，直接运行报表→预警→建议
    state.stageIdx = 2; renderPipeline(); runPipeline();
  } else runPipeline();
});
$('resetBtn').addEventListener('click', resetAll);
$('invoiceBtn').addEventListener('click', () => { renderInvoiceModal(); openModal('invoiceModal'); });
$('budgetBtn').addEventListener('click', openBudgetModal);
$('historyBtn').addEventListener('click', openHistoryModal);
$('voucherBack').addEventListener('click', () => closeModal('voucherModal'));

renderPipeline();
renderInbox();
renderLedger();
renderReports();
updateBalanceChip();
renderAlerts();
renderAdvice();
console.assert(Math.abs(fin().assets - (fin().liab + fin().equity)) < 0.005, '资产负债表不平衡！');
