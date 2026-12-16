/* Tab web nào cần tab Sheet nào (tải theo từng tab). Thuần dữ liệu, không đụng DOM; dùng chung cho website và kiểm thử Node.js. */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./sheet-schema.js') : root.SheetSchema);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WeddingTabData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (schema) {
  'use strict';
  const SETTINGS = 'Cài đặt';
  // Bảng ở spec 2026-12-16 mục 3. Tab chéo: Ngân sách cần khách (bình quân mỗi khách, mỗi mâm), Nhà hàng cần Bàn tiệc (gợi ý số bàn).
  const byView = {
    schedule: [SETTINGS, 'Lịch trình', 'Checklist'],
    todo: [SETTINGS, 'Công việc'],
    guests: [SETTINGS, 'Nhóm khách', 'Khách mời', 'Bàn tiệc'],
    budget: [SETTINGS, 'Ngân sách', 'Nhóm khách', 'Khách mời'],
    restaurant: [SETTINGS, 'Nhà hàng', 'Dịch vụ nhà hàng', 'Bàn tiệc'],
    services: [SETTINGS, 'Loại dịch vụ', 'Đơn vị cung cấp', 'Chi tiết đơn vị']
  };
  const ordered = set => schema.names.filter(name => set.has(name));
  // Thêm mọi tab cha, con, cháu: tải lẻ thì parse báo "ID không tồn tại" hoặc bỏ mất dòng con. Tên lạ bị bỏ. Kết quả theo thứ tự tab trong Sheet.
  function withFamily(list) {
    const set = new Set((list || []).filter(name => schema.names.includes(name)));
    for (let grew = true; grew;) {
      grew = false;
      for (const [child, parent] of Object.entries(schema.parents)) {
        if (set.has(child) && !set.has(parent)) { set.add(parent); grew = true; }
        if (set.has(parent) && !set.has(child)) { set.add(child); grew = true; }
      }
    }
    return ordered(set);
  }
  // Tab web lạ dùng nhóm của Lịch trình.
  const tabsFor = viewTab => withFamily(byView[viewTab] || byView.schedule);
  return {tabsFor, withFamily};
});
