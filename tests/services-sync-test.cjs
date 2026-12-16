/* So sánh dịch vụ: 3 tab mới (Loại dịch vụ → Đơn vị cung cấp → Chi tiết đơn vị), đọc/ghi, và hàng đợi lệnh 3 cấp. */
const test=require('node:test');
const assert=require('node:assert/strict');
const schema=require('../sheet-schema.js');
const {diffRows,compactOps,applyOps,stateFromRows,rowsFor,parse,matrixFor}=schema;
const T='Loại dịch vụ',V='Đơn vị cung cấp',I='Chi tiết đơn vị';
const type=(id,name,order)=>({id,name,note:'',order});
const vendor=(id,typeId,order,extra={})=>({id,typeId,name:'ĐV '+id,address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order,...extra});
const item=(id,vendorId,order,extra={})=>({id,vendorId,name:'Mục '+id,price:'',order,...extra});
const base=()=>({version:2,meta:{bride:'A',groom:'B',weddingDate:'2027-03-16',venue:'',tableSize:10,budgetTarget:''},schedule:[],todos:[],budget:[],
  guestGroups:[{id:'g1',name:'Nhà trai',guests:[{id:'p1',name:'An',phone:'',plus:0,rsvp:'pending',checkedCount:0,table:'',invited:false,note:''}]},{id:'g2',name:'Nhà gái',guests:[]}],
  tables:[],seatRules:[],restaurants:[],restaurantServices:[],
  serviceTypes:[type('t1','Chụp ảnh',1),type('t2','Trang trí',2)],
  vendors:[vendor('v1','t1',1,{total:5000000,chosen:true,rating:4,phone:'0901234567',link:'https://a.vn'}),vendor('v2','t1',2),vendor('v3','t2',1)],
  vendorItems:[item('i1','v1',1,{price:2000000}),item('i2','v1',2),item('i3','v3',1)]});
const strip=ops=>ops.map(({opId,...op})=>op);
const diff=(a,b,o)=>diffRows(rowsFor(a),rowsFor(b),o);
const plain=s=>JSON.parse(JSON.stringify(s));

test('schema: 3 tab mới là tab tùy chọn, cha trước con, cột đúng spec',()=>{
  assert.equal(schema.names.length,14);assert.deepEqual(schema.names.slice(-3),[T,V,I]);
  for(const t of [T,V,I])assert.ok(schema.optionalTabs.includes(t));
  assert.equal(schema.parents[V],T);assert.equal(schema.parents[I],V);
  assert.deepEqual(schema.dataColumns[T],['ID','Tên dịch vụ','Ghi chú','Thứ tự']);
  assert.deepEqual(schema.dataColumns[V],['ID','ID dịch vụ','Tên đơn vị','Địa chỉ','Số điện thoại','Link','Tổng tiền (VND)','Dự kiến chọn','Đánh giá','Ghi chú','Thứ tự']);
  assert.deepEqual(schema.dataColumns[I],['ID','ID đơn vị','Dịch vụ con','Giá tiền (VND)','Thứ tự']);
});

test('rowsFor → parse → rowsFor giữ nguyên, order lưu nguyên giá trị, không sinh lệnh giả',()=>{
  const s=base();s.serviceTypes[0].order=10;s.serviceTypes[1].order=20;s.vendors[1].order=7;
  const rows=rowsFor(s);
  assert.deepEqual(rows[T][0],['t1','Chụp ảnh','',10]);
  assert.deepEqual(rows[V][0],['v1','t1','ĐV v1','','0901234567','https://a.vn',5000000,true,4,'',1]);
  const back=parse(matrixFor(s),s);
  const byId=(a,b)=>a.id<b.id?-1:1;   // parse sắp toàn cục theo order; so theo ID cho khỏi lệ thuộc thứ tự giữa các cha
  assert.deepEqual(plain(back.serviceTypes).sort(byId),plain(s.serviceTypes).sort(byId));assert.deepEqual(plain(back.vendors).sort(byId),plain(s.vendors).sort(byId));assert.deepEqual(plain(back.vendorItems).sort(byId),plain(s.vendorItems).sort(byId));
  assert.deepEqual(rowsFor(back)[V].slice().sort(),rows[V].slice().sort());
  assert.deepEqual(diffRows(rows,rowsFor(back)),[]);
});

test('parse: thiếu 3 tab → rỗng; order trống/sai lấy i+1; sắp theo order; làm sạch giá trị',()=>{
  const s=base(),m=matrixFor(s);for(const t of [T,V,I])delete m[t];
  const e=parse(m,s);assert.deepEqual([e.serviceTypes,e.vendors,e.vendorItems],[[],[],[]]);
  const d=matrixFor(s);
  d[T]=[d[T][0],[1,'a','A','',''],[2,'b','B','','x'],[3,'c','C','',1]];
  assert.deepEqual(parse(d,s).serviceTypes.map(x=>[x.id,x.order]),[['a',1],['c',1],['b',2]],'order trống → 1, sai → 2; hòa giữ thứ tự dòng');
  // [STT, ID, ID dịch vụ, Tên, Địa chỉ, SĐT, Link, Tổng, Chọn, Đánh giá, Ghi chú, Thứ tự]
  d[T]=[d[T][0],[1,'a','A','',1]];
  d[V]=[d[V][0],[1,'x1','a','N1','','','',-5,false,9,'',2],[2,'x2','a','N2','','','',1000,true,3,'',1],[3,'x3','zzz','Mồ côi','','','',1,false,'','',3],[4,'x4','a','N4','','','','abc',false,2.5,'',4],[5,'x5','a','N5','','','',0,false,'5','',5],[6,'','a','Không ID','','','','',false,'','',6]];
  const v=parse(d,s).vendors;
  assert.deepEqual(v.map(x=>[x.id,x.total,x.rating,x.chosen]),[['x2',1000,3,true],['x1','','',false],['x4','',2.5,false],['x5',0,5,false]]);
  assert.strictEqual(v[0].phone,'');assert.equal(typeof v[0].link,'string');
});

test('parse: chi tiết mồ côi (kể cả khi đơn vị cha mồ côi) bị bỏ; giá âm hoặc chữ → trống',()=>{
  const s=base(),d=matrixFor(s);
  d[T]=[d[T][0],[1,'a','A','',1]];
  d[V]=[d[V][0],[1,'x1','a','N1','','','',1,false,'','',1],[2,'x2','zzz','N2','','','',1,false,'','',2]];
  d[I]=[d[I][0],[1,'y1','x1','Một',-1,1],[2,'y2','x1','Hai','abc',2],[3,'y3','x2','Mồ côi 1',5,3],[4,'y4','khong','Mồ côi 2',5,4],[5,'y5','x1','Năm',0,5]];
  assert.deepEqual(parse(d,s).vendorItems.map(x=>[x.id,x.price]),[['y1',''],['y2',''],['y5',0]]);
});

test('parse không sinh lệnh xóa cho dòng mồ côi (dòng bị bỏ khi hiển thị, không bị xóa trên Sheet)',()=>{
  const s=base(),d=matrixFor(s);
  d[I].push([9,'orphan','khong-co','X',1,9]);
  const seen=parse(d,s);
  const ops=diffRows(rowsFor(parse(d,s)),rowsFor(seen));
  assert.deepEqual(ops,[]);assert.ok(!rowsFor(seen)[I].some(r=>r[0]==='orphan'));
});

test('diffRows: xóa dịch vụ chỉ sinh 1 lệnh xóa; xóa đơn vị chỉ sinh 1 lệnh; sửa/xóa chi tiết đúng dòng',()=>{
  const a=base(),b=plain(a);b.serviceTypes=b.serviceTypes.filter(x=>x.id!=='t1');b.vendors=b.vendors.filter(x=>x.typeId!=='t1');b.vendorItems=b.vendorItems.filter(x=>x.vendorId==='v3');
  assert.deepEqual(strip(diff(a,b)),[{type:'delete',tab:T,id:'t1'}]);
  const c=plain(a);c.vendors=c.vendors.filter(x=>x.id!=='v1');c.vendorItems=c.vendorItems.filter(x=>x.vendorId!=='v1');
  assert.deepEqual(strip(diff(a,c)),[{type:'delete',tab:V,id:'v1'}]);
  const d=plain(a);d.vendorItems=d.vendorItems.filter(x=>x.id!=='i2');d.vendors[0].chosen=false;
  assert.deepEqual(strip(diff(a,d)),[{type:'update',tab:V,id:'v1',fields:{'Dự kiến chọn':false}},{type:'delete',tab:I,id:'i2'}]);
});

test('applyOps: xóa dịch vụ xóa cả đơn vị và chi tiết; xóa đơn vị xóa chi tiết của nó',()=>{
  const rows=rowsFor(base());
  let out=applyOps(rows,[{opId:'1',type:'delete',tab:T,id:'t1'}]);
  assert.deepEqual(out.rows[T].map(r=>r[0]),['t2']);assert.deepEqual(out.rows[V].map(r=>r[0]),['v3']);assert.deepEqual(out.rows[I].map(r=>r[0]),['i3']);
  out=applyOps(rows,[{opId:'1',type:'delete',tab:V,id:'v1'}]);
  assert.deepEqual(out.rows[V].map(r=>r[0]),['v2','v3']);assert.deepEqual(out.rows[I].map(r=>r[0]),['i3']);
  assert.equal(rows[I].length,3,'không sửa dữ liệu đầu vào');
});

test('compactOps: thêm dịch vụ, đơn vị, chi tiết rồi xóa dịch vụ khi chưa gửi → không còn lệnh nào',()=>{
  const ops=[{opId:'a',type:'add',tab:T,id:'t9',row:['t9','X','',3]},
    {opId:'b',type:'add',tab:V,id:'v9',row:['v9','t9','N','','','','',false,'','',1]},
    {opId:'c',type:'add',tab:I,id:'i9',row:['i9','v9','M','',1]},
    {opId:'d',type:'update',tab:I,id:'i9',fields:{'Giá tiền (VND)':5}},
    {opId:'e',type:'update',tab:V,id:'v9',fields:{'Ghi chú':'z'}},
    {opId:'f',type:'delete',tab:T,id:'t9'}];
  assert.deepEqual(compactOps(ops),[]);
});

test('compactOps: đơn vị mới thêm vào dịch vụ cũ rồi xóa đơn vị → bỏ luôn chi tiết chưa gửi, giữ lệnh khác',()=>{
  const ops=[{opId:'a',type:'add',tab:V,id:'v9',row:['v9','t1','N','','','','',false,'','',9]},
    {opId:'b',type:'add',tab:I,id:'i9',row:['i9','v9','M','',1]},
    {opId:'x',type:'update',tab:T,id:'t1',fields:{'Tên dịch vụ':'Đổi'}},
    {opId:'c',type:'delete',tab:V,id:'v9'}];
  assert.deepEqual(compactOps(ops).map(o=>o.opId),['x']);
});

test('compactOps: đổi dịch vụ của đơn vị vừa thêm → đơn vị dời xuống cuối KÈM chi tiết chưa gửi của nó, giữ thứ tự',()=>{
  const ops=[{opId:'a',type:'add',tab:V,id:'v9',row:['v9','t1','N','','','','',false,'','',9]},
    {opId:'b',type:'add',tab:I,id:'i9',row:['i9','v9','M1','',1]},
    {opId:'b2',type:'add',tab:I,id:'i8',row:['i8','v9','M2','',2]},
    {opId:'u',type:'update',tab:I,id:'i8',fields:{'Giá tiền (VND)':7}},
    {opId:'k',type:'add',tab:V,id:'v7',row:['v7','t1','Khác','','','','',false,'','',10]},
    {opId:'n',type:'add',tab:T,id:'t9',row:['t9','Mới','',3]},
    {opId:'m',type:'update',tab:V,id:'v9',fields:{'ID dịch vụ':'t9'}}];
  const out=compactOps(ops);
  assert.deepEqual(out.map(o=>o.type+':'+o.id),['add:v7','add:t9','add:v9','add:i9','add:i8']);
  assert.equal(out.find(o=>o.id==='v9').row[1],'t9');
  const {results}=applyOps(rowsFor(base()),out);assert.ok(results.every(r=>r.status==='ok'),JSON.stringify(results));
  const {rows}=applyOps(rowsFor(base()),out);assert.ok(rows[I].some(r=>r[0]==='i9'&&r[1]==='v9')&&rows[I].some(r=>r[0]==='i8'&&r[3]===7));
});

test('compactOps: update đổi cha không gộp vào update chưa gửi trước đó (lỗi có sẵn ở Khách mời)',()=>{
  const ops=[{opId:'a',type:'update',tab:'Khách mời',id:'p1',fields:{'Họ tên':'An A'}},
    {opId:'b',type:'add',tab:'Nhóm khách',id:'g3',row:['g3','Mới',3]},
    {opId:'c',type:'update',tab:'Khách mời',id:'p1',fields:{'ID nhóm':'g3'}}];
  const out=compactOps(ops);
  assert.deepEqual(out.map(o=>o.opId),['a','b','c']);
  const {rows,results}=applyOps(rowsFor(base()),out);
  assert.ok(results.every(r=>r.status==='ok'),JSON.stringify(results));
  const s=stateFromRows(rows,base());
  assert.deepEqual(s.guestGroups.find(g=>g.id==='g3').guests.map(p=>[p.id,p.name]),[['p1','An A']]);
  assert.deepEqual(s.guestGroups.find(g=>g.id==='g1').guests,[]);
  // Lệnh sửa thường (không đổi cha) vẫn gộp như cũ.
  const plainOps=[{opId:'a',type:'update',tab:'Khách mời',id:'p1',fields:{'Họ tên':'X'}},{opId:'b',type:'update',tab:'Khách mời',id:'p1',fields:{'Ghi chú':'Y'}}];
  assert.deepEqual(compactOps(plainOps).map(o=>o.fields),[{'Họ tên':'X','Ghi chú':'Y'}]);
});

test('compactOps: đổi cha rồi sửa tiếp → các lệnh sau gộp vào lệnh đổi cha, thứ tự đúng',()=>{
  const ops=[{opId:'a',type:'update',tab:V,id:'v1',fields:{'Ghi chú':'n'}},
    {opId:'b',type:'add',tab:T,id:'t9',row:['t9','Mới','',3]},
    {opId:'c',type:'update',tab:V,id:'v1',fields:{'ID dịch vụ':'t9'}},
    {opId:'d',type:'update',tab:V,id:'v1',fields:{'Tên đơn vị':'Z'}}];
  const out=compactOps(ops);assert.deepEqual(out.map(o=>o.opId),['a','b','c']);assert.deepEqual(out[2].fields,{'ID dịch vụ':'t9','Tên đơn vị':'Z'});
  const {rows,results}=applyOps(rowsFor(base()),out);assert.ok(results.every(r=>r.status==='ok'));
  assert.deepEqual(rows[V].find(r=>r[0]==='v1').slice(1,3),['t9','Z']);
});

test('vòng diff → compact → apply cho lại đúng dữ liệu (thêm dịch vụ + đơn vị + chi tiết, xóa dịch vụ cũ)',()=>{
  const a=base(),b=plain(a);
  b.serviceTypes.push(type('t3','Âm thanh',3));b.vendors.push(vendor('v4','t3',1,{total:3000000}));b.vendorItems.push(item('i4','v4',1,{price:1}));
  b.vendors.find(x=>x.id==='v2').typeId='t3';
  b.serviceTypes=b.serviceTypes.filter(x=>x.id!=='t2');b.vendors=b.vendors.filter(x=>x.id!=='v3');b.vendorItems=b.vendorItems.filter(x=>x.id!=='i3');
  const {rows}=applyOps(rowsFor(a),compactOps(diff(a,b)));
  const got=stateFromRows(rows,a);
  assert.deepEqual(plain(got.serviceTypes).map(x=>x.id).sort(),['t1','t3']);
  assert.deepEqual(plain(got.vendors).map(x=>[x.id,x.typeId]).sort(),[['v1','t1'],['v2','t3'],['v4','t3']]);
  assert.deepEqual(plain(got.vendorItems).map(x=>x.id).sort(),['i1','i2','i4']);
});

test('đánh giá: 1 đến 5, một chữ số thập phân; nhận dấu phẩy gõ tay trên Sheet; ngoài khoảng hoặc sai thì trống',()=>{
  for(const [raw,want] of [[4.6,4.6],['4.6',4.6],['4,6',4.6],[' 4,6 ',4.6],[5,5],[1,1],[4.64,4.6],['',''],[null,''],[true,''],[0.9,''],[5.1,''],['tốt',''],['2026-06-04','']])
    assert.equal(schema.rating(raw),want,String(raw));
});
test('addOnly (khôi phục bản sao): chỉ thêm, dòng mới theo thứ tự cha trước con',()=>{
  const a=base(),b=plain(a);b.serviceTypes.push(type('t3','Mới',3));b.vendors.push(vendor('v4','t3',1));b.vendorItems.push(item('i4','v4',1));
  const ops=diff(a,b,{addOnly:true});assert.deepEqual(strip(ops).map(o=>o.tab+':'+o.id),[T+':t3',V+':v4',I+':i4']);
  assert.ok(applyOps(rowsFor(a),ops).results.every(r=>r.status==='ok'));
});
