/* =========================================================
   Quitô · controle simples de contas, ganhos e valores a receber
   Login e dados ficam no Supabase (ver db.js e supabase/schema.sql).
   ========================================================= */
import * as db from './db.js';

const LOCAL_KEYS = ['quito:v1', 'grana:v1']; // dados da versão antiga, salvos só no aparelho
const THEME_KEY = 'quito:theme';
const MIGRATED_KEY = 'quito:local-imported';
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmt = (v) => brl.format(Math.round((v || 0) * 100) / 100);
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const CATEGORIES = [
  { id: 'moradia', label: 'Moradia', emoji: '🏠', color: '#a78bfa' },
  { id: 'transporte', label: 'Transporte', emoji: '🚗', color: '#60a5fa' },
  { id: 'contas', label: 'Luz, água, net', emoji: '💡', color: '#fbbf24' },
  { id: 'alimentacao', label: 'Alimentação', emoji: '🍔', color: '#fb923c' },
  { id: 'cartao', label: 'Cartão', emoji: '💳', color: '#f472b6' },
  { id: 'assinaturas', label: 'Assinaturas', emoji: '📺', color: '#22d3ee' },
  { id: 'saude', label: 'Saúde', emoji: '💊', color: '#34d399' },
  { id: 'educacao', label: 'Educação', emoji: '📚', color: '#818cf8' },
  { id: 'lazer', label: 'Lazer', emoji: '🎉', color: '#f87171' },
  { id: 'outros', label: 'Outros', emoji: '📦', color: '#94a3b8' },
];
const catById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1];

/* ---------- Ícones ---------- */
const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = {
  home: svg('<path d="M3 11 12 4l9 7"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>'),
  bill: svg('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  income: svg('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  people: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14a6 6 0 0 1 3.5 6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="M5 12.5 10 17l9-10"/>'),
  left: svg('<path d="M15 6l-6 6 6 6"/>'),
  right: svg('<path d="M9 6l6 6-6 6"/>'),
  sliders: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  alert: svg('<path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  download: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  upload: svg('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  sparkles: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  arrowUp: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  arrowDown: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
};

/* ---------- Estado ---------- */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignora */ } },
};
let state = { items: [], done: {}, theme: store.get(THEME_KEY) || 'dark' };
const ui = { tab: 'home', ym: ymOf(new Date()), filter: 'all' };
const session = { user: null, loading: true, lastFetch: 0, authMode: 'login', notice: null };

function save() { store.set(THEME_KEY, state.theme); } // só o tema fica no aparelho

function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Roda uma gravação no banco; se falhar, avisa e recarrega do servidor
async function persist(promise) {
  try { await promise; return true; }
  catch (e) {
    console.error(e);
    toast(navigator.onLine ? 'Não consegui salvar. Tente de novo.' : 'Sem internet: não salvou.');
    await refresh();
    return false;
  }
}

async function refresh(animate = false) {
  if (!session.user) return;
  try {
    const d = await db.fetchAll();
    state.items = d.items; state.done = d.done;
    session.lastFetch = Date.now();
  } catch (e) {
    console.error(e);
    toast('Não consegui carregar seus dados');
  }
  session.loading = false;
  render(animate);
}

function localData() {
  if (store.get(MIGRATED_KEY)) return null;
  for (const k of LOCAL_KEYS) {
    try {
      const s = JSON.parse(store.get(k));
      if (s && Array.isArray(s.items) && s.items.length) return s;
    } catch (e) { /* ignora */ }
  }
  return null;
}

/* ---------- Datas ---------- */
function ymOf(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function parseYm(ym) { const [y, m] = ym.split('-').map(Number); return { y, m }; }
function addMonths(ym, n) { const { y, m } = parseYm(ym); return ymOf(new Date(y, m - 1 + n, 1)); }
function monthDiff(a, b) { const A = parseYm(a), B = parseYm(b); return (B.y - A.y) * 12 + (B.m - A.m); }
function daysIn(ym) { const { y, m } = parseYm(ym); return new Date(y, m, 0).getDate(); }
function today() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function dueDate(item, ym) { const { y, m } = parseYm(ym); return new Date(y, m - 1, Math.min(item.day || 1, daysIn(ym))); }
function shortDate(d) { return `${d.getDate()}/${MONTHS_SHORT[d.getMonth()]}`; }
function monthName(ym) { const { y, m } = parseYm(ym); return `${MONTHS[m - 1]} ${y}`; }

/* ---------- Regras ---------- */
function occurs(item, ym) {
  const d = monthDiff(item.start, ym);
  if (d < 0) return false;
  if (item.repeat === 'once') return d === 0;
  if (item.repeat === 'installments') return d < (item.installments || 1);
  return true; // mensal
}
const isDone = (item, ym) => !!(state.done[item.id] && state.done[item.id][ym]);

function statusOf(due, done) {
  if (done) return 'done';
  const diff = Math.round((due - today()) / 86400000);
  if (diff < 0) return 'late';
  if (diff === 0) return 'today';
  if (diff <= 3) return 'soon';
  return 'open';
}
function entry(item, ym) {
  const due = dueDate(item, ym);
  const done = isDone(item, ym);
  return { item, ym, due, done, status: statusOf(due, done) };
}

function monthData(ym) {
  const by = { expense: [], income: [], receivable: [] };
  state.items.forEach((it) => { if (by[it.type] && occurs(it, ym)) by[it.type].push(entry(it, ym)); });
  Object.values(by).forEach((a) => a.sort((x, y) => x.due - y.due || x.item.name.localeCompare(y.item.name)));
  const sum = (arr, f = () => true) => arr.filter(f).reduce((s, e) => s + e.item.amount, 0);
  const t = {};
  for (const k of Object.keys(by)) { t[k] = sum(by[k]); t[k + 'Done'] = sum(by[k], (e) => e.done); }
  return { by, t };
}

// Pendências reais (até 12 meses pra trás + próximo mês), independente do mês aberto
function pendingAlerts() {
  const cur = ymOf(new Date());
  const list = [];
  state.items.forEach((it) => {
    if (it.type === 'income') return;
    for (let k = 12; k >= -1; k--) {
      const ym = addMonths(cur, -k);
      if (!occurs(it, ym)) continue;
      const e = entry(it, ym);
      if (e.status === 'late' || e.status === 'today' || e.status === 'soon') list.push(e);
    }
  });
  return list.sort((a, b) => a.due - b.due);
}

/* ---------- Utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function parseMoney(str) {
  let s = String(str || '').replace(/[R$\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
const moneyInput = (n) => (n || n === 0 ? n.toFixed(2).replace('.', ',') : '');
function colorFor(name) {
  const palette = ['#8b7bff', '#4fd1c5', '#f472b6', '#fb923c', '#60a5fa', '#34d399', '#f87171', '#a78bfa'];
  let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}
const people = () => [...new Set(state.items.filter((i) => i.type === 'receivable' && i.person).map((i) => i.person))];

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

/* =========================================================
   Renderização
   ========================================================= */
const view = $('#view');

function render(animate = false) {
  document.documentElement.dataset.theme = state.theme;
  $('meta[name="theme-color"]').setAttribute('content', state.theme === 'light' ? '#f3f4f9' : '#07080a');

  const isNow = ui.ym === ymOf(new Date());
  const { y, m } = parseYm(ui.ym);
  $('#monthLabel').innerHTML = `${isNow ? '<i class="now-dot"></i>' : ''}${MONTHS[m - 1]} <span>${y}</span>${isNow ? '' : '<em class="back">hoje</em>'}`;
  document.querySelectorAll('.tabbar [data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));

  document.body.classList.toggle('auth', !session.user);
  if (session.loading) { view.innerHTML = renderLoading(); return; }
  if (!session.user) { view.innerHTML = renderAuth(); bindAuth(); if (animate) { view.classList.remove('fade'); void view.offsetWidth; view.classList.add('fade'); } return; }
  view.innerHTML = ui.tab === 'home' ? renderHome() : renderList(ui.tab);
  if (animate) { view.classList.remove('fade'); void view.offsetWidth; view.classList.add('fade'); }
}

function renderHome() {
  if (!state.items.length) return renderEmpty();
  const { by, t } = monthData(ui.ym);
  const entra = t.income + t.receivable;
  const sai = t.expense;
  const saldo = entra - sai;
  const caixa = t.incomeDone + t.receivableDone - t.expenseDone;
  const paid = by.expense.filter((e) => e.done).length;
  const total = by.expense.length;
  const pct = total ? (paid / total) * 100 : 0;
  const voceBanca = Math.max(0, t.expense - t.receivable);

  // Gastos por categoria
  const cats = {};
  by.expense.forEach((e) => { cats[e.item.category] = (cats[e.item.category] || 0) + e.item.amount; });
  const alerts = pendingAlerts();
  const catList = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const maxCat = catList.length ? catList[0][1] : 1;

  const alertKeys = new Set(alerts.map((e) => e.item.id + e.ym));
  const upcoming = by.expense.filter((e) => !e.done && !alertKeys.has(e.item.id + e.ym)).slice(0, 5);

  return `
    <section class="card hero">
      <div class="hero-top">
        <span class="eyebrow">Saldo previsto em ${MONTHS[parseYm(ui.ym).m - 1].toLowerCase()}</span>
        <span class="pill money-num">Em caixa: ${fmt(caixa)}</span>
      </div>
      <div class="hero-value ${saldo < 0 ? 'neg' : ''}">${fmt(saldo)}</div>
      <div class="hero-flow">
        <span class="up">${ICON.arrowUp} Entra ${fmt(entra)}</span>
        <span class="down">${ICON.arrowDown} Sai ${fmt(sai)}</span>
      </div>
      <div class="progress"><div style="width:${pct}%"></div></div>
      <div class="progress-label">
        <span><b>${paid}</b> de <b>${total}</b> contas pagas</span>
        <span class="money-num">falta ${fmt(t.expense - t.expenseDone)}</span>
      </div>
    </section>

    <div class="stats">
      ${statCard('income', 'Ganhos', 'var(--green)', fmt(t.income), `Recebido ${fmt(t.incomeDone)}`)}
      ${statCard('expense', 'Gastos', 'var(--red)', fmt(t.expense), `Pago ${fmt(t.expenseDone)}`)}
      ${statCard('receivable', 'A receber', 'var(--accent-2)', fmt(t.receivable), `Falta ${fmt(t.receivable - t.receivableDone)}`)}
      ${statCard('expense', 'Você banca', 'var(--accent)', fmt(voceBanca), 'gastos menos ajudas')}
    </div>

    ${alerts.length ? `
    <section class="section">
      <div class="section-head">
        <h2>${ICON.alert} Atenção</h2>
        <span class="meta">${alerts.length} ${alerts.length === 1 ? 'pendência' : 'pendências'}</span>
      </div>
      <div class="list">${alerts.map((e) => rowHTML(e, { showDate: true })).join('')}</div>
    </section>` : ''}

    <section class="section">
      <div class="section-head">
        <h2>Próximas contas</h2>
        <button class="link" data-goto="expense">Ver todas</button>
      </div>
      ${upcoming.length
        ? `<div class="list">${upcoming.map((e) => rowHTML(e)).join('')}</div>`
        : `<div class="list-empty">${!total ? 'Nenhuma conta neste mês.' : paid === total ? '🎉 Tudo pago neste mês!' : 'O resto está lá em cima, em Atenção 👆'}</div>`}
    </section>

    ${catList.length ? `
    <section class="section">
      <div class="section-head"><h2>Para onde vai o dinheiro</h2></div>
      <div class="card cat-bars">
        ${catList.map(([id, v]) => {
          const c = catById(id);
          return `<div>
            <div class="cat-bar-top"><span>${c.emoji} ${c.label}</span><span>${fmt(v)}</span></div>
            <div class="cat-bar-track"><div class="cat-bar-fill" style="width:${(v / maxCat) * 100}%;background:${c.color}"></div></div>
          </div>`;
        }).join('')}
      </div>
    </section>` : ''}
  `;
}

function statCard(goto, label, color, value, sub) {
  return `<button class="card stat" data-goto="${goto}">
    <span class="stat-label"><i class="dot" style="background:${color}"></i>${label}</span>
    <span class="stat-value">${value}</span>
    <span class="stat-sub">${sub}</span>
  </button>`;
}

function renderEmpty() {
  const local = localData();
  if (local) {
    return `
    <section class="card empty">
      <div class="empty-art">📲</div>
      <h2>Achamos dados neste aparelho</h2>
      <p>Tem <b>${local.items.length} lançamentos</b> salvos aqui da versão antiga. Quer levar tudo pra sua conta? Assim eles aparecem no celular e no PC.</p>
      <div class="btns">
        <button class="btn primary" data-action="migrate">${ICON.upload} Importar pra minha conta</button>
        <button class="btn ghost" data-action="skip-migrate">Começar do zero</button>
      </div>
    </section>`;
  }
  const name = (session.user?.user_metadata?.name || '').split(' ')[0];
  return `
    <section class="card empty">
      <div class="empty-art">💸</div>
      <h2>${name ? `Bora, ${esc(name)}!` : 'Bora organizar o mês?'}</h2>
      <p>Cadastre o que você ganha e as contas que paga. O Quitô mostra quanto vai sobrar e avisa o que está vencendo.</p>
      <div class="btns">
        <button class="btn primary" data-action="add">${ICON.plus} Adicionar o primeiro</button>
        <button class="btn ghost" data-action="example">${ICON.sparkles} Ver com dados de exemplo</button>
      </div>
    </section>`;
}

const LIST_TEXT = {
  expense: { title: 'Contas', sub: 'Tudo o que sai do seu bolso', done: 'Pago', pending: 'A pagar', fDone: 'Pagas', empty: 'Nenhuma conta neste mês.' },
  income: { title: 'Ganhos', sub: 'Salário, freelas, extras', done: 'Recebido', pending: 'A receber', fDone: 'Recebidos', empty: 'Nenhum ganho neste mês.' },
  receivable: { title: 'A receber', sub: 'O que as pessoas têm que te passar', done: 'Recebido', pending: 'Pendente', fDone: 'Recebidos', empty: 'Ninguém te deve nada neste mês.' },
};

function renderList(type) {
  const { by } = monthData(ui.ym);
  const all = by[type];
  const txt = LIST_TEXT[type];
  const total = all.reduce((s, e) => s + e.item.amount, 0);
  const done = all.filter((e) => e.done).reduce((s, e) => s + e.item.amount, 0);
  const list = all.filter((e) => ui.filter === 'all' || (ui.filter === 'done' ? e.done : !e.done));

  let peopleHTML = '';
  if (type === 'receivable' && all.length) {
    const g = {};
    all.forEach((e) => {
      const p = e.item.person || 'Alguém';
      g[p] = g[p] || { total: 0, pending: 0 };
      g[p].total += e.item.amount;
      if (!e.done) g[p].pending += e.item.amount;
    });
    peopleHTML = `<div class="people">${Object.entries(g).sort((a, b) => b[1].total - a[1].total).map(([p, v]) => `
      <div class="card person">
        <div class="person-top"><span class="avatar" style="background:${colorFor(p)}">${esc(p[0].toUpperCase())}</span>${esc(p)}</div>
        <div class="person-value">${fmt(v.total)}</div>
        <div class="person-sub">${v.pending ? `falta ${fmt(v.pending)}` : '✅ tudo recebido'}</div>
      </div>`).join('')}</div>`;
  }

  return `
    <div class="page-head">
      <h1>${txt.title}</h1>
      <p>${txt.sub} · ${monthName(ui.ym)}</p>
    </div>
    <div class="summary">
      <div><span>Total</span><strong>${fmt(total)}</strong></div>
      <div><span>${txt.done}</span><strong style="color:var(--green)">${fmt(done)}</strong></div>
      <div><span>Falta</span><strong style="color:${type === 'expense' ? 'var(--red)' : 'var(--amber)'}">${fmt(total - done)}</strong></div>
    </div>
    ${peopleHTML}
    <div class="chips">
      ${[['all', 'Todos'], ['pending', txt.pending], ['done', txt.fDone]].map(([k, l]) =>
        `<button class="chip-btn ${ui.filter === k ? 'active' : ''}" data-filter="${k}">${l}</button>`).join('')}
    </div>
    ${list.length
      ? `<div class="list">${list.map((e) => rowHTML(e)).join('')}</div>`
      : `<div class="list-empty">${all.length ? 'Nada por aqui com esse filtro.' : txt.empty}
          ${all.length ? '' : `<div><button class="btn small ghost" data-action="add">${ICON.plus} Adicionar</button></div>`}
        </div>`}
  `;
}

function rowHTML(e, opts = {}) {
  const it = e.item;
  let icon;
  if (it.type === 'expense') {
    const c = catById(it.category);
    icon = `<span class="row-icon" style="background:${c.color}22">${c.emoji}</span>`;
  } else if (it.type === 'income') {
    icon = `<span class="row-icon" style="background:rgba(52,211,153,.15);color:var(--green)">${ICON.income}</span>`;
  } else {
    const p = it.person || '?';
    icon = `<span class="row-icon" style="background:${colorFor(p)}">${esc(p[0].toUpperCase())}</span>`;
  }

  const sub = [];
  const dayTxt = opts.showDate ? shortDate(e.due) : `dia ${e.due.getDate()}`;
  sub.push(`<span>${it.type === 'expense' ? `Vence ${dayTxt}` : it.type === 'income' ? `Cai ${dayTxt}` : `${esc(it.person)} · ${dayTxt}`}</span>`);
  if (it.repeat === 'installments') sub.push(`<span class="tag">${monthDiff(it.start, e.ym) + 1}/${it.installments}</span>`);
  else if (it.repeat === 'monthly') sub.push('<span class="tag">mensal</span>');

  if (it.type === 'expense') {
    const helpers = state.items.filter((r) => r.type === 'receivable' && r.linkedTo === it.id && occurs(r, e.ym));
    helpers.forEach((h) => sub.push(`<span class="helper">${esc(h.person)} ajuda ${fmt(h.amount)}</span>`));
  }
  if (it.type === 'receivable' && it.linkedTo) {
    const target = state.items.find((x) => x.id === it.linkedTo);
    if (target) sub.push(`<span>→ ${esc(target.name)}</span>`);
  }

  const badge = badgeFor(it.type, e);
  if (badge) sub.push(badge);

  const doneLabel = it.type === 'expense' ? 'pago' : 'recebido';
  return `
    <div class="row ${e.done ? 'is-done' : ''} st-${it.type === 'income' ? 'open' : e.status}">
      <button class="check ${e.done ? 'on' : ''}" data-toggle="${it.id}" data-ym="${e.ym}" aria-label="Marcar como ${doneLabel}">${ICON.check}</button>
      ${icon}
      <div class="row-main" data-edit="${it.id}">
        <div class="row-name">${esc(it.name)}</div>
        <div class="row-sub">${sub.join('')}</div>
      </div>
      <div class="row-amount t-${it.type}" data-edit="${it.id}">${it.type === 'expense' ? '' : '+'}${fmt(it.amount)}</div>
    </div>`;
}

function badgeFor(type, e) {
  if (e.done) return `<span class="badge done">${type === 'expense' ? 'Pago' : 'Recebido'}</span>`;
  if (type === 'income') return '';
  const diff = Math.round((e.due - today()) / 86400000);
  if (e.status === 'late') {
    const d = -diff;
    return `<span class="badge late">${type === 'expense' ? 'Atrasada' : 'Atrasado'} ${d === 1 ? '1 dia' : d + ' dias'}</span>`;
  }
  if (e.status === 'today') return `<span class="badge today">${type === 'expense' ? 'Vence hoje' : 'Hoje'}</span>`;
  if (e.status === 'soon') return `<span class="badge soon">${type === 'expense' ? 'Vence' : 'Chega'} em ${diff} ${diff === 1 ? 'dia' : 'dias'}</span>`;
  return '';
}

/* =========================================================
   Ações
   ========================================================= */
async function toggleDone(id, ym) {
  const it = state.items.find((i) => i.id === id);
  if (!it) return;
  state.done[id] = state.done[id] || {};
  if (state.done[id][ym]) delete state.done[id][ym];
  else state.done[id][ym] = true;
  render();
  const on = !!state.done[id][ym];
  const word = it.type === 'expense' ? (on ? 'paga ✅' : 'pendente') : (on ? 'recebido ✅' : 'pendente');
  toast(`${it.name}: ${word}`);
  await persist(db.setDone(id, ym, on));
}

function setTab(tab) {
  if (ui.tab !== tab) ui.filter = 'all';
  ui.tab = tab;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  render(true);
}

/* ---------- Sheet ---------- */
const backdrop = $('#backdrop');
const sheet = $('#sheet');

function openSheet(html) {
  sheet.innerHTML = `<div class="sheet-handle"></div>${html}`;
  backdrop.hidden = false;
  document.body.classList.add('locked');
  requestAnimationFrame(() => requestAnimationFrame(() => backdrop.classList.add('open')));
}
function closeSheet() {
  backdrop.classList.remove('open');
  document.body.classList.remove('locked');
  setTimeout(() => { backdrop.hidden = true; sheet.innerHTML = ''; }, 300);
}

/* ---------- Formulário ---------- */
function openForm(item, presetType) {
  const isEdit = !!item;
  const it = item ? { ...item } : {
    type: presetType || (ui.tab !== 'home' ? ui.tab : 'expense'),
    name: '', amount: null, category: 'outros', person: '', repeat: 'monthly',
    installments: 12, day: Math.min(new Date().getDate(), 28), start: ui.ym, linkedTo: '', note: '',
  };
  const expenses = state.items.filter((i) => i.type === 'expense');
  const radio = (name, value, label, checked) =>
    `<input type="radio" id="${name}-${value}" name="${name}" value="${value}" ${checked ? 'checked' : ''}><label for="${name}-${value}">${label}</label>`;

  openSheet(`
    <div class="sheet-head">
      <h2>${isEdit ? 'Editar' : 'Novo lançamento'}</h2>
      <button class="icon-btn" data-close aria-label="Fechar">${ICON.x}</button>
    </div>
    <form id="itemForm" novalidate autocomplete="off">
      <div class="field">
        <div class="seg seg-type">
          ${radio('type', 'expense', 'Gasto', it.type === 'expense')}
          ${radio('type', 'income', 'Ganho', it.type === 'income')}
          ${radio('type', 'receivable', 'A receber', it.type === 'receivable')}
        </div>
      </div>

      <label class="field" data-f="person">
        <span class="field-label">Quem vai te passar?</span>
        <input name="person" list="peopleList" placeholder="Ex: Pai, Namorada" maxlength="30" value="${esc(it.person)}">
        <datalist id="peopleList">${people().map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      </label>

      <label class="field" data-f="name">
        <span class="field-label" id="nameLabel">Nome</span>
        <input name="name" placeholder="Ex: Parcela do carro" maxlength="60" value="${esc(it.name)}">
      </label>

      <label class="field" data-f="amount">
        <span class="field-label">Valor</span>
        <div class="money"><em>R$</em><input name="amount" inputmode="decimal" placeholder="0,00" value="${moneyInput(it.amount)}"></div>
      </label>

      <div class="field" data-f="category">
        <span class="field-label">Categoria</span>
        <div class="cats">${CATEGORIES.map((c) => radio('category', c.id, `${c.emoji} ${c.label}`, it.category === c.id)).join('')}</div>
      </div>

      <div class="field">
        <span class="field-label">Repete?</span>
        <div class="seg">
          ${radio('repeat', 'monthly', 'Todo mês', it.repeat === 'monthly')}
          ${radio('repeat', 'installments', 'Parcelado', it.repeat === 'installments')}
          ${radio('repeat', 'once', 'Só uma vez', it.repeat === 'once')}
        </div>
      </div>

      <div class="grid2">
        <label class="field" data-f="day">
          <span class="field-label" id="dayLabel">Dia do vencimento</span>
          <input name="day" type="number" inputmode="numeric" min="1" max="31" value="${it.day}">
        </label>
        <label class="field" data-f="installments">
          <span class="field-label">Nº de parcelas</span>
          <input name="installments" type="number" inputmode="numeric" min="1" max="600" value="${it.installments || 12}">
        </label>
        <label class="field" data-f="start">
          <span class="field-label" id="startLabel">Começa em</span>
          <input name="start" type="month" value="${it.start}">
        </label>
      </div>
      <p class="field hint" data-f="instHint">Dica: se você já pagou algumas parcelas, coloque o mês da 1ª parcela. O app calcula sozinho em qual você está.</p>

      <label class="field" data-f="linkedTo">
        <span class="field-label">É pra ajudar em qual conta? (opcional)</span>
        <select name="linkedTo">
          <option value="">Nenhuma</option>
          ${expenses.map((x) => `<option value="${x.id}" ${it.linkedTo === x.id ? 'selected' : ''}>${esc(x.name)} · ${fmt(x.amount)}</option>`).join('')}
        </select>
      </label>

      <label class="field">
        <span class="field-label">Observação (opcional)</span>
        <input name="note" maxlength="120" placeholder="Algum detalhe pra lembrar" value="${esc(it.note)}">
      </label>

      <div class="form-actions">
        ${isEdit ? `<button type="button" class="btn danger" id="delBtn">${ICON.trash}</button>` : ''}
        <button type="submit" class="btn primary">${isEdit ? 'Salvar alterações' : 'Adicionar'}</button>
      </div>
    </form>
  `);

  const form = $('#itemForm');
  const F = new Proxy({}, { get: (_, k) => form.elements[k] });
  const show = (f, on) => form.querySelectorAll(`[data-f="${f}"]`).forEach((el) => on ? el.removeAttribute('data-hide') : el.setAttribute('data-hide', ''));

  function sync() {
    const type = F.type.value;
    const repeat = F.repeat.value;
    show('person', type === 'receivable');
    show('linkedTo', type === 'receivable' && expenses.length > 0);
    show('category', type === 'expense');
    show('installments', repeat === 'installments');
    show('instHint', repeat === 'installments');
    $('#dayLabel').textContent = type === 'expense' ? 'Dia do vencimento' : 'Dia que cai';
    $('#startLabel').textContent = repeat === 'installments' ? '1ª parcela em' : repeat === 'once' ? 'Mês' : 'Começa em';
    $('#nameLabel').textContent = type === 'receivable' ? 'Pra quê?' : 'Nome';
    F.name.placeholder = type === 'expense' ? 'Ex: Parcela do carro' : type === 'income' ? 'Ex: Salário' : 'Ex: Ajuda na parcela do carro';
  }
  form.addEventListener('change', sync);
  sync();

  // Ao escolher a conta ligada, sugere nome automaticamente
  F.linkedTo.addEventListener('change', () => {
    const target = expenses.find((x) => x.id === F.linkedTo.value);
    if (target && !F.name.value.trim()) F.name.value = target.name;
    if (target) {
      // Copia a repetição da conta, mas começa no mês escolhido (sem criar pendências antigas)
      F.repeat.value = target.repeat;
      if (target.repeat === 'installments' && /^\d{4}-\d{2}$/.test(F.start.value)) {
        const left = target.installments - Math.max(0, monthDiff(target.start, F.start.value));
        F.installments.value = Math.max(1, left);
      }
      sync();
    }
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    form.querySelectorAll('.field.error').forEach((f) => f.classList.remove('error'));
    const type = F.type.value;
    const repeat = F.repeat.value;
    const data = {
      id: it.id || uid(),
      type,
      name: F.name.value.trim(),
      amount: parseMoney(F.amount.value),
      category: type === 'expense' ? (F.category.value || 'outros') : undefined,
      person: type === 'receivable' ? F.person.value.trim() : undefined,
      repeat,
      installments: repeat === 'installments' ? parseInt(F.installments.value, 10) : undefined,
      day: parseInt(F.day.value, 10),
      start: F.start.value,
      linkedTo: type === 'receivable' ? (F.linkedTo.value || undefined) : undefined,
      note: F.note.value.trim() || undefined,
    };
    if (type === 'receivable' && !data.name && data.person) data.name = `Ajuda de ${data.person}`;

    const errors = [];
    if (type === 'receivable' && !data.person) errors.push(['person', 'Diz quem vai te passar']);
    if (!data.name) errors.push(['name', 'Dá um nome pra isso']);
    if (!(data.amount > 0)) errors.push(['amount', 'Coloca um valor válido']);
    if (!(data.day >= 1 && data.day <= 31)) errors.push(['day', 'Dia entre 1 e 31']);
    if (repeat === 'installments' && !(data.installments >= 1)) errors.push(['installments', 'Nº de parcelas inválido']);
    if (!/^\d{4}-\d{2}$/.test(data.start)) errors.push(['start', 'Escolha o mês (AAAA-MM)']);
    if (errors.length) {
      errors.forEach(([f]) => form.querySelector(`[data-f="${f}"]`)?.classList.add('error'));
      toast(errors[0][1]);
      return;
    }
    Object.keys(data).forEach((k) => data[k] === undefined && delete data[k]);

    const unlink = isEdit && type !== 'expense' && state.items.some((x) => x.linkedTo === data.id);
    if (isEdit) {
      state.items = state.items.map((x) => (x.id === data.id ? data : x));
      if (unlink) state.items.forEach((x) => { if (x.linkedTo === data.id) delete x.linkedTo; });
    } else {
      state.items.push(data);
    }
    closeSheet();
    render();
    toast(isEdit ? 'Alterações salvas' : 'Adicionado ✨');
    await persist((async () => { if (unlink) await db.unlinkFrom(data.id); await db.upsertItem(data); })());
  });

  const delBtn = $('#delBtn');
  if (delBtn) {
    delBtn.addEventListener('click', async () => {
      if (!delBtn.classList.contains('confirm')) {
        delBtn.classList.add('confirm');
        delBtn.innerHTML = `${ICON.trash} Toque de novo pra apagar`;
        setTimeout(() => { if (delBtn.isConnected) { delBtn.classList.remove('confirm'); delBtn.innerHTML = ICON.trash; } }, 3000);
        return;
      }
      state.items = state.items.filter((x) => x.id !== it.id);
      state.items.forEach((x) => { if (x.linkedTo === it.id) delete x.linkedTo; });
      delete state.done[it.id];
      closeSheet();
      render();
      toast('Apagado');
      await persist(db.deleteItem(it.id));
    });
  }

  if (!isEdit) setTimeout(() => (it.type === 'receivable' ? F.person : F.name).focus({ preventScroll: true }), 350);
}

/* ---------- Ajustes ---------- */
function openSettings() {
  const dark = state.theme === 'dark';
  openSheet(`
    <div class="sheet-head">
      <h2>Ajustes</h2>
      <button class="icon-btn" data-close aria-label="Fechar">${ICON.x}</button>
    </div>
    <div class="account">
      <span class="avatar" style="background:${colorFor(session.user.email)}">${esc((session.user.user_metadata?.name || session.user.email)[0].toUpperCase())}</span>
      <span class="account-info"><b>${esc(session.user.user_metadata?.name || 'Sua conta')}</b><small>${esc(session.user.email)}</small></span>
      <button class="btn small ghost" data-action="logout">Sair</button>
    </div>
    <div class="settings-list">
      <button class="setting" data-action="theme">
        <span class="si">${dark ? ICON.sun : ICON.moon}</span>
        <span><b>Tema ${dark ? 'claro' : 'escuro'}</b><small>Trocar a aparência</small></span>
      </button>
      <button class="setting" data-action="export">
        <span class="si">${ICON.download}</span>
        <span><b>Fazer backup</b><small>Baixa um arquivo .json com tudo</small></span>
      </button>
      <button class="setting" data-action="import">
        <span class="si">${ICON.upload}</span>
        <span><b>Restaurar backup</b><small>Usa um arquivo .json salvo antes</small></span>
      </button>
      ${state.items.length ? '' : `
      <button class="setting" data-action="example">
        <span class="si">${ICON.sparkles}</span>
        <span><b>Carregar exemplo</b><small>Pra ver como funciona</small></span>
      </button>`}
      <button class="setting danger" data-action="wipe">
        <span class="si">${ICON.trash}</span>
        <span><b>Apagar tudo</b><small>Remove todos os lançamentos</small></span>
      </button>
    </div>
    <p class="note">🔒 Seus dados ficam na sua conta e sincronizam entre celular e PC. Só você vê seus lançamentos.</p>
  `);
}

function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'quito', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `quito-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Backup baixado 📦');
}

// Copia lançamentos (de um backup ou do aparelho) pra conta, com ids novos
async function importItems(items, done) {
  const VALID = { type: ['expense', 'income', 'receivable'], repeat: ['monthly', 'installments', 'once'] };
  const map = {};
  items.forEach((it) => { map[it.id] = uid(); });
  const clean = items
    .filter((it) => VALID.type.includes(it.type) && it.name && it.amount > 0 && /^\d{4}-\d{2}$/.test(it.start || ''))
    .map((it) => {
      const n = {
        id: map[it.id], type: it.type, name: String(it.name).slice(0, 60), amount: Math.round(it.amount * 100) / 100,
        repeat: VALID.repeat.includes(it.repeat) ? it.repeat : 'monthly',
        day: Math.min(31, Math.max(1, parseInt(it.day, 10) || 1)), start: it.start,
      };
      if (it.type === 'expense') n.category = it.category || 'outros';
      if (it.type === 'receivable') n.person = String(it.person || 'Alguém').slice(0, 30);
      if (n.repeat === 'installments') n.installments = Math.min(600, Math.max(1, parseInt(it.installments, 10) || 1));
      if (it.linkedTo && map[it.linkedTo]) n.linkedTo = map[it.linkedTo];
      if (it.note) n.note = String(it.note).slice(0, 120);
      return n;
    });
  const ids = new Set(clean.map((i) => i.id));
  clean.forEach((i) => { if (i.linkedTo && !ids.has(i.linkedTo)) delete i.linkedTo; });
  const newDone = {};
  Object.entries(done || {}).forEach(([oldId, months]) => { if (ids.has(map[oldId])) newDone[map[oldId]] = months; });
  session.loading = true; render();
  const ok = await persist(db.bulkInsert(clean, newDone));
  await refresh(true);
  return ok ? clean.length : 0;
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    let d;
    try { d = JSON.parse(reader.result); if (!Array.isArray(d.items)) throw new Error('formato'); }
    catch (e) { return toast('Esse arquivo não parece um backup do Quitô'); }
    closeSheet();
    const n = await importItems(d.items, d.done);
    if (n) toast(`Backup importado · ${n} lançamentos`);
  };
  reader.readAsText(file);
}

async function migrateLocal() {
  const local = localData();
  if (!local) return;
  const n = await importItems(local.items, local.done);
  if (n) { store.set(MIGRATED_KEY, '1'); render(); toast(`${n} lançamentos importados pra sua conta ✨`); }
}

async function loadExample() {
  const cur = ymOf(new Date());
  const id = () => uid();
  const car = id(), net = id(), stream = id();
  state.items = [
    { id: car, type: 'expense', name: 'Parcela do carro', amount: 1200, category: 'transporte', repeat: 'installments', installments: 48, day: 10, start: addMonths(cur, -5) },
    { id: id(), type: 'expense', name: 'Aluguel', amount: 950, category: 'moradia', repeat: 'monthly', day: 5, start: addMonths(cur, -8) },
    { id: net, type: 'expense', name: 'Internet', amount: 119.9, category: 'contas', repeat: 'monthly', day: 15, start: addMonths(cur, -8) },
    { id: id(), type: 'expense', name: 'Conta de luz', amount: 186.4, category: 'contas', repeat: 'monthly', day: 20, start: addMonths(cur, -8) },
    { id: stream, type: 'expense', name: 'Streaming', amount: 55.9, category: 'assinaturas', repeat: 'monthly', day: 22, start: addMonths(cur, -8) },
    { id: id(), type: 'expense', name: 'Fatura do cartão', amount: 640, category: 'cartao', repeat: 'once', day: 12, start: cur },
    { id: id(), type: 'expense', name: 'Academia', amount: 99, category: 'saude', repeat: 'monthly', day: 8, start: addMonths(cur, -3) },
    { id: id(), type: 'income', name: 'Salário', amount: 3800, repeat: 'monthly', day: 5, start: addMonths(cur, -8) },
    { id: id(), type: 'income', name: 'Freela site', amount: 450, repeat: 'once', day: 18, start: cur },
    { id: id(), type: 'receivable', name: 'Metade da parcela do carro', person: 'Pai', amount: 600, repeat: 'installments', installments: 48, day: 8, start: addMonths(cur, -5), linkedTo: car },
    { id: id(), type: 'receivable', name: 'Metade do streaming', person: 'Namorada', amount: 27.95, repeat: 'monthly', day: 20, start: addMonths(cur, -8), linkedTo: stream },
  ];
  // marca meses anteriores como pagos/recebidos, e alguns do mês atual
  state.done = {};
  const d = new Date().getDate();
  state.items.forEach((it) => {
    for (let k = 1; k <= 12; k++) {
      const ym = addMonths(cur, -k);
      if (occurs(it, ym)) { state.done[it.id] = state.done[it.id] || {}; state.done[it.id][ym] = true; }
    }
    if (occurs(it, cur) && it.day < d - 1 && it.name !== 'Internet' && it.person !== 'Pai') {
      state.done[it.id] = state.done[it.id] || {}; state.done[it.id][cur] = true;
    }
  });
  const items = state.items, done = state.done;
  closeSheet(); ui.ym = cur; ui.tab = 'home';
  session.loading = true; render();
  await persist(db.bulkInsert(items, done));
  await refresh(true);
  toast('Exemplo carregado ✨');
}

/* =========================================================
   Eventos
   ========================================================= */
function setupStaticUI() {
  $('#settingsBtn').innerHTML = ICON.sliders;
  $('#prevMonth').innerHTML = ICON.left;
  $('#nextMonth').innerHTML = ICON.right;
  $('#addBtn').innerHTML = ICON.plus;
  const tabs = { home: [ICON.home, 'Início'], expense: [ICON.bill, 'Contas'], income: [ICON.income, 'Ganhos'], receivable: [ICON.people, 'A receber'] };
  document.querySelectorAll('.tabbar [data-tab]').forEach((b) => { const [i, l] = tabs[b.dataset.tab]; b.innerHTML = `${i}<span>${l}</span>`; });
}

document.addEventListener('click', (ev) => {
  const t = ev.target.closest('button, [data-edit]');
  if (!t) {
    if (ev.target === backdrop) closeSheet();
    return;
  }
  if (t.dataset.toggle) return toggleDone(t.dataset.toggle, t.dataset.ym);
  if (t.dataset.edit) { const it = state.items.find((i) => i.id === t.dataset.edit); return it && openForm(it); }
  if (t.dataset.tab) return setTab(t.dataset.tab);
  if (t.dataset.goto) return setTab(t.dataset.goto);
  if (t.dataset.filter) { ui.filter = t.dataset.filter; return render(); }
  if (t.hasAttribute('data-close')) return closeSheet();

  switch (t.id) {
    case 'addBtn': return openForm(null);
    case 'settingsBtn': return openSettings();
    case 'prevMonth': ui.ym = addMonths(ui.ym, -1); return render(true);
    case 'nextMonth': ui.ym = addMonths(ui.ym, 1); return render(true);
    case 'monthLabel': if (ui.ym !== ymOf(new Date())) { ui.ym = ymOf(new Date()); render(true); } return;
  }

  switch (t.dataset.action) {
    case 'add': return openForm(null);
    case 'example': return loadExample();
    case 'export': return exportData();
    case 'import': return $('#importFile').click();
    case 'theme':
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      save(); render(); return openSettings();
    case 'wipe':
      if (!t.classList.contains('confirm')) {
        t.classList.add('confirm');
        t.querySelector('b').textContent = 'Toque de novo pra confirmar';
        return;
      }
      state.items = []; state.done = {};
      closeSheet(); ui.tab = 'home'; render(true);
      toast('Tudo apagado');
      return persist(db.wipeAll());
    case 'migrate': return migrateLocal();
    case 'auth-forgot': return setAuthMode('forgot');
    case 'auth-login': return setAuthMode('login');
    case 'toggle-pass': {
      const inp = t.parentElement.querySelector('input');
      inp.type = inp.type === 'password' ? 'text' : 'password';
      t.setAttribute('aria-label', inp.type === 'password' ? 'Mostrar senha' : 'Esconder senha');
      return;
    }
    case 'skip-migrate': store.set(MIGRATED_KEY, '1'); return render();
    case 'logout':
      closeSheet();
      return db.sb.auth.signOut().then(() => toast('Até logo 👋'));
  }
});

$('#importFile').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (f) importData(f);
  e.target.value = '';
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !backdrop.hidden) closeSheet();
});

// Ao voltar pro app: atualiza o mês e busca o que mudou em outro aparelho
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (session.user && Date.now() - session.lastFetch > 20000) refresh();
  else render();
});

/* =========================================================
   Login
   ========================================================= */
const appUrl = () => location.origin + location.pathname;

function authError(e) {
  const m = (e && e.message) || '';
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(m)) return 'Confirme seu e-mail primeiro: abra o link que mandamos pra você.';
  if (/already registered|already exists/i.test(m)) return 'Esse e-mail já tem conta. Tente entrar.';
  if (/password.*(at least|characters|short)/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  if (/invalid.*email|email.*invalid/i.test(m)) return 'Esse e-mail não parece válido.';
  if (/fetch|network/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet.';
  return 'Algo deu errado: ' + m;
}

function renderLoading() {
  return `<div class="loading" role="status" aria-label="Carregando"><span class="loading-mark">${LOGO}</span></div>`;
}

const LOGO = '<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M33.5 30.5A15 15 0 1 1 37 21" stroke="currentColor" stroke-width="4.4"/><path d="M24 30l6 6 13-15" stroke="var(--accent)" stroke-width="4.4"/></svg>';

function renderAuth() {
  const mode = session.authMode; // login | signup | forgot | recovery
  const n = session.notice;
  const titles = {
    login: ['Bem-vindo de volta', 'Entre pra ver seu mês.'],
    signup: ['Crie sua conta', 'Grátis. Leva menos de um minuto.'],
    forgot: ['Esqueceu a senha?', 'A gente manda um link pro seu e-mail.'],
    recovery: ['Crie uma nova senha', 'Escolha uma senha nova pra sua conta.'],
  };
  const [title, sub] = titles[mode];
  const showTabs = mode === 'login' || mode === 'signup';
  return `
    <section class="auth-card card">
      <span class="auth-logo">${LOGO}</span>
      <h1>${title}</h1>
      <p class="auth-sub">${sub}</p>
      ${showTabs ? `<div class="seg auth-tabs">
        <input type="radio" id="am-login" name="am" value="login" ${mode === 'login' ? 'checked' : ''}><label for="am-login">Entrar</label>
        <input type="radio" id="am-signup" name="am" value="signup" ${mode === 'signup' ? 'checked' : ''}><label for="am-signup">Criar conta</label>
      </div>` : ''}
      ${n ? `<div class="auth-notice ${n.type}">${n.html}</div>` : ''}
      <form id="authForm" novalidate>
        ${mode === 'signup' ? `<label class="field"><span class="field-label">Seu nome</span><input name="name" autocomplete="given-name" maxlength="40" placeholder="Como quer ser chamado"></label>` : ''}
        ${mode !== 'recovery' ? `<label class="field"><span class="field-label">E-mail</span><input name="email" type="email" autocomplete="email" inputmode="email" placeholder="voce@email.com" value="${esc(session.lastEmail || '')}"></label>` : ''}
        ${mode !== 'forgot' ? `<label class="field"><span class="field-label">${mode === 'recovery' ? 'Nova senha' : 'Senha'}</span>
          <div class="pass"><input name="password" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" placeholder="${mode === 'login' ? 'Sua senha' : 'Mínimo 6 caracteres'}" minlength="6">
          <button type="button" class="pass-toggle" data-action="toggle-pass" aria-label="Mostrar senha">${ICON.eye}</button></div></label>` : ''}
        <button type="submit" class="btn primary auth-submit">${{ login: 'Entrar', signup: 'Criar minha conta', forgot: 'Mandar link', recovery: 'Salvar nova senha' }[mode]}</button>
      </form>
      ${mode === 'login' ? '<button class="auth-link" data-action="auth-forgot">Esqueci minha senha</button>' : ''}
      ${mode === 'forgot' ? '<button class="auth-link" data-action="auth-login">Voltar pro login</button>' : ''}
    </section>
    <p class="auth-foot"><a href="../">← Voltar para o site</a></p>`;
}

function setAuthMode(mode, notice = null) {
  session.authMode = mode; session.notice = notice; render(true);
}

function bindAuth() {
  document.querySelectorAll('input[name="am"]').forEach((r) => r.addEventListener('change', () => setAuthMode(r.value)));
  const form = $('#authForm');
  if (!form) return;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const mode = session.authMode;
    const f = (n) => form.elements[n];
    const email = f('email')?.value.trim();
    const password = f('password')?.value;
    if (email !== undefined) session.lastEmail = email;
    if (email !== undefined && !/^\S+@\S+\.\S+$/.test(email)) return showAuthError('Digite um e-mail válido.', 'email');
    if (password !== undefined && password.length < 6) return showAuthError('A senha precisa ter pelo menos 6 caracteres.', 'password');

    const btn = form.querySelector('.auth-submit');
    btn.disabled = true; btn.classList.add('busy');
    try {
      if (mode === 'login') {
        const { error } = await db.sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const name = f('name').value.trim();
        const { data, error } = await db.sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: appUrl() } });
        if (error) throw error;
        if (!data.session) {
          return setAuthMode('login', { type: 'ok', html: `📬 Quase lá! Mandamos um link de confirmação pra <b>${esc(email)}</b>. Abra o e-mail, clique no link e depois entre aqui.` });
        }
      } else if (mode === 'forgot') {
        const { error } = await db.sb.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
        if (error) throw error;
        return setAuthMode('login', { type: 'ok', html: `📬 Se existir uma conta com <b>${esc(email)}</b>, o link pra criar uma senha nova já está a caminho.` });
      } else if (mode === 'recovery') {
        const { error } = await db.sb.auth.updateUser({ password });
        if (error) throw error;
        session.authMode = 'login';
        toast('Senha alterada ✅');
        if (session.pendingUser) onSignedIn(session.pendingUser);
      }
    } catch (e) {
      showAuthError(authError(e));
    } finally {
      if (btn.isConnected) { btn.disabled = false; btn.classList.remove('busy'); }
    }
  });
}

function showAuthError(msg, field) {
  let box = $('.auth-notice');
  if (!box) { box = document.createElement('div'); $('#authForm').before(box); }
  box.className = 'auth-notice err';
  box.textContent = msg;
  if (field) { const el = $(`#authForm [name="${field}"]`); el?.closest('.field')?.classList.add('error'); el?.focus(); }
}

function onSignedIn(user) {
  const changed = session.user?.id !== user.id;
  session.user = user; session.pendingUser = null; session.notice = null;
  if (changed) { session.loading = true; ui.tab = 'home'; ui.ym = ymOf(new Date()); render(); refresh(true); }
}

function onSignedOut() {
  const wasIn = !!session.user;
  session.user = null; session.loading = false;
  state.items = []; state.done = {};
  if (wasIn) { session.authMode = 'login'; session.notice = null; }
  render(true);
}

db.sb.auth.onAuthStateChange((event, s) => {
  // Não chamar o Supabase direto aqui dentro (pode travar); agenda pro próximo ciclo
  setTimeout(() => {
    if (event === 'PASSWORD_RECOVERY') {
      session.pendingUser = s?.user || null;
      session.user = null; session.loading = false;
      return setAuthMode('recovery');
    }
    if (session.authMode === 'recovery' && session.pendingUser) return;
    if (s?.user) onSignedIn(s.user);
    else onSignedOut();
  }, 0);
});

if (new URLSearchParams(location.search).get('modo') === 'cadastro') session.authMode = 'signup';
if (/error_description=/.test(location.hash)) {
  const p = new URLSearchParams(location.hash.slice(1));
  session.notice = { type: 'err', html: esc(/expired/i.test(p.get('error_description')) ? 'Esse link expirou. Peça um novo.' : p.get('error_description')) };
  history.replaceState(null, '', appUrl());
}

setupStaticUI();
render(true);
