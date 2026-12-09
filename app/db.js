// =========================================================
// Quitô · acesso ao Supabase (login e dados)
// =========================================================
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/* ---------- Conversão app <-> banco ---------- */
const toRow = (it) => ({
  id: it.id,
  type: it.type,
  name: it.name,
  amount: it.amount,
  category: it.category ?? null,
  person: it.person ?? null,
  recurrence: it.repeat,
  installments: it.installments ?? null,
  day: it.day,
  start_month: it.start,
  linked_to: it.linkedTo ?? null,
  note: it.note ?? null,
});

const fromRow = (r) => {
  const it = {
    id: r.id, type: r.type, name: r.name, amount: Number(r.amount),
    category: r.category, person: r.person, repeat: r.recurrence,
    installments: r.installments, day: r.day, start: r.start_month,
    linkedTo: r.linked_to, note: r.note,
  };
  Object.keys(it).forEach((k) => (it[k] === null || it[k] === undefined) && delete it[k]);
  return it;
};

const check = ({ error, data }) => { if (error) throw error; return data; };

/* ---------- Dados ---------- */
export async function fetchAll() {
  const [items, done] = await Promise.all([
    sb.from('items').select('*').order('created_at', { ascending: true }),
    sb.from('done').select('item_id, ym'),
  ]);
  const doneMap = {};
  check(done).forEach((r) => { (doneMap[r.item_id] ||= {})[r.ym] = true; });
  return { items: check(items).map(fromRow), done: doneMap };
}

export const upsertItem = async (it) => check(await sb.from('items').upsert(toRow(it)));
export const deleteItem = async (id) => check(await sb.from('items').delete().eq('id', id));
export const unlinkFrom = async (id) => check(await sb.from('items').update({ linked_to: null }).eq('linked_to', id));
export const wipeAll = async () => check(await sb.from('items').delete().not('id', 'is', null));

export async function setDone(itemId, ym, on) {
  if (on) check(await sb.from('done').upsert({ item_id: itemId, ym }, { onConflict: 'item_id,ym', ignoreDuplicates: true }));
  else check(await sb.from('done').delete().eq('item_id', itemId).eq('ym', ym));
}

// Envia vários lançamentos de uma vez (backup, exemplo, dados antigos do aparelho).
// As contas vão primeiro, porque "a receber" pode estar ligado a uma conta.
export async function bulkInsert(items, done) {
  const rows = items.map(toRow);
  const first = rows.filter((r) => r.type === 'expense');
  const rest = rows.filter((r) => r.type !== 'expense');
  for (const part of [first, rest]) {
    for (let i = 0; i < part.length; i += 500) {
      if (part.length) check(await sb.from('items').insert(part.slice(i, i + 500)));
    }
  }
  const doneRows = [];
  Object.entries(done || {}).forEach(([itemId, months]) =>
    Object.keys(months || {}).forEach((ym) => months[ym] && doneRows.push({ item_id: itemId, ym })));
  for (let i = 0; i < doneRows.length; i += 1000) {
    check(await sb.from('done').insert(doneRows.slice(i, i + 1000)));
  }
}
