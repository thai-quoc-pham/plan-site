/* Đồng bộ ẩn danh qua Google Apps Script Web App chạy bằng quyền chủ Sheet.
 * Sheet là nguồn chuẩn. Mỗi thao tác trên web thành lệnh thêm/sửa/xóa theo ID, xếp trong hàng đợi (localStorage, dùng
 * chung giữa các tab) rồi gửi lần lượt. Dữ liệu hiển thị = bản Sheet vừa tải + các lệnh chưa gửi. Không có đường nào
 * gửi cả tab: dữ liệu trên máy trống hay sai cũng không làm trống Sheet. */
(function (root) {
  'use strict';
  const schema = root.SheetSchema;
  const config = root.SHEET_CONFIG;
  const OPS_KEY = 'wedding-planner-sheet-ops-v1', OLD_KEY = 'wedding-planner-sheet-pending-v1';
  const TIMEOUT_MS = 45000, RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000];
  const MAX_BATCH = 200, MAX_DELETES = 50, MAX_BODY = 500000, MAX_EXIT_BODY = 60000;   // MAX_DELETES: giới hạn của Code.gs
  const REDEPLOY = 'Cần triển khai lại Apps Script (dán Code.gs mới, chọn Phiên bản mới) để website ghi theo từng dòng.';
  const HOLD = 'Thay đổi về bàn tiệc, nhà hàng hoặc so sánh dịch vụ chưa lưu được lên Google Sheets: cần dán Code.gs mới và triển khai Phiên bản mới.';
  const endpoint = () => String(config.webAppUrl || '').trim();
  const pad = n => String(n).padStart(2, '0');
  const strip = ({sent, ...op}) => op;
  // Lỗi tạm thời (mạng, hết giờ, Sheet đang khóa) thì tự thử lại; lỗi khác dừng chờ người dùng.
  const transient = error => Object.assign(error, {transient: true});
  const serverError = result => {
    const message = result?.error || 'Apps Script trả về lỗi.';
    if (/đang được cập nhật/.test(message)) return transient(Error(message));
    // Code.gs cũ không hiểu {ops} và báo "Tên tab không hợp lệ."
    return Error(/Tên tab không hợp lệ/.test(message) ? `${message} ${REDEPLOY}` : message);
  };
  const readOps = storage => {
    try { const list = JSON.parse(storage?.getItem(OPS_KEY) || '[]'); return Array.isArray(list) ? list.filter(op => op && op.opId && op.tab && op.id) : []; }
    catch { return []; }
  };
  const writeOps = (storage, list) => { try { storage?.setItem(OPS_KEY, JSON.stringify(list)); return true; } catch { return false; } };

  class SheetStore {
    // Thêm lệnh vào hàng đợi chung (gộp lệnh chưa gửi của cùng một dòng). Tab phụ cũng gọi hàm này.
    static append(storage, ops) {
      if (!ops.length) return true;
      return writeOps(storage, schema.compactOps(readOps(storage).concat(ops)));
    }
    constructor(onStatus, getState, options = {}) {
      this.onStatus = onStatus; this.getState = getState; this.onRemote = options.onRemote;
      this.storage = root.localStorage;
      this.remoteRows = null; this.remoteTabs = null; this.connected = false; this.busy = false; this.timer = null; this.error = '';
      this.retryIn = null; this.failures = 0; this.lastSyncedAt = null;
      this.migrate();
    }
    // Hàng đợi bản cũ lưu tên tab chờ gửi + bản Sheet đã xác nhận (baseline). Đổi thành lệnh thêm/sửa theo dòng.
    // Không bao giờ sinh lệnh xóa: dữ liệu máy trống hay hỏng nhìn giống hệt "xóa hết", nên dòng bị xóa trên máy mà
    // chưa gửi được giữ trên Sheet (người dùng xóa lại nếu cần). Tab không có baseline thì bỏ qua.
    migrate() {
      let saved; try { saved = JSON.parse(this.storage?.getItem(OLD_KEY) || 'null'); } catch { saved = null; }
      if (!saved) return;
      try {
        const now = schema.rowsFor(this.getState()), before = {...now}, skipped = [];
        for (const tab of (saved.pending || []).filter(name => schema.names.includes(name))) {
          try { if (typeof saved.baseline?.[tab] === 'string') before[tab] = JSON.parse(saved.baseline[tab]); else skipped.push(tab); }
          catch { skipped.push(tab); }
        }
        SheetStore.append(this.storage, schema.diffRows(before, now, {allowDelete: false}));
        const deleted = [...new Set(schema.diffRows(before, now).filter(op => op.type === 'delete').map(op => op.tab))];
        const notes = [];
        if (deleted.length) notes.push(`Các dòng đã xóa trên máy mà chưa gửi (tab ${deleted.join(', ')}) không được xóa trên Sheet để tránh xóa nhầm.`);
        if (skipped.length) notes.push(`Thay đổi cũ ở tab ${skipped.join(', ')} không gửi được.`);
        // Lưu trên lớp: store tạo lúc khởi động làm việc chuyển, store của tab đồng bộ (tạo sau) báo cho người dùng.
        if (notes.length) SheetStore.migrationNotice = `${notes.join(' ')} Dữ liệu trên máy đã được lưu thành bản sao trong Cài đặt.`;
      } catch {}
      try { this.storage?.removeItem?.(OLD_KEY); } catch {}
    }
    ops() { return readOps(this.storage); }
    pendingCount() { return this.ops().length; }
    // Code.gs cũ chưa có tab mới thì lệnh của tab đó được giữ lại (không gửi, không bỏ) tới khi Sheet trả tab đó.
    // Chưa tải Sheet (remoteTabs = null) thì chưa giữ gì: lúc đó cũng chưa gửi được.
    // Thêm/đổi cột cha của dòng con còn cần tab cha: tab cha vắng (Code.gs cũ, tiêu đề lạ) thì Code.gs sẽ từ chối và dữ liệu bị bỏ, nên giữ lại.
    held(op) {
      if (!this.remoteTabs) return false;
      if (!this.remoteTabs.has(op.tab)) return true;
      const parent = schema.parents[op.tab];
      return !!parent && !this.remoteTabs.has(parent) && (op.type === 'add' || (op.type === 'update' && schema.dataColumns[op.tab][1] in op.fields));
    }
    heldCount() { return this.ops().filter(op => this.held(op)).length; }
    sendableCount() { return this.pendingCount() - this.heldCount(); }
    // Không còn gì gửi được mà vẫn có lệnh bị giữ: báo lỗi để người dùng biết cần Code.gs mới.
    holdStatus() { if (this.sendableCount() || !this.heldCount()) return false; this.status(HOLD, true); return true; }
    status(message, error = false) { this.error = error ? message : ''; this.onStatus(message, error); }
    configured() { return /^https:\/\/script\.google\.com\/macros\/s\/[^/?#]+\/exec$/.test(endpoint()); }
    schedule(delay, refresh = false) { root.clearTimeout(this.timer); this.timer = root.setTimeout(() => { this.timer = null; this.flush(refresh); }, delay); }
    // Apps Script trả CORS cho GET và cho redirect của POST text/plain, nên đọc được JSON. Lỗi tạm thời có `transient`.
    async call(method, body) {
      if (!this.configured()) throw Error('Chưa cấu hình URL Apps Script trong sheet-config.js.');
      const controller = root.AbortController ? new root.AbortController() : null;
      const timer = root.setTimeout(() => controller?.abort(), TIMEOUT_MS);
      try {
        const response = await root.fetch(endpoint(), {method, mode: 'cors', redirect: 'follow', cache: 'no-store', signal: controller?.signal,
          headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: body === undefined ? undefined : JSON.stringify(body)});
        if (!response.ok) { const error = Error(`Apps Script trả về lỗi HTTP ${response.status}.`); throw response.status >= 500 ? transient(error) : error; }
        return await response.json();
      } catch (error) {
        if (error?.name === 'AbortError' || error?.name === 'TimeoutError') throw transient(Error('Hết thời gian chờ Apps Script.'));
        if (error?.name === 'TypeError') throw transient(Error('Không kết nối được Apps Script.'));
        if (error?.name === 'SyntaxError') throw Error('Apps Script không trả về JSON. Kiểm tra URL triển khai và quyền truy cập.');
        throw error;
      } finally { root.clearTimeout(timer); }
    }
    // Dữ liệu hiển thị: bản Sheet + lệnh chưa gửi (lệnh không áp được, vd. dòng cha đã bị xóa, thì bỏ qua khi hiển thị).
    view() { return schema.stateFromRows(schema.applyOps(this.remoteRows, this.ops()).rows, this.getState()); }
    setRemote(matrices) { this.remoteTabs = new Set(Object.keys(matrices || {})); this.remoteRows = schema.rowsFor(schema.parse(matrices, this.getState())); }
    // Tải Sheet (mở trang, "Tải từ Sheets"). Không gửi gì.
    async connect() {
      this.status('Đang tải Google Sheets…');
      const result = await this.call('GET');
      if (!result?.ok) throw serverError(result);
      this.setRemote(result.matrices);
      this.connected = true;
      if (!this.holdStatus()) this.status(this.sendableCount() ? `Chưa đồng bộ: ${this.sendableCount()} thay đổi` : '✓ Đã tải Google Sheets');
      return this.view();
    }
    enqueue(ops) {
      if (!ops.length) return true;
      const saved = SheetStore.append(this.storage, ops);
      if (!saved) this.status('Không lưu được thay đổi chờ gửi: bộ nhớ trình duyệt đã đầy.', true);
      this.kick();
      return saved;
    }
    // Có lệnh mới trong hàng đợi (của tab này hoặc tab khác): hẹn gửi.
    kick() {
      if (!this.pendingCount()) return;
      if (!this.configured()) { this.status('Chỉ lưu trên máy · Chưa triển khai Apps Script', true); return; }
      if (!this.connected) { this.status('Đang chờ tải Google Sheets…'); return; }
      const count = this.sendableCount();
      if (!count) { this.holdStatus(); return; }
      // Đang chờ thử lại sau lỗi tạm thời: không gọi sớm hơn lịch đã hẹn.
      if (this.retryIn != null) { this.status(`Mất kết nối · chờ gửi ${count} thay đổi`, true); return; }
      this.schedule(450);
      this.status(`Chưa đồng bộ: ${count} thay đổi`);
    }
    // Bấm "Thử đồng bộ lại", có mạng lại hay mở lại tab: nếu chỉ còn lệnh bị giữ thì tải lại Sheet trước (xem flush).
    retryNow() { this.failures = 0; this.retryIn = null; return this.flush(true); }
    discardPending() { writeOps(this.storage, []); this.status(this.connected ? '✓ Đã bỏ các thay đổi chưa gửi' : 'Đã bỏ các thay đổi chưa gửi'); }
    // Đánh dấu lệnh đã gửi: lệnh đó có thể đã lên Sheet dù không nhận được phản hồi, nên không gộp lệnh sau vào nó.
    markSent(ids) { writeOps(this.storage, this.ops().map(op => ids.has(op.opId) ? {...op, sent: true} : op)); }
    batch(limit, maxCount) {
      const list = []; let size = 20, deletes = 0;
      for (const op of this.ops()) {
        const length = JSON.stringify(strip(op)).length + 1;
        if (this.held(op)) continue;   // lệnh bị giữ không chặn lệnh sau nó
        if (list.length >= maxCount || size + length > limit || (op.type === 'delete' && deletes >= MAX_DELETES)) break;
        list.push(strip(op)); size += length; if (op.type === 'delete') deletes++;
      }
      return list;
    }
    // refresh: chỉ còn lệnh bị giữ thì tải lại Sheet (GET) trước khi gửi. remoteTabs chỉ đổi sau GET/POST, nên sau khi
    // người dùng triển khai Code.gs mới, không tải lại thì lệnh bị giữ không bao giờ được gửi.
    async flush(refresh = false) {
      if (!this.connected || this.busy) return;
      refresh = refresh && !this.sendableCount() && this.heldCount() > 0;
      if (!refresh && !this.sendableCount()) return;
      const waiting = () => refresh ? this.pendingCount() : this.sendableCount();
      if (root.navigator?.onLine === false) {
        root.clearTimeout(this.timer); this.timer = null; this.retryIn = null;
        this.status(`Đang ngoại tuyến · chờ gửi ${waiting()} thay đổi`); return;
      }
      this.busy = true; root.clearTimeout(this.timer); this.timer = null;
      try {
        if (refresh) {
          this.status('Đang tải Google Sheets…');
          const result = await this.call('GET');
          if (!result?.ok) throw serverError(result);
          this.setRemote(result.matrices);
          this.onRemote?.(this.view(), [], {rejected: 0});
        }
        // Gửi từng lượt; lệnh thêm vào trong lúc gửi được gửi ở lượt sau.
        for (let list = this.batch(MAX_BODY, MAX_BATCH); list.length; list = this.batch(MAX_BODY, MAX_BATCH)) {
          const ids = new Set(list.map(op => op.opId));
          this.markSent(ids);
          this.status('Đang đồng bộ Google Sheets…');
          const result = await this.call('POST', {ops: list});
          if (!result?.ok) throw serverError(result);
          if (!Array.isArray(result.results) || !result.matrices) throw Error(REDEPLOY);
          writeOps(this.storage, this.ops().filter(op => !ids.has(op.opId)));
          this.setRemote(result.matrices);
          const byId = new Map(list.map(op => [op.opId, op])), notices = [];
          let rejected = 0;
          for (const {opId, status, error} of result.results) {
            const op = byId.get(opId);
            // Code.gs loại riêng lệnh sai (vd. ô quá dài); lệnh khác vẫn được ghi. App lưu bản sao trước khi bỏ.
            if (op && status === 'rejected') {
              rejected++;
              notices.push(`Một thay đổi ở tab ${op.tab} bị Google Sheets từ chối${error ? `: ${error}` : ''}. Dữ liệu trên máy đã được lưu thành bản sao trong Cài đặt.`);
            } else if (op && status === 'missing-parent') {
              // Dữ liệu vừa nhập bị bỏ (dòng cha đã bị xóa trên máy khác): tính như lệnh bị từ chối để app lưu bản sao trước khi bỏ.
              rejected++;
              notices.push(`Dòng cha của một dòng ở tab ${op.tab} đã bị xóa trên Google Sheets nên dòng đó không được thêm. Dữ liệu trên máy đã được lưu thành bản sao trong Cài đặt.`);
            } else if (op && status === 'missing')
              notices.push(`Một dòng ở tab ${op.tab} đã bị xóa trên Google Sheets nên thay đổi được bỏ qua.`);
          }
          this.onRemote?.(this.view(), [...new Set(notices)], {rejected});
        }
        this.failures = 0; this.retryIn = null; this.lastSyncedAt = Date.now();
        const at = new Date(this.lastSyncedAt);
        if (!this.holdStatus()) this.status(`✓ Đã đồng bộ lúc ${pad(at.getHours())}:${pad(at.getMinutes())}`);
      } catch (error) {
        if (error?.transient) {
          const delay = RETRY_DELAYS[Math.min(this.failures++, RETRY_DELAYS.length - 1)];
          this.retryIn = delay; this.schedule(delay, refresh);
          this.status(`Mất kết nối · thử lại sau ${delay / 1000} giây · chờ gửi ${waiting()} thay đổi`, true);
        } else { this.retryIn = null; this.status(error?.message || 'Đồng bộ thất bại.', true); }
      } finally { this.busy = false; }
    }
    // Gọi khi rời trang (pagehide): gửi keepalive, không chờ phản hồi. Lệnh vẫn ở hàng đợi; lần mở sau gửi lại,
    // Code.gs nhận ra opId đã làm và bỏ qua.
    flushOnExit() {
      if (!this.connected || !this.configured()) return;
      const list = this.batch(MAX_EXIT_BODY, MAX_BATCH);
      if (!list.length) return;
      this.markSent(new Set(list.map(op => op.opId)));
      try { root.fetch(endpoint(), {method: 'POST', keepalive: true, mode: 'no-cors', body: JSON.stringify({ops: list})})?.catch?.(() => {}); } catch {}
    }
  }
  SheetStore.OPS_KEY = OPS_KEY; SheetStore.OLD_KEY = OLD_KEY; SheetStore.migrationNotice = null;
  root.SheetStore = SheetStore;
})(window);
