/* Đồng bộ ẩn danh qua Google Apps Script Web App chạy bằng quyền chủ Sheet. */
(function (root) {
  'use strict';
  const schema = root.SheetSchema;
  const config = root.SHEET_CONFIG;
  const QUEUE_KEY = 'wedding-planner-sheet-pending-v1';
  const TIMEOUT_MS = 45000, RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000], MAX_EXIT_BODY = 60000, MAX_SENT = 5, MAX_ROUNDS = 4;
  const endpoint = () => String(config.webAppUrl || '').trim();
  const clone = value => JSON.parse(JSON.stringify(value));
  const pick = (object, names) => Object.fromEntries(names.map(name => [name, object[name]]));
  const pad = n => String(n).padStart(2, '0');
  // Lỗi tạm thời (mạng, hết giờ, Sheet đang khóa) thì tự thử lại; lỗi khác dừng chờ người dùng.
  const transient = error => Object.assign(error, {transient: true});
  const serverError = result => { const error = Error(result?.error || 'Apps Script trả về lỗi.'); return /đang được cập nhật/.test(error.message) ? transient(error) : error; };
  const isConflict = result => Array.isArray(result?.conflict) || /đã thay đổi/.test(result?.error || '');
  class SheetStore {
    constructor(onStatus, getState, options = {}) {
      this.onStatus = onStatus; this.getState = getState; this.onMerge = options.onMerge;
      let saved = {}; try { saved = JSON.parse(root.localStorage?.getItem(QUEUE_KEY) || '{}') || {}; } catch {}
      const known = name => schema.names.includes(name);
      this.revisions = saved.revisions || {};
      // baseline: chuỗi rows đã xác nhận trên Sheet, đi cặp với revisions
      this.baseline = Object.fromEntries(Object.entries(saved.baseline || {}).filter(([name, text]) => known(name) && typeof text === 'string'));
      // sent: các bản đã gửi nhưng chưa xác nhận (bản lưu cũ là một chuỗi)
      this.sent = Object.fromEntries(Object.entries(saved.sent || {}).filter(([name]) => known(name))
        .map(([name, list]) => [name, [].concat(list).filter(text => typeof text === 'string').slice(-MAX_SENT)]));
      this.pending = new Set(schema.linked((saved.pending || []).filter(known)));
      this.dirty = new Set(this.pending);
      this.connected = false; this.busy = false; this.timer = null; this.error = '';
      this.retryIn = null; this.failures = 0; this.lastSyncedAt = null;
    }
    status(message, error = false) { this.error = error ? message : ''; this.onStatus(message, error); }
    tabs() { return schema.names.filter(name => this.dirty.has(name) || this.pending.has(name)).join(', '); }
    // Lưu baseline của cả bảy tab cùng revisions: tab sửa trước khi tải được Sheet (mất mạng, tab phụ sửa lúc đang tải)
    // vẫn có đúng bản gốc để gộp ba chiều.
    saveQueue() {
      for (const name of Object.keys(this.sent)) if (!this.dirty.has(name)) delete this.sent[name];
      try { root.localStorage?.setItem(QUEUE_KEY, JSON.stringify({pending: [...this.dirty], revisions: this.revisions, baseline: this.baseline, sent: this.sent})); } catch {}
    }
    configured() { return /^https:\/\/script\.google\.com\/macros\/s\/[^/?#]+\/exec$/.test(endpoint()); }
    schedule(delay) { root.clearTimeout(this.timer); this.timer = root.setTimeout(() => { this.timer = null; this.flush(); }, delay); }
    remember(name, text) { this.sent[name] = (this.sent[name] || []).filter(x => x !== text).concat(text).slice(-MAX_SENT); }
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
    async remote() { const result = await this.call('GET'); if (!result?.ok) throw serverError(result); return result; }
    async snapshot(fallback) { const result = await this.remote(); return {state: schema.parse(result.matrices, fallback), revisions: result.revisions}; }
    async connect(fallback) {
      this.status('Đang tải Google Sheets…');
      const {state, revisions} = await this.snapshot(fallback);
      const rows = schema.rowsFor(state), kept = {revisions: this.revisions, baseline: this.baseline};
      this.latestRevisions = revisions;
      this.revisions = {...revisions};
      this.baseline = Object.fromEntries(schema.names.map(name => [name, JSON.stringify(rows[name])]));
      // Tab còn thay đổi chưa xác nhận giữ cặp phiên bản + baseline đã biết, để lần ghi sau nhận ra bản của mình hoặc gộp đúng.
      // Hàng đợi bản cũ có phiên bản mà không có baseline: giữ phiên bản (để nhận ra bản đã gửi), không ghép với baseline
      // mới tải, trừ khi phiên bản cũ trùng phiên bản trên Sheet (cùng nội dung). Tab đó xung đột thì flush dừng và hỏi
      // người dùng thay vì gộp mù.
      for (const name of this.dirty) if (kept.revisions[name]) {
        this.revisions[name] = kept.revisions[name];
        if (kept.baseline[name] != null) this.baseline[name] = kept.baseline[name];
        else if (kept.revisions[name] !== revisions[name]) delete this.baseline[name];
      }
      this.connected = true; this.saveQueue(); this.status('✓ Đã tải Google Sheets');
      return state;
    }
    async read(fallback) { return (await this.snapshot(fallback)).state; }
    queue(names) {
      for (const name of schema.linked(names)) { this.pending.add(name); this.dirty.add(name); }
      this.saveQueue();
      if (!this.configured()) { this.status('Chỉ lưu trên máy · Chưa triển khai Apps Script', true); return; }
      if (!this.connected) { this.status('Đang chờ tải Google Sheets…'); return; }
      // Đang chờ thử lại sau lỗi tạm thời: không gọi sớm hơn lịch đã hẹn.
      if (this.retryIn != null) { this.status('Mất kết nối · chờ gửi: ' + this.tabs(), true); return; }
      this.schedule(450);
      this.status('Chưa đồng bộ: ' + this.tabs());
    }
    retryNow() { this.failures = 0; this.retryIn = null; for (const name of this.dirty) this.pending.add(name); return this.flush(); }
    // Xác nhận bằng dữ liệu server trả về (Code.gs mới) hoặc đọc lại một lần (Code.gs cũ). Tab lệch giữ cặp cũ + sent.
    async confirm(result, local, names, text) {
      const remote = result.revisions && result.matrices ? result : await this.remote();
      const rows = schema.rowsFor(schema.parse({...schema.matrixFor(local), ...remote.matrices}, local)), wrong = [];
      for (const name of names) {
        if (JSON.stringify(rows[name]) !== text[name]) { wrong.push(name); continue; }
        this.revisions[name] = remote.revisions[name]; this.baseline[name] = text[name]; delete this.sent[name];
      }
      this.saveQueue();
      if (wrong.length) throw Error(`Chưa xác nhận được dữ liệu ở tab ${wrong.join(', ')}. Kiểm tra Apps Script rồi thử đồng bộ lại.`);
    }
    async flush() {
      if (!this.connected || this.busy || !this.pending.size) return;
      if (root.navigator?.onLine === false) {
        root.clearTimeout(this.timer); this.timer = null; this.retryIn = null;
        this.status('Đang ngoại tuyến · chờ gửi: ' + this.tabs()); return;
      }
      this.busy = true; root.clearTimeout(this.timer); this.timer = null;
      let again = false;
      try {
        for (let round = 0; ; round++) {
          if (round === MAX_ROUNDS) throw transient(Error('Google Sheets đang thay đổi liên tục.'));
          // Chụp dữ liệu (bản sao: trang có thể đổi state ngay trong lúc gửi). Tab trùng baseline chỉ bỏ qua khi
          // không còn bản đã gửi chưa xác nhận: bản đó có thể đã lên Sheet, nên vẫn phải gửi (vd. người dùng hoàn tác).
          // Tab con và tab cha luôn gửi cùng nhau (schema.linked), kể cả khi một trong hai không đổi.
          const local = clone(this.getState()), rows = schema.rowsFor(local), text = {};
          const waiting = schema.names.filter(name => this.dirty.has(name) || this.pending.has(name));
          const names = schema.linked(waiting.filter(name => JSON.stringify(rows[name]) !== this.baseline[name] || this.sent[name]?.length));
          for (const name of waiting) if (!names.includes(name)) { this.dirty.delete(name); this.pending.delete(name); }
          for (const name of names) text[name] = JSON.stringify(rows[name]);
          if (!names.length) { this.saveQueue(); break; }
          for (const name of names) { this.dirty.add(name); this.remember(name, text[name]); }
          this.saveQueue();
          this.status('Đang đồng bộ Google Sheets…');
          const result = await this.call('POST', {changes: pick(rows, names), expected: pick(this.revisions, names)});
          if (result?.ok) {
            await this.confirm(result, local, names, text);
            const now = schema.rowsFor(this.getState());
            for (const name of names) {
              if (JSON.stringify(now[name]) === this.baseline[name]) { this.dirty.delete(name); this.pending.delete(name); }
              else this.pending.add(name);   // người dùng sửa tiếp trong lúc gửi
            }
            this.saveQueue();
            break;
          }
          if (!isConflict(result)) throw serverError(result);
          // Xung đột: lấy bản trên Sheet (kèm trong phản hồi, Code.gs cũ thì đọc lại) rồi gộp ba chiều theo ID dòng.
          const remote = result.matrices && result.revisions ? result : await this.remote();
          const remoteState = schema.parse(remote.matrices, local), remoteRows = schema.rowsFor(remoteState), base = {}, merge = [];
          for (const name of names) {
            if (remote.revisions[name] === this.revisions[name]) continue;
            const value = JSON.stringify(remoteRows[name]);
            // Bản trên Sheet là bản máy này đã gửi (mất phản hồi lần trước): đã xác nhận, không gộp.
            if ((this.sent[name] || []).includes(value)) { this.revisions[name] = remote.revisions[name]; this.baseline[name] = value; delete this.sent[name]; continue; }
            merge.push(name);
          }
          if (merge.length) {
            // Không có onMerge thì không đưa được bản gộp vào trang; tab không có baseline (hàng đợi bản cũ) thì không biết
            // bản gốc để gộp, gộp với Sheet sẽ xóa dòng và hoàn tác sửa của nơi khác. Cả hai: dừng như cũ, giữ nguyên Sheet.
            const blind = merge.find(name => this.baseline[name] == null);
            if (!this.onMerge || blind) { this.saveQueue(); throw Error(`Tab ${blind || merge[0]} đã thay đổi trên Google Sheets. Mở Cài đặt, chọn “Tải từ Sheets” để lấy dữ liệu trên Sheet, hoặc “Ghi dữ liệu máy lên Sheets” để giữ dữ liệu trên máy.`); }
            for (const name of merge) base[name] = JSON.parse(this.baseline[name]);
            const merged = schema.mergeState(this.getState(), remoteState, base, merge);
            for (const name of merge) { this.revisions[name] = remote.revisions[name]; this.baseline[name] = JSON.stringify(remoteRows[name]); }
            this.onMerge(merged, merge);
          }
          this.saveQueue();
        }
        this.failures = 0; this.retryIn = null; this.lastSyncedAt = Date.now();
        const at = new Date(this.lastSyncedAt);
        this.status(this.pending.size ? 'Chưa đồng bộ: ' + this.tabs() : `✓ Đã đồng bộ lúc ${pad(at.getHours())}:${pad(at.getMinutes())}`);
        again = this.pending.size > 0;
      } catch (error) {
        for (const name of this.dirty) this.pending.add(name);
        this.saveQueue();
        if (error?.transient) {
          const delay = RETRY_DELAYS[Math.min(this.failures++, RETRY_DELAYS.length - 1)];
          this.retryIn = delay; this.schedule(delay);
          this.status(`Mất kết nối · thử lại sau ${delay / 1000} giây · chờ gửi: ${this.tabs()}`, true);
        } else { this.retryIn = null; this.status(error?.message || 'Đồng bộ thất bại.', true); }
      } finally { this.busy = false; if (again) this.schedule(450); }
    }
    // Gọi khi rời trang (pagehide): gửi keepalive, không chờ phản hồi; sent được lưu trước để lần mở sau nhận ra.
    flushOnExit() {
      if (!this.connected || !this.configured()) return;
      const rows = schema.rowsFor(this.getState()), text = {};
      const names = schema.linked(schema.names.filter(name => (this.dirty.has(name) || this.pending.has(name)) && JSON.stringify(rows[name]) !== this.baseline[name]));
      if (!names.length) return;
      for (const name of names) text[name] = JSON.stringify(rows[name]);
      const body = JSON.stringify({changes: pick(rows, names), expected: pick(this.revisions, names)});
      if (body.length > MAX_EXIT_BODY) return;
      for (const name of names) this.remember(name, text[name]);
      this.saveQueue();
      try { root.fetch(endpoint(), {method: 'POST', keepalive: true, mode: 'no-cors', body})?.catch?.(() => {}); } catch {}
    }
    async overwrite(state) {
      if (!this.connected) throw Error('Chưa tải được Google Sheets.');
      if (this.busy) throw Error('Đang đồng bộ. Vui lòng thử lại sau.');
      this.busy = true; root.clearTimeout(this.timer); this.timer = null;
      let again = false;
      try {
        const local = clone(state), names = schema.names, rows = schema.rowsFor(local), text = {};
        for (const name of names) { text[name] = JSON.stringify(rows[name]); this.dirty.add(name); this.remember(name, text[name]); }
        this.saveQueue();
        let result;
        for (let round = 0; round < MAX_ROUNDS; round++) {
          result = await this.call('POST', {changes: rows, expected: pick(this.revisions, names)});
          if (result?.ok || !isConflict(result)) break;
          // Ghi đè có chủ ý: lấy phiên bản mới nhất rồi gửi lại. Phiên bản và baseline luôn đổi cùng nhau (nếu sau đó
          // ghi thất bại, lần gộp sau vẫn đúng); Sheet hỏng không đọc được thì bỏ baseline, flush sẽ hỏi thay vì gộp mù.
          const latest = result.revisions && result.matrices ? result : await this.remote();
          let fresh = null; try { fresh = schema.rowsFor(schema.parse({...schema.matrixFor(local), ...latest.matrices}, local)); } catch {}
          for (const name of names) if (latest.revisions[name] !== this.revisions[name]) {
            this.revisions[name] = latest.revisions[name];
            if (fresh) this.baseline[name] = JSON.stringify(fresh[name]); else delete this.baseline[name];
          }
          this.saveQueue();
        }
        if (!result?.ok) throw serverError(result);
        await this.confirm(result, local, names, text);
        const now = schema.rowsFor(this.getState());
        this.pending.clear(); this.dirty.clear();
        for (const name of names) if (JSON.stringify(now[name]) !== text[name]) { this.pending.add(name); this.dirty.add(name); }
        this.failures = 0; this.retryIn = null; this.lastSyncedAt = Date.now(); this.saveQueue();
        this.status(this.pending.size ? 'Chưa đồng bộ: ' + this.tabs() : '✓ Đã ghi dữ liệu lên Google Sheets');
        again = this.pending.size > 0;
      } finally { this.busy = false; if (again) this.schedule(450); }
    }
  }
  root.SheetStore = SheetStore;
})(window);
