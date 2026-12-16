/* Tải theo từng tab, đầu cuối không trình duyệt: SheetStore thật (sheet-sync.js) nói chuyện với Code.gs thật chạy trong vm trên Sheet giả.
 * Kiểm: mỗi tab web chỉ đọc đúng nhóm tab Sheet; mở lần lượt 6 tab = tải đủ; không mất, không trùng, không ghi đè dòng
 * khi thêm/sửa/xóa, mất phản hồi, người khác sửa Sheet, Code.gs cũ (bỏ qua `tabs`); chuỗi thao tác ngẫu nhiên (seed cố định) so với mô hình. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const schema = require('../sheet-schema.js');
const TabData = require('../tab-data.js');

// ---- Sheet giả + Code.gs thật ----
let data, sheets, cacheStore, stats;
const renumber = name => { if (data[name][0][0] !== 'STT') return; let n = 0; for (let i = 1; i < data[name].length; i++) data[name][i][0] = String(data[name][i][1] ?? '').trim() ? ++n : ''; };
function makeSheet(name) {
  return {name, maxRows: 1000, formats: {},
    getLastRow() { return data[name].length },
    getMaxRows() { return this.maxRows },
    insertRowsAfter(_, count) { this.maxRows += count },
    deleteRow(row) { data[name].splice(row - 1, 1); this.maxRows--; renumber(name) },
    getRangeList(a1s) { const sheet = this; return {setNumberFormat(format) { a1s.forEach(a1 => { const m = /^([A-Z])(\d+):([A-Z])(\d+)$/.exec(a1); for (let i = +m[2]; i <= +m[4]; i++) for (let j = m[1].charCodeAt(0) - 64; j <= m[3].charCodeAt(0) - 64; j++) sheet.formats[i + ',' + j] = format }); return this }} },
    getRange(row, col, height = 1, width = 1) { const sheet = this; return {
      getValues() { return Array.from({length: height}, (_, i) => Array.from({length: width}, (_, j) => data[name][row - 1 + i]?.[col - 1 + j] ?? '')) },
      getValue() { return data[name][row - 1]?.[col - 1] ?? '' },
      insertCheckboxes() { return this },
      setValues(rows) { for (let i = 0; i < rows.length; i++) { data[name][row - 1 + i] ??= []; for (let j = 0; j < rows[i].length; j++) { const v = rows[i][j]; data[name][row - 1 + i][col - 1 + j] = typeof v === 'string' && /^\d+$/.test(v) && sheet.formats[(row + i) + ',' + (col + j)] !== '@' ? Number(v) : v } } renumber(name); return this },
      setFormulas(rows) { for (let i = 0; i < rows.length; i++) { data[name][row - 1 + i] ??= []; data[name][row - 1 + i][col - 1] = rows[i][0] } return this }
    }}};
}
const context = {
  SpreadsheetApp: {openById: () => ({getSheetByName: name => { stats.read.push(name); return sheets[name]; }, insertSheet: name => { data[name] = []; return sheets[name] = makeSheet(name); }}), flush: () => {}},
  Utilities: {formatDate: (d, tz, pattern) => 'FMT:' + pattern},
  Session: {getScriptTimeZone: () => 'Asia/Ho_Chi_Minh'},
  LockService: {getScriptLock: () => ({tryLock: () => true, releaseLock: () => {}})},
  CacheService: {getScriptCache: () => ({getAll: keys => Object.fromEntries(keys.filter(k => cacheStore.has(k)).map(k => [k, '1'])), putAll: values => { for (const k of Object.keys(values)) cacheStore.add(k) }})},
  ContentService: {MimeType: {JSON: 'json', JAVASCRIPT: 'javascript'}, createTextOutput: content => ({content, setMimeType(type) { this.type = type; return this }})},
  console: {error: () => {}}, JSON, Date, Array, Object, String, Number, Error, Set
};
vm.createContext(context);
vm.runInContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), context);
const todo = (id, title, extra = {}) => ({id, title, category: 'Khác', priority: 'normal', due: '2027-02-01', assignee: '', status: 'open', notes: '', origin: '', ...extra});
const seed = () => ({version: 2, meta: {bride: 'Lan', groom: 'Minh', weddingDate: '2027-03-16', venue: '', tableSize: 10, budgetTarget: ''},
  schedule: [{id: 'e1', date: '2027-03-15', start: '09:00', end: '', title: 'Lễ', kind: 'Lễ gia tiên', venue: '', owner: '', status: 'planned', notes: '', tasks: [{id: 'c1', title: 'Việc', done: false}], major: true}, {id: 'e2', date: '2027-03-16', start: '17:00', end: '', title: 'Tiệc', kind: 'Tiệc', venue: '', owner: '', status: 'planned', notes: '', tasks: [], major: false}],
  todos: [todo('t1', 'Việc 1'), todo('t2', 'Việc 2'), todo('t3', 'Việc 3')],
  budget: [{id: 'b1', name: 'Tiệc', category: 'Tiệc', estimate: 100, actual: 90, paid: 10, vendor: '', due: '', note: ''}, {id: 'b2', name: 'Ảnh', category: 'Ảnh', estimate: 50, actual: '', paid: 0, vendor: '', due: '', note: ''}],
  guestGroups: [{id: 'g1', name: 'Nhà trai', guests: [{id: 'p1', name: 'An', phone: '', plus: 0, rsvp: 'yes', checkedCount: 0, table: '', invited: false, note: ''}, {id: 'p2', name: 'Bình', phone: '', plus: 1, rsvp: 'pending', checkedCount: 0, table: '', invited: false, note: ''}]}, {id: 'g2', name: 'Nhà gái', guests: [{id: 'p3', name: 'Chi', phone: '', plus: 0, rsvp: 'yes', checkedCount: 0, table: '', invited: false, note: ''}]}],
  tables: [{id: 'tb1', code: '1', capacity: 10, side: 'chung', location: '', note: ''}], seatRules: [],
  restaurants: [{id: 'r1', side: 'trai', name: 'NH 1', address: '', contact: '', phone: '', hall: '', tables: 10, vat: 8, chosen: false, note: ''}, {id: 'r2', side: 'gai', name: 'NH 2', address: '', contact: '', phone: '', hall: '', tables: 10, vat: 8, chosen: false, note: ''}],
  restaurantServices: [{id: 'rs1', restaurantId: 'r1', name: 'Bàn', group: 'Tiệc', price: 100, unit: 'ban', qty: '', selected: true, note: ''}],
  serviceTypes: [{id: 'st1', name: 'Ảnh', note: '', order: 1}, {id: 'st2', name: 'Hoa', note: '', order: 2}],
  vendors: [{id: 'v1', typeId: 'st1', name: 'ĐV 1', address: '', phone: '', link: '', total: 100, chosen: false, rating: 4, note: '', order: 1}],
  vendorItems: [{id: 'i1', vendorId: 'v1', name: 'Gói', price: 10, order: 1}]});
const reset = () => { data = schema.matrixFor(seed()); sheets = Object.fromEntries(schema.names.map(n => [n, makeSheet(n)])); cacheStore = new Set(); stats = {read: []}; };
const sheetRows = () => { const m = {}; for (const n of schema.names) m[n] = data[n].map(r => r.slice()); return schema.rowsFor(schema.parse(m, seed())); };
const byId = rows => Object.fromEntries(Object.entries(rows).map(([t, list]) => [t, list.map(r => JSON.stringify(r)).sort()]));

// ---- SheetStore thật với hẹn giờ giả ----
const memory = new Map(), timers = new Map();
let timerId = 0;
const root = {SheetSchema: schema, WeddingTabData: TabData, SHEET_CONFIG: {webAppUrl: 'https://script.google.com/macros/s/test/exec'}, navigator: {onLine: true},
  localStorage: {getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k), get length() { return memory.size }, key: i => [...memory.keys()][i] ?? null},
  setTimeout: fn => { timers.set(++timerId, fn); return timerId }, clearTimeout: id => { timers.delete(id) },
  fetch: async () => { throw Error('không được gọi mạng thật') }};
vm.runInNewContext(fs.readFileSync('sheet-sync.js', 'utf8'), {window: root});
const netError = () => Object.assign(new TypeError('Failed to fetch'), {transient: true});
let local, net;
// legacy = Code.gs cũ: bỏ qua `tabs`, luôn trả mọi tab và không có trường `tabs` (đúng hành vi doGet/doPost bản 840d4d0).
function connect({legacy = false} = {}) {
  memory.clear(); timers.clear(); net = {fail: 0, lose: 0, gets: [], posts: []}; local = seed();
  const store = new root.SheetStore(() => {}, () => local, {onRemote: state => { local = state }});
  store.call = async (method, body, tabs) => {
    await null;
    if (method === 'GET') { net.gets.push(tabs ? tabs.slice() : null); if (net.fail > 0) { net.fail--; throw netError() } const r = JSON.parse(context.doGet({parameter: legacy || !tabs ? {} : {tabs: tabs.join(',')}}).content); if (!r.ok) throw Error(r.error); return r; }
    net.posts.push(body.ops.length); if (net.fail > 0) { net.fail--; throw netError() }
    const r = JSON.parse(context.doPost({postData: {contents: JSON.stringify(legacy ? {ops: body.ops} : body)}}).content);
    if (net.lose > 0) { net.lose--; throw netError() }   // đã ghi nhưng mất phản hồi
    return r;
  };
  return store;
}
// Thay đổi của người dùng ở tab đã tải: sửa `local` rồi xếp lệnh (như app.update).
const edit = (store, change) => { const before = schema.rowsFor(local); change(local); store.enqueue(schema.diffRows(before, schema.rowsFor(local))); };
const flushAll = async store => { for (let i = 0; i < 20 && (store.pendingCount() || store.busy); i++) { net.fail = 0; store.retryIn = null; await store.flush(); } };
const TABS = ['schedule', 'todo', 'guests', 'budget', 'restaurant', 'services'];
const WANT = {schedule: ['Cài đặt', 'Lịch trình', 'Checklist'], todo: ['Cài đặt', 'Công việc'], guests: ['Cài đặt', 'Nhóm khách', 'Khách mời', 'Bàn tiệc'], budget: ['Cài đặt', 'Ngân sách', 'Nhóm khách', 'Khách mời'], restaurant: ['Cài đặt', 'Nhà hàng', 'Dịch vụ nhà hàng', 'Bàn tiệc'], services: ['Cài đặt', 'Loại dịch vụ', 'Đơn vị cung cấp', 'Chi tiết đơn vị']};

test('mỗi tab web đọc đúng nhóm tab Sheet (Code.gs thật), không đụng tab khác', async () => {
  for (const tab of TABS) {
    reset(); const store = connect(); local = JSON.parse(JSON.stringify(seed()));
    await store.load(TabData.tabsFor(tab));
    assert.deepEqual([...new Set(stats.read)].sort(), WANT[tab].slice().sort(), tab);
    assert.equal(stats.read.length, WANT[tab].length, `${tab}: mỗi tab Sheet được lấy đúng một lần`);
  }
});

test('mở lần lượt 6 tab cho cùng dữ liệu với tải đủ 14 tab (trừ Ràng buộc chỗ ngồi)', async () => {
  reset(); const full = connect(); await full.connect(); const expected = byId(schema.rowsFor(full.view()));
  // máy trống: mọi tab chưa tải bắt đầu rỗng
  reset(); local = {...seed(), schedule: [], todos: [], budget: [], guestGroups: [], tables: [], restaurants: [], restaurantServices: [], serviceTypes: [], vendors: [], vendorItems: []};
  const store = connect(); local = {...seed(), schedule: [], todos: [], budget: [], guestGroups: [], tables: [], restaurants: [], restaurantServices: [], serviceTypes: [], vendors: [], vendorItems: []};
  assert.equal(store.isLoaded(['Công việc']), false, 'chưa tải khác trống');
  for (const tab of TABS) await store.load(TabData.tabsFor(tab));
  const got = byId(schema.rowsFor(store.view()));
  for (const t of schema.names.filter(n => n !== 'Ràng buộc chỗ ngồi')) assert.deepEqual(got[t], expected[t], t);
});

test('Code.gs cũ (bỏ qua tabs): một lần tải coi như đủ 14 tab, legacy đúng', async () => {
  reset(); const store = connect({legacy: true}); await store.load(TabData.tabsFor('todo'));
  assert.equal(store.legacy, true); assert.equal(store.isLoaded(schema.names), true);
  assert.equal(stats.read.length, 14, 'Code.gs cũ đọc cả 14 tab');
});

for (const legacy of [false, true]) test(`thêm, sửa, xóa ở cả 6 tab rồi gửi: Sheet = giao diện, hàng đợi 0, không trùng ID (${legacy ? 'Code.gs cũ' : 'Code.gs mới'})`, async () => {
  reset(); const store = connect({legacy}); await store.connect();
  edit(store, s => {
    s.schedule[0].notes = 'sửa'; s.schedule.push({id: 'e3', date: '2027-03-16', start: '10:00', end: '', title: 'Mới', kind: 'Khác', venue: '', owner: '', status: 'planned', notes: '', tasks: [{id: 'c9', title: 'x', done: false}], major: false}); s.schedule = s.schedule.filter(e => e.id !== 'e2');
    s.todos[1].notes = 'sửa'; s.todos.push(todo('t9', 'Mới')); s.todos = s.todos.filter(t => t.id !== 't3');
    s.guestGroups[0].guests[1].note = 'sửa'; s.guestGroups[0].guests.push({id: 'p9', name: 'Mới', phone: '', plus: 0, rsvp: 'pending', checkedCount: 0, table: '', invited: false, note: ''}); s.guestGroups[1].guests = [];
    s.budget[0].note = 'sửa'; s.budget.push({id: 'b9', name: 'Mới', category: 'Khác', estimate: 1, actual: '', paid: 0, vendor: '', due: '', note: ''}); s.budget = s.budget.filter(b => b.id !== 'b2');
    s.restaurants[0].hall = 'Sảnh'; s.restaurants.push({id: 'r9', side: 'trai', name: 'Mới', address: '', contact: '', phone: '', hall: '', tables: 5, vat: 8, chosen: false, note: ''}); s.restaurants = s.restaurants.filter(r => r.id !== 'r2');
    s.serviceTypes[0].note = 'sửa'; s.serviceTypes.push({id: 'st9', name: 'Mới', note: '', order: 3}); s.vendors = []; s.vendorItems = [];
  });
  await flushAll(store);
  assert.equal(store.pendingCount(), 0);
  const sheet = byId(sheetRows()), mine = byId(schema.rowsFor(local));
  for (const t of schema.names) assert.deepEqual(mine[t], sheet[t], t);
  for (const t of schema.names.filter(n => n !== 'Cài đặt')) { const ids = sheetRows()[t].map(r => String(r[0])); assert.equal(new Set(ids).size, ids.length, 'ID trùng ở ' + t); }
  assert.ok(!sheetRows()['Checklist'].some(r => r[1] === 'e2'), 'xóa sự kiện kéo theo checklist');
});

test('thao tác ở tab đã tải khi tab khác chưa tải: lệnh chỉ đụng đúng tab, POST chỉ đọc lại nhóm tab của lệnh', async () => {
  reset(); const store = connect(); await store.load(TabData.tabsFor('todo'));
  stats.read.length = 0;
  edit(store, s => { s.todos[0].notes = 'sửa'; });
  await flushAll(store);
  assert.deepEqual([...new Set(stats.read)], ['Công việc'], 'POST một lệnh Công việc chỉ đọc lại tab Công việc');
  assert.equal(sheetRows()['Công việc'].find(r => r[0] === 't1')[7], 'sửa', 'lệnh đã ghi lên Sheet');
});

test('lệnh chờ của tab chưa tải trong phiên: GET nhóm đó trước rồi mới POST, không mất, không trùng', async () => {
  reset(); const store = connect(); await store.connect();
  edit(store, s => { s.budget[0].note = 'chờ'; s.budget.push({id: 'b8', name: 'Chờ', category: 'Khác', estimate: 1, actual: '', paid: 0, vendor: '', due: '', note: ''}); });
  // phiên mới: store mới nhưng hàng đợi (localStorage) còn; tab đang mở là To-do
  const saved = memory.get('wedding-planner-sheet-ops-v1');
  const store2 = connect(); memory.set('wedding-planner-sheet-ops-v1', saved);
  local = {...seed(), budget: [], guestGroups: []};   // máy chưa có bản mới của Ngân sách và Khách mời
  await store2.load(TabData.tabsFor('todo'));
  net.gets.length = 0;
  await store2.flush();
  assert.equal(net.posts.length, 1);
  assert.ok(net.gets.some(g => g.includes('Ngân sách')), 'có GET nhóm Ngân sách trước khi gửi');
  assert.equal(store2.pendingCount(), 0);
  assert.equal(sheetRows()['Ngân sách'].filter(r => r[0] === 'b8').length, 1);
  assert.equal(sheetRows()['Ngân sách'].find(r => r[0] === 'b1')[8], 'chờ');
});

test('mất phản hồi POST (đã ghi trên Sheet) rồi gửi lại: đúng một dòng', async () => {
  reset(); const store = connect(); await store.connect();
  net.lose = 1;
  edit(store, s => { s.todos.push(todo('tL', 'Mất phản hồi')); });
  await flushAll(store);
  assert.equal(sheetRows()['Công việc'].filter(r => r[0] === 'tL').length, 1);
  assert.equal(store.pendingCount(), 0); assert.ok(net.posts.length >= 2);
});

test('người khác sửa ô khác của cùng dòng khi mình đang sửa: cả hai thay đổi còn, ô người khác không bị ghi đè', async () => {
  reset(); const store = connect(); await store.load(TabData.tabsFor('todo'));
  data['Công việc'][2][5] = '2027-02-28';   // người khác đổi Hạn của t2 (cột 5 vì có STT)
  edit(store, s => { s.todos[1].notes = 'của tôi'; });
  await flushAll(store);
  const row = sheetRows()['Công việc'].find(r => r[0] === 't2');
  assert.equal(row[4], '2027-02-28'); assert.equal(row[7], 'của tôi');
  assert.equal(local.todos[1].due, '2027-02-28', 'giao diện thấy ô của người khác sau khi gửi');
});

test('tải một nhóm tab không làm mất dữ liệu máy của tab chưa tải (view giữ nguyên, không sinh lệnh)', async () => {
  reset(); const store = connect(); local = JSON.parse(JSON.stringify(seed()));
  data['Công việc'][1][2] = 'Đổi trên Sheet';   // Sheet khác máy ở tab đang tải
  await store.load(TabData.tabsFor('todo'));
  assert.equal(local.todos[0].title, 'Đổi trên Sheet');
  assert.deepEqual(local.schedule.map(e => e.id), ['e1', 'e2'], 'Lịch trình chưa tải giữ dữ liệu máy');
  assert.deepEqual(local.budget.map(b => b.id), ['b1', 'b2']); assert.equal(local.guestGroups.flatMap(g => g.guests).length, 3);
  assert.equal(store.pendingCount(), 0);
  await flushAll(store); assert.equal(net.posts.length, 0, 'không gửi gì');
});

test('máy không có ID nào của tab chưa tải: lệnh của tab chưa tải không bao giờ sinh ra từ dữ liệu rỗng', async () => {
  reset(); const store = connect(); local = {...seed(), todos: [], budget: [], schedule: [], guestGroups: []};
  await store.load(TabData.tabsFor('todo'));
  const before = JSON.stringify(data);
  // người dùng sửa To-do; Lịch trình/Ngân sách/Khách chưa tải và đang rỗng trên máy
  edit(store, s => { s.todos[0].notes = 'x'; });
  await flushAll(store);
  assert.deepEqual(sheetRows()['Lịch trình'].map(r => r[0]), ['e1', 'e2']);
  assert.deepEqual(sheetRows()['Ngân sách'].map(r => r[0]), ['b1', 'b2']);
  assert.equal(sheetRows()['Khách mời'].length, 3);
  assert.notEqual(JSON.stringify(data), before);
});

// ---- Chuỗi ngẫu nhiên, seed cố định, so với mô hình ----
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
for (const seedNo of [101, 202, 303, 404, 505, 606]) for (const legacy of [false, true]) test(`ngẫu nhiên seed=${seedNo} ${legacy ? 'Code.gs cũ' : 'Code.gs mới'}: chuyển tab, sửa, lỗi mạng, mất phản hồi, người khác sửa, mở lại phiên → cuối cùng khớp mô hình`, async () => {
  const rnd = mulberry(seedNo), pick = a => a[Math.floor(rnd() * a.length)];
  reset(); let store = connect({legacy});
  local = {...seed(), schedule: [], todos: [], budget: [], guestGroups: [], tables: [], restaurants: [], restaurantServices: [], serviceTypes: [], vendors: [], vendorItems: []};
  const loadedTabs = new Set();   // như `cached` của app
  const model = {todoAdds: [], todoNotes: null, budgetAdds: [], guestAdds: [], otherTodos: [], otherAssignee: null, delT3: false, delB2: false, delP3: false};
  const open = async tab => { try { await store.load(TabData.tabsFor(tab)); TabData.tabsFor(tab).forEach(t => loadedTabs.add(t)); if (store.legacy) schema.names.forEach(t => loadedTabs.add(t)); } catch {} };
  const log = [];
  for (let step = 0; step < 120; step++) {
    const r = rnd(); let w;
    if (r < 0.2) { const tab = pick(TABS); w = 'mở ' + tab; await open(tab); }
    else if (r < 0.5) {
      const k = pick(['todo-note', 'todo-add', 'todo-del', 'budget-add', 'budget-del', 'guest-add', 'guest-del']), tag = 's' + step; w = k + ' ' + tag;
      if (k.startsWith('todo') && loadedTabs.has('Công việc')) {
        if (k === 'todo-note' && local.todos.some(t => t.id === 't2')) { edit(store, s => { s.todos.find(t => t.id === 't2').notes = tag }); model.todoNotes = tag; }
        if (k === 'todo-add') { edit(store, s => { s.todos.push(todo('n' + tag, 'Việc ' + tag)) }); model.todoAdds.push('n' + tag); }
        if (k === 'todo-del' && local.todos.some(t => t.id === 't3')) { edit(store, s => { s.todos = s.todos.filter(t => t.id !== 't3') }); model.delT3 = true; }
      }
      if (k.startsWith('budget') && loadedTabs.has('Ngân sách')) {
        if (k === 'budget-add') { edit(store, s => { s.budget.push({id: 'n' + tag, name: 'Khoản ' + tag, category: 'Khác', estimate: 1, actual: '', paid: 0, vendor: '', due: '', note: ''}) }); model.budgetAdds.push('n' + tag); }
        if (k === 'budget-del' && local.budget.some(b => b.id === 'b2')) { edit(store, s => { s.budget = s.budget.filter(b => b.id !== 'b2') }); model.delB2 = true; }
      }
      if (k.startsWith('guest') && loadedTabs.has('Khách mời') && loadedTabs.has('Nhóm khách')) {
        if (k === 'guest-add' && local.guestGroups.some(g => g.id === 'g1')) { edit(store, s => { s.guestGroups.find(g => g.id === 'g1').guests.push({id: 'n' + tag, name: 'Khách ' + tag, phone: '', plus: 0, rsvp: 'pending', checkedCount: 0, table: '', invited: false, note: ''}) }); model.guestAdds.push('n' + tag); }
        if (k === 'guest-del' && local.guestGroups.some(g => g.guests.some(p => p.id === 'p3'))) { edit(store, s => { for (const g of s.guestGroups) g.guests = g.guests.filter(p => p.id !== 'p3') }); model.delP3 = true; }
      }
    }
    else if (r < 0.6) { w = 'lỗi mạng'; net.fail = 1 + Math.floor(rnd() * 2); }
    else if (r < 0.66) { w = 'mất phản hồi'; net.lose = 1; }
    else if (r < 0.74) { w = 'người khác sửa'; const o = pick(['assignee', 'add']); if (o === 'assignee') { data['Công việc'][1][6] = 'Người khác ' + step; model.otherAssignee = 'Người khác ' + step; } else { data['Công việc'].push(['', 'o' + step, 'Việc người khác ' + step, 'Khác', 'normal', '', '', 'open', '', '']); renumber('Công việc'); model.otherTodos.push('o' + step); } }
    else if (r < 0.9) { w = 'gửi'; store.retryIn = null; await store.flush(); }
    else { w = 'phiên mới (tải lại trang)'; const saved = memory.get('wedding-planner-sheet-ops-v1'), snap = JSON.stringify(local), keep = net; store = connect({legacy}); net = keep; if (saved != null) memory.set('wedding-planner-sheet-ops-v1', saved); local = JSON.parse(snap); loadedTabs.clear(); await open(pick(TABS)); }
    log.push(w);
  }
  // chữa lành: hết lỗi, mở đủ 6 tab, gửi hết
  net.fail = 0; net.lose = 0;
  for (const tab of TABS) await open(tab);
  await flushAll(store);
  for (const tab of TABS) await open(tab);
  assert.equal(store.pendingCount(), 0, 'hàng đợi 0');
  const rows = sheetRows(), ids = t => rows[t].map(r => String(r[0]));
  for (const t of schema.names.filter(n => n !== 'Cài đặt')) assert.equal(new Set(ids(t)).size, ids(t).length, 'ID trùng ở ' + t);
  for (const id of model.todoAdds) assert.equal(ids('Công việc').filter(x => x === id).length, 1, 'thêm todo ' + id + ' | ' + log.join(','));
  for (const id of model.budgetAdds) assert.equal(ids('Ngân sách').filter(x => x === id).length, 1, 'thêm ngân sách ' + id);
  for (const id of model.guestAdds) assert.equal(ids('Khách mời').filter(x => x === id).length, 1, 'thêm khách ' + id);
  for (const id of model.otherTodos) assert.equal(ids('Công việc').filter(x => x === id).length, 1, 'dòng của người khác ' + id);
  assert.equal(ids('Công việc').includes('t3'), !model.delT3); assert.equal(ids('Ngân sách').includes('b2'), !model.delB2); assert.equal(ids('Khách mời').includes('p3'), !model.delP3);
  if (model.todoNotes) assert.equal(rows['Công việc'].find(r => r[0] === 't2')[7], model.todoNotes);
  if (model.otherAssignee) assert.equal(rows['Công việc'].find(r => r[0] === 't1')[5], model.otherAssignee, 'ô người khác sửa còn nguyên');
  // giao diện (view) = Sheet ở mọi tab đã tải
  const mine = byId(schema.rowsFor(store.view())), sheet = byId(rows);
  for (const t of schema.names.filter(n => n !== 'Ràng buộc chỗ ngồi')) assert.deepEqual(mine[t], sheet[t], t + ' | ' + log.join(','));
});
