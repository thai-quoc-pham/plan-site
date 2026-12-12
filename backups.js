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
  // Dữ liệu chính không lưu được vì đầy bộ nhớ: bỏ dần bản sao cũ nhất (có thể đến hết) và thử lưu lại sau mỗi lần bỏ.
  // Trả về true nếu save() thành công. Dữ liệu đang dùng quan trọng hơn bản sao cũ; bỏ hết vẫn không lưu được thì
  // trả lại các bản sao như cũ (bỏ đi cũng không giúp gì).
  const makeRoom = (storage, save) => {
    const original = storage.getItem(KEY);
    let next = read(storage), done = false;
    while (next.length && !done) {
      next = next.slice(0, -1);
      try {
        if (next.length || !storage.removeItem) storage.setItem(KEY, JSON.stringify(next)); else storage.removeItem(KEY);
        save();
        return true;
      } catch (error) {
        done = !isQuota(error);
      }
    }
    try { if (original != null) storage.setItem(KEY, original); } catch (error) {}
    return false;
  };
  return {add, list, makeRoom, isQuota, KEY, MAX};
});
