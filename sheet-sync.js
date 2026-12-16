/* Đồng bộ ẩn danh qua Google Apps Script Web App chạy bằng quyền chủ Sheet.
 * Sheet là nguồn chuẩn. Mỗi thao tác trên web thành lệnh thêm/sửa/xóa theo ID, xếp trong hàng đợi (localStorage) rồi gửi
 * lần lượt. Chỉ tab đồng bộ ghi hàng đợi; tab khác bỏ lệnh vào "hộp thư", mỗi lần thêm một khóa riêng, nên không tab nào ghi đè lệnh của tab nào. Dữ liệu hiển thị = bản Sheet vừa tải + các lệnh chưa gửi. Không có đường nào
 * gửi cả tab: dữ liệu trên máy trống hay sai cũng không làm trống Sheet. */
(function (root) {
  'use strict';
  const schema = root.SheetSchema;
  const config = root.SHEET_CONFIG;
  const OPS_KEY = 'wedding-planner-sheet-ops-v1', OLD_KEY = 'wedding-planner-sheet-pending-v1', INBOX_PREFIX = 'wedding-planner-sheet-inbox-v1:';
  const TIMEOUT_MS = 45000, RETRY_DELAYS = [2000, 5000, 15000, 30000, 60000];
  const MAX_BATCH = 200, MAX_DELETES = 50, MAX_BODY = 500000, MAX_EXIT_BODY = 60000;   // MAX_DELETES: giới hạn của Code.gs
  const REDEPLOY = 'Cần triển khai lại Apps Script (dán Code.gs mới, chọn Phiên bản mới) để website ghi theo từng dòng.';
  const HOLD = 'Thay đổi về bàn tiệc, nhà hàng hoặc so sánh dịch vụ chưa lưu được lên Google Sheets: cần dán Code.gs mới và triển khai Phiên bản mới.';
  const endpoint = () => String(config.webAppUrl || '').trim();
  // Nhóm tab cha-con cùng tải. tab-data.js chưa được nạp (trang cũ) thì tải tất cả như trước.
  const family = names => root.WeddingTabData ? root.WeddingTabData.withFamily(names) : schema.names.slice();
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
  const FULL = 'Không lưu được thay đổi chờ gửi: bộ nhớ trình duyệt đã đầy.';
  const readList = (storage, key) => {
    try { const list = JSON.parse(storage?.getItem(key) || '[]'); return Array.isArray(list) ? list.filter(op => op && op.opId && op.tab && op.id) : []; }
    catch { return []; }
  };
  const readOps = storage => readList(storage, OPS_KEY);
  const writeOps = (storage, list) => { try { storage?.setItem(OPS_KEY, JSON.stringify(list)); return true; } catch { return false; } };

  // Khóa thư: <thời điểm>:<mã tab>:<số thứ tự>, đệm số 0 để xếp theo chữ là xếp theo thứ tự thêm. Đồng hồ máy lùi thì tab này vẫn không lùi.
  const tabId = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  let stamp = 0, serial = 0;
  const inboxKey = () => { stamp = Math.max(stamp, Date.now()); return `${INBOX_PREFIX}${String(stamp).padStart(15, '0')}:${tabId}:${String(++serial).padStart(8, '0')}`; };
  const inboxKeys = storage => {
    const keys = [];
    try { for (let i = 0; i < storage.length; i++) { const key = storage.key(i); if (key?.startsWith(INBOX_PREFIX)) keys.push(key); } } catch {}
    return keys.sort();
  };
  // Lệnh trong các thư, bỏ lệnh đã có trong hàng đợi (trình duyệt tắt sau khi gộp mà chưa kịp xóa thư).
  const inboxOps = (storage, keys, queue) => { const have = new Set(queue.map(op => op.opId)); return keys.flatMap(key => readList(storage, key)).filter(op => !have.has(op.opId)); };

  class SheetStore {
    // Thêm lệnh từ tab không giữ việc đồng bộ: một lần ghi khóa mới, không đọc gì trước nên không đè được lệnh của tab khác.
    static append(storage, ops) {
      if (!ops.length) return true;
      try { storage?.setItem(inboxKey(), JSON.stringify(ops)); return true; } catch { return false; }
    }
    static isInboxKey(key) { return !!key && key.startsWith(INBOX_PREFIX); }
    constructor(onStatus, getState, options = {}) {
      this.onStatus = onStatus; this.getState = getState; this.onRemote = options.onRemote;
      this.storage = root.localStorage;
      // remoteRows chỉ giữ tab đã tải (rows của rowsFor). loaded = đã hỏi Sheet và nhận phản hồi; absent ⊆ loaded = tab Sheet không có
      // (Code.gs cũ, tiêu đề lạ), coi là trống nhưng lệnh của nó bị giữ. Tab không thuộc loaded là "chưa tải": lấy dữ liệu từ getState().
      this.remoteRows = {}; this.loaded = new Set(); this.absent = new Set(); this.loadedAt = {}; this.legacy = false;
      this.connected = false; this.busy = false; this.timer = null; this.error = '';
      this.retryIn = null; this.failures = 0; this.lastSyncedAt = null;
      // Một lúc chỉ một yêu cầu mạng (GET hoặc POST): việc tải xếp hàng ở loadQueue, request() chỉ giữ yêu cầu mới nhất ở latest.
      this.loadQueue = []; this.latest = null; this.flushWanted = false; this.flushRefresh = false; this.idleWaiters = [];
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
    // Mọi lệnh chưa xong: hàng đợi + thư chưa gộp. Chỉ đọc, tab nào gọi cũng được.
    ops() {
      const keys = inboxKeys(this.storage), queue = readOps(this.storage);
      return keys.length ? schema.compactOps(queue.concat(inboxOps(this.storage, keys, queue))) : queue;
    }
    // Chỉ tab đồng bộ gọi: gộp thư (rồi tới `extra`) vào hàng đợi, ghi xong mới xóa đúng các thư đã đọc. Ghi lỗi thì giữ nguyên thư.
    collect(extra = []) {
      const keys = inboxKeys(this.storage);
      if (!keys.length && !extra.length) return true;
      const queue = readOps(this.storage);
      if (!writeOps(this.storage, schema.compactOps(queue.concat(inboxOps(this.storage, keys, queue), extra)))) return false;
      for (const key of keys) try { this.storage.removeItem(key); } catch {}
      return true;
    }
    pendingCount() { return this.ops().length; }
    // Code.gs cũ chưa có tab mới thì lệnh của tab đó được giữ lại (không gửi, không bỏ) tới khi Sheet trả tab đó.
    // Chỉ dựa vào tab "vắng trên Sheet" (absent): tab chưa tải thì chưa biết, không giữ (deferred: tải rồi mới gửi).
    // Thêm/đổi cột cha của dòng con còn cần tab cha: tab cha vắng (Code.gs cũ, tiêu đề lạ) thì Code.gs sẽ từ chối và dữ liệu bị bỏ, nên giữ lại.
    held(op) {
      if (this.absent.has(op.tab)) return true;
      const parent = schema.parents[op.tab];
      return !!parent && this.absent.has(parent) && (op.type === 'add' || (op.type === 'update' && schema.dataColumns[op.tab][1] in op.fields));
    }
    // Tab (và cả nhóm cha con) của lệnh mà chưa tải: lệnh chưa gửi được, phải GET nhóm đó trước.
    unloadedFor(op) { return family([op.tab]).filter(tab => !this.loaded.has(tab)); }
    deferredTabs() {
      const need = new Set();
      for (const op of this.ops()) if (!this.held(op)) for (const tab of this.unloadedFor(op)) need.add(tab);
      return schema.names.filter(tab => need.has(tab));
    }
    isLoaded(names) { return names.every(tab => this.loaded.has(tab)); }
    isFresh(names, ms) { return names.every(tab => this.loadedAt[tab] != null && Date.now() - this.loadedAt[tab] < ms); }
    heldCount() { return this.ops().filter(op => this.held(op)).length; }
    sendableCount() { return this.pendingCount() - this.heldCount(); }
    // Không còn gì gửi được mà vẫn có lệnh bị giữ: báo lỗi để người dùng biết cần Code.gs mới.
    holdStatus() { if (this.sendableCount() || !this.heldCount()) return false; this.status(HOLD, true); return true; }
    status(message, error = false) { this.error = error ? message : ''; this.onStatus(message, error); }
    configured() { return SheetStore.isConfigured(); }
    schedule(delay, refresh = false) { root.clearTimeout(this.timer); this.timer = root.setTimeout(() => { this.timer = null; this.flush(refresh); }, delay); }
    // Apps Script trả CORS cho GET và cho redirect của POST text/plain, nên đọc được JSON. Lỗi tạm thời có `transient`.
    async call(method, body, tabs) {
      if (!this.configured()) throw Error('Chưa cấu hình URL Apps Script trong sheet-config.js.');
      const controller = root.AbortController ? new root.AbortController() : null;
      const timer = root.setTimeout(() => controller?.abort(), TIMEOUT_MS);
      try {
        const response = await root.fetch(endpoint() + (tabs ? `?tabs=${encodeURIComponent(tabs.join(','))}` : ''), {method, mode: 'cors', redirect: 'follow', cache: 'no-store', signal: controller?.signal,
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
    // Dữ liệu hiển thị: bản Sheet của tab đã tải (tab chưa tải lấy từ dữ liệu máy tại lúc gọi) + lệnh chưa gửi
    // (lệnh không áp được, vd. dòng cha đã bị xóa, thì bỏ qua khi hiển thị).
    view() {
      const rows = schema.rowsFor(this.getState());
      for (const tab of this.loaded) rows[tab] = this.remoteRows[tab];
      return schema.stateFromRows(schema.applyOps(rows, this.ops()).rows, this.getState());
    }
    // Ghép phản hồi vào các tab đã hỏi (asked); tab khác giữ nguyên. parse cần đủ 14 tab nên tab không hỏi lấy từ bản đã tải
    // hoặc dữ liệu máy. Lỗi (thiếu tab bắt buộc, sai cột) thì ném trước khi đổi bất cứ thứ gì.
    ingest(matrices, asked) {
      matrices = matrices && typeof matrices === 'object' ? matrices : {};
      const now = schema.rowsFor(this.getState()), full = {};
      for (const tab of schema.names) {
        if (asked.includes(tab)) full[tab] = matrices[tab];
        else full[tab] = [schema.columns[tab], ...(this.loaded.has(tab) ? this.remoteRows[tab] : now[tab]).map((row, index) => [index + 1, ...row])];
      }
      const parsed = schema.rowsFor(schema.parse(full, this.getState()));
      for (const tab of asked) {
        this.remoteRows[tab] = parsed[tab]; this.loaded.add(tab); this.loadedAt[tab] = Date.now();
        if (Object.hasOwn(matrices, tab)) this.absent.delete(tab); else this.absent.add(tab);
      }
    }
    // Nhận phản hồi GET/POST: có `tabs` là Code.gs mới (chỉ trả tab đã hỏi); không có `tabs` mà ta đã hỏi theo tab là Code.gs cũ,
    // nó đã trả mọi tab nó có nên coi cả 14 tab là đã hỏi (tab thiếu = vắng). Trả danh sách tab vừa nhận.
    accept(result, asked, sent) {
      const legacy = !Array.isArray(result.tabs);
      if (sent) this.legacy = legacy;
      const got = legacy ? schema.names.slice() : asked;
      this.ingest(result.matrices, got);
      this.connected = true;
      return got;
    }
    // GET các tab (kèm cả nhóm cha con). names rỗng hoặc đủ 14 tab: không gửi `tabs`, như trước.
    async fetchTabs(names) {
      const asked = names ? family(names) : schema.names.slice(), sent = asked.length < schema.names.length ? asked : null;
      this.status('Đang tải Google Sheets…');
      const result = await this.call('GET', undefined, sent);
      if (!result?.ok) throw serverError(result);
      return this.accept(result, asked, sent);
    }
    // Tải Sheet. Hứa trả về view() khi các tab đó đã tải; lỗi thì reject và giữ nguyên tab đã tải trước đó. Không gửi gì.
    // load: luôn chạy (xếp hàng khi đang bận), gọi onRemote(view, [], {rejected: 0, tabs}). connect: tải đủ 14 tab, không gọi onRemote.
    load(names) { return this.enqueueJob({names, notify: true}); }
    connect() { return this.enqueueJob({names: null, notify: false}); }
    // Như load nhưng chỉ giữ yêu cầu mới nhất đang chờ (dùng khi chuyển tab). Yêu cầu bị thay được resolve(null), không reject.
    request(names) {
      return new Promise((resolve, reject) => {
        this.latest?.resolve(null);
        this.latest = {names, notify: true, resolve, reject};
        if (!this.busy) this.exec();
      });
    }
    enqueueJob(job) {
      return new Promise((resolve, reject) => { this.loadQueue.push({...job, resolve, reject}); if (!this.busy) this.exec(); });
    }
    async runJob(job) {
      try {
        const asked = await this.fetchTabs(job.names);
        if (!this.holdStatus()) this.status(this.sendableCount() ? `Chưa đồng bộ: ${this.sendableCount()} thay đổi` : '✓ Đã tải Google Sheets');
        const view = this.view();
        if (job.notify) this.onRemote?.(view, [], {rejected: 0, tabs: asked});
        job.resolve(view);
      } catch (error) { job.reject(error); }
    }
    // Chạy lần lượt mọi việc mạng: việc đầu (first), các lần tải đang xếp hàng, rồi lần flush bị hoãn vì bận. Không bao giờ chạy hai việc cùng lúc.
    async exec(first) {
      this.busy = true;
      try {
        if (first) await first();   // không await khi không có việc đầu: yêu cầu đầu tiên bắt đầu ngay, không bị request sau thay trước khi chạy
        for (;;) {
          const job = this.loadQueue.shift() || this.takeLatest();
          if (job) {
            await this.runJob(job);
            // Lệnh đang chờ (từ lần mở trước hay vừa sửa) được gửi tiếp sau khi tải xong.
            if (!this.flushWanted && this.sendableCount() && this.configured() && this.retryIn == null && this.timer == null) this.schedule(450);
          } else if (this.flushWanted) {
            const refresh = this.flushRefresh; this.flushWanted = false; this.flushRefresh = false;
            await this.flushNow(refresh);
          } else break;
        }
      } finally { this.busy = false; for (const resolve of this.idleWaiters.splice(0)) resolve(); }
    }
    takeLatest() { const job = this.latest; this.latest = null; return job; }
    whenIdle() { return new Promise(resolve => this.idleWaiters.push(resolve)); }
    enqueue(ops) {
      if (!ops.length) return true;
      const saved = this.collect(ops);
      if (!saved) this.status(FULL, true);
      this.kick();
      return saved;
    }
    // Có lệnh mới trong hàng đợi (của tab này hoặc tab khác): hẹn gửi.
    kick() {
      // Đang chờ tải Sheet lần đầu thì để yên thư: tab đồng bộ trước vừa đóng, lần ghi cuối của nó có thể chưa hiện ở tab này.
      if (this.connected || !this.configured()) this.collect();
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
    discardPending() { for (const key of inboxKeys(this.storage)) try { this.storage.removeItem(key); } catch {} writeOps(this.storage, []); this.status(this.connected ? '✓ Đã bỏ các thay đổi chưa gửi' : 'Đã bỏ các thay đổi chưa gửi'); }
    // Đánh dấu lệnh đã gửi: lệnh đó có thể đã lên Sheet dù không nhận được phản hồi, nên không gộp lệnh sau vào nó.
    markSent(ids) { writeOps(this.storage, readOps(this.storage).map(op => ids.has(op.opId) ? {...op, sent: true} : op)); }
    // Chỉ lấy lệnh đã nằm trong hàng đợi: thư chưa gộp được thì không có chỗ đánh dấu đã gửi.
    batch(limit, maxCount) {
      const list = []; let size = 20, deletes = 0;
      for (const op of readOps(this.storage)) {
        const length = JSON.stringify(strip(op)).length + 1;
        if (this.held(op) || this.unloadedFor(op).length) continue;   // lệnh bị giữ hoặc chưa tải tab không chặn lệnh sau nó
        if (list.length >= maxCount || size + length > limit || (op.type === 'delete' && deletes >= MAX_DELETES)) break;
        list.push(strip(op)); size += length; if (op.type === 'delete') deletes++;
      }
      return list;
    }
    // refresh: chỉ còn lệnh bị giữ thì tải lại Sheet (GET) trước khi gửi. Trạng thái "vắng" chỉ đổi sau GET/POST, nên sau khi
    // người dùng triển khai Code.gs mới, không tải lại thì lệnh bị giữ không bao giờ được gửi.
    // Đang bận (GET hoặc POST khác): đánh dấu để chạy ngay sau đó; Promise xong khi hết việc.
    flush(refresh = false) {
      if (!this.connected) return Promise.resolve();
      if (this.busy) { this.flushWanted = true; this.flushRefresh = this.flushRefresh || refresh; return this.whenIdle(); }
      return this.exec(() => this.flushNow(refresh));
    }
    async flushNow(refresh) {
      if (!this.connected) return;
      refresh = refresh && !this.sendableCount() && this.heldCount() > 0;
      if (!refresh && !this.sendableCount()) return;
      const waiting = () => refresh ? this.pendingCount() : this.sendableCount();
      if (root.navigator?.onLine === false) {
        root.clearTimeout(this.timer); this.timer = null; this.retryIn = null;
        this.status(`Đang ngoại tuyến · chờ gửi ${waiting()} thay đổi`); return;
      }
      root.clearTimeout(this.timer); this.timer = null;
      try {
        // Lệnh của tab chưa tải: GET nhóm đó trước. Tải lỗi không chặn lệnh của các tab đã tải; báo lỗi sau khi gửi xong.
        let loadError = null;
        const need = refresh ? family(this.ops().filter(op => this.held(op)).map(op => op.tab)) : this.deferredTabs();
        if (need.length) {
          try { const tabs = await this.fetchTabs(need); this.onRemote?.(this.view(), [], {rejected: 0, tabs}); }
          catch (error) { loadError = error; }
        }
        // Gửi từng lượt; lệnh thêm vào trong lúc gửi được gửi ở lượt sau.
        let collected;
        const next = () => { collected = this.collect(); return this.batch(MAX_BODY, MAX_BATCH); };
        for (let list = next(); list.length; list = next()) {
          const ids = new Set(list.map(op => op.opId));
          this.markSent(ids);
          this.status('Đang đồng bộ Google Sheets…');
          // Chỉ đọc lại nhóm tab vừa ghi (xóa dòng cha kéo theo dòng con nên phải gồm cả nhóm).
          const asked = family(list.map(op => op.tab)), sent = asked.length < schema.names.length ? asked : null;
          const result = await this.call('POST', sent ? {ops: list, tabs: sent} : {ops: list});
          if (!result?.ok) throw serverError(result);
          if (!Array.isArray(result.results) || !result.matrices) throw Error(REDEPLOY);
          writeOps(this.storage, readOps(this.storage).filter(op => !ids.has(op.opId)));
          const tabs = this.accept(result, asked, sent);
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
          this.onRemote?.(this.view(), [...new Set(notices)], {rejected, tabs});
        }
        if (loadError) throw loadError;
        if (!collected) throw Error(FULL);
        this.failures = 0; this.retryIn = null; this.lastSyncedAt = Date.now();
        const at = new Date(this.lastSyncedAt);
        if (!this.holdStatus()) this.status(`✓ Đã đồng bộ lúc ${pad(at.getHours())}:${pad(at.getMinutes())}`);
      } catch (error) {
        if (error?.transient) {
          const delay = RETRY_DELAYS[Math.min(this.failures++, RETRY_DELAYS.length - 1)];
          this.retryIn = delay; this.schedule(delay, refresh);
          this.status(`Mất kết nối · thử lại sau ${delay / 1000} giây · chờ gửi ${waiting()} thay đổi`, true);
        } else { this.retryIn = null; this.status(error?.message || 'Đồng bộ thất bại.', true); }
      }
    }
    // Gọi khi rời trang (pagehide): gửi keepalive với tabs: [] (Apps Script không đọc lại tab nào), không chờ phản hồi. Lệnh vẫn ở hàng đợi; lần mở sau gửi lại,
    // Code.gs nhận ra opId đã làm và bỏ qua.
    flushOnExit() {
      this.collect();
      if (!this.connected || !this.configured()) return;
      const list = this.batch(MAX_EXIT_BODY, MAX_BATCH);
      if (!list.length) return;
      this.markSent(new Set(list.map(op => op.opId)));
      try { root.fetch(endpoint(), {method: 'POST', keepalive: true, mode: 'no-cors', body: JSON.stringify({ops: list, tabs: []})})?.catch?.(() => {}); } catch {}
    }
  }
  // Dùng được trước khi tạo store (app quyết định dữ liệu khởi đầu theo việc đã cấu hình Sheet hay chưa).
  SheetStore.isConfigured = () => /^https:\/\/script\.google\.com\/macros\/s\/[^/?#]+\/exec$/.test(endpoint());
  SheetStore.OPS_KEY = OPS_KEY; SheetStore.INBOX_PREFIX = INBOX_PREFIX; SheetStore.OLD_KEY = OLD_KEY; SheetStore.migrationNotice = null;
  root.SheetStore = SheetStore;
})(window);
