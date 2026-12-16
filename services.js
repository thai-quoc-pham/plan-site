/* Tab So sánh dịch vụ thuần (không đụng DOM): giá đơn vị, tổng theo dịch vụ, tìm và sắp xếp, link an toàn, dòng con từ popup;
 * dùng chung cho website và kiểm thử Node.js. Độc lập với tab Nhà hàng và Ngân sách. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WeddingServices = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SORTS = ['default', 'price-asc', 'price-desc', 'rating-desc'];
  const list = v => Array.isArray(v) ? v : [];
  const isMoney = v => typeof v === 'number' && Number.isFinite(v);   // ô tiền đã chuẩn hóa: số hoặc '' (trống)
  const plain = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0);

  // Tính giá từ tổng chi tiết đã gom sẵn (dùng chung cho vendorPrice và summary, để summary chỉ duyệt mỗi mảng một lần).
  function priceOf(vendor, itemsTotal, pricedCount) {
    const total = isMoney(vendor && vendor.total) ? vendor.total : null;
    if (total != null) return { value: total, source: 'total', itemsTotal, mismatch: pricedCount > 0 && total !== itemsTotal };
    if (pricedCount > 0) return { value: itemsTotal, source: 'items', itemsTotal, mismatch: false };
    return { value: null, source: null, itemsTotal: 0, mismatch: false };
  }
  function itemsSum(items) {
    let sum = 0, count = 0;
    for (const x of items) if (x && isMoney(x.price)) { sum += x.price; count++; }
    return [sum, count];
  }

  /** Giá của một đơn vị: Tổng tiền nếu đã nhập, không thì tổng các dịch vụ con có giá, không có cả hai thì value = null.
   *  items: các dịch vụ con (chỉ tính dòng có vendorId trùng). mismatch: Tổng tiền khác tổng chi tiết (để hiện ghi chú, không tự sửa). */
  function vendorPrice(vendor, items) {
    const [sum, count] = itemsSum(list(items).filter(x => x && vendor && x.vendorId === vendor.id));
    return priceOf(vendor, sum, count);
  }

  /** Chi phí mọi dịch vụ trong một lượt O(n). Chi phí của dịch vụ = tổng giá các đơn vị dự kiến chọn (chưa có giá tính 0, đếm vào unpriced). */
  function summary(types, vendors, items) {
    const sums = new Map();   // vendorId → [tổng chi tiết có giá, số chi tiết có giá]
    for (const x of list(items)) {
      if (!x || !isMoney(x.price)) continue;
      const cur = sums.get(x.vendorId) || [0, 0];
      cur[0] += x.price; cur[1]++; sums.set(x.vendorId, cur);
    }
    const rows = list(types).filter(Boolean).map(t => ({ id: t.id, name: t.name, vendorCount: 0, chosenCount: 0, cost: 0, unpriced: 0 }));
    const byId = new Map(rows.map(r => [r.id, r]));
    for (const v of list(vendors)) {
      const row = v && byId.get(v.typeId);
      if (!row) continue;
      row.vendorCount++;
      if (!v.chosen) continue;
      row.chosenCount++;
      const [sum, count] = sums.get(v.id) || [0, 0], price = priceOf(v, sum, count);
      if (price.value == null) row.unpriced++; else row.cost += price.value;
    }
    return { total: rows.reduce((a, r) => a + r.cost, 0), rows, decidedCount: rows.filter(r => r.chosenCount > 0).length };
  }

  /** Đơn vị của một dịch vụ, tách hai nhóm. chosen: dự kiến chọn, luôn đủ, theo order (không bị tìm kiếm ẩn).
   *  others: các đơn vị còn lại sau khi lọc theo tên (không dấu, không phân biệt hoa thường) và sắp xếp (default | price-asc | price-desc | rating-desc);
   *  chưa có giá luôn cuối khi sắp theo giá, chưa đánh giá luôn cuối khi sắp theo đánh giá. otherCount: số đơn vị còn lại trước khi lọc.
   *  Mỗi phần tử: { vendor, price (vendorPrice), items (dịch vụ con theo order) }. */
  function listFor(typeId, vendors, items, { search = '', sort = 'default' } = {}) {
    const mine = list(vendors).filter(v => v && v.typeId === typeId).sort(byOrder);
    const grouped = new Map();
    for (const x of list(items)) if (x) { (grouped.get(x.vendorId) || grouped.set(x.vendorId, []).get(x.vendorId)).push(x); }
    const entries = mine.map(vendor => {
      const its = (grouped.get(vendor.id) || []).slice().sort(byOrder), [sum, count] = itemsSum(its);
      return { vendor, price: priceOf(vendor, sum, count), items: its };
    });
    const chosen = entries.filter(e => e.vendor.chosen);
    let others = entries.filter(e => !e.vendor.chosen);
    const otherCount = others.length, q = plain(search);
    if (q) others = others.filter(e => plain(e.vendor.name).includes(q));
    const value = e => e.price.value, rating = e => Number(e.vendor.rating) || 0;
    const pick = SORTS.includes(sort) ? sort : 'default';
    const priced = (a, b, dir) => (value(a) == null) - (value(b) == null) || (value(a) == null ? 0 : dir * (value(a) - value(b)));
    if (pick === 'price-asc') others.sort((a, b) => priced(a, b, 1));
    else if (pick === 'price-desc') others.sort((a, b) => priced(a, b, -1));
    else if (pick === 'rating-desc') others.sort((a, b) => (rating(b) - rating(a)));
    let chosenTotal = 0, chosenUnpriced = 0;
    for (const e of chosen) { if (value(e) == null) chosenUnpriced++; else chosenTotal += value(e); }
    return { chosen, others, otherCount, chosenTotal, chosenUnpriced };
  }

  /** Link người dùng nhập → { url, safe }. Chỉ http/https mới mở được; thiếu giao thức thì thêm https://.
   *  javascript:, data:, mailto:, ftp:... hoặc chuỗi lạ → safe = false (url giữ nguyên chữ để hiển thị, không thành link). */
  function normalizeLink(text) {
    const raw = typeof text === 'string' ? text.trim() : '';
    if (!raw) return { url: '', safe: false };
    const unsafe = { url: raw, safe: false };
    if (/[\s\u0000-\u001f\u007f]/.test(raw)) return unsafe;
    let url = raw;
    if (/^https?:\/\//i.test(raw)) { if (!/^https?:\/\/(?![/\\?#])/i.test(raw)) return unsafe; }
    else if (/^\/\/(?![/\\])/.test(raw)) url = 'https:' + raw;
    else if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^/:]+:\d{1,5}(?:[/?#]|$)/.test(raw)) return unsafe;   // scheme khác; "host:cổng" thì không phải scheme
    else if (/^[/\\]/.test(raw)) return unsafe;
    else url = 'https://' + raw;
    try { const u = new URL(url); if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !u.hostname) return unsafe; }
    catch { return unsafe; }
    return { url, safe: true };
  }

  /** Số tiền từ ô nhập: trống → ''; có thể có dấu chấm, phẩy, khoảng trắng ngăn cách, đuôi đ/₫/VND; số âm hoặc chữ → ok = false. */
  function parseMoney(value) {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return { ok: true, value: '' };
    if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? { ok: true, value } : { ok: false, value: '' };
    if (typeof value !== 'string') return { ok: false, value: '' };
    const digits = value.replace(/[\s.,₫]|đ|vnd/gi, '');
    return /^\d+$/.test(digits) ? { ok: true, value: Number(digits) } : { ok: false, value: '' };
  }

  /** Các dòng dịch vụ con trong popup đơn vị ([{name, price}] theo thứ tự trên màn hình).
   *  Trống cả tên lẫn giá thì bỏ; có giá mà không có tên, hoặc giá không hợp lệ thì báo lỗi theo số dòng (từ 1, kể cả dòng bị bỏ). */
  function parseItemRows(rows) {
    const items = [], errors = [];
    list(rows).forEach((r, i) => {
      const name = String(r && r.name != null ? r.name : '').trim(), money = parseMoney(r && r.price), row = i + 1;
      if (!money.ok) { errors.push({ row, field: 'price', message: `Dòng ${row}: giá tiền không hợp lệ, chỉ nhập số.` }); return; }
      if (!name && money.value === '') return;
      if (!name) { errors.push({ row, field: 'name', message: `Dòng ${row}: nhập tên dịch vụ con hoặc xóa dòng này.` }); return; }
      items.push({ name, price: money.value });
    });
    return { items, errors };
  }

  /** order cho dòng mới: lớn nhất trong cùng cha + 1 (cha là list[i][key] === parentId); không nêu key thì xét cả danh sách. */
  function nextOrder(rows, key, parentId) {
    let max = 0;
    for (const x of list(rows)) if (x && (key === undefined || x[key] === parentId) && isMoney(x.order) && x.order > max) max = x.order;
    return max + 1;
  }

  return { vendorPrice, summary, list: listFor, normalizeLink, parseMoney, parseItemRows, nextOrder, SORTS };
});
