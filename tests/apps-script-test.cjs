/* Code.gs chạy trong vm với Sheet giả: đọc mười bốn tab, ghi theo lệnh ID, không bao giờ xóa cả tab. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const schema=require('../sheet-schema.js');
const CODE=process.env.CODE_GS||'apps-script/Code.gs';
const base={version:2,meta:{bride:'Dâu',groom:'Rể',weddingDate:'2027-03-16',venue:'',tableSize:10},schedule:[],todos:[],budget:[],guestGroups:[]};
let data,sheets,cacheStore;
const renumber=name=>{if(data[name][0][0]!=='STT')return;let n=0;for(let i=1;i<data[name].length;i++)data[name][i][0]=String(data[name][i][1]??'').trim()?++n:''};
function makeSheet(name){
  return {name,maxRows:1000,formats:{},checkboxes:new Set(),deleted:[],
    getLastRow(){return data[name].length},
    getMaxRows(){return this.maxRows},
    insertRowsAfter(_,count){this.maxRows+=count},
    deleteRow(row){assert.ok(row>=2,'không xóa dòng tiêu đề');this.deleted.push(row);data[name].splice(row-1,1);this.maxRows--;renumber(name)},
    getRangeList(a1s){const sheet=this;return{setNumberFormat(format){a1s.forEach(a1=>{const m=/^([A-Z])(\d+):([A-Z])(\d+)$/.exec(a1);assert.ok(m,'A1 không hợp lệ: '+a1);for(let i=+m[2];i<=+m[4];i++)for(let j=m[1].charCodeAt(0)-64;j<=m[3].charCodeAt(0)-64;j++)sheet.formats[i+','+j]=format});return this}}},
    getRange(row,col,height=1,width=1){const sheet=this;return{
      getValues(){const out=Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>data[name][row-1+i]?.[col-1+j]??''));
        // Giả lập người sửa tay trên Sheet ngay sau khi Code.gs đọc cả tab (lần đọc đầu).
        if(row===1&&width>1&&sheet.afterRead){const hook=sheet.afterRead;sheet.afterRead=null;hook()}return out},
      getValue(){return data[name][row-1]?.[col-1]??''},
      clearContent(){throw Error('Code.gs không được xóa vùng dữ liệu')},
      insertCheckboxes(){for(let i=row;i<row+height;i++)sheet.checkboxes.add(i+','+col);return this},
      setValues(rows){assert.equal(rows.length,height);for(let i=0;i<rows.length;i++){assert.equal(rows[i].length,width);data[name][row-1+i]??=[];for(let j=0;j<rows[i].length;j++){const v=rows[i][j];data[name][row-1+i][col-1+j]=typeof v==='string'&&/^\d+$/.test(v)&&sheet.formats[(row+i)+','+(col+j)]!=='@'?Number(v):v}}renumber(name);return this},
      setFormulas(rows){for(let i=0;i<rows.length;i++){data[name][row-1+i]??=[];data[name][row-1+i][col-1]=rows[i][0]}return this}
    }}};
}
const mime={JSON:'json',JAVASCRIPT:'javascript'};
const context={
  SpreadsheetApp:{openById:id=>{assert.equal(id,'1s2dMJTbWsNWWQVhfWqozZsfrl6300EFnG5x1euFo7qw');return{getSheetByName:name=>sheets[name],insertSheet:name=>{assert.ok(!sheets[name],'tab đã có');data[name]=[];return sheets[name]=makeSheet(name)}}},flush:()=>{}},
  Utilities:{formatDate:(d,tz,pattern)=>'FMT:'+pattern},
  Session:{getScriptTimeZone:()=>'Asia/Ho_Chi_Minh'},
  LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},
  CacheService:{getScriptCache:()=>({getAll:keys=>Object.fromEntries(keys.filter(k=>cacheStore.has(k)).map(k=>[k,'1'])),putAll:values=>{for(const k of Object.keys(values))cacheStore.add(k)}})},
  ContentService:{MimeType:mime,createTextOutput:content=>({content,setMimeType(type){this.type=type;return this}})},
  console:{error:()=>{}},JSON,Date,Array,Object,String,Number,Error,Set
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(CODE,'utf8'),context);
const get=()=>JSON.parse(context.doGet({parameter:{}}).content);
const post=body=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(body)}}).content);
let n=0;const op=(type,tab,id,more={})=>({opId:'op'+(++n),type,tab,id,...more});
const todoRow=(id,title,status='open')=>[id,title,'Khác','normal','2027-03-01','Cả hai',status,'',''];
const guestRow=(id,group,name)=>[id,group,name,'0901234567',2,'yes',0,'05',false,'007'];
function reset(state=base){
  data=schema.matrixFor(state);sheets=Object.fromEntries(schema.names.map(name=>[name,makeSheet(name)]));cacheStore=new Set();
}
const rows=name=>get().matrices[name].slice(1).map(r=>r.slice(1));
const seeded=()=>{reset();post({ops:[op('add','Công việc','t1',{row:todoRow('t1','Việc 1')}),op('add','Công việc','t2',{row:todoRow('t2','Việc 2')}),
  op('add','Nhóm khách','g1',{row:['g1','Nhà trai',1]}),op('add','Khách mời','p1',{row:guestRow('p1','g1','An')}),op('add','Khách mời','p2',{row:guestRow('p2','g1','Bình')}),
  op('add','Lịch trình','e1',{row:['e1','2027-03-16','09:00','','Lễ','','','','planned','',false]}),op('add','Checklist','c1',{row:['c1','e1','Đón khách',false]})]})};

test('GET đọc mười bốn tab, đổi Date thành chuỗi, hỗ trợ JSONP',()=>{
  reset();data['Cài đặt'].push([99,'weddingDate',vm.runInNewContext('new Date(0)')]);
  const result=get();assert.equal(result.ok,true);assert.equal(Object.keys(result.matrices).length,14);
  assert.equal(result.matrices['Cài đặt'].at(-1)[2],'FMT:yyyy-MM-dd');
  assert.match(context.doGet({parameter:{callback:'__sheet_cb_test'}}).content,/^__sheet_cb_test\(\{"ok":true/);
});

test('add: thêm đúng một dòng cuối, giữ số 0 đầu, có hộp kiểm; trả đủ mười bốn tab',()=>{
  reset();
  const result=post({ops:[op('add','Nhóm khách','g1',{row:['g1','Nhà trai',1]}),op('add','Khách mời','p1',{row:guestRow('p1','g1','0123')})]});
  assert.equal(result.ok,true);assert.deepEqual(result.results.map(r=>r.status),['ok','ok']);
  assert.equal(Object.keys(result.matrices).length,14);
  const saved=result.matrices['Khách mời'][1];
  assert.equal(saved[0],1,'STT');assert.strictEqual(saved[4],'0901234567');assert.strictEqual(saved[3],'0123');assert.strictEqual(saved[8],'05');assert.strictEqual(saved[10],'007');
  assert.strictEqual(saved[5],2);assert.strictEqual(saved[9],false);
  assert.ok(sheets['Khách mời'].checkboxes.has('2,10'),'cột Đã gửi thiệp có hộp kiểm');
  assert.equal(sheets['Khách mời'].formats['2,6'],undefined,'không ép định dạng cột số');
});

test('add với ID đã có: exists, không ghi đè dòng, không thêm dòng',()=>{
  seeded();const result=post({ops:[op('add','Công việc','t1',{row:todoRow('t1','Đổi tên')})]});
  assert.deepEqual(result.results.map(r=>r.status),['exists']);
  assert.deepEqual(rows('Công việc').map(r=>r[1]),['Việc 1','Việc 2']);
});

const insertAbove=()=>{sheets['Công việc'].afterRead=()=>{data['Công việc'].splice(1,0,['','t0','Việc chèn tay','','','','','','',''])}};
test('dòng bị chèn tay sau khi đọc tab: xóa vẫn trúng đúng ID',()=>{
  seeded();insertAbove();
  assert.deepEqual(post({ops:[op('delete','Công việc','t2')]}).results.map(r=>r.status),['ok']);
  assert.deepEqual(rows('Công việc').map(r=>r[0]),['t0','t1']);
});

test('dòng bị chèn tay sau khi đọc tab: sửa vẫn trúng đúng ID',()=>{
  seeded();insertAbove();
  post({ops:[op('update','Công việc','t2',{fields:{'Trạng thái':'done'}})]});
  assert.deepEqual(rows('Công việc').map(r=>r[0]+':'+r[6]),['t0:','t1:open','t2:done']);
});

test('dòng bị xóa tay sau khi đọc tab: xóa sự kiện vẫn xóa đúng checklist',()=>{
  seeded();post({ops:[op('add','Checklist','c2',{row:['c2','e1','Việc 2',false]})]});
  data['Checklist'].push([3,'c3','e-khac','Không được xóa',false]);
  sheets['Checklist'].afterRead=()=>{data['Checklist'].splice(1,1)};
  post({ops:[op('delete','Lịch trình','e1')]});
  assert.deepEqual(rows('Checklist').map(r=>r[0]),['c3']);
});

test('dòng bị chèn tay lên đầu sau khi đọc tab: thêm không ghi đè dòng có ID',()=>{
  seeded();insertAbove();
  assert.deepEqual(post({ops:[op('add','Công việc','t9',{row:todoRow('t9','Mới')})]}).results.map(r=>r.status),['ok']);
  assert.deepEqual(rows('Công việc').map(r=>r[0]+':'+r[1]),['t0:Việc chèn tay','t1:Việc 1','t2:Việc 2','t9:Mới']);
});

test('dòng bị thêm tay ở cuối sau khi đọc tab: thêm không ghi đè dòng đó',()=>{
  seeded();sheets['Công việc'].afterRead=()=>{data['Công việc'].push(['','tHand','Gõ tay','','','','','','',''])};
  post({ops:[op('add','Công việc','t9',{row:todoRow('t9','Mới')})]});
  assert.deepEqual(rows('Công việc').map(r=>r[0]+':'+r[1]),['t1:Việc 1','t2:Việc 2','tHand:Gõ tay','t9:Mới']);
});

test('dòng cuối có ID trống nhưng có dữ liệu gõ tay không bị ghi đè',()=>{
  seeded();data['Khách mời'].push(['','','g1','Khách gõ tay trên Sheet','0909','','','','',false,'']);
  post({ops:[op('add','Khách mời','p9',{row:guestRow('p9','g1','Từ web')})]});
  assert.deepEqual(rows('Khách mời').map(r=>r[2]),['An','Bình','Khách gõ tay trên Sheet','Từ web']);
});

test('dòng cuối chỉ có hộp kiểm chưa đánh dấu vẫn được dùng lại',()=>{
  seeded();data['Khách mời'].push(['','','','','','','','','',false,'']);const length=data['Khách mời'].length;
  post({ops:[op('add','Khách mời','p9',{row:guestRow('p9','g1','Từ web')})]});
  assert.equal(data['Khách mời'].length,length);assert.deepEqual(rows('Khách mời').map(r=>r[2]),['An','Bình','Từ web']);
});

test('update: chỉ ghi ô được nêu, ô khác giữ bản trên Sheet',()=>{
  seeded();
  data['Công việc'][1][2]='Sửa trực tiếp trên Sheet';
  const result=post({ops:[op('update','Công việc','t1',{fields:{'Trạng thái':'done'}}),op('update','Công việc','khong-co',{fields:{'Trạng thái':'done'}})]});
  assert.deepEqual(result.results.map(r=>r.status),['ok','missing']);
  const t1=rows('Công việc')[0];assert.equal(t1[1],'Sửa trực tiếp trên Sheet');assert.equal(t1[6],'done');
  assert.equal(rows('Công việc').length,2,'không tạo lại dòng thiếu');
});

test('delete: xóa đúng dòng; xóa nhóm/sự kiện xóa luôn dòng con; ID không có vẫn ok',()=>{
  seeded();
  const result=post({ops:[op('delete','Công việc','t1'),op('delete','Nhóm khách','g1'),op('delete','Lịch trình','e1'),op('delete','Ngân sách','khong-co')]});
  assert.deepEqual(result.results.map(r=>r.status),['ok','ok','ok','ok']);
  assert.deepEqual(rows('Công việc').map(r=>r[0]),['t2']);assert.equal(get().matrices['Công việc'][1][0],1,'STT đánh lại');
  assert.deepEqual(rows('Khách mời'),[]);assert.deepEqual(rows('Nhóm khách'),[]);assert.deepEqual(rows('Checklist'),[]);
  assert.deepEqual(JSON.parse(JSON.stringify(schema.parse(get().matrices,base).todos.map(t=>t.id))),['t2'],'Sheet vẫn đọc được');
});

test('dòng con thiếu dòng cha: missing-parent, không ghi',()=>{
  seeded();
  const result=post({ops:[op('add','Khách mời','p9',{row:guestRow('p9','g-khong-co','X')}),op('update','Khách mời','p1',{fields:{'ID nhóm':'g-khong-co'}})]});
  assert.deepEqual(result.results.map(r=>r.status),['missing-parent','missing-parent']);
  assert.deepEqual(rows('Khách mời').map(r=>r[1]),['g1','g1']);
});

test('gửi lại cùng opId: duplicate, không làm lần hai',()=>{
  seeded();const add=op('add','Công việc','t9',{row:todoRow('t9','Mới')}),del=op('delete','Công việc','t9');
  post({ops:[add,del]});
  const again=post({ops:[add]});assert.deepEqual(again.results.map(r=>r.status),['duplicate']);
  assert.deepEqual(rows('Công việc').map(r=>r[0]),['t1','t2'],'không hồi sinh dòng đã xóa');
});

test('từ chối cả lượt khi chính yêu cầu sai, trước khi ghi bất cứ gì',()=>{
  seeded();const before=JSON.stringify(data);
  const bad=[
    {changes:{'Công việc':[]},expected:{}},
    {ops:[]},
    {ops:Array.from({length:51},(_,i)=>op('delete','Công việc','x'+i))},
    {ops:Array.from({length:501},(_,i)=>op('update','Công việc','t1',{fields:{'Công việc':'v'+i}}))},
    {ops:[{...op('delete','Công việc','t1'),opId:'trung'},{...op('delete','Công việc','t2'),opId:'trung'}]},
    {ops:[{...op('delete','Công việc','t1'),opId:'có dấu cách'}]}];
  for(const body of bad){const result=post(body);assert.equal(result.ok,false,JSON.stringify(body).slice(0,80));assert.equal(JSON.stringify(data),before)}
  assert.match(post(bad[0]).error,/tải lại trang/);
});

test('lệnh sai chỉ loại lệnh đó, lệnh khác vẫn ghi',()=>{
  seeded();
  const result=post({ops:[op('update','Công việc','t1',{fields:{'Trạng thái':'done'}}),op('update','Công việc','t2',{fields:{'Ghi chú':'x'.repeat(10001)}}),
    op('add','Tab lạ','x',{row:[]}),op('update','Công việc','t1',{fields:{'Cột lạ':1}}),op('add','Công việc','t7',{row:['t7']}),
    op('add','Công việc','t8',{row:todoRow('khac','Sai ID')}),op('update','Công việc','t1',{fields:{'ID':'doi-id'}}),op('drop','Công việc','t1')]});
  assert.equal(result.ok,true);
  assert.deepEqual(result.results.map(r=>r.status),['ok','rejected','rejected','rejected','rejected','rejected','rejected','rejected']);
  for(const r of result.results.slice(1))assert.ok(typeof r.error==='string'&&r.error.length>0,'có lý do từ chối');
  assert.deepEqual(rows('Công việc').map(r=>r[0]+':'+r[6]+':'+r[7]),['t1:done:','t2:open:']);
});

test('chuỗi bắt đầu bằng = được lưu thành chữ và đọc lại nguyên vẹn',()=>{
  seeded();
  const result=post({ops:[op('add','Công việc','t5',{row:todoRow('t5','=)) vui')}),op('update','Công việc','t1',{fields:{'Ghi chú':'=IMPORTXML("x","y")'}})]});
  assert.deepEqual(result.results.map(r=>r.status),['ok','ok']);
  assert.ok(data['Công việc'].some(r=>r[2]==="'=)) vui"),'ô trên Sheet có dấu \' đứng trước');
  assert.equal(rows('Công việc')[2][1],'=)) vui');assert.equal(rows('Công việc')[0][7],'=IMPORTXML("x","y")');
  assert.equal(result.matrices['Công việc'][3][2],'=)) vui','phản hồi sau khi ghi cũng đọc lại nguyên vẹn');
});

test('tab cấu trúc cũ (không có cột STT) vẫn ghi đúng cột',()=>{
  reset();data['Ngân sách']=[schema.dataColumns['Ngân sách']];
  const result=post({ops:[op('add','Ngân sách','b1',{row:['b1','0001','Khác',1000,'','','0123','','']})]});
  assert.equal(result.ok,true);
  const saved=get().matrices['Ngân sách'][1];assert.equal(saved[0],'b1');assert.strictEqual(saved[1],'0001');assert.strictEqual(saved[3],1000);assert.strictEqual(saved[6],'0123');
  post({ops:[op('delete','Ngân sách','b1')]});assert.equal(get().matrices['Ngân sách'].length,1);
});

test('xóa dòng cuối cùng của Sheet nhỏ: thêm dòng trống trước để Sheets cho phép xóa',()=>{
  reset();post({ops:[op('add','Công việc','t1',{row:todoRow('t1','Việc 1')})]});
  sheets['Công việc'].maxRows=2;
  assert.equal(post({ops:[op('delete','Công việc','t1')]}).ok,true);
  assert.equal(sheets['Công việc'].maxRows,2);assert.equal(rows('Công việc').length,0);
});

const NEW_TABS=['Bàn tiệc','Ràng buộc chỗ ngồi','Nhà hàng','Dịch vụ nhà hàng'];
const dropNew=()=>{reset();NEW_TABS.forEach(name=>{delete data[name];delete sheets[name]})};
const tableRow=(id,code,seats,order)=>[id,code,seats,'Nhà trai','Gần sân khấu','',order];

test('thiếu bốn tab mới: doGet tự tạo đúng bốn tab với dòng tiêu đề không STT, không ghi vào tab cũ; lần hai không tạo thêm',()=>{
  dropNew();const old=schema.names.filter(name=>!NEW_TABS.includes(name)),before=JSON.stringify(old.map(name=>data[name]));
  const created=[],insert=context.SpreadsheetApp.openById;
  context.SpreadsheetApp.openById=id=>{const book=insert(id);return{...book,insertSheet:name=>{created.push(name);return book.insertSheet(name)}}};
  try{
    const result=get();assert.equal(result.ok,true);assert.equal(Object.keys(result.matrices).length,14);
    assert.deepEqual(created,NEW_TABS);
    for(const name of NEW_TABS)assert.deepEqual(data[name],[schema.dataColumns[name]],'dòng 1 = tiêu đề, không STT');
    assert.equal(JSON.stringify(old.map(name=>data[name])),before,'tab cũ không bị ghi');
    assert.equal(get().ok,true);assert.deepEqual(created,NEW_TABS,'lần hai không tạo thêm');
  }finally{context.SpreadsheetApp.openById=insert}
});

test('thiếu một tab cũ vẫn báo lỗi, không tự tạo',()=>{
  reset();delete sheets['Ngân sách'];
  const result=get();assert.equal(result.ok,false);assert.match(result.error,/Thiếu tab Ngân sách/);
  assert.equal(sheets['Ngân sách'],undefined);
});

test('POST khi thiếu bốn tab mới: tạo tab rồi ghi; Bàn tiệc giữ mã "01", sức chứa và thứ tự là số',()=>{
  dropNew();
  const result=post({ops:[op('add','Bàn tiệc','b1',{row:tableRow('b1','01',10,1)})]});
  assert.equal(result.ok,true);assert.deepEqual(result.results.map(r=>r.status),['ok']);
  const saved=result.matrices['Bàn tiệc'][1];
  assert.strictEqual(saved[0],'b1');assert.strictEqual(saved[1],'01');assert.strictEqual(saved[2],10);assert.strictEqual(saved[6],1);
  assert.equal(sheets['Bàn tiệc'].formats['2,2'],'@');assert.equal(sheets['Bàn tiệc'].formats['2,3'],undefined);assert.equal(sheets['Bàn tiệc'].formats['2,7'],undefined);
});

test('Ràng buộc chỗ ngồi: add rồi delete đúng dòng; xóa khách không xóa ràng buộc',()=>{
  seeded();
  post({ops:[op('add','Ràng buộc chỗ ngồi','r1',{row:['r1','p1','p2','together']}),op('add','Ràng buộc chỗ ngồi','r2',{row:['r2','p2','p1','apart']})]});
  assert.deepEqual(rows('Ràng buộc chỗ ngồi').map(r=>r[0]),['r1','r2']);
  post({ops:[op('delete','Khách mời','p1')]});
  assert.deepEqual(rows('Ràng buộc chỗ ngồi').map(r=>r[0]),['r1','r2'],'không cascade');
  post({ops:[op('delete','Ràng buộc chỗ ngồi','r1')]});
  assert.deepEqual(rows('Ràng buộc chỗ ngồi').map(r=>r[0]),['r2']);
});

test('tab mới có sẵn nhưng trống (tạo tay, hoặc tạo được tab mà chưa ghi được tiêu đề): ghi dòng tiêu đề rồi tải và ghi bình thường',()=>{
  reset();NEW_TABS.forEach(name=>{data[name]=[]});
  const result=get();assert.equal(result.ok,true);assert.equal(Object.keys(result.matrices).length,14);
  for(const name of NEW_TABS)assert.deepEqual(data[name],[schema.dataColumns[name]],'dòng 1 = tiêu đề');
  const r=post({ops:[op('add','Bàn tiệc','b1',{row:tableRow('b1','1',10,1)})]});
  assert.deepEqual(r.results.map(x=>x.status),['ok']);assert.deepEqual(r.matrices['Bàn tiệc'].slice(1).map(row=>row[0]),['b1']);
});

test('tab mới trùng tên tab riêng của người dùng (khác tiêu đề): không có trong matrices, không bị ghi; 13 tab còn lại vẫn tải; lệnh vào tab đó bị từ chối',()=>{
  reset();data['Bàn tiệc']=[['Bàn','Khách','Ghi chú'],['1','Anh Ba','']];data['Ràng buộc chỗ ngồi']=[];
  const before=JSON.stringify(data['Bàn tiệc']),sheet=sheets['Bàn tiệc'];
  const result=get();assert.equal(result.ok,true);
  assert.deepEqual(Object.keys(result.matrices).sort(),schema.names.filter(name=>name!=='Bàn tiệc').sort(),'13 tab còn lại');
  assert.equal(JSON.stringify(data['Bàn tiệc']),before,'GET không ghi vào tab của người dùng');
  const r=post({ops:[op('add','Bàn tiệc','b1',{row:tableRow('b1','1',10,1)}),op('update','Bàn tiệc','1',{fields:{'Mã bàn':'2'}}),op('delete','Bàn tiệc','1'),op('add','Công việc','t9',{row:todoRow('t9','Mới')})]});
  assert.equal(r.ok,true);assert.deepEqual(r.results.map(x=>x.status),['rejected','rejected','rejected','ok']);
  assert.match(r.results[0].error,/Bàn tiệc/);assert.match(r.results[0].error,/tiêu đề/);
  assert.ok(!('Bàn tiệc' in r.matrices));assert.equal(r.matrices['Công việc'].slice(1).map(row=>row[1]).at(-1),'t9');
  assert.equal(JSON.stringify(data['Bàn tiệc']),before,'POST không ghi vào tab của người dùng');
  assert.deepEqual([sheet.formats,[...sheet.checkboxes],sheet.deleted],[{},[],[]],'không đổi định dạng, không xóa dòng');
});

const restRow=(id,name='NH A')=>[id,'trai',name,'1 Lê Lợi','Chị Lan','0965157789','Ruby',30,10,true,'',1];
const svcRow=(id,rid)=>[id,rid,'Thực đơn 8','Thực đơn',2890000,'ban','',true,'',1];

test('Nhà hàng + Dịch vụ nhà hàng: kiểu ô đúng, SĐT giữ số 0, thiếu cha thì missing-parent',()=>{
  dropNew();
  const r=post({ops:[op('add','Nhà hàng','n1',{row:restRow('n1')}),op('add','Dịch vụ nhà hàng','s1',{row:svcRow('s1','n1')}),op('add','Dịch vụ nhà hàng','s2',{row:svcRow('s2','khong-co')})]});
  assert.equal(r.ok,true,r.error);assert.deepEqual(r.results.map(x=>x.status),['ok','ok','missing-parent']);
  const n=r.matrices['Nhà hàng'][1];
  assert.strictEqual(n[5],'0965157789');assert.strictEqual(n[7],30);assert.strictEqual(n[8],10);assert.strictEqual(n[9],true);assert.strictEqual(n[11],1);
  const s=r.matrices['Dịch vụ nhà hàng'][1];
  assert.strictEqual(s[4],2890000);assert.strictEqual(s[6],'');assert.strictEqual(s[7],true);assert.strictEqual(r.matrices['Dịch vụ nhà hàng'].length,2);
  assert.equal(sheets['Nhà hàng'].formats['2,6'],'@');assert.equal(sheets['Nhà hàng'].formats['2,8'],undefined);
});

test('xóa nhà hàng xóa luôn dịch vụ của nó, dịch vụ nhà hàng khác giữ nguyên',()=>{
  reset();
  post({ops:[op('add','Nhà hàng','n1',{row:restRow('n1')}),op('add','Nhà hàng','n2',{row:restRow('n2','NH B')}),op('add','Dịch vụ nhà hàng','s1',{row:svcRow('s1','n1')}),op('add','Dịch vụ nhà hàng','s2',{row:svcRow('s2','n1')}),op('add','Dịch vụ nhà hàng','s3',{row:svcRow('s3','n2')})]});
  assert.deepEqual(post({ops:[op('delete','Nhà hàng','n1')]}).results.map(x=>x.status),['ok']);
  assert.deepEqual(rows('Nhà hàng').map(x=>x[0]),['n2']);assert.deepEqual(rows('Dịch vụ nhà hàng').map(x=>x[0]),['s3']);
});

test('COLUMNS của Code.gs khớp sơ đồ web cho mọi tab',()=>{
  const cols=vm.runInContext('COLUMNS',context);
  assert.deepEqual(JSON.parse(JSON.stringify(cols)),schema.dataColumns);
});

// ---- So sánh dịch vụ: Loại dịch vụ → Đơn vị cung cấp → Chi tiết đơn vị (3 cấp) ----
const T3='Loại dịch vụ',V3='Đơn vị cung cấp',I3='Chi tiết đơn vị';
const typeRow=(id,name='Chụp ảnh',order=1)=>[id,name,'',order];
const vendorRow=(id,typeId,order=1)=>[id,typeId,'ĐV '+id,'1 Lê Lợi','0901234567','https://a.vn',5000000,true,4,'',order];
const itemRow=(id,vendorId,order=1)=>[id,vendorId,'Mục '+id,2000000,order];
const seed3=()=>{reset();return post({ops:[
  op('add',T3,'t1',{row:typeRow('t1')}),op('add',T3,'t2',{row:typeRow('t2','Trang trí',2)}),
  op('add',V3,'v1',{row:vendorRow('v1','t1')}),op('add',V3,'v2',{row:vendorRow('v2','t1',2)}),op('add',V3,'v3',{row:vendorRow('v3','t2')}),
  op('add',I3,'i1',{row:itemRow('i1','v1')}),op('add',I3,'i2',{row:itemRow('i2','v1',2)}),op('add',I3,'i3',{row:itemRow('i3','v2')}),op('add',I3,'i4',{row:itemRow('i4','v3')})]})};
const ids=name=>rows(name).map(r=>r[0]);

test('3 tab dịch vụ: kiểu ô đúng (SĐT giữ số 0, tiền/thứ tự là số, Dự kiến chọn là hộp kiểm), thiếu cha thì missing-parent',()=>{
  const r=seed3();assert.equal(r.ok,true,r.error);assert.ok(r.results.every(x=>x.status==='ok'));
  const v=r.matrices[V3][1];
  assert.strictEqual(v[5],'0901234567');assert.strictEqual(v[7],5000000);assert.strictEqual(v[8],true);assert.strictEqual(v[9],4);assert.strictEqual(v[11],1);
  assert.equal(sheets[V3].formats['2,6'],'@');assert.equal(sheets[V3].formats['2,7'],'@','Link là cột chữ');assert.equal(sheets[V3].formats['2,8'],undefined);assert.ok(sheets[V3].checkboxes.has('2,9'));
  assert.strictEqual(r.matrices[I3][1][4],2000000);assert.strictEqual(r.matrices[T3][1][4],1);
  const bad=post({ops:[op('add',V3,'v9',{row:vendorRow('v9','khong-co')}),op('add',I3,'i9',{row:itemRow('i9','khong-co')}),op('update',I3,'i1',{fields:{'ID đơn vị':'khong-co'}})]});
  assert.deepEqual(bad.results.map(x=>x.status),['missing-parent','missing-parent','missing-parent']);
});

test('xóa dịch vụ chỉ bằng một lệnh: xóa cả đơn vị và chi tiết, dịch vụ khác giữ nguyên',()=>{
  seed3();
  const r=post({ops:[op('delete',T3,'t1')]});assert.deepEqual(r.results.map(x=>x.status),['ok']);
  assert.deepEqual(ids(T3),['t2']);assert.deepEqual(ids(V3),['v3']);assert.deepEqual(ids(I3),['i4']);
  seed3();post({ops:[op('delete',V3,'v1')]});
  assert.deepEqual(ids(V3),['v2','v3']);assert.deepEqual(ids(I3),['i3','i4']);
});

test('lệnh xóa gửi lại giữa chừng (lỗi sau khi xóa được một phần) vẫn dọn hết, không để dòng mồ côi: cháu → con → cha',()=>{
  seed3();
  const sheet=sheets[V3],real=sheet.deleteRow;let calls=0;
  sheet.deleteRow=function(row){if(++calls===2)throw new Error('timeout giả lập');return real.call(this,row)};
  const first=post({ops:[op('delete',T3,'t1')]});
  assert.equal(first.ok,false,'lượt đầu lỗi giữa chừng');
  const vendors=new Set(ids(V3)),types=new Set(ids(T3));
  assert.ok(rows(I3).every(r=>vendors.has(r[1])),'chi tiết không mồ côi sau khi lỗi');assert.ok(rows(V3).every(r=>types.has(r[1])),'đơn vị không mồ côi sau khi lỗi');
  assert.deepEqual(ids(I3),['i4'],'cháu đã xóa trước');assert.ok(ids(T3).includes('t1')&&ids(V3).includes('v1'),'cha và một phần con còn lại, chờ lượt gửi lại');
  sheet.deleteRow=real;
  const again=post({ops:[op('delete',T3,'t1')]});   // gửi lại lệnh chưa được xác nhận
  assert.deepEqual(again.results.map(x=>x.status),['ok']);
  assert.deepEqual(ids(T3),['t2']);assert.deepEqual(ids(V3),['v3']);assert.deepEqual(ids(I3),['i4']);
});

test('xóa dây chuyền: tab con hoặc cháu là tab "foreign" (tiêu đề lạ) thì bỏ qua, không ném lỗi, không ghi vào tab đó',()=>{
  seed3();data[I3]=[['Mục','Giá'],['x','1']];const keep=JSON.stringify(data[I3]),sheet=sheets[I3];
  const r=post({ops:[op('delete',T3,'t1'),op('add',T3,'t3',{row:typeRow('t3','Mới',3)})]});
  assert.equal(r.ok,true,r.error);assert.deepEqual(r.results.map(x=>x.status),['ok','ok']);
  assert.deepEqual(ids(V3),['v3']);assert.equal(JSON.stringify(data[I3]),keep);assert.deepEqual(sheet.deleted,[]);
  seed3();data[V3]=[['Mục','Giá'],['x','1']];const keepV=JSON.stringify(data[V3]);
  const r2=post({ops:[op('delete',T3,'t1')]});assert.equal(r2.ok,true,r2.error);assert.deepEqual(r2.results.map(x=>x.status),['ok']);
  assert.deepEqual(ids(T3),['t2']);assert.equal(JSON.stringify(data[V3]),keepV);
});

test('thêm/sửa dòng con khi tab cha là "foreign": bị từ chối riêng lệnh đó, các lệnh khác vẫn ghi, không kẹt cả lượt',()=>{
  seed3();data[T3]=[['Mục','Giá'],['x','1']];const keep=JSON.stringify(data[T3]);
  const r=post({ops:[op('add',V3,'v9',{row:vendorRow('v9','t1')}),op('update',V3,'v1',{fields:{'ID dịch vụ':'t2'}}),op('update',V3,'v1',{fields:{'Tên đơn vị':'Đổi'}}),op('add','Công việc','t9',{row:todoRow('t9','Mới')})]});
  assert.equal(r.ok,true,r.error);assert.deepEqual(r.results.map(x=>x.status),['rejected','rejected','ok','ok']);
  assert.match(r.results[0].error,/Loại dịch vụ/);assert.match(r.results[0].error,/tiêu đề/);
  assert.equal(JSON.stringify(data[T3]),keep);assert.ok(!(T3 in r.matrices));
  assert.equal(rows(V3).find(x=>x[0]==='v1')[2],'Đổi');assert.ok(!ids(V3).includes('v9'));
});

test('sửa cột cha của đơn vị sang dịch vụ khác; tab mới thiếu hẳn thì được tự tạo khi ghi',()=>{
  seed3();assert.deepEqual(post({ops:[op('update',V3,'v1',{fields:{'ID dịch vụ':'t2'}})]}).results.map(x=>x.status),['ok']);
  assert.equal(rows(V3).find(x=>x[0]==='v1')[1],'t2');
  reset();[T3,V3,I3].forEach(name=>{delete data[name];delete sheets[name]});
  const r=post({ops:[op('add',T3,'t1',{row:typeRow('t1')}),op('add',V3,'v1',{row:vendorRow('v1','t1')}),op('add',I3,'i1',{row:itemRow('i1','v1')})]});
  assert.deepEqual(r.results.map(x=>x.status),['ok','ok','ok']);
  for(const name of [T3,V3,I3])assert.deepEqual(data[name][0],schema.dataColumns[name],'dòng 1 = tiêu đề, không STT');
});

test('cùng một chuỗi lệnh 3 cấp: Code.gs và applyOps của web cho cùng kết quả (trạng thái từng lệnh và dữ liệu từng tab)',()=>{
  const list=[op('add',T3,'t1',{row:typeRow('t1')}),op('add',T3,'t2',{row:typeRow('t2','Trang trí',2)}),
    op('add',V3,'v1',{row:vendorRow('v1','t1')}),op('add',V3,'v2',{row:vendorRow('v2','t1',2)}),op('add',V3,'v3',{row:vendorRow('v3','t2')}),op('add',V3,'v0',{row:vendorRow('v0','khong-co')}),
    op('add',I3,'i1',{row:itemRow('i1','v1')}),op('add',I3,'i2',{row:itemRow('i2','v2')}),op('add',I3,'i3',{row:itemRow('i3','v3')}),op('add',I3,'i0',{row:itemRow('i0','v0')}),
    op('add',T3,'t1',{row:typeRow('t1','Ghi đè')}),op('update',V3,'v2',{fields:{'ID dịch vụ':'t2'}}),op('update',V3,'v1',{fields:{'ID dịch vụ':'khong-co'}}),
    op('delete',V3,'v3'),op('delete',T3,'t1'),op('delete',T3,'khong-co'),op('update',I3,'i2',{fields:{'Giá tiền (VND)':9}})];
  reset();
  const web=schema.applyOps(schema.rowsFor(base),list);
  const server=post({ops:list});assert.equal(server.ok,true,server.error);
  assert.deepEqual(server.results.map(r=>r.status),web.results.map(r=>r.status));
  for(const name of [T3,V3,I3])assert.deepEqual(rows(name),web.rows[name].map(r=>r.map(v=>v==null?'':v)),name);
  assert.deepEqual(ids(T3),['t2']);assert.deepEqual(ids(V3),['v2']);assert.deepEqual(ids(I3),['i2']);
});

test('tab cũ sai tiêu đề vẫn báo lỗi như trước',()=>{
  reset();data['Ngân sách'][0]=[...data['Ngân sách'][0]];data['Ngân sách'][0][2]='Tên khác';   // chép dòng tiêu đề: không sửa lên mảng dùng chung của sheet-schema
  const result=get();assert.equal(result.ok,false);assert.match(result.error,/Sai tiêu đề tab Ngân sách/);
});


// ---- Đọc theo danh sách tab (trường tùy chọn `tabs`) ----
const getTabs=tabs=>JSON.parse(context.doGet({parameter:{tabs}}).content);
// Ghi lại tab nào bị gọi getSheetByName, và mọi lần ghi (setValues, insertSheet, deleteRow) trong lúc chạy `fn`.
function spyBook(fn){
  const touched=[],writes=[],open=context.SpreadsheetApp.openById,realSheets={};
  context.SpreadsheetApp.openById=id=>{const book=open(id);return{
    getSheetByName:name=>{touched.push(name);const sheet=book.getSheetByName(name);if(!sheet)return sheet;
      return new Proxy(sheet,{get:(target,key)=>key==='deleteRow'?row=>{writes.push('deleteRow');return target.deleteRow(row)}
        :key==='getRange'?(...args)=>{const range=target.getRange(...args);return new Proxy(range,{get:(r,k)=>k==='setValues'?v=>{writes.push('setValues');return r.setValues(v)}:r[k].bind?r[k].bind(r):r[k]})}
        :typeof target[key]==='function'?target[key].bind(target):target[key]})},
    insertSheet:name=>{writes.push('insertSheet');return book.insertSheet(name)}}};
  try{fn()}finally{context.SpreadsheetApp.openById=open}
  return{touched,writes};
}
const shape=value=>JSON.parse(JSON.stringify(value));

test('GET không có tabs: đủ 14 tab, không có trường tabs; chuỗi rỗng hoặc tabs sai kiểu cũng vậy',()=>{
  reset();
  for(const result of [get(),getTabs(''),getTabs('   '),getTabs(undefined)]){assert.equal(result.ok,true);assert.equal(Object.keys(result.matrices).length,14);assert.ok(!('tabs' in result))}
});

test('GET ?tabs=Cài đặt,Công việc: đúng 2 tab, 12 tab kia không bị gọi getSheetByName; có tabs trong phản hồi',()=>{
  reset();let result;
  const spy=spyBook(()=>{result=getTabs('Cài đặt,Công việc')});
  assert.equal(result.ok,true);assert.deepEqual(shape(result.tabs),['Cài đặt','Công việc']);
  assert.deepEqual(Object.keys(result.matrices).sort(),['Công việc','Cài đặt'].sort());
  assert.deepEqual([...new Set(spy.touched)].sort(),['Công việc','Cài đặt'].sort(),'chỉ chạm hai tab');
  assert.match(context.doGet({parameter:{tabs:'Công việc',callback:'__sheet_cb_x1'}}).content,/^__sheet_cb_x1\(\{"ok":true,"tabs":\["Công việc"\]/,'JSONP vẫn chạy');
});

test('tabs: tên lạ bị bỏ qua, tên trùng gộp, khoảng trắng quanh tên được cắt, theo thứ tự NAMES; nhận cả mảng',()=>{
  reset();
  const result=getTabs(' Công việc , Tab lạ,Cài đặt,Công việc,, ');
  assert.equal(result.ok,true);assert.deepEqual(shape(result.tabs),['Cài đặt','Công việc']);
  assert.deepEqual(Object.keys(result.matrices).sort(),['Công việc','Cài đặt'].sort());
  const none=getTabs('Tab lạ');assert.equal(none.ok,true);assert.deepEqual(shape(none.tabs),[]);assert.deepEqual(none.matrices,{});
  assert.deepEqual(shape(vm.runInContext("requestedTabs_(['Ngân sách',' Cài đặt ',42,null,'Ngân sách'])",context)),['Cài đặt','Ngân sách']);
  assert.deepEqual(shape(vm.runInContext('requestedTabs_([])',context)),[]);
  for(const bad of ['undefined','null','7','({})','true','""'])assert.equal(vm.runInContext('requestedTabs_('+bad+')',context),null,bad);
});

test('tab tùy chọn có tiêu đề lạ: có trong tabs, không có trong matrices, không bị ghi',()=>{
  reset();data['Bàn tiệc']=[['Bàn','Khách'],['1','Anh Ba']];const before=JSON.stringify(data['Bàn tiệc']);
  let result;const spy=spyBook(()=>{result=getTabs('Bàn tiệc,Công việc')});
  assert.equal(result.ok,true);assert.deepEqual(shape(result.tabs),['Công việc','Bàn tiệc']);
  assert.deepEqual(Object.keys(result.matrices),['Công việc']);
  assert.equal(JSON.stringify(data['Bàn tiệc']),before);assert.deepEqual(spy.writes,[]);
});

test('thiếu tab Ngân sách: hỏi Công việc vẫn được; hỏi Ngân sách trả Thiếu tab',()=>{
  reset();delete sheets['Ngân sách'];
  const ok=getTabs('Công việc');assert.equal(ok.ok,true);assert.deepEqual(Object.keys(ok.matrices),['Công việc']);
  const bad=getTabs('Công việc,Ngân sách');assert.equal(bad.ok,false);assert.match(bad.error,/Thiếu tab Ngân sách/);
  assert.equal(get().ok,false,'không hỏi tab vẫn lỗi như cũ');
});

test('POST {ops}: trả 14 tab, không có tabs; POST {ops, tabs}: ghi đúng và chỉ trả tab nêu tên; tabs: [] trả matrices rỗng',()=>{
  reset();
  const all=post({ops:[op('add','Công việc','t1',{row:todoRow('t1','Việc 1')})]});
  assert.equal(Object.keys(all.matrices).length,14);assert.ok(!('tabs' in all));
  const some=post({ops:[op('add','Công việc','t2',{row:todoRow('t2','Việc 2')})],tabs:['Công việc','Tab lạ']});
  assert.deepEqual(some.results.map(r=>r.status),['ok']);assert.deepEqual(shape(some.tabs),['Công việc']);
  assert.deepEqual(Object.keys(some.matrices),['Công việc']);assert.deepEqual(some.matrices['Công việc'].slice(1).map(r=>r[1]),['t1','t2']);
  const none=post({ops:[op('add','Công việc','t3',{row:todoRow('t3','Việc 3')})],tabs:[]});
  assert.equal(none.ok,true);assert.deepEqual(none.results.map(r=>r.status),['ok']);assert.deepEqual(none.matrices,{});assert.deepEqual(shape(none.tabs),[]);
  assert.deepEqual(rows('Công việc').map(r=>r[0]),['t1','t2','t3'],'cả ba lệnh đã ghi');
});

test('POST tabs sai kiểu (số, đối tượng, null): xử lý như không truyền, vẫn ghi và trả 14 tab',()=>{
  reset();let i=0;
  for(const tabs of [7,{a:1},null,true]){
    const r=post({ops:[op('add','Công việc','k'+(++i),{row:todoRow('k'+i,'Việc '+i)})],tabs});
    assert.equal(r.ok,true,JSON.stringify(tabs));assert.deepEqual(r.results.map(x=>x.status),['ok']);
    assert.equal(Object.keys(r.matrices).length,14);assert.ok(!('tabs' in r));
  }
  assert.equal(rows('Công việc').length,4);
});

test('gửi lại cùng opId kèm tabs khác: vẫn là duplicate, không ghi lần hai',()=>{
  reset();const add=op('add','Công việc','t9',{row:todoRow('t9','Mới')});
  assert.deepEqual(post({ops:[add],tabs:['Công việc']}).results.map(r=>r.status),['ok']);
  const again=post({ops:[add],tabs:['Cài đặt']});
  assert.deepEqual(again.results.map(r=>r.status),['duplicate']);assert.deepEqual(Object.keys(again.matrices),['Cài đặt']);
  assert.deepEqual(rows('Công việc').map(r=>r[0]),['t9']);
});

test('GET (có hoặc không tabs) trên Sheet đủ tab không gọi setValues, insertSheet, deleteRow',()=>{
  reset();
  const spy=spyBook(()=>{get();getTabs('Công việc,Bàn tiệc,Chi tiết đơn vị')});
  assert.deepEqual(spy.writes,[]);
});

test('tên ngày (khóa dayName:...) ở tab Cài đặt: thêm, sửa, bỏ tên không cần đổi Code.gs',()=>{
  seeded();const KEY='dayName:2027-07-03',n=rows('Cài đặt').length;
  assert.deepEqual(post({ops:[op('add','Cài đặt',KEY,{row:[KEY,'Tiệc nhà gái']})]}).results.map(r=>r.status),['ok']);
  assert.equal(schema.parse(get().matrices,base).meta[KEY],'Tiệc nhà gái');
  assert.deepEqual(post({ops:[op('update','Cài đặt',KEY,{fields:{'Giá trị':''}})]}).results.map(r=>r.status),['ok']);
  assert.equal(schema.parse(get().matrices,base).meta[KEY],'');assert.equal(rows('Cài đặt').length,n+1);
});
