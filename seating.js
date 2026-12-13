/* Xếp bàn thuần (không đụng DOM): mã bàn, nhãn, đếm chỗ và cảnh báo; dùng chung cho website và kiểm thử Node.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WeddingSeating = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const num = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
  /** Chuẩn hóa chung: bỏ dấu, đ→d, chữ thường, gộp khoảng trắng. */
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  const digits = s => String(s || '').replace(/\D/g, '');
  const seatsOf = p => 1 + Math.max(0, Math.floor(num(p.plus)));

  const TAGS = { chay: 'Ăn chay', diung: 'Dị ứng', treem: 'Trẻ em', nguoigia: 'Người lớn tuổi', xelan: 'Xe lăn', vip: 'VIP', loidi: 'Gần lối đi', ekip: 'Ê-kíp' };
  const TAG_RE = '#([\\p{L}\\p{M}]+)(?::?(\\d+))?';

  /** Mã bàn so khớp: "Bàn 01", "1", " bàn  1 " cùng ra "1". */
  function tableKey(code) {
    let k = norm(code);
    k = k.replace(/^ban(?=\s|\d)\s*/, '');
    if (/^\d+$/.test(k)) k = k.replace(/^0+(?=\d)/, '');
    return k;
  }

  /** Nhãn hiển thị: "5", "Bàn 5", "bàn  5" đều ra "Bàn 5"; phần mã còn lại giữ nguyên cách gõ. */
  const tableLabel = code => 'Bàn ' + String(code == null ? '' : code).trim().replace(/^b[aàáảãạâầấẩẫậăằắẳẵặ]n(?=\s|\d)\s*/i, '');

  /** Đọc nhãn #tag, #tagN, #tag:N trong ghi chú (không dấu, không phân biệt hoa thường); lặp thì cộng dồn. */
  function parseTags(note) {
    const out = {};
    for (const m of String(note || '').matchAll(new RegExp(TAG_RE, 'gu'))) {
      const t = norm(m[1]);
      out[t] = (out[t] || 0) + (m[2] ? parseInt(m[2], 10) : 1);
    }
    return out;
  }

  /** Có nhãn thì bỏ (mọi dạng), chưa có thì thêm " #tag" cuối ghi chú. */
  function toggleTag(note, tag) {
    const text = String(note || '');
    if (!parseTags(text)[tag]) return (text.trim() + ' #' + tag).trim();
    return text.replace(new RegExp(TAG_RE, 'gu'), (m, name) => norm(name) === tag ? '' : m).replace(/[ \t]{2,}/g, ' ').trim();
  }

  /** `count` mã số tiếp theo sau mã số lớn nhất hiện có (theo tableKey), bỏ qua mã đã dùng. */
  function nextCodes(tables, count) {
    const used = new Set(tables.map(t => tableKey(t.code)));
    let n = Math.max(0, ...[...used].filter(k => /^\d+$/.test(k)).map(Number));
    const out = [];
    while (out.length < count) { n++; if (!used.has(String(n))) out.push(String(n)); }
    return out;
  }

  const numericOrder = (a, b) => a.key.localeCompare(b.key, undefined, { numeric: true });

  function seatingStats(groups, tables, opts = {}) {
    const tableSize = Math.max(1, Math.floor(num(opts.tableSize)) || 10);
    const warnings = [];
    const add = (level, type, text, extra) => warnings.push({ level, type, text, ...extra });
    const views = new Map(), declared = [];
    const newView = (t, key, code) => {
      const cap = t && t.capacity !== '' && t.capacity != null && Number.isFinite(Number(t.capacity)) ? Number(t.capacity) : tableSize;
      return {
        id: t ? t.id : null, code, key, capacity: cap, side: t ? t.side : 'chung', location: t ? t.location : '', note: t ? t.note : '',
        tags: t ? parseTags(t.note) : {}, declared: !!t, guests: [], declined: [], sure: 0, unsure: 0, need: {}
      };
    };
    for (const t of tables) {
      const key = tableKey(t.code), v = newView(t, key, t.code);
      declared.push(v);
      if (!key) continue;
      if (views.has(key)) add('yellow', 'duplicate-code', `${tableLabel(views.get(key).code)} và ${tableLabel(t.code).toLowerCase().replace(/^bàn/, 'bàn')} trùng mã, khách sẽ được xếp vào ${tableLabel(views.get(key).code).replace(/^Bàn/, 'bàn')}.`, { key });
      else views.set(key, v);
    }
    const undeclared = [], unassigned = [], seated = [], declinedRefs = [];
    let sure = 0, unsure = 0;
    for (const g of groups) for (const p of g.guests) {
      const rsvp = ['yes', 'maybe', 'no'].includes(p.rsvp) ? p.rsvp : 'pending';
      const ref = { id: p.id, groupId: g.id, groupName: g.name, name: p.name, rsvp, seats: seatsOf(p), tags: parseTags(p.note) };
      const key = tableKey(p.table);
      if (rsvp === 'no') { if (key) declinedRefs.push([key, ref]); continue; }
      if (rsvp === 'yes') sure += ref.seats; else unsure += ref.seats;
      if (!key) { unassigned.push(ref); continue; }
      let v = views.get(key);
      if (!v) { v = newView(null, key, String(p.table).trim()); views.set(key, v); undeclared.push(v); }
      v.guests.push(ref); seated.push([v, ref, p]);
      if (rsvp === 'yes') v.sure += ref.seats; else v.unsure += ref.seats;
      for (const [t, n] of Object.entries(ref.tags)) v.need[t] = (v.need[t] || 0) + n;
    }
    // Khách từ chối chỉ nằm ở bàn đã có (khai báo, hoặc đã có khách khác); không tự tạo bàn chưa khai báo chỉ vì họ.
    for (const [key, ref] of declinedRefs) { const v = views.get(key); if (v) v.declined.push(ref); }
    undeclared.sort(numericOrder);
    const all = [...declared, ...undeclared];

    for (const v of all) {
      const label = tableLabel(v.code);
      if (v.sure > v.capacity) add('red', 'over-sure', `${label} có ${v.sure} người chắc chắn, vượt sức chứa ${v.capacity}.`, { key: v.key });
      else if (v.sure + v.unsure > v.capacity) add('yellow', 'over-unsure', `${label} có ${v.sure + v.unsure} người kể cả khách chưa chắc, có thể vượt sức chứa ${v.capacity}.`, { key: v.key });
      const free = v.declined.reduce((t, r) => t + r.seats, 0);
      if (free) add('yellow', 'declined-holding', `${label} trống ${free} chỗ do khách từ chối.`, { key: v.key });
      if (!v.declared) add('yellow', 'undeclared', `${label} có khách nhưng chưa khai báo trong danh sách bàn.`, { key: v.key });
    }

    // Khách trùng tên hoặc SĐT, chỉ xét khách đã xếp bàn (không tính khách từ chối).
    const seenSets = new Set(), byName = new Map(), byPhone = new Map();
    for (const [, ref, p] of seated) {
      const nk = norm(p.name); if (nk) (byName.get(nk) || byName.set(nk, []).get(nk)).push(ref);
      const pk = digits(p.phone); if (pk.length >= 8) (byPhone.get(pk) || byPhone.set(pk, []).get(pk)).push(ref);
    }
    for (const m of [byName, byPhone]) for (const refs of m.values()) {
      if (refs.length < 2) continue;
      const ids = refs.map(r => r.id), sig = ids.slice().sort().join('|');
      if (seenSets.has(sig)) continue;
      seenSets.add(sig);
      add('yellow', 'duplicate-guest', `Có thể trùng khách: ${refs.map(r => r.name).join(', ')}.`, { guestIds: ids });
    }

    const capacity = all.reduce((t, v) => t + v.capacity, 0);
    const neededTables = Math.max(0, Math.ceil((sure + unsure - capacity) / tableSize));
    if (neededTables > 0) add('yellow', 'need-tables', `Còn thiếu chỗ cho ${sure + unsure - capacity} người, cần thêm ${neededTables} bàn.`);

    // Nhãn bàn: chỉ cảnh báo khi đã có ít nhất một bàn khai báo mang nhãn đó.
    const tableHas = tag => declared.some(v => v.tags[tag]);
    const check = (type, need, tag, text) => {
      if (!tableHas(tag)) return;
      for (const [v, ref] of seated) if (need.some(t => ref.tags[t]) && !v.tags[tag]) add('yellow', type, text(ref, v), { key: v.key, guestIds: [ref.id] });
    };
    check('access', ['xelan', 'nguoigia'], 'loidi', (r, v) => `${r.name} cần đi lại thuận tiện nhưng ${tableLabel(v.code).replace(/^Bàn/, 'bàn')} không gần lối đi.`);
    check('veg', ['chay'], 'chay', (r, v) => `${r.name} ăn chay nhưng ${tableLabel(v.code).replace(/^Bàn/, 'bàn')} không có nhãn ăn chay.`);

    warnings.sort((a, b) => (a.level === 'red' ? 0 : 1) - (b.level === 'red' ? 0 : 1));
    return { tables: all, unassigned, warnings, sure, unsure, capacity, neededTables };
  }

  return { tableKey, tableLabel, TAGS, parseTags, toggleTag, nextCodes, seatingStats };
});
