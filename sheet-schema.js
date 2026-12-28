/* Cùng một sơ đồ dữ liệu dùng cho website và kiểm thử Node.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SheetSchema = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const dataColumns = {
    'Cài đặt': ['Khóa', 'Giá trị'],
    'Lịch trình': ['ID', 'Ngày', 'Bắt đầu', 'Kết thúc', 'Sự kiện', 'Loại', 'Địa điểm', 'Phụ trách', 'Trạng thái', 'Ghi chú', 'Mốc chính'],
    'Checklist': ['ID', 'ID sự kiện', 'Việc cần làm', 'Hoàn thành'],
    'Công việc': ['ID', 'Công việc', 'Danh mục', 'Ưu tiên', 'Hạn', 'Phụ trách', 'Trạng thái', 'Ghi chú', 'Nguồn'],
    'Nhóm khách': ['ID', 'Tên nhóm', 'Thứ tự'],
    'Khách mời': ['ID', 'ID nhóm', 'Họ tên', 'Số điện thoại', 'Người đi cùng', 'Xác nhận', 'Đã đến', 'Bàn', 'Đã gửi thiệp', 'Ghi chú'],
    'Ngân sách': ['ID', 'Khoản chi', 'Danh mục', 'Dự trù (VND)', 'Thực tế (VND)', 'Đã thanh toán (VND)', 'Nhà cung cấp', 'Hạn', 'Ghi chú'],
    'Bàn tiệc': ['ID', 'Mã bàn', 'Sức chứa', 'Phía', 'Vị trí', 'Ghi chú', 'Thứ tự'],
    'Ràng buộc chỗ ngồi': ['ID', 'Khách A', 'Khách B', 'Loại'],
    'Nhà hàng': ['ID', 'Phía', 'Tên nhà hàng', 'Địa chỉ', 'Người liên hệ', 'Số điện thoại', 'Sảnh', 'Số bàn dự kiến', 'VAT (%)', 'Đã chốt', 'Ghi chú', 'Thứ tự'],
    'Dịch vụ nhà hàng': ['ID', 'ID nhà hàng', 'Tên dịch vụ', 'Nhóm', 'Đơn giá (VND)', 'Đơn vị', 'Số lượng', 'Đã chọn', 'Ghi chú', 'Thứ tự'],
    'Loại dịch vụ': ['ID', 'Tên dịch vụ', 'Ghi chú', 'Thứ tự'],
    'Đơn vị cung cấp': ['ID', 'ID dịch vụ', 'Tên đơn vị', 'Địa chỉ', 'Số điện thoại', 'Link', 'Tổng tiền (VND)', 'Dự kiến chọn', 'Đánh giá', 'Ghi chú', 'Thứ tự'],
    'Chi tiết đơn vị': ['ID', 'ID đơn vị', 'Dịch vụ con', 'Giá tiền (VND)', 'Thứ tự']
  };
  const names = Object.keys(dataColumns);
  // Tab có thể chưa có trên Sheet cũ: thiếu thì coi như rỗng (không báo "Thiếu tab").
  const optionalTabs = ['Bàn tiệc', 'Ràng buộc chỗ ngồi', 'Nhà hàng', 'Dịch vụ nhà hàng', 'Loại dịch vụ', 'Đơn vị cung cấp', 'Chi tiết đơn vị'];
  // Tab con → tab cha (cột 1 của tab con là ID dòng ở tab cha). Có thể nhiều cấp: Chi tiết đơn vị → Đơn vị cung cấp → Loại dịch vụ.
  const parents = {'Checklist': 'Lịch trình', 'Khách mời': 'Nhóm khách', 'Dịch vụ nhà hàng': 'Nhà hàng', 'Đơn vị cung cấp': 'Loại dịch vụ', 'Chi tiết đơn vị': 'Đơn vị cung cấp'};
  const columns = Object.fromEntries(names.map(name => [name, ['STT', ...dataColumns[name]]]));
  // Tên ngày do người dùng đặt (tab Lịch trình): mỗi ngày một dòng ở tab Cài đặt, khóa dayName:YYYY-MM-DD.
  const isDayNameKey = key => /^dayName:\d{4}-\d{2}-\d{2}$/.test(key);
  const str = value => value == null ? '' : String(value);
  // Ô ngày do Google Sheets tự đổi kiểu có thể về dạng ISO ('2027-03-15T17:00:00.000Z'); đưa về YYYY-MM-DD theo giờ máy.
  const day = value => {
    const v = str(value);
    if (!/^\d{4}-\d{2}-\d{2}T/.test(v)) return v;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return v;
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  const number = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
  const optionalMoney = value => value == null || str(value).trim() === '' ? '' : number(value);
  // Đánh giá đơn vị: số từ 1 đến 5, làm tròn một chữ số thập phân; nhận cả '4,6' gõ tay trên Sheet; khác thì trống.
  const rating = value => {
    if (value == null || typeof value === 'boolean' || str(value).trim() === '') return '';
    const n = Number(str(value).trim().replace(',', '.'));
    return n >= 1 && n <= 5 ? Math.round(n * 10) / 10 : '';
  };
  const bool = value => value === true || /^(true|1|yes|có|da|đã)$/i.test(str(value).trim());
  // Ô thiếu (undefined/null, vd. tệp JSON cũ) thành '': JSON bỏ mất trường undefined, sinh lệnh sửa không có ô nào.
  const cell = value => value == null ? '' : value;
  const rowsFor = (state) => ({
    'Cài đặt': Object.entries(state.meta).map(([key, value]) => [key, cell(value)]),
    'Lịch trình': state.schedule.map(x => [x.id, x.date, x.start, x.end, x.title, x.kind, x.venue, x.owner, x.status, x.notes].map(cell).concat(!!x.major)),
    'Checklist': state.schedule.flatMap(x => (x.tasks || []).map(t => [cell(t.id), cell(x.id), cell(t.title), !!t.done])),
    'Công việc': state.todos.map(x => [x.id, x.title, x.category, x.priority, x.due, x.assignee, x.status, x.notes, x.origin].map(cell)),
    'Nhóm khách': state.guestGroups.map((g, i) => [cell(g.id), cell(g.name), i + 1]),
    'Khách mời': state.guestGroups.flatMap(g => g.guests.map(p => [cell(p.id), cell(g.id), cell(p.name), cell(p.phone), number(p.plus), p.rsvp || 'pending', number(p.checkedCount), cell(p.table), !!p.invited, cell(p.note)])),
    'Ngân sách': state.budget.map(x => [cell(x.id), cell(x.name), cell(x.category), optionalMoney(x.estimate), optionalMoney(x.actual), optionalMoney(x.paid), cell(x.vendor), cell(x.due), cell(x.note)]),
    'Bàn tiệc': (state.tables || []).map((t, i) => [cell(t.id), cell(t.code), cell(t.capacity), cell(t.side), cell(t.location), cell(t.note), i + 1]),
    'Ràng buộc chỗ ngồi': (state.seatRules || []).map(r => [cell(r.id), cell(r.a), cell(r.b), cell(r.kind)]),
    'Nhà hàng': (state.restaurants || []).map((r, i) => [cell(r.id), cell(r.side), cell(r.name), cell(r.address), cell(r.contact), cell(r.phone), cell(r.hall), cell(r.tables), cell(r.vat), !!r.chosen, cell(r.note), i + 1]),
    'Dịch vụ nhà hàng': (state.restaurantServices || []).map((x, i) => [cell(x.id), cell(x.restaurantId), cell(x.name), cell(x.group), cell(x.price), cell(x.unit), cell(x.qty), !!x.selected, cell(x.note), i + 1]),
    // So sánh dịch vụ: Thứ tự lưu trong state (không đánh lại theo vị trí) để xóa một dòng không kéo theo lệnh sửa các dòng khác.
    'Loại dịch vụ': (state.serviceTypes || []).map(x => [cell(x.id), cell(x.name), cell(x.note), cell(x.order)]),
    'Đơn vị cung cấp': (state.vendors || []).map(x => [cell(x.id), cell(x.typeId), cell(x.name), cell(x.address), cell(x.phone), cell(x.link), cell(x.total), !!x.chosen, cell(x.rating), cell(x.note), cell(x.order)]),
    'Chi tiết đơn vị': (state.vendorItems || []).map(x => [cell(x.id), cell(x.vendorId), cell(x.name), cell(x.price), cell(x.order)])
  });
  const matrixFor = state => Object.fromEntries(names.map(name => [name, [columns[name], ...rowsFor(state)[name].map((row, index) => [index + 1, ...row])]]));
  function parse(matrices, fallback) {
    const body = name => {
      const rows = matrices[name];
      if (optionalTabs.includes(name) && (!Array.isArray(rows) || !rows.length)) return [];
      if (!Array.isArray(rows) || !rows.length) throw Error(`Thiếu tab ${name}.`);
      const hasSerial = str(rows[0][0]) === 'STT';
      const expected = hasSerial ? columns[name] : dataColumns[name];
      const lenient = optionalTabs.includes(name);   // tab mới: tiêu đề sai coi như rỗng, dòng thiếu ID bị bỏ (không chặn tải)
      if (expected.some((h, i) => str(rows[0][i]) !== h)) { if (lenient) return []; throw Error(`Sai tên cột trong tab ${name}.`); }
      return rows.slice(1).map(row => hasSerial ? row.slice(1) : row).filter((row, index) => {
        if (str(row[0]).trim()) return true;
        if (lenient) return false;
        if (row.slice(1).some(v => v !== false && str(v).trim() !== '')) throw Error(`Tab ${name}, dòng ${index+2}: thiếu ID/khóa ở cột A.`);
        return false;
      });
    };
    // Khóa dayName chỉ lấy từ Sheet, không lấy từ dữ liệu máy: khóa chỉ có trên máy phải sinh lệnh thêm, không phải lệnh sửa (Sheet trả missing).
    const meta = Object.fromEntries(Object.entries(fallback.meta).filter(([key]) => !isDayNameKey(key)));
    for (const [key, value] of body('Cài đặt')) if (Object.hasOwn(meta, key) || isDayNameKey(str(key))) meta[key] = key === 'tableSize' ? Math.max(1, Math.floor(number(value) || 10)) : key === 'weddingDate' ? day(value) : str(value);
    const schedule = body('Lịch trình').map(r => ({id:str(r[0]), date:day(r[1]), start:str(r[2]), end:str(r[3]), title:str(r[4]), kind:str(r[5]), venue:str(r[6]), owner:str(r[7]), status:str(r[8]) || 'planned', notes:str(r[9]), major:bool(r[10]), tasks:[]}));
    const events = new Map(schedule.map(x => [x.id, x]));
    for (const r of body('Checklist')) { const event = events.get(str(r[1])); if (!event) throw Error(`Checklist có ID sự kiện không tồn tại: ${str(r[1])}`); event.tasks.push({id:str(r[0]), title:str(r[2]), done:bool(r[3])}); }
    const todos = body('Công việc').map(r => ({id:str(r[0]), title:str(r[1]), category:str(r[2]), priority:str(r[3]), due:day(r[4]), assignee:str(r[5]), status:str(r[6]), notes:str(r[7]), origin:str(r[8])}));
    const guestGroups = body('Nhóm khách').map(r => ({id:str(r[0]), name:str(r[1]), order:number(r[2]), guests:[]})).sort((a,b) => a.order - b.order).map(({order, ...g}) => g);
    const groups = new Map(guestGroups.map(g => [g.id, g]));
    for (const r of body('Khách mời')) { const group = groups.get(str(r[1])); if (!group) throw Error(`Khách mời có ID nhóm không tồn tại: ${str(r[1])}`); group.guests.push({id:str(r[0]), name:str(r[2]), phone:str(r[3]), plus:number(r[4]), rsvp:str(r[5]) || 'pending', checkedCount:number(r[6]), table:str(r[7]), invited:bool(r[8]), note:str(r[9])}); }
    const budget = body('Ngân sách').map(r => ({id:str(r[0]), name:str(r[1]), category:str(r[2]), estimate:optionalMoney(r[3]), actual:optionalMoney(r[4]), paid:optionalMoney(r[5]), vendor:str(r[6]), due:day(r[7]), note:str(r[8])}));
    // Bàn tiệc: sức chứa trống hoặc số nguyên ≥ 1 (trống = dùng meta.tableSize); phía lạ → 'chung'; sắp theo Thứ tự.
    const tables = body('Bàn tiệc').map((r, i) => ({id:str(r[0]), code:str(r[1]), capacity:typeof r[2] !== 'boolean' && str(r[2]).trim() !== '' && Number.isFinite(Number(r[2])) && Number(r[2]) >= 1 ? Math.floor(Number(r[2])) : '', side:['trai', 'gai', 'chung'].includes(str(r[3]).trim()) ? str(r[3]).trim() : 'chung', location:str(r[4]), note:str(r[5]), order:number(r[6]) || i + 1})).sort((a, b) => a.order - b.order).map(({order, ...t}) => t);
    const seatRules = body('Ràng buộc chỗ ngồi').map(r => ({id:str(r[0]), a:str(r[1]).trim(), b:str(r[2]).trim(), kind:str(r[3]).trim()})).filter(r => r.a && r.b && r.a !== r.b && ['cung', 'khac'].includes(r.kind));
    // Nhà hàng: Phía lạ → bỏ dòng; số bàn trống hoặc số nguyên ≥ 0; VAT trống hoặc 0–100; mỗi bên chỉ một dòng Đã chốt (dòng đầu theo Thứ tự).
    const blankOr = (v, ok) => typeof v !== 'boolean' && str(v).trim() !== '' && Number.isFinite(Number(v)) && ok(Number(v)) ? Number(v) : '';
    const sides = ['trai', 'gai'], units = ['ban', 'khach', 'goi', 'cai'], chosenSides = new Set();
    const restaurants = body('Nhà hàng').map((r, i) => ({id:str(r[0]), side:str(r[1]).trim(), name:str(r[2]), address:str(r[3]), contact:str(r[4]), phone:str(r[5]), hall:str(r[6]), tables:blankOr(r[7], n => n >= 0) === '' ? '' : Math.floor(Number(r[7])), vat:blankOr(r[8], n => n >= 0 && n <= 100), chosen:bool(r[9]), note:str(r[10]), order:number(r[11]) || i + 1})).filter(r => sides.includes(r.side)).sort((a, b) => a.order - b.order).map(({order, ...r}) => {
      if (r.chosen && chosenSides.has(r.side)) r.chosen = false;
      if (r.chosen) chosenSides.add(r.side);
      return r;
    });
    const known = new Set(restaurants.map(r => r.id));
    const restaurantServices = body('Dịch vụ nhà hàng').map((r, i) => ({id:str(r[0]), restaurantId:str(r[1]), name:str(r[2]), group:str(r[3]), price:blankOr(r[4], n => n >= 0), unit:units.includes(str(r[5]).trim()) ? str(r[5]).trim() : 'goi', qty:blankOr(r[6], n => n >= 0), selected:bool(r[7]), note:str(r[8]), order:number(r[9]) || i + 1})).filter(x => known.has(x.restaurantId)).sort((a, b) => a.order - b.order).map(({order, ...x}) => x);
    // So sánh dịch vụ: Thứ tự trống/sai lấy vị trí dòng + 1, sắp theo Thứ tự (hòa giữ thứ tự dòng); dòng mồ côi bị bỏ khi hiển thị (không xóa trên Sheet).
    const ordered = (list) => list.sort((a, b) => a.order - b.order);
    const orderOf = (v, i) => blankOr(v, n => n >= 0) === '' ? i + 1 : Number(v);
    const serviceTypes = ordered(body('Loại dịch vụ').map((r, i) => ({id:str(r[0]), name:str(r[1]), note:str(r[2]), order:orderOf(r[3], i)})));
    const typeIds = new Set(serviceTypes.map(t => t.id));
    const vendors = ordered(body('Đơn vị cung cấp').map((r, i) => ({id:str(r[0]), typeId:str(r[1]), name:str(r[2]), address:str(r[3]), phone:str(r[4]), link:str(r[5]), total:blankOr(r[6], n => n >= 0), chosen:bool(r[7]), rating:rating(r[8]), note:str(r[9]), order:orderOf(r[10], i)})).filter(x => typeIds.has(x.typeId)));
    const vendorIds = new Set(vendors.map(x => x.id));
    const vendorItems = ordered(body('Chi tiết đơn vị').map((r, i) => ({id:str(r[0]), vendorId:str(r[1]), name:str(r[2]), price:blankOr(r[3], n => n >= 0), order:orderOf(r[4], i)})).filter(x => vendorIds.has(x.vendorId)));
    return {version:2, meta, schedule, todos, budget, guestGroups, tables, seatRules, restaurants, restaurantServices, serviceTypes, vendors, vendorItems};
  }
  // ---- Lệnh theo ID: mỗi dòng có ID ở cột 0 (tab Cài đặt: cột Khóa); tab con có ID dòng cha ở cột 1. ----
  // {opId, type:'add', tab, id, row} | {opId, type:'update', tab, id, fields:{tên cột: giá trị}} | {opId, type:'delete', tab, id}
  const children = Object.fromEntries(Object.entries(parents).map(([child, parent]) => [parent, child]));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let opCounter = 0;
  const opId = () => Date.now().toString(36) + (++opCounter).toString(36) + Math.random().toString(36).slice(2, 10);
  // So hai bản dữ liệu (kết quả rowsFor) theo ID. allowDelete=false: không sinh lệnh xóa (khôi phục, nhập JSON);
  // addOnly: chỉ thêm dòng mà `before` chưa có. Dòng con bị xóa cùng dòng cha không sinh lệnh: Sheet tự xóa dòng con.
  function diffRows(before, after, {allowDelete = true, addOnly = false} = {}) {
    const ops = [], deletedParents = {};
    for (const tab of names) {
      const old = new Map((before[tab] || []).map(row => [str(row[0]), row]));
      const now = new Map((after[tab] || []).map(row => [str(row[0]), row]));
      for (const [id, row] of now) {
        if (!id) continue;
        const prev = old.get(id);
        if (!prev) ops.push({opId: opId(), type: 'add', tab, id, row: [...row]});
        else if (!addOnly && !same(prev, row)) {
          const fields = {};
          dataColumns[tab].forEach((column, index) => { if (index && !same(prev[index], row[index])) fields[column] = row[index]; });
          if (Object.keys(fields).length) ops.push({opId: opId(), type: 'update', tab, id, fields});
        }
      }
      if (!allowDelete || addOnly) continue;
      deletedParents[tab] = new Set();
      for (const [id, row] of old) {
        if (!id || now.has(id)) continue;
        deletedParents[tab].add(id);
        if (parents[tab] && deletedParents[parents[tab]]?.has(str(row[1]))) continue;
        ops.push({opId: opId(), type: 'delete', tab, id});
      }
    }
    return ops;
  }
  // Gộp lệnh liên tiếp của cùng một dòng khi lệnh trước chưa gửi (sent): lệnh đã gửi có thể đã lên Sheet nên giữ nguyên.
  function compactOps(list) {
    const out = [];
    for (const op of list) {
      let index = -1;
      for (let i = out.length - 1; i >= 0; i--) if (out[i].tab === op.tab && out[i].id === op.id) { index = i; break; }
      const prev = index < 0 ? null : out[index];
      if (!prev || prev.sent || op.type === 'add' || prev.type === 'delete') { out.push({...op}); continue; }
      const changesParent = op.type === 'update' && !!parents[op.tab] && dataColumns[op.tab][1] in op.fields;
      if (op.type === 'update' && prev.type === 'add') {
        const row = [...prev.row];
        for (const [column, value] of Object.entries(op.fields)) { const at = dataColumns[op.tab].indexOf(column); if (at > 0) row[at] = value; }
        // Đổi dòng cha: dòng cha mới có thể vừa được thêm sau, nên lệnh thêm dòng này phải đứng sau nó,
        // và các lệnh chưa gửi của dòng con, dòng cháu của nó phải dời theo (giữ thứ tự), nếu không chúng tới Sheet trước dòng cha.
        if (changesParent) {
          const moved = new Set([prev, ...subtree(out, op.tab, op.id)]);
          const block = out.filter(x => moved.has(x));
          for (let i = out.length - 1; i >= 0; i--) if (moved.has(out[i])) out.splice(i, 1);
          out.push(...block.map(x => x === prev ? {...prev, row} : x));
        } else out[index] = {...prev, row};
      } else if (op.type === 'update') {
        // Đổi dòng cha của dòng đã có: không gộp vào lệnh sửa trước (nó đứng trước lệnh thêm dòng cha mới nên bị từ chối missing-parent).
        if (changesParent) out.push({...op});
        else out[index] = {...prev, fields: {...prev.fields, ...op.fields}};
      } else if (prev.type === 'add') {                              // thêm rồi xóa khi chưa gửi: bỏ cả hai
        const gone = new Set([prev, ...subtree(out, op.tab, op.id)]);
        // Dòng con, dòng cháu thêm vào dòng này (chưa gửi) cũng bỏ, kèm các lệnh sửa chưa gửi của chúng.
        for (let i = out.length - 1; i >= 0; i--) if (gone.has(out[i])) out.splice(i, 1);
      } else { out.splice(index, 1); out.push({...op}); }          // sửa rồi xóa: chỉ còn lệnh xóa
    }
    return out;
  }
  // Mọi lệnh chưa gửi của con, cháu... (nhiều cấp) của dòng (tab, id) mà lệnh thêm cũng chưa gửi, theo thứ tự trong hàng đợi.
  function subtree(out, tab, id) {
    const result = new Set();
    let keys = new Set([id]);
    for (let child = children[tab]; child && keys.size; child = children[child]) {
      const own = new Set(out.filter(x => x.tab === child && x.type === 'add' && !x.sent && keys.has(str(x.row[1]))).map(x => x.id));
      for (const x of out) if (x.tab === child && own.has(x.id) && !x.sent) result.add(x);
      keys = own;
    }
    return result;
  }
  // Áp lệnh lên bản sao `rows`, theo đúng quy tắc của Code.gs. Trả {rows, results:[{opId,status}]}.
  function applyOps(rows, ops) {
    const out = Object.fromEntries(names.map(tab => [tab, (rows[tab] || []).map(row => [...row])]));
    const find = (tab, id) => out[tab].findIndex(row => str(row[0]) === id);
    const results = ops.map(op => {
      const at = find(op.tab, op.id);
      if (op.type === 'add') {
        if (parents[op.tab] && find(parents[op.tab], str(op.row[1])) < 0) return {opId: op.opId, status: 'missing-parent'};
        if (at >= 0) return {opId: op.opId, status: 'exists'};   // ID đã có: không ghi đè (lệnh gửi lại)
        out[op.tab].push([...op.row]);
      } else if (op.type === 'update') {
        if (at < 0) return {opId: op.opId, status: 'missing'};
        const parentId = op.fields[dataColumns[op.tab][1]];
        if (parents[op.tab] && parentId !== undefined && find(parents[op.tab], str(parentId)) < 0) return {opId: op.opId, status: 'missing-parent'};
        for (const [column, value] of Object.entries(op.fields)) { const index = dataColumns[op.tab].indexOf(column); if (index > 0) out[op.tab][at][index] = value; }
      } else if (op.type === 'delete') {
        if (at >= 0) out[op.tab].splice(at, 1);
        // Xóa dây chuyền nhiều cấp: cháu theo con, con theo cha.
        for (let tab = op.tab, ids = new Set([op.id]); children[tab]; tab = children[tab]) {
          const child = children[tab], gone = new Set(out[child].filter(row => ids.has(str(row[1]))).map(row => str(row[0])));
          out[child] = out[child].filter(row => !ids.has(str(row[1])));
          ids = gone;
        }
      }
      return {opId: op.opId, status: 'ok'};
    });
    return {rows: out, results};
  }
  const stateFromRows = (rows, fallback) => parse(Object.fromEntries(names.map(tab => [tab, [columns[tab], ...rows[tab].map((row, index) => [index + 1, ...row])]])), fallback);
  return {rating, isDayNameKey, columns, dataColumns, names, optionalTabs, parents, rowsFor, matrixFor, parse, diffRows, compactOps, applyOps, stateFromRows};
});
