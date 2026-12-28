/* Hai tab trình duyệt dùng chung localStorage: không lệnh nào được mất khi tab này ghi hàng đợi đúng lúc tab kia đang đọc/sửa/ghi.
 * Mỗi tab nạp sheet-sync.js riêng. `interleave` chạy việc của tab kia ngay sau lần đọc bộ nhớ đầu tiên của tab này. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const schema = require('../sheet-schema.js');
const WeddingTabData = require('../tab-data.js');

const code = fs.readFileSync('sheet-sync.js', 'utf8');
const TAB = 'Công việc', OPS_KEY = 'wedding-planner-sheet-ops-v1', INBOX = 'wedding-planner-sheet-inbox-v1:';
const todo = id => ({id, title: `Việc ${id}`, category: 'Khác', priority: 'normal', due: '', assignee: '', status: 'open', notes: '', origin: ''});
const base = () => ({version: 2, meta: {bride: 'A', groom: 'B', weddingDate: '2027-03-16', venue: '', tableSize: 10, budgetTarget: ''}, schedule: [], todos: [todo('t1')], budget: [], guestGroups: []});
const row = id => schema.rowsFor({...base(), todos: [todo(id)]})[TAB][0];
let serial = 0;
const rename = (id, title) => ({opId: `up-${++serial}`, type: 'update', tab: TAB, id, fields: {'Công việc': title}});
const remove = id => ({opId: `del-${++serial}`, type: 'delete', tab: TAB, id});
const add = id => ({opId: `add-${id}`, type: 'add', tab: TAB, id, row: row(id)});

function world() {
  const memory = new Map();
  let between = null;
  const afterRead = value => { const run = between; between = null; run?.(); return value; };
  let clock = 1000;
  const FakeDate = {now: () => clock++};
  const full = new Set(), stuck = new Set();   // khóa không ghi được / không xóa được
  const localStorage = {
    get length() { return memory.size; },
    key: index => afterRead([...memory.keys()][index] ?? null),
    getItem: key => afterRead(memory.get(key) ?? null),
    setItem: (key, value) => { if (full.has(key)) throw Error('QuotaExceededError'); memory.set(key, String(value)); },
    removeItem: key => { if ([...stuck].some(prefix => key.startsWith(prefix))) return; memory.delete(key); }
  };
  const server = {rows: schema.rowsFor(base()), seen: new Set(), applied: [], onReply: null, lose: false};
  const openTab = () => {
    const root = {SheetSchema: schema, WeddingTabData, SHEET_CONFIG: {webAppUrl: 'https://script.google.com/macros/s/test/exec'}, navigator: {onLine: true}, localStorage,
      setTimeout: () => 1, clearTimeout: () => {}, fetch: async () => { throw Error('không được gọi mạng'); }};
    vm.runInNewContext(code, {window: root, Date: Object.assign(function (...a) { return new Date(...a); }, FakeDate)});
    return root.SheetStore;
  };
  const reply = extra => ({ok: true, ...extra, matrices: schema.matrixFor(schema.stateFromRows(server.rows, base()))});
  const call = async (method, body) => {
    await null;
    if (method === 'GET') return reply({});
    const ops = JSON.parse(JSON.stringify(body.ops)), fresh = ops.filter(op => !server.seen.has(op.opId));
    const {rows, results} = schema.applyOps(server.rows, fresh);
    server.rows = rows; server.applied.push(...fresh.map(op => op.opId)); ops.forEach(op => server.seen.add(op.opId));
    const status = new Map(results.map(r => [r.opId, r.status])), out = reply({results: ops.map(op => ({opId: op.opId, status: status.get(op.opId) || 'duplicate'}))});
    server.onReply?.();
    if (server.lose) { server.lose = false; throw Object.assign(Error('mất mạng'), {transient: true}); }
    return out;
  };
  return {
    server, localStorage, memory, full, stuck,
    setClock: value => { clock = value; },
    mail: () => [...memory.keys()].filter(key => key.startsWith(INBOX)),
    queue: () => JSON.parse(memory.get(OPS_KEY) || '[]'),
    arm: run => { between = run; },
    // Không có khe nào để chen (không đọc trước khi ghi) thì tab kia chạy ngay sau.
    disarm: () => { const run = between; between = null; run?.(); },
    async leader() { const Store = openTab(), messages = [], store = new Store((m, error) => messages.push([m, error]), base); store.messages = messages; store.call = call; await store.connect(); return store; },
    follower() { const Store = openTab(); return {push: ops => assert.equal(Store.append(localStorage, ops), true), add: id => assert.equal(Store.append(localStorage, [add(id)]), true)}; },
    async drain(store) { for (let i = 0; i < 10 && store.pendingCount(); i++) await store.flush(); assert.equal(store.pendingCount(), 0, 'hàng đợi phải về 0'); },
    ids: () => server.rows[TAB].map(r => r[0]).sort()
  };
}

test('R1. hai tab cùng thêm: tab phụ thêm giữa lúc tab chính đọc và ghi hàng đợi', async () => {
  const w = world(), main = await w.leader(), other = w.follower();
  w.arm(() => other.add('b1')); main.enqueue([add('a1')]); w.disarm();
  await w.drain(main);
  assert.deepEqual(w.ids(), ['a1', 'b1', 't1']);
});

test('R2. tab phụ thêm đúng lúc tab chính đánh dấu lệnh đã gửi', async () => {
  const w = world(), main = await w.leader(), other = w.follower();
  main.enqueue([add('a1')]);
  w.arm(() => other.add('b1')); main.markSent(new Set(['add-a1'])); w.disarm();
  await w.drain(main);
  assert.deepEqual(w.ids(), ['a1', 'b1', 't1']);
});

test('R3. tab phụ thêm đúng lúc tab chính bỏ lệnh đã gửi xong khỏi hàng đợi', async () => {
  const w = world(), main = await w.leader(), other = w.follower();
  main.enqueue([add('a1')]);
  w.server.onReply = () => { w.server.onReply = null; w.arm(() => other.add('b1')); };
  await main.flush(); w.disarm();
  await w.drain(main);
  assert.deepEqual(w.ids(), ['a1', 'b1', 't1']);
});

test('R4. 40 lần thêm dồn dập từ hai tab, chen ở mọi lần ghi: đủ 40 dòng, mỗi lệnh ghi đúng một lần', async () => {
  const w = world(), main = await w.leader(), other = w.follower(), want = ['t1'];
  for (let i = 0; i < 20; i++) {
    const a = `a${String(i).padStart(2, '0')}`, b = `b${String(i).padStart(2, '0')}`; want.push(a, b);
    w.arm(() => other.add(b)); main.enqueue([add(a)]); w.disarm();
    if (i % 5 === 4) await main.flush();
  }
  await w.drain(main);
  assert.deepEqual(w.ids(), want.sort());
  assert.equal(new Set(w.server.applied).size, w.server.applied.length);
});

test('R5. hai tab phụ cùng thêm khi chưa tab nào gửi', async () => {
  const w = world(), one = w.follower(), two = w.follower();
  w.arm(() => two.add('b1')); one.add('a1'); w.disarm();
  await w.drain(await w.leader());
  assert.deepEqual(w.ids(), ['a1', 'b1', 't1']);
});

const titles = w => Object.fromEntries(w.server.rows[TAB].map(r => [r[0], r[1]]));

test('R6. thứ tự: hai tab lần lượt sửa cùng một dòng thì lần sửa sau cùng thắng; đồng hồ máy lùi vẫn đúng trong một tab', async () => {
  const w = world(), main = await w.leader(), one = w.follower(), two = w.follower();
  one.push([rename('t1', '1')]); two.push([rename('t1', '2')]); one.push([rename('t1', '3')]);
  main.kick(); assert.equal(w.queue().length, 1, 'vẫn gộp lệnh cùng dòng');
  await w.drain(main); assert.equal(titles(w).t1, '3');
  one.push([rename('t1', '4')]); w.setClock(5); one.push([rename('t1', '5')]);
  await w.drain(main); assert.equal(titles(w).t1, '5');
  one.push([add('x')]); two.push([rename('x', 'sửa')]); one.push([remove('x')]);
  await w.drain(main); assert.deepEqual(w.ids(), ['t1'], 'thêm, sửa rồi xóa khi chưa gửi: không còn gì');
});

test('R7. trình duyệt tắt sau khi gộp mà chưa kịp xóa thư: lần sau không ghi hai lần', async () => {
  const w = world(), main = await w.leader(), other = w.follower();
  other.push([add('b1'), rename('b1', 'đã sửa')]); other.add('b2');
  w.stuck.add(INBOX); main.kick(); w.stuck.clear();
  assert.equal(w.queue().length, 2); assert.equal(w.mail().length, 2, 'thư còn nguyên');
  const next = await w.leader(); assert.equal(next.pendingCount(), 2, 'không đếm hai lần');
  await w.drain(next);
  assert.deepEqual(w.ids(), ['b1', 'b2', 't1']); assert.equal(titles(w).b1, 'đã sửa');
  assert.deepEqual(w.server.applied, ['add-b1', 'add-b2']); assert.equal(w.mail().length, 0);
});

test('R8. nâng cấp và quay lui: lệnh chờ ở khóa cũ được gửi; thư được gộp về khóa cũ đúng định dạng web cũ', async () => {
  const w = world();
  w.memory.set(OPS_KEY, JSON.stringify([{...add('old'), sent: true}, add('old2')]));
  const main = await w.leader(), other = w.follower();
  other.add('b1'); main.kick();
  assert.deepEqual(w.queue(), [{...add('old'), sent: true}, add('old2'), add('b1')]); assert.equal(w.mail().length, 0);
  other.add('b2'); main.flushOnExit();
  assert.deepEqual(w.queue().map(op => op.id), ['old', 'old2', 'b1', 'b2'], 'rời trang: thư cũng về khóa cũ');
  await w.drain(main); assert.deepEqual(w.ids(), ['b1', 'b2', 'old', 'old2', 't1']);
});

test('R9. tab chính đóng: tab phụ lên thay gửi đủ lệnh của tab chính, của nó và của tab phụ đã đóng', async () => {
  const w = world(), main = await w.leader(), gone = w.follower(), heir = w.follower();
  main.enqueue([add('a1')]); gone.add('b1'); heir.add('c1');
  const next = await w.leader(); assert.equal(next.pendingCount(), 3);
  await w.drain(next); assert.deepEqual(w.ids(), ['a1', 'b1', 'c1', 't1']);
});

test('R10. bộ nhớ đầy khi gộp: giữ thư, báo lỗi, không báo đã đồng bộ; có chỗ trống thì gửi tiếp', async () => {
  const w = world(), main = await w.leader(), other = w.follower();
  other.add('b1'); w.full.add(OPS_KEY); await main.flush();
  assert.equal(w.mail().length, 1); assert.equal(main.pendingCount(), 1);
  assert.match(main.messages.at(-1)[0], /bộ nhớ trình duyệt đã đầy/); assert.equal(main.messages.at(-1)[1], true);
  w.full.clear(); await w.drain(main); assert.deepEqual(w.ids(), ['b1', 't1']);
});

test('R11. bỏ thay đổi chưa gửi: bỏ cả lệnh trong hàng đợi lẫn trong thư', async () => {
  const w = world(), main = await w.leader(), other = w.follower();
  main.enqueue([add('a1')]); other.add('b1'); main.discardPending();
  assert.equal(main.pendingCount(), 0); assert.equal(w.mail().length, 0);
  other.add('b2'); w.full.add(OPS_KEY); main.discardPending(); w.full.clear();
  assert.equal(main.pendingCount(), 0, 'bộ nhớ đầy, không gộp được: thư vẫn phải bị bỏ');
});

test('R12. mất phản hồi rồi tab phụ sửa cùng dòng: không gộp vào lệnh đã gửi, không ghi hai lần, giữ bản sửa', async () => {
  const w = world(), main = await w.leader(), other = w.follower();
  main.enqueue([add('a1')]); w.server.lose = true; await main.flush();
  other.push([rename('a1', 'sửa sau')]); main.kick();
  assert.deepEqual(w.queue().map(op => [op.type, !!op.sent]), [['add', true], ['update', false]]);
  await w.drain(main);
  assert.equal(titles(w).a1, 'sửa sau'); assert.equal(w.server.applied.filter(id => id === 'add-a1').length, 1);
});
