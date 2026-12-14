/* Tab Nhà hàng thuần (không đụng DOM): tính giá dự kiến, giới hạn 5 nhà hàng mỗi bên, chốt, nháp; dùng chung cho website và kiểm thử Node.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WeddingRestaurant = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const MAX_PER_SIDE = 5;
  const SIDES = { trai: 'Nhà trai', gai: 'Nhà gái' };
  const UNITS = { ban: '/bàn', khach: '/khách', goi: 'trọn gói', cai: '/cái' };
  const GROUPS = ['Thực đơn', 'Đồ uống', 'Trang trí', 'Âm thanh & ánh sáng', 'Biểu diễn & MC', 'Phí phục vụ', 'Khác'];
  const num = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
  const blank = v => v === '' || v == null;
  const clone = v => JSON.parse(JSON.stringify(v));
  const list = v => Array.isArray(v) ? v : [];

  /** Số lượng tính tiền của một dịch vụ. Trống: /bàn theo Số bàn dự kiến, /khách theo Số bàn × người mỗi bàn, /cái là 1; trọn gói luôn 1. */
  function quantity(service, restaurant, tableSize) {
    const tables = blank(restaurant && restaurant.tables) ? 0 : num(restaurant.tables);
    switch (service.unit) {
      case 'ban': return blank(service.qty) ? tables : num(service.qty);
      case 'khach': return blank(service.qty) ? tables * num(tableSize) : num(service.qty);
      case 'cai': return blank(service.qty) ? 1 : num(service.qty);
      default: return 1;
    }
  }
  const lineTotal = (service, restaurant, tableSize) => Math.round(num(service.price) * quantity(service, restaurant, tableSize));

  /** Giá dự kiến của một nhà hàng: chỉ tính dịch vụ đã chọn của nó. */
  function estimate(restaurant, services, tableSize) {
    const mine = list(services).filter(s => s.selected && s.restaurantId === restaurant.id);
    const lines = mine.map(s => ({ id: s.id, name: s.name, unit: s.unit, qty: quantity(s, restaurant, tableSize), price: num(s.price), total: lineTotal(s, restaurant, tableSize) }));
    const subtotal = lines.reduce((sum, l) => sum + l.total, 0);
    const vat = Math.round(subtotal * num(restaurant.vat) / 100);
    const needsTables = blank(restaurant.tables) && mine.some(s => (s.unit === 'ban' || s.unit === 'khach') && blank(s.qty));
    return { lines, subtotal, vat, total: subtotal + vat, needsTables };
  }

  const bySide = (restaurants, side) => list(restaurants).filter(r => r.side === side);
  const canAdd = (restaurants, side) => bySide(restaurants, side).length < MAX_PER_SIDE;

  /** Chốt nhà hàng (bỏ chốt nhà hàng khác cùng bên); gọi lại trên nhà hàng đang chốt = bỏ chốt. Trả nháp mới. */
  function choose(draft, restaurantId) {
    const next = clone(draft), target = next.restaurants.find(r => r.id === restaurantId);
    if (!target) return next;
    const was = !!target.chosen;
    next.restaurants.forEach(r => { if (r.side === target.side) r.chosen = false; });
    target.chosen = !was;
    return next;
  }
  function setSelected(draft, serviceId, selected) {
    const next = clone(draft), s = next.restaurantServices.find(x => x.id === serviceId);
    if (s) s.selected = !!selected;
    return next;
  }
  /** Gợi ý số bàn theo tab Xếp bàn: số bàn của phía đó; chưa có bàn nào thì null. */
  function suggestTables(tables, side) {
    const n = list(tables).filter(t => t.side === side).length;
    return n ? n : null;
  }

  const draftFrom = state => ({ restaurants: clone(list(state.restaurants)), restaurantServices: clone(list(state.restaurantServices)) });
  const isDirty = (draft, state) => JSON.stringify([list(draft.restaurants), list(draft.restaurantServices)]) !== JSON.stringify([list(state.restaurants), list(state.restaurantServices)]);
  /** Số dòng thêm/sửa/xóa giữa hai bản (theo ID, cả hai mảng). */
  function changeCount(base, draft) {
    let n = 0;
    for (const key of ['restaurants', 'restaurantServices']) {
      const a = new Map(list(base[key]).map(x => [x.id, JSON.stringify(x)])), b = new Map(list(draft[key]).map(x => [x.id, JSON.stringify(x)]));
      for (const [id, json] of b) if (a.get(id) !== json) n++;
      for (const id of a.keys()) if (!b.has(id)) n++;
    }
    return n;
  }

  /** Thêm nhanh: mỗi dòng `Tên; Đơn giá; Đơn vị; Nhóm` (đơn vị bàn|khách|gói|cái, trống = trọn gói). Dòng sai: trả số dòng (tính từ 1), không thêm gì. */
  const plain = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  const UNIT_WORDS = { ban: 'ban', khach: 'khach', goi: 'goi', 'tron goi': 'goi', cai: 'cai' };
  function parseQuickLines(text) {
    const items = [], bad = [];
    String(text == null ? '' : text).split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      const [name = '', price = '', unit = '', group = ''] = line.split(';').map(x => x.trim());
      const digits = price.replace(/[\s.,₫]|đ|vnd/gi, ''), u = plain(unit);
      if (!name || (digits && !/^\d+$/.test(digits)) || (u && !UNIT_WORDS[u])) { bad.push(i + 1); return; }
      items.push({ name, price: digits ? Number(digits) : '', unit: u ? UNIT_WORDS[u] : 'goi', group });
    });
    return { items, bad };
  }

  return { parseQuickLines, MAX_PER_SIDE, SIDES, UNITS, GROUPS, quantity, lineTotal, estimate, bySide, canAdd, choose, setSelected, suggestTables, draftFrom, isDirty, changeCount };
});
