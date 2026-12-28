  /**
   * Dán vào Extensions → Apps Script của chính file Google Sheets này.
   * Triển khai Web app: Execute as me; Who has access: Anyone.
   * Endpoint chỉ đọc/ghi mười bốn tab được khai báo, không dùng DriveApp.
   */
  const SPREADSHEET_ID = '1s2dMJTbWsNWWQVhfWqozZsfrl6300EFnG5x1euFo7qw';
  const COLUMNS = {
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
  // Bảy tab thêm sau: Sheet cũ chưa có (hoặc có mà trống) thì được tự tạo/ghi tiêu đề (không cột STT). Có sẵn mà khác
  // tiêu đề (vd. tab riêng của người dùng trùng tên) thì coi như chưa có: không đọc, không ghi. Tab khác thiếu vẫn là lỗi.
  const OPTIONAL = ['Bàn tiệc', 'Ràng buộc chỗ ngồi', 'Nhà hàng', 'Dịch vụ nhà hàng', 'Loại dịch vụ', 'Đơn vị cung cấp', 'Chi tiết đơn vị'];
  const foreign_ = name => 'Tab ' + name + ' trên Google Sheets có tiêu đề khác (có thể là tab riêng trùng tên), nên website không ghi vào. Hãy đổi tên tab đó.';
  const NAMES = Object.keys(COLUMNS);
const HEADERS = Object.fromEntries(NAMES.map(name => [name, ['STT'].concat(COLUMNS[name])]));
  const BOOLEAN_COLS = {'Lịch trình':11,'Checklist':4,'Khách mời':9,'Nhà hàng':10,'Dịch vụ nhà hàng':8,'Đơn vị cung cấp':8};
  // Mọi cột khác được ghi dạng văn bản, để Sheets không đổi "0901234567" thành 901234567 hay tự đổi chuỗi ngày.
  const NUMBER_COLS = {'Nhóm khách':[3],'Khách mời':[5,7],'Ngân sách':[4,5,6],'Bàn tiệc':[3,7],'Nhà hàng':[8,9,12],'Dịch vụ nhà hàng':[5,7,10],'Loại dịch vụ':[4],'Đơn vị cung cấp':[7,9,11],'Chi tiết đơn vị':[4,5]};

  function output_(value, callback) {
    const json = JSON.stringify(value);
    if (callback) {
      if (!/^__sheet_cb_[a-z0-9]+$/.test(callback)) throw new Error('Callback không hợp lệ.');
      return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
  }

  function sheet_(book, name) {
    const sheet = book.getSheetByName(name);
    if (sheet) {
      // Tab mới đã có mà trống (tạo tay, hoặc lần trước tạo được tab nhưng chưa ghi được tiêu đề): ghi tiêu đề.
      if (OPTIONAL.includes(name) && sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, COLUMNS[name].length).setValues([COLUMNS[name]]);
      return sheet;
    }
    if (!OPTIONAL.includes(name)) throw new Error('Thiếu tab ' + name);
    const created = book.insertSheet(name);
    created.getRange(1, 1, 1, COLUMNS[name].length).setValues([COLUMNS[name]]);
    return created;
  }

  function value_(value, name, column) {
    // Không dùng instanceof: Date từ Sheets có thể thuộc realm khác trong Apps Script.
    if (Object.prototype.toString.call(value) === '[object Date]') {
      const pattern = name === 'Lịch trình' && (column === 2 || column === 3) ? 'HH:mm' : 'yyyy-MM-dd';
      return Utilities.formatDate(value, Session.getScriptTimeZone(), pattern);
    }
    // Ô bắt đầu bằng = được ghi kèm dấu ' (để Sheets coi là chữ); khi đọc thì bỏ dấu đó, dù Sheets giữ hay ẩn nó.
    if (typeof value === 'string' && value.startsWith("'=")) return value.slice(1);
    return value == null ? '' : value;
  }

  function matrix_(book, name) {
    const sheet = sheet_(book, name);
  const serial = sheet.getRange(1, 1, 1, 1).getValues()[0][0] === 'STT';
  const width = COLUMNS[name].length + (serial ? 1 : 0);
    const values = sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), width).getValues()
    .map(row => row.map((value, column) => value_(value, name, column - (serial ? 1 : 0))));
  const expected = serial ? HEADERS[name] : COLUMNS[name];
  if (expected.some((heading, index) => values[0][index] !== heading)) {
    if (OPTIONAL.includes(name)) return null;   // tab mới khác tiêu đề: coi như chưa có, web giữ lệnh của tab đó
    throw new Error('Sai tiêu đề tab ' + name);
  }
    while (values.length > 1 && values[values.length - 1].every(value => value === '')) values.pop();
    return values;
  }

function dataRows_(matrix) {
  return matrix.slice(1).map(row => matrix[0][0] === 'STT' ? row.slice(1) : row);
}

  // Đọc các tab trong `names` (không truyền thì đọc cả mười bốn tab), không khóa: người gọi tự giữ khóa.
  function read_(book, names) {
    const matrices = {};
    (names || NAMES).forEach(name => { const matrix = matrix_(book, name); if (matrix) matrices[name] = matrix; });
    return matrices;
  }

  // Danh sách tab được hỏi: chuỗi cách nhau dấu phẩy hoặc mảng. Trả mảng tên hợp lệ, không trùng, theo thứ tự NAMES
  // (tên lạ bị bỏ qua). Trả null (đọc tất cả) khi không hỏi, chuỗi rỗng hoặc kiểu sai; mảng rỗng trả [].
  function requestedTabs_(value) {
    let list;
    if (typeof value === 'string') { if (!value.trim()) return null; list = value.split(','); }
    else if (Array.isArray(value)) list = value;
    else return null;
    const wanted = new Set(list.filter(name => typeof name === 'string').map(name => name.trim()));
    return NAMES.filter(name => wanted.has(name));
  }

  function snapshot_(tabs) {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) throw new Error('Sheet đang được cập nhật, vui lòng thử lại.');
    try {
      const names = requestedTabs_(tabs), matrices = read_(SpreadsheetApp.openById(SPREADSHEET_ID), names);
      return names ? {ok:true, tabs:names, matrices} : {ok:true, matrices};
    } finally { lock.releaseLock(); }
  }

  function doGet(e) {
    const callback = String((e && e.parameter && e.parameter.callback) || '');
    try { return output_(snapshot_(e && e.parameter && e.parameter.tabs), callback); }
    catch (error) { return output_({ok:false,error:String(error.message || error)}, callback); }
  }

  // ---- Ghi theo lệnh: mỗi lệnh chỉ đụng các dòng có đúng ID, không bao giờ xóa hay ghi lại cả tab. ----
  // {opId, type:'add', tab, id, row} thêm cuối; ID đã có thì không ghi gì, trả 'exists'
  // {opId, type:'update', tab, id, fields:{tên cột: giá trị}} chỉ ghi các ô nêu tên; không có ID thì trả 'missing'
  // {opId, type:'delete', tab, id} xóa dòng; xóa sự kiện/nhóm/nhà hàng thì xóa luôn checklist/khách/dịch vụ của nó;
  // xóa Loại dịch vụ thì xóa luôn Đơn vị cung cấp rồi Chi tiết đơn vị (cháu trước, con sau, cha cuối: lỗi giữa chừng không để dòng mồ côi)
  const PARENTS = {'Checklist':'Lịch trình','Khách mời':'Nhóm khách','Dịch vụ nhà hàng':'Nhà hàng','Đơn vị cung cấp':'Loại dịch vụ','Chi tiết đơn vị':'Đơn vị cung cấp'};
  const CHILDREN = {'Lịch trình':'Checklist','Nhóm khách':'Khách mời','Nhà hàng':'Dịch vụ nhà hàng','Loại dịch vụ':'Đơn vị cung cấp','Đơn vị cung cấp':'Chi tiết đơn vị'};
  const MAX_OPS = 500, MAX_DELETES = 50, OP_TTL = 21600;   // MAX_DELETES đếm lệnh xóa hợp lệ; opId đã làm được nhớ 6 giờ: gửi lại không làm lần hai

  function cell_(value) {
    if (typeof value === 'string') {
      if (value.length > 10000) throw new Error('Một ô có quá nhiều ký tự.');
      return value.startsWith('=') ? "'" + value : value;   // lưu thành chữ, không thành công thức
    }
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'boolean') return value;
    if (value === null) return '';
    throw new Error('Kiểu dữ liệu không hợp lệ.');
  }

  const validOpId_ = op => !!op && typeof op === 'object' && typeof op.opId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(op.opId);

  // Ném lỗi nếu lệnh sai; doPost chỉ loại riêng lệnh đó (status 'rejected'), các lệnh khác vẫn được ghi.
  function validateOp_(op) {
    if (!NAMES.includes(op.tab)) throw new Error('Tên tab không hợp lệ.');
    if (typeof op.id !== 'string' || !op.id.trim() || op.id.length > 200 || op.id.startsWith('=')) throw new Error('ID không hợp lệ ở tab ' + op.tab);
    const columns = COLUMNS[op.tab], clean = {opId:op.opId, type:op.type, tab:op.tab, id:op.id};
    if (op.type === 'add') {
      if (!Array.isArray(op.row) || op.row.length !== columns.length) throw new Error('Sai số cột ở tab ' + op.tab);
      clean.row = op.row.map(cell_);
      if (String(clean.row[0]) !== op.id) throw new Error('ID không khớp ở tab ' + op.tab);
      return clean;
    }
    if (op.type === 'update') {
      const keys = op.fields && typeof op.fields === 'object' && !Array.isArray(op.fields) ? Object.keys(op.fields) : [];
      if (!keys.length || keys.some(key => columns.indexOf(key) < 1)) throw new Error('Tên cột không hợp lệ ở tab ' + op.tab);
      clean.fields = Object.fromEntries(keys.map(key => [key, cell_(op.fields[key])]));
      return clean;
    }
    if (op.type === 'delete') return clean;
    throw new Error('Loại lệnh không hợp lệ.');
  }

  // Mỗi tab đọc một lần; rows[i] là dòng i + 2 trên Sheet, được cập nhật theo từng lệnh.
  function tab_(book, tabs, name) {
    if (!tabs[name]) {
      const matrix = matrix_(book, name);
      if (!matrix) return tabs[name] = {name, foreign:true};   // doPost loại lệnh của tab này, không ghi vào
      const serial = matrix[0][0] === 'STT';
      tabs[name] = {name, sheet:sheet_(book, name), serial, first:serial ? 2 : 1, rows:dataRows_(matrix)};
    }
    return tabs[name];
  }

  // `id` là một chuỗi, hoặc một Set các ID (tìm dòng con của nhiều dòng cha một lượt).
  const matcher_ = id => typeof id === 'string' ? value => value === id : value => value !== '' && id.has(value);
  function indexes_(t, id, column) {
    const found = [], match = matcher_(id);
    t.rows.forEach((row, index) => { if (match(String(row[column || 0]))) found.push(index); });
    return found;
  }

  // Tìm các dòng có ID ở cột `column` rồi đọc lại ô ID trên Sheet: người sửa tay có thể đã chèn, xóa hay sắp xếp dòng
  // sau khi tab được đọc (khóa của script không chặn được họ). Lệch thì đọc lại cả tab và tìm lại một lần.
  function locate_(book, tabs, name, id, column) {
    column = column || 0;
    const match = matcher_(id);
    for (let attempt = 0; ; attempt++) {
      const t = tab_(book, tabs, name), found = indexes_(t, id, column);
      if (attempt || found.every(index => match(String(t.sheet.getRange(index + 2, t.first + column).getValue())))) return found;
      delete tabs[name];
    }
  }

  // Cột chữ ghi dạng văn bản, để Sheets không đổi "0901234567" thành 901234567 hay tự đổi chuỗi ngày.
  function textFormat_(t, sheetRow, columns) {
    const ranges = columns.filter(column => column !== BOOLEAN_COLS[t.name] && !(NUMBER_COLS[t.name] || []).includes(column))
      .map(column => { const letter = String.fromCharCode(64 + t.first + column - 1); return letter + sheetRow + ':' + letter + sheetRow; });   // cột ≤ 26
    if (ranges.length) t.sheet.getRangeList(ranges).setNumberFormat('@');
  }

  const blank_ = value => value === '' || value === false;   // ô trống hoặc hộp kiểm chưa đánh dấu

  // Thêm cuối tab. Dòng đích được đọc lại ngay trước khi ghi: người sửa tay có thể vừa chèn hay thêm dòng sau khi tab
  // được đọc. Không còn trống thì đọc lại tab và tính lại; vẫn lệch thì báo bận để web tự gửi lại (lệnh đã ghi trong lượt
  // này không bị làm lần hai: thêm → exists, sửa/xóa ghi lại y như cũ).
  function append_(book, tabs, name, row) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const t = tab_(book, tabs, name);
      let index = t.rows.length;
      // Chỉ dùng lại dòng cuối thật sự trống; dòng gõ tay chưa có ID được giữ.
      while (index > 0 && t.rows[index - 1].every(blank_)) index--;
      const sheetRow = index + 2, max = t.sheet.getMaxRows();
      if (sheetRow <= max && !t.sheet.getRange(sheetRow, t.first, 1, row.length).getValues()[0].every(blank_)) { delete tabs[name]; continue; }
      if (sheetRow > max) {
        t.sheet.insertRowsAfter(max, sheetRow - max);
        if (t.serial) t.sheet.getRange(max + 1, 1, sheetRow - max, 1).setFormulas(Array.from({length:sheetRow - max}, (_, i) =>
          ['=IFERROR(COUNTA($B$2:B' + (max + 1 + i) + ')/(B' + (max + 1 + i) + '<>""))']));
      }
      if (BOOLEAN_COLS[t.name]) t.sheet.getRange(sheetRow, t.first + BOOLEAN_COLS[t.name] - 1).insertCheckboxes();
      textFormat_(t, sheetRow, row.map((_, i) => i + 1));
      t.sheet.getRange(sheetRow, t.first, 1, row.length).setValues([row]);
      t.rows[index] = row.slice();
      return;
    }
    throw new Error('Sheet đang được cập nhật, vui lòng thử lại.');
  }

  function deleteRows_(t, list) {
    list.slice().sort((a, b) => b - a).forEach(index => {
      if (t.sheet.getMaxRows() <= 2) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), 1);   // Sheets không cho xóa dòng dữ liệu cuối cùng
      t.sheet.deleteRow(index + 2);
      t.rows.splice(index, 1);
    });
  }

  // Xóa dây chuyền các dòng con, cháu của những dòng cha có ID trong `ids`: lấy ID dòng con trước, xóa cháu, rồi mới xóa con.
  // Mỗi lệnh gửi lại đều tính lại từ Sheet, nên lượt bị ngắt giữa chừng (timeout) được dọn nốt. Tab con "foreign" thì bỏ qua.
  function cascade_(book, tabs, tab, ids) {
    const child = CHILDREN[tab];
    if (!child || tab_(book, tabs, child).foreign) return;
    const found = locate_(book, tabs, child, ids, 1);
    cascade_(book, tabs, child, new Set(found.map(index => String(tabs[child].rows[index][0])).filter(Boolean)));
    deleteRows_(tabs[child], locate_(book, tabs, child, ids, 1));
  }

  function apply_(book, tabs, op) {
    const parent = PARENTS[op.tab];
    if (op.type === 'add') {
      if (parent && !indexes_(tab_(book, tabs, parent), String(op.row[1])).length) return 'missing-parent';
      // ID đã có: lệnh gửi lại (có thể sau nhiều giờ) không được ghi đè dữ liệu mới hơn trên Sheet.
      if (locate_(book, tabs, op.tab, op.id).length) return 'exists';
      append_(book, tabs, op.tab, op.row);
      return 'ok';
    }
    if (op.type === 'update') {
      const found = locate_(book, tabs, op.tab, op.id), t = tabs[op.tab];
      if (!found.length) return 'missing';
      const parentColumn = COLUMNS[op.tab][1];
      if (parent && parentColumn in op.fields && !indexes_(tab_(book, tabs, parent), String(op.fields[parentColumn])).length) return 'missing-parent';
      found.forEach(index => Object.keys(op.fields).forEach(key => {
        const column = COLUMNS[op.tab].indexOf(key) + 1;
        textFormat_(t, index + 2, [column]);
        t.sheet.getRange(index + 2, t.first + column - 1, 1, 1).setValues([[op.fields[key]]]);
        t.rows[index][column - 1] = op.fields[key];
      }));
      return 'ok';
    }
    cascade_(book, tabs, op.tab, new Set([op.id]));
    // Tìm dòng cha sau khi xóa xong dòng con, để khoảng hở giữa lúc kiểm tra và lúc xóa là nhỏ nhất.
    const list = locate_(book, tabs, op.tab, op.id); deleteRows_(tabs[op.tab], list);
    return 'ok';
  }

  // Tên tab "foreign" (tiêu đề lạ) mà lệnh này phải đọc hoặc ghi: tab của lệnh, hoặc tab cha khi thêm dòng / đổi cột cha. Không có thì trả ''.
  function foreignTab_(book, tabs, op) {
    const names = [op.tab];
    const parent = PARENTS[op.tab];
    if (parent && (op.type === 'add' || (op.type === 'update' && COLUMNS[op.tab][1] in op.fields))) names.push(parent);
    return names.find(name => OPTIONAL.includes(name) && tab_(book, tabs, name).foreign) || '';
  }

  function doPost(e) {
    const lock = LockService.getScriptLock();
    try {
      const body = String((e && e.postData && e.postData.contents) || '');
      if (body.length > 600000) throw new Error('Yêu cầu quá lớn.');
      const request = JSON.parse(body) || {};
      // Trang cũ còn trong bộ nhớ trình duyệt gửi cả tab: không nhận, để không ghi đè cả tab.
      if (request.changes) throw new Error('Trang web đang là bản cũ. Hãy tải lại trang rồi thử lại.');
      if (!Array.isArray(request.ops) || !request.ops.length) throw new Error('Không có lệnh nào để ghi.');
      if (request.ops.length > MAX_OPS) throw new Error('Quá nhiều lệnh trong một lần gửi.');
      if (!request.ops.every(validOpId_)) throw new Error('Mã lệnh không hợp lệ.');
      if (new Set(request.ops.map(op => op.opId)).size !== request.ops.length) throw new Error('Trùng mã lệnh.');
      // Kiểm tra hết trước khi ghi. Lệnh sai không chặn cả lượt: nó bị loại riêng để hàng đợi trên web không bị kẹt.
      const ops = request.ops.map(op => {
        try { return validateOp_(op); }
        catch (error) { return {opId:op.opId, rejected:String(error.message || error)}; }
      });
      if (ops.filter(op => op.type === 'delete').length > MAX_DELETES) throw new Error('Quá nhiều lệnh xóa trong một lần gửi.');
      if (!lock.tryLock(30000)) throw new Error('Sheet đang được cập nhật, vui lòng thử lại.');
      const cache = CacheService.getScriptCache();
      const done = cache.getAll(ops.map(op => 'op:' + op.opId)) || {};
      const book = SpreadsheetApp.openById(SPREADSHEET_ID), tabs = {};
      const results = ops.map(op => op.rejected ? {opId:op.opId, status:'rejected', error:op.rejected}
        : done['op:' + op.opId] ? {opId:op.opId, status:'duplicate'}
        : foreignTab_(book, tabs, op) ? {opId:op.opId, status:'rejected', error:foreign_(foreignTab_(book, tabs, op))}
        : {opId:op.opId, status:apply_(book, tabs, op)});
      SpreadsheetApp.flush();
      cache.putAll(Object.fromEntries(ops.map(op => ['op:' + op.opId, '1'])), OP_TTL);
      const names = requestedTabs_(request.tabs), matrices = read_(book, names);   // tabs sai kiểu: coi như không truyền
      return output_(names ? {ok:true, results, tabs:names, matrices} : {ok:true, results, matrices});
    } catch (error) {
      console.error(error);
      return output_({ok:false,error:String(error.message || error)});
    } finally {
      try { lock.releaseLock(); } catch (_) {}
    }
  }
