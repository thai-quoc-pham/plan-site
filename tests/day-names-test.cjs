/* Tên ngày ở tab Lịch trình: tên tự động, tên người dùng đặt, lưu từng ngày thành một dòng ở tab Cài đặt. */
const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('../day-names.js'),schema=require('../sheet-schema.js');
const ev=(id,date,title)=>({id,date,start:'08:00',end:'',title,kind:'',venue:'',owner:'',status:'planned',notes:'',major:false,tasks:[]});
const schedule=[ev('1','2027-03-28','Chuẩn bị lễ dạm ngõ'),ev('2','2027-04-10','Lễ ăn hỏi'),ev('3','2027-07-03','Ra nhà hàng'),ev('4','2027-07-09','Rước dâu'),ev('5','','Chưa rõ')];
const meta=extra=>({bride:'A',groom:'B',weddingDate:'2027-07-09',...extra});
const state=m=>({version:2,meta:m,schedule,todos:[],budget:[],guestGroups:[]});
const ops=(a,b)=>schema.diffRows(schema.rowsFor(state(a)),schema.rowsFor(state(b))).map(({opId,...o})=>o);
const KEY='dayName:2027-07-03';

test('chưa đặt tên: giữ cách đặt tên tự động',()=>{
  const label=d=>D.label(d,schedule,meta());
  assert.deepEqual(['2027-03-28','2027-04-10','2027-07-03','2027-07-09','2030-01-01'].map(label),['Dạm ngõ','Ăn hỏi','Sự kiện khác','Ngày cưới','Sự kiện khác']);
});
test('tên đã đặt thay tên tự động, kể cả ngày cưới; ô trống thì về tự động',()=>{
  assert.equal(D.label('2027-07-09',schedule,meta({'dayName:2027-07-09':'Lễ thành hôn'})),'Lễ thành hôn');
  assert.equal(D.label('2027-07-03',schedule,meta({[KEY]:'  '})),'Sự kiện khác');
});
test('danh sách ngày: không trùng, đã sắp xếp, bỏ mốc chưa có ngày',()=>{
  assert.deepEqual(D.dates([...schedule].reverse().concat(schedule)),['2027-03-28','2027-04-10','2027-07-03','2027-07-09']);
});
test('đặt tên: lần đầu là lệnh thêm, lần sau là lệnh sửa, bỏ tên là sửa thành trống (không xóa)',()=>{
  const a=meta(),b=D.apply(a,schedule,{'2027-07-03':' Tiệc   nhà gái '}),c=D.apply(b,schedule,{'2027-07-03':'Tiệc báo hỷ'}),d=D.apply(c,schedule,{'2027-07-03':''});
  assert.deepEqual(a,meta(),'không sửa meta cũ');
  assert.deepEqual(ops(a,b),[{type:'add',tab:'Cài đặt',id:KEY,row:[KEY,'Tiệc nhà gái']}]);
  assert.deepEqual(ops(b,c),[{type:'update',tab:'Cài đặt',id:KEY,fields:{'Giá trị':'Tiệc báo hỷ'}}]);
  assert.deepEqual(ops(c,d),[{type:'update',tab:'Cài đặt',id:KEY,fields:{'Giá trị':''}}]);
  assert.equal(D.label('2027-07-03',schedule,d),'Sự kiện khác');
});
test('không đổi, để trống hoặc gõ đúng tên tự động thì không tạo dòng nào',()=>{
  assert.deepEqual(D.apply(meta(),schedule,{'2027-03-28':'Dạm ngõ','2027-07-03':'','2027-07-09':'Ngày cưới'}),meta());
});
test('tên quá dài bị từ chối',()=>{
  assert.throws(()=>D.apply(meta(),schedule,{'2027-07-03':'a'.repeat(61)}),/60 ký tự/);
});
test('khôi phục: giữ tên đang có mà bản khôi phục không có, tên trong bản khôi phục được ưu tiên',()=>{
  const now=meta({[KEY]:'Mới','dayName:2027-03-28':'Giữ',venue:'x'});
  assert.deepEqual(D.keep(now,meta({[KEY]:'Cũ'})),meta({'dayName:2027-03-28':'Giữ',[KEY]:'Cũ'}));
});
test('sơ đồ Sheet: đọc khóa dayName hợp lệ, bỏ khóa lạ; tên chỉ có trên máy không bị coi là đã có trên Sheet',()=>{
  const m=schema.matrixFor(state(meta({[KEY]:'Tiệc'})));m['Cài đặt'].push([9,'dayName:abc','x'],[10,'la','y']);
  assert.deepEqual(schema.parse(m,state(meta({'dayName:2027-03-28':'Chỉ trên máy'}))).meta,meta({[KEY]:'Tiệc'}));
});

test('cảnh báo sắp tới: từ 7 ngày trước đến hết ngày đó, mỗi ngày một cảnh báo, gần nhất trước',()=>{
  const near=(today,s=schedule,m=meta())=>D.upcoming(s,m,today).map(x=>[x.date,x.days,x.text]);
  assert.deepEqual(near('2027-03-20'),[],'còn 8 ngày: chưa hiện');
  assert.deepEqual(near('2027-03-21'),[['2027-03-28',7,'Còn 7 ngày nữa đến Dạm ngõ']]);
  assert.deepEqual(near('2027-03-28'),[['2027-03-28',0,'Hôm nay là ngày Dạm ngõ']]);
  assert.deepEqual(near('2027-03-29'),[],'qua ngày: tự ẩn');
  assert.deepEqual(near('2027-07-02',schedule,meta({[KEY]:'Tiệc nhà gái'})),[['2027-07-03',1,'Còn 1 ngày nữa đến Tiệc nhà gái'],['2027-07-09',7,'Còn 7 ngày nữa đến Ngày cưới']]);
  assert.deepEqual(near('2027-07-09'),[['2027-07-09',0,'Hôm nay là Ngày cưới']],'tên đã có chữ "ngày" thì không lặp');
  const many=Array.from({length:8},(_,i)=>ev('m'+i,`2028-02-${26+i>29?'':26+i}`,'x')).filter(x=>x.date.length===10).concat([1,2,3,4].map(i=>ev('n'+i,'2028-03-0'+i,'x')));
  assert.equal(near('2028-02-26',many).length,8,'không giới hạn số cảnh báo, đếm đúng qua tháng nhuận');
});
