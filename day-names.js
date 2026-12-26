/* Tên ngày ở tab Lịch trình (không đụng DOM): tên tự động theo ngày cưới và tên mốc, tên người dùng đặt.
 * Mỗi tên người dùng đặt là một dòng ở tab Cài đặt, khóa dayName:YYYY-MM-DD. Dùng chung cho website và kiểm thử Node.js. */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./sheet-schema.js') : root.SheetSchema);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WeddingDayNames = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (schema) {
  'use strict';
  const MAX = 60, NOTICE_DAYS = 7;
  const key = date => 'dayName:' + date;
  const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

  /** Các ngày có mốc trong lịch, đã sắp xếp; bỏ mốc chưa có ngày hợp lệ. */
  const dates = schedule => [...new Set(schedule.map(x => x.date))].filter(d => schema.isDayNameKey(key(d))).sort();
  /** Tên tự động của ngày, khi người dùng chưa đặt tên. */
  function auto(date, schedule, meta) {
    if (date === meta.weddingDate) return 'Ngày cưới';
    const items = schedule.filter(x => x.date === date);
    return items.some(x => /dạm ngõ/i.test(x.title)) ? 'Dạm ngõ' : items.some(x => /ăn hỏi/i.test(x.title)) ? 'Ăn hỏi' : 'Sự kiện khác';
  }
  const label = (date, schedule, meta) => clean(meta[key(date)]) || auto(date, schedule, meta);
  /** Cảnh báo sự kiện: mỗi ngày có mốc còn 0 đến 7 ngày nữa là một dòng {date, days, text}, gần nhất trước. today: YYYY-MM-DD. */
  function upcoming(schedule, meta, today) {
    const noon = d => new Date(d + 'T12:00:00');
    return dates(schedule).map(date => ({date, days: Math.round((noon(date) - noon(today)) / 86400000)})).filter(x => x.days >= 0 && x.days <= NOTICE_DAYS).map(x => {
      const name = label(x.date, schedule, meta);
      return {...x, text: x.days ? `Còn ${x.days} ngày nữa đến ${name}` : `Hôm nay là ${/^ngày(\s|$)/i.test(name) ? '' : 'ngày '}${name}`};
    });
  }
  /** Trả meta mới theo các tên vừa nhập ({ngày: tên}). Ngày không đổi tên thì không đụng tới.
   *  Trống hoặc trùng tên tự động = bỏ tên riêng: sửa ô thành trống, không xóa dòng; chưa có dòng thì không tạo. */
  function apply(meta, schedule, names) {
    const next = {...meta};
    for (const [date, value] of Object.entries(names)) {
      const name = clean(value);
      if (name === label(date, schedule, meta)) continue;
      if (name.length > MAX) throw Error(`Tên ngày tối đa ${MAX} ký tự.`);
      const own = name === auto(date, schedule, meta) ? '' : name;
      if (own || Object.hasOwn(meta, key(date))) next[key(date)] = own;
    }
    return next;
  }
  /** Khôi phục bản sao/JSON không xóa dòng trên Sheet, nên tên ngày mà bản khôi phục không có vẫn phải được giữ
   *  (nếu không, lần đặt tên sau thành lệnh thêm vào khóa đã có và bị bỏ qua). */
  const keep = (current, restored) => ({...Object.fromEntries(Object.entries(current).filter(([k]) => schema.isDayNameKey(k))), ...restored});
  return {dates, auto, label, upcoming, apply, keep};
});
