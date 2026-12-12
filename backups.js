/* Bản sao dữ liệu trên máy trước mỗi lần thay thế bằng dữ liệu từ Google Sheets. Không bao giờ ném lỗi. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LocalBackups = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const KEY = 'wedding-planner-backups-v1';
  const MAX = 10;
  const read = storage => {
    try {
      const list = JSON.parse(storage.getItem(KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (error) {
      return [];
    }
  };
  const isQuota = error => !!error && (/quota/i.test(String(error.name || '')) || error.code === 22 || error.code === 1014);
  // Thêm bản mới lên đầu; khi đầy bộ nhớ thì bỏ bản cũ nhất và thử lại. Nếu một bản cũng không vừa thì bỏ qua.
  const add = (storage, state, reason) => {
    try {
      const entry = {at: Date.now(), reason: String(reason), state: JSON.parse(JSON.stringify(state))};
      let next = [entry, ...read(storage)].slice(0, MAX);
      while (next.length) {
        try {
          storage.setItem(KEY, JSON.stringify(next));
          return;
        } catch (error) {
          if (!isQuota(error) || next.length === 1) return;
          next = next.slice(0, -1);
        }
      }
    } catch (error) {
      // Bản sao là phần phụ: lỗi ở đây không được chặn luồng đồng bộ.
    }
  };
  const list = storage => read(storage);
  return {add, list, KEY, MAX};
});
