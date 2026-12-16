/* Lệnh thêm/sửa/xóa theo ID: sinh từ hai bản dữ liệu, gộp trong hàng đợi, áp lên dữ liệu Sheet. */
const test=require('node:test');
const assert=require('node:assert/strict');
const schema=require('../sheet-schema.js');
const {diffRows,compactOps,applyOps,stateFromRows,rowsFor}=schema;
const guest=(id,name,extra={})=>({id,name,phone:'',plus:0,rsvp:'pending',checkedCount:0,table:'',invited:false,note:'',...extra});
const todo=(id,title,status='open')=>({id,title,category:'Khác',priority:'normal',due:'',assignee:'',status,notes:'',origin:''});
const event=(id,tasks=[])=>({id,date:'2027-03-16',start:'09:00',end:'',title:'Sự kiện '+id,kind:'',venue:'',owner:'',status:'planned',notes:'',major:false,tasks});
const base=()=>({version:2,meta:{bride:'A',groom:'B',weddingDate:'2027-03-16',venue:'',tableSize:10,budgetTarget:''},
  schedule:[event('e1',[{id:'c1',title:'Đón khách',done:false}])],todos:[todo('t1','Việc 1'),todo('t2','Việc 2')],budget:[],
  guestGroups:[{id:'g1',name:'Nhà trai',guests:[guest('p1','An'),guest('p2','Bình')]},{id:'g2',name:'Nhà gái',guests:[]}],tables:[],seatRules:[],restaurants:[],restaurantServices:[],serviceTypes:[],vendors:[],vendorItems:[]});
const strip=ops=>ops.map(({opId,...op})=>op);
const diff=(a,b,opts)=>diffRows(rowsFor(a),rowsFor(b),opts);

test('không đổi gì → không có lệnh',()=>{assert.deepEqual(diff(base(),base()),[])});

test('rowsFor đổi ô thiếu (undefined) thành chuỗi rỗng; không sinh lệnh sửa rỗng',()=>{
  const old=base(),now=base();delete now.todos[0].notes;delete now.schedule[0].venue;delete now.budget;now.budget=[{id:'b1',name:'X',category:'Khác'}];old.budget=[{id:'b1',name:'X',category:'Khác',estimate:'',actual:'',paid:'',vendor:'',due:'',note:''}];
  assert.deepEqual(diff(old,now),[]);
  assert.ok(Object.values(rowsFor(now)).flat(2).every(v=>v!==undefined&&v!==null),'không còn ô undefined/null');
});

test('thêm, sửa, xóa một dòng theo ID',()=>{
  const after=base();after.todos.push(todo('t3','Việc 3'));after.todos[0].status='done';after.budget=[];after.todos.splice(1,1);
  const ops=diff(base(),after);
  assert.ok(ops.every(op=>typeof op.opId==='string'&&op.opId.length>=8));
  assert.equal(new Set(ops.map(op=>op.opId)).size,ops.length);
  assert.deepEqual(strip(ops),[
    {type:'update',tab:'Công việc',id:'t1',fields:{'Trạng thái':'done'}},
    {type:'add',tab:'Công việc',id:'t3',row:['t3','Việc 3','Khác','normal','','','open','','']},
    {type:'delete',tab:'Công việc',id:'t2'}]);
});

test('máy trống so với dữ liệu thật: chặn bằng allowDelete=false',()=>{
  const empty={...base(),schedule:[],todos:[],guestGroups:[]};
  assert.ok(diff(base(),empty).some(op=>op.type==='delete'));
  assert.deepEqual(diff(base(),empty,{allowDelete:false}),[]);
});

test('xóa dòng cha chỉ sinh lệnh xóa dòng cha (Sheet tự xóa dòng con)',()=>{
  const after=base();after.guestGroups.shift();after.schedule=[];
  assert.deepEqual(strip(diff(base(),after)).filter(op=>op.type==='delete'),[
    {type:'delete',tab:'Lịch trình',id:'e1'},{type:'delete',tab:'Nhóm khách',id:'g1'}]);
});

test('đổi thứ tự nhóm: chỉ cập nhật cột Thứ tự; đổi thứ tự dòng không sinh lệnh',()=>{
  const after=base();after.guestGroups.reverse();
  assert.deepEqual(strip(diff(base(),after)),[
    {type:'update',tab:'Nhóm khách',id:'g2',fields:{'Thứ tự':1}},{type:'update',tab:'Nhóm khách',id:'g1',fields:{'Thứ tự':2}}]);
  const todos=base();todos.todos.reverse();assert.deepEqual(diff(base(),todos),[]);
});

test('Cài đặt dùng Khóa làm ID; chuyển khách sang nhóm khác là sửa cột ID nhóm',()=>{
  const after=base();after.meta.venue='Sảnh A';after.guestGroups[1].guests.push(after.guestGroups[0].guests.pop());
  assert.deepEqual(strip(diff(base(),after)),[
    {type:'update',tab:'Cài đặt',id:'venue',fields:{'Giá trị':'Sảnh A'}},{type:'update',tab:'Khách mời',id:'p2',fields:{'ID nhóm':'g2'}}]);
});

test('addOnly chỉ sinh lệnh thêm',()=>{
  const after=base();after.todos[0].title='Khác';after.todos.push(todo('t9','Mới'));
  assert.deepEqual(strip(diff(base(),after,{addOnly:true})).map(op=>op.type+op.id),['addt9']);
});

test('compactOps gộp lệnh chưa gửi của cùng một dòng',()=>{
  const op=(type,id,more={})=>({opId:type+id+Math.random(),type,tab:'Công việc',id,...more});
  const row=['t3','Việc 3','Khác','normal','','','open','',''];
  let out=compactOps([op('add','t3',{row}),op('update','t3',{fields:{'Trạng thái':'done'}})]);
  assert.equal(out.length,1);assert.equal(out[0].type,'add');assert.equal(out[0].row[6],'done');
  assert.deepEqual(compactOps([op('add','t3',{row}),op('delete','t3')]),[]);
  out=compactOps([op('update','t1',{fields:{'Công việc':'X'}}),op('update','t1',{fields:{'Trạng thái':'done'}})]);
  assert.deepEqual(out.map(x=>x.fields),[{'Công việc':'X','Trạng thái':'done'}]);
  out=compactOps([op('update','t1',{fields:{'Công việc':'X'}}),op('delete','t1')]);
  assert.deepEqual(out.map(x=>x.type),['delete']);
  // Lệnh đã gửi (sent) có thể đã lên Sheet: không gộp vào nó.
  out=compactOps([op('add','t3',{row,sent:true}),op('delete','t3')]);
  assert.deepEqual(out.map(x=>x.type),['add','delete']);
  out=compactOps([op('update','t1',{fields:{a:1},sent:true}),op('update','t1',{fields:{b:2}})]);
  assert.equal(out.length,2);
  // Dòng khác tab cùng ID không bị gộp lẫn.
  assert.equal(compactOps([op('delete','x'),{...op('delete','x'),tab:'Ngân sách'}]).length,2);
});

test('applyOps theo đúng quy tắc của Code.gs',()=>{
  const rows=rowsFor(base());
  const ops=[
    {opId:'1',type:'add',tab:'Công việc',id:'t1',row:['t1','Ghi đè','Khác','normal','','','open','','']},
    {opId:'2',type:'update',tab:'Công việc',id:'khong-co',fields:{'Trạng thái':'done'}},
    {opId:'3',type:'delete',tab:'Nhóm khách',id:'g1'},
    {opId:'4',type:'add',tab:'Khách mời',id:'p9',row:['p9','g1','Mồ côi','',0,'pending',0,'',false,'']},
    {opId:'5',type:'delete',tab:'Ngân sách',id:'khong-co'},
    {opId:'6',type:'update',tab:'Công việc',id:'t2',fields:{'Trạng thái':'done'}}];
  const {rows:out,results}=applyOps(rows,ops);
  assert.deepEqual(results.map(r=>r.status),['exists','missing','ok','missing-parent','ok','ok']);
  assert.equal(out['Công việc'].length,2);assert.equal(out['Công việc'][0][1],'Việc 1','add trùng ID không ghi đè');assert.equal(out['Công việc'][1][6],'done');
  assert.deepEqual(out['Nhóm khách'].map(r=>r[0]),['g2']);assert.deepEqual(out['Khách mời'],[]);
  assert.equal(rows['Công việc'][0][1],'Việc 1','không sửa dữ liệu đầu vào');
  const back=stateFromRows(out,base());
  assert.deepEqual(back.guestGroups.map(g=>g.id),['g2']);assert.equal(back.todos[1].status,'done');
});

test('vòng diff → apply cho lại đúng dữ liệu sau khi sửa',()=>{
  const after=base();after.todos[1].title='Đổi tên';after.guestGroups[0].guests.push(guest('p3','Cường'));after.schedule[0].tasks=[];after.meta.venue='X';
  const {rows}=applyOps(rowsFor(base()),diff(base(),after));
  assert.deepEqual(JSON.parse(JSON.stringify(stateFromRows(rows,base()))),JSON.parse(JSON.stringify(after)));
});

test('compactOps: chuyển dòng con vừa thêm sang dòng cha vừa thêm → lệnh con đứng sau lệnh cha',()=>{
  const ops=[{opId:'a',type:'add',tab:'Khách mời',id:'p9',row:['p9','g1','X','',0,'pending',0,'',false,'']},
    {opId:'b',type:'add',tab:'Nhóm khách',id:'g5',row:['g5','Mới',3]},
    {opId:'c',type:'update',tab:'Khách mời',id:'p9',fields:{'ID nhóm':'g5'}}];
  const out=compactOps(ops);
  assert.deepEqual(out.map(o=>o.type+':'+o.id),['add:g5','add:p9']);assert.equal(out[1].row[1],'g5');
  const {results}=applyOps(rowsFor(base()),out);assert.ok(results.every(r=>r.status==='ok'));
});

test('compactOps: bỏ dòng cha chưa gửi thì bỏ luôn lệnh chưa gửi của dòng con',()=>{
  const ops=[{opId:'a',type:'add',tab:'Nhóm khách',id:'g5',row:['g5','Mới',3]},
    {opId:'b',type:'add',tab:'Khách mời',id:'p9',row:['p9','g5','X','',0,'pending',0,'',false,'']},
    {opId:'c',type:'update',tab:'Khách mời',id:'p9',fields:{'Họ tên':'Y'}},
    {opId:'d',type:'delete',tab:'Nhóm khách',id:'g5'}];
  assert.deepEqual(compactOps(ops),[]);
});

test('hai tab mới: add/update/delete theo ID; đổi thứ tự bàn chỉ sửa cột Thứ tự',()=>{
  const tb=(id,code)=>({id,code,capacity:'',side:'chung',location:'',note:''});
  const a=base();a.tables=[tb('x1','01'),tb('x2','02')];a.seatRules=[{id:'r1',a:'p1',b:'p2',kind:'cung'}];
  const b=structuredClone(a);b.tables.reverse();
  assert.deepEqual(strip(diff(a,b)),[{type:'update',tab:'Bàn tiệc',id:'x2',fields:{'Thứ tự':1}},{type:'update',tab:'Bàn tiệc',id:'x1',fields:{'Thứ tự':2}}]);
  const c=structuredClone(a);c.tables.push(tb('x3','03'));c.tables[0].capacity=12;c.seatRules=[{id:'r2',a:'p1',b:'p2',kind:'khac'}];
  assert.deepEqual(strip(diff(a,c)),[
    {type:'update',tab:'Bàn tiệc',id:'x1',fields:{'Sức chứa':12}},
    {type:'add',tab:'Bàn tiệc',id:'x3',row:['x3','03','','chung','','',3]},
    {type:'add',tab:'Ràng buộc chỗ ngồi',id:'r2',row:['r2','p1','p2','khac']},
    {type:'delete',tab:'Ràng buộc chỗ ngồi',id:'r1'}]);
});

test('nhà hàng: xóa cha chỉ sinh 1 lệnh xóa; thêm rồi xóa cha chưa gửi bỏ luôn dịch vụ con; missing-parent',()=>{
  const rest=(id)=>({id,side:'trai',name:'NH '+id,address:'',contact:'',phone:'',hall:'',tables:30,vat:10,chosen:false,note:''});
  const svc=(id,rid)=>({id,restaurantId:rid,name:'DV '+id,group:'',price:1000,unit:'ban',qty:'',selected:true,note:''});
  const a=base();a.restaurants=[rest('r1')];a.restaurantServices=[svc('s1','r1'),svc('s2','r1'),svc('s3','r1')];
  const b=structuredClone(a);b.restaurants=[];b.restaurantServices=[];
  assert.deepEqual(strip(diff(a,b)),[{type:'delete',tab:'Nhà hàng',id:'r1'}]);
  const ops=[{opId:'a',type:'add',tab:'Nhà hàng',id:'r9',row:['r9','trai','X','','','','','','',false,'',1]},
    {opId:'b',type:'add',tab:'Dịch vụ nhà hàng',id:'s9',row:['s9','r9','Y','',1,'ban','',true,'',1]},
    {opId:'c',type:'delete',tab:'Nhà hàng',id:'r9'}];
  assert.deepEqual(compactOps(ops),[]);
  const {results}=applyOps(rowsFor(base()),[{opId:'z',type:'add',tab:'Dịch vụ nhà hàng',id:'s1',row:['s1','khong-co','Y','',1,'ban','',true,'',1]}]);
  assert.equal(results[0].status,'missing-parent');
  const {rows}=applyOps(rowsFor(a),[{opId:'d',type:'delete',tab:'Nhà hàng',id:'r1'}]);assert.deepEqual(rows['Dịch vụ nhà hàng'],[]);
});
