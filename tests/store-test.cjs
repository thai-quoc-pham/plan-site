/* SheetStore với server giả áp lệnh như Code.gs (applyOps + nhớ opId). Đồng hồ giả: không có hẹn giờ thật. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const schema=require('../sheet-schema.js');
const OPS_KEY='wedding-planner-sheet-ops-v1',OLD_KEY='wedding-planner-sheet-pending-v1';
const URL_='https://script.google.com/macros/s/test/exec';
const memory=new Map(),timers=new Map(),fetches=[];
let timerId=0;
const root={SheetSchema:schema,SHEET_CONFIG:{webAppUrl:URL_},navigator:{onLine:true},
  localStorage:{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)},
  setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId},clearTimeout:id=>{timers.delete(id)},
  fetch:async(url,options)=>{fetches.push({url,options});return {ok:true,status:200,json:async()=>({ok:true})}}};
vm.runInNewContext(fs.readFileSync('sheet-sync.js','utf8'),{window:root});

const todo=(id,title,status='open')=>({id,title,category:'Khác',priority:'normal',due:'',assignee:'',status,notes:'',origin:''});
const base=()=>({version:2,meta:{bride:'A',groom:'B',weddingDate:'2027-03-16',venue:'',tableSize:10,budgetTarget:''},schedule:[],todos:[todo('t1','Việc 1'),todo('t2','Việc 2')],budget:[],guestGroups:[{id:'g1',name:'Nhà trai',guests:[]}]});
const empty=()=>({version:2,meta:{bride:'',groom:'',weddingDate:'',venue:'',tableSize:10,budgetTarget:''},schedule:[],todos:[],budget:[],guestGroups:[]});
const netError=()=>Object.assign(new TypeError('Failed to fetch'),{transient:true});
let srv,local,notices,remotes,infos;
const NEW_TABS=['Bàn tiệc','Ràng buộc chỗ ngồi','Loại dịch vụ','Đơn vị cung cấp','Chi tiết đơn vị'];
// Code.gs cũ chỉ trả 7 tab: bỏ hai tab mới khỏi matrices khi srv.oldCodeGs.
const matricesOut=()=>{const m=schema.matrixFor(schema.stateFromRows(srv.rows,base()));if(srv.oldCodeGs)NEW_TABS.forEach(t=>delete m[t]);(srv.missingTabs||[]).forEach(t=>delete m[t]);return m};
function serverPost({ops}){
  srv.bodies.push(ops);
  const fresh=ops.filter(op=>!srv.cache.has(op.opId));
  const {rows,results}=schema.applyOps(srv.rows,fresh);
  srv.rows=rows;ops.forEach(op=>srv.cache.add(op.opId));
  const status=new Map(results.map(r=>[r.opId,r.status]));
  return {ok:true,results:ops.map(op=>({opId:op.opId,status:status.get(op.opId)||'duplicate'})),matrices:matricesOut()};
}
async function call(method,body){
  await null;
  if(method==='GET'){srv.gets++;return {ok:true,matrices:matricesOut()}}
  srv.posts++;body=JSON.parse(JSON.stringify(body));
  const hook=srv.hook;srv.hook=null;hook?.();
  if(srv.failBefore>0){srv.failBefore--;throw netError()}
  if(srv.reply){const reply=srv.reply;srv.reply=null;return reply}
  const result=serverPost(body);
  if(srv.failAfter){srv.failAfter=false;throw netError()}
  return result;
}
function make(){
  const store=new root.SheetStore((m,e)=>notices.push([m,e]),()=>local,{onRemote:(state,list,info)=>{remotes.push(list);infos.push(info);local=state}});
  store.call=call;return store;
}
async function setup({sheet=base(),mine=sheet,before}={}){
  memory.clear();timers.clear();fetches.length=0;
  srv={rows:schema.rowsFor(sheet),gets:0,posts:0,failBefore:0,cache:new Set(),bodies:[]};local=JSON.parse(JSON.stringify(mine));notices=[];remotes=[];infos=[];
  before?.();
  const store=make();local=await store.connect(local);srv.gets=0;return store;
}
const last=()=>notices.at(-1);
const timerMs=store=>timers.get(store.timer)?.ms;
const queued=()=>JSON.parse(memory.get(OPS_KEY)||'[]');
const edit=(store,change)=>{const before=schema.rowsFor(local);change(local);store.enqueue(schema.diffRows(before,schema.rowsFor(local)))};
const sheetTodos=()=>srv.rows['Công việc'].map(r=>r[0]+':'+r[1]+':'+r[6]);

test('1. tải Sheet: 1 GET, dữ liệu máy (kể cả trống) không được gửi lên',async()=>{
  const s=await setup({mine:empty()});
  assert.equal(srv.posts,0);assert.deepEqual(local.todos.map(t=>t.id),['t1','t2']);
  await s.flush();assert.equal(srv.posts,0);assert.equal(s.pendingCount(),0);
  assert.equal(last()[0],'✓ Đã tải Google Sheets');
});

test('2. sửa một dòng: hẹn 450 ms, 1 POST chỉ có lệnh của dòng đó, xác nhận bằng phản hồi',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos[0].status='done'});
  assert.equal(timerMs(s),450);assert.match(last()[0],/Chưa đồng bộ: 1 thay đổi/);
  await s.flush();
  assert.equal(srv.posts,1);assert.equal(srv.gets,0);
  assert.deepEqual(srv.bodies[0].map(op=>[op.type,op.id,op.fields]),[['update','t1',{'Trạng thái':'done'}]]);
  assert.ok(srv.bodies[0].every(op=>!('sent' in op)),'không gửi cờ nội bộ');
  assert.deepEqual(sheetTodos(),['t1:Việc 1:done','t2:Việc 2:open']);
  assert.deepEqual(queued(),[]);assert.equal(remotes.length,1);assert.match(last()[0],/✓ Đã đồng bộ lúc \d\d:\d\d/);
});

test('3. sửa tiếp trong lúc đang gửi: lệnh mới được gửi lượt sau, hiển thị giữ cả hai',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos[0].title='A'});
  srv.hook=()=>edit(s,st=>{st.todos[1].title='B'});
  await s.flush();
  assert.equal(srv.posts,2);assert.deepEqual(sheetTodos(),['t1:A:open','t2:B:open']);
  assert.deepEqual(local.todos.map(t=>t.title),['A','B']);assert.deepEqual(queued(),[]);
});

test('4. lệnh chưa gửi hiện trên dữ liệu tải từ Sheet',async()=>{
  const s=await setup({before:()=>memory.set(OPS_KEY,JSON.stringify([{opId:'x1',type:'add',tab:'Công việc',id:'t9',row:['t9','Chờ gửi','Khác','normal','','','open','','']}]))});
  assert.deepEqual(local.todos.map(t=>t.id),['t1','t2','t9']);assert.equal(srv.posts,0);
  assert.equal(s.pendingCount(),1);
});

test('5. dòng đã bị xóa trên Sheet: bỏ lệnh sửa, báo người dùng',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos[1].title='Sửa'});
  srv.rows['Công việc']=srv.rows['Công việc'].slice(0,1);
  await s.flush();
  assert.deepEqual(sheetTodos(),['t1:Việc 1:open']);assert.deepEqual(queued(),[]);
  assert.match(remotes[0][0],/Công việc.*đã bị xóa trên Google Sheets/);
  assert.deepEqual(local.todos.map(t=>t.id),['t1']);
});

test('6. mất mạng: giữ lệnh, thử lại 2 s; Sheet đã ghi nhưng mất phản hồi thì không ghi lần hai',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos.push(todo('t3','Mới'))});
  srv.failBefore=1;await s.flush();
  assert.equal(timerMs(s),2000);assert.match(last()[0],/thử lại sau 2 giây/);assert.equal(last()[1],true);
  assert.equal(queued().length,1);assert.equal(queued()[0].sent,true);
  srv.failAfter=true;await s.flush();
  assert.equal(timerMs(s),5000);assert.deepEqual(sheetTodos().map(x=>x.split(':')[0]),['t1','t2','t3']);
  // xóa dòng vừa thêm khi lệnh thêm đã gửi: không gộp (lệnh thêm có thể đã lên Sheet)
  edit(s,st=>{st.todos.pop()});assert.deepEqual(queued().map(op=>op.type),['add','delete']);
  await s.flush();
  assert.deepEqual(srv.bodies.at(-1).length,2);assert.deepEqual(sheetTodos().map(x=>x.split(':')[0]),['t1','t2']);
  assert.deepEqual(queued(),[]);
});

test('7. thêm rồi xóa trước khi gửi: không gửi gì',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos.push(todo('t3','Mới'))});edit(s,st=>{st.todos.pop()});
  assert.equal(s.pendingCount(),0);await s.flush();assert.equal(srv.posts,0);
});

test('8. Code.gs cũ: báo cần triển khai lại, giữ lệnh, không tự thử lại',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos[0].title='X'});
  srv.reply={ok:false,error:'Tên tab không hợp lệ.'};await s.flush();
  assert.match(last()[0],/triển khai lại Apps Script/);assert.equal(last()[1],true);assert.equal(s.timer,null);assert.equal(queued().length,1);
  edit(s,st=>{st.todos[0].title='Y'});srv.reply={ok:true};timers.clear();await s.flush();
  assert.match(last()[0],/triển khai lại Apps Script/);assert.equal(queued().length,2);
  s.discardPending();assert.deepEqual(queued(),[]);assert.equal(s.pendingCount(),0);
});

test('9. nhiều lệnh: chia lượt tối đa 200 lệnh',async()=>{
  const s=await setup();
  edit(s,st=>{for(let i=0;i<450;i++)st.todos.push(todo('n'+i,'Việc '+i))});
  await s.flush();
  assert.deepEqual(srv.bodies.map(b=>b.length),[200,200,50]);assert.equal(srv.rows['Công việc'].length,452);
});

test('9b. một lượt gửi không quá 50 lệnh xóa (giới hạn của Code.gs)',async()=>{
  const sheet=base();sheet.todos=Array.from({length:60},(_,i)=>todo('d'+i,'Việc '+i));
  const s=await setup({sheet});
  for(let i=0;i<60;i++)edit(s,st=>{st.todos.shift()});
  await s.flush();
  assert.ok(srv.bodies.every(b=>b.filter(op=>op.type==='delete').length<=50));assert.equal(srv.rows['Công việc'].length,0);assert.deepEqual(queued(),[]);
});

test('10. ngoại tuyến: không gửi, báo chờ gửi',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos[0].title='X'});
  root.navigator.onLine=false;try{await s.flush()}finally{root.navigator.onLine=true}
  assert.equal(srv.posts,0);assert.match(last()[0],/ngoại tuyến/);assert.equal(queued().length,1);
});

test('11. rời trang: gửi keepalive ≤ 60 KB, giữ lệnh để lần sau gửi lại',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos[0].title='X'});
  s.flushOnExit();
  const sent=fetches.at(-1);assert.equal(sent.options.keepalive,true);
  assert.deepEqual(JSON.parse(sent.options.body).ops.map(op=>op.id),['t1']);
  assert.equal(queued().length,1);assert.equal(queued()[0].sent,true);
  fetches.length=0;edit(s,st=>{st.todos.push(...Array.from({length:600},(_,i)=>todo('big'+i,'x'.repeat(200))))});
  s.flushOnExit();assert.ok(fetches.at(-1).options.body.length<=60000);
});

test('12. tab khác thêm lệnh vào hàng đợi chung: tab đồng bộ gửi luôn',async()=>{
  const s=await setup();
  root.SheetStore.append(root.localStorage,[{opId:'f1',type:'update',tab:'Công việc',id:'t2',fields:{'Công việc':'Từ tab khác'}}]);
  s.kick();assert.equal(timerMs(s),450);await s.flush();
  assert.deepEqual(sheetTodos(),['t1:Việc 1:open','t2:Từ tab khác:open']);
});

test('13. hàng đợi bản cũ: chuyển tab có baseline thành lệnh thêm/sửa, không bao giờ sinh lệnh xóa',async()=>{
  const sheet=base();sheet.todos.push(todo('t3','Việc 3'));
  const rows=schema.rowsFor(sheet),baseline=Object.fromEntries(schema.names.map(n=>[n,JSON.stringify(rows[n])]));
  const mine=JSON.parse(JSON.stringify(sheet));mine.todos=[todo('t9','Thêm khi chưa gửi')];mine.guestGroups[0].name='Đổi tên';
  const s=await setup({sheet,mine,before:()=>memory.set(OLD_KEY,JSON.stringify({pending:['Công việc','Nhóm khách','Ngân sách'],baseline,revisions:{}}))});
  assert.equal(memory.has(OLD_KEY),false);
  assert.deepEqual(queued().map(op=>op.type+':'+op.id),['add:t9','update:g1']);
  assert.match(root.SheetStore.migrationNotice,/xóa/);root.SheetStore.migrationNotice=null;
  await s.flush();assert.deepEqual(srv.rows['Công việc'].map(r=>r[0]),['t1','t2','t3','t9']);assert.equal(srv.rows['Nhóm khách'][0][1],'Đổi tên');
});

test('13b. lỗi cũ: máy trống + hàng đợi cũ đủ 7 tab, mỗi tab ít dòng → Sheet giữ nguyên',async()=>{
  const sheet=base();sheet.budget=[{id:'b1',name:'Nhà hàng',category:'Khác',estimate:1,actual:'',paid:'',vendor:'',due:'',note:''}];
  const rows=schema.rowsFor(sheet),baseline=Object.fromEntries(schema.names.map(n=>[n,JSON.stringify(rows[n])]));
  await setup({sheet,mine:empty(),before:()=>memory.set(OLD_KEY,JSON.stringify({pending:schema.names,baseline,revisions:{}}))});
  assert.deepEqual(queued().filter(op=>op.type==='delete'),[]);
  assert.deepEqual(srv.rows,rows);
});

const plain=value=>JSON.parse(JSON.stringify(value));   // object tạo trong vm thuộc realm khác
const replyWith=statuses=>{const ops=queued();srv.reply={ok:true,results:ops.map((op,i)=>({opId:op.opId,status:statuses[i],...(statuses[i]==='rejected'?{error:'Một ô có quá nhiều ký tự.'}:{})})),
  matrices:schema.matrixFor(schema.stateFromRows(srv.rows,base()))}};

test('15. lệnh bị Sheets từ chối: bỏ khỏi hàng đợi, báo kèm lý do, báo số lệnh bị từ chối',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos[0].notes='x'.repeat(10001);st.todos[1].title='Sửa'});
  replyWith(['rejected','ok']);await s.flush();
  assert.deepEqual(queued(),[]);
  assert.match(remotes.at(-1).join(' '),/Công việc.*bị Google Sheets từ chối.*Một ô có quá nhiều ký tự/);
  assert.deepEqual(plain(infos.at(-1)),{rejected:1});assert.match(last()[0],/Đã đồng bộ/);
});

test('16. exists (lệnh thêm gửi lại): không báo gì',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos.push(todo('t3','Mới'))});
  replyWith(['exists']);await s.flush();
  assert.deepEqual(queued(),[]);assert.deepEqual(plain(remotes.at(-1)),[]);assert.deepEqual(plain(infos.at(-1)),{rejected:0});
});

test('14. chưa cấu hình URL: lưu lệnh trên máy, báo chưa triển khai',async()=>{
  const s=await setup();s.connected=false;root.SHEET_CONFIG.webAppUrl='';
  try{edit(s,st=>{st.todos[0].title='X'})}finally{root.SHEET_CONFIG.webAppUrl=URL_}
  assert.match(last()[0],/Chưa triển khai Apps Script/);assert.equal(queued().length,1);
});

const HOLD='Thay đổi về bàn tiệc, nhà hàng hoặc so sánh dịch vụ chưa lưu được lên Google Sheets: cần dán Code.gs mới và triển khai Phiên bản mới.';
const tableOp=(id,opId='h'+id)=>({opId,type:'add',tab:'Bàn tiệc',id,row:[id,'B'+id,10,'chung','','',1]});
const todoOp=(id,opId='k'+id)=>({opId,type:'add',tab:'Công việc',id,row:[id,'Mới '+id,'Khác','normal','','','open','','']});
const seed=ops=>memory.set(OPS_KEY,JSON.stringify(ops));

test('17. Code.gs cũ (thiếu tab Bàn tiệc): lệnh Bàn tiệc đứng trước vẫn ở hàng đợi, lệnh khác được gửi, trạng thái cuối là HOLD',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true;seed([tableOp('b1'),todoOp('t9')])}});
  assert.equal(s.heldCount(),1);assert.equal(s.sendableCount(),1);
  await s.flush();
  assert.equal(srv.posts,1);assert.deepEqual(srv.bodies[0].map(op=>op.tab),['Công việc']);
  assert.deepEqual(queued().map(op=>op.tab),['Bàn tiệc']);
  assert.deepEqual(last(),[HOLD,true]);
});

test('18. chỉ còn lệnh bị giữ: flush không gọi POST, kick không hẹn giờ, báo HOLD',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true;seed([tableOp('b1')])}});
  assert.deepEqual(last(),[HOLD,true]);
  await s.flush();assert.equal(srv.posts,0);
  s.kick();assert.equal(s.timer,null);assert.deepEqual(last(),[HOLD,true]);
  assert.equal(s.sendableCount(),0);assert.equal(s.pendingCount(),1);
});

test('19. Code.gs mới trả đủ tab: lệnh bị giữ được gửi, hàng đợi rỗng',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true;seed([tableOp('b1')])}});
  assert.equal(srv.posts,0);
  srv.oldCodeGs=false;
  local=await s.connect();
  assert.equal(s.heldCount(),0);await s.flush();
  assert.equal(srv.posts,1);assert.deepEqual(srv.bodies[0].map(op=>op.tab),['Bàn tiệc']);assert.deepEqual(queued(),[]);
});

test('20. view vẫn hiện bàn từ lệnh bị giữ; flushOnExit không gửi lệnh bị giữ',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true;seed([tableOp('b1')])}});
  assert.deepEqual(s.view().tables.map(t=>t.id),['b1']);
  s.flushOnExit();assert.equal(fetches.length,0);
  seed([tableOp('b1'),todoOp('t9')]);s.flushOnExit();
  assert.equal(fetches.length,1);assert.deepEqual(JSON.parse(fetches[0].options.body).ops.map(op=>op.tab),['Công việc']);
});

test('21. hiện số chờ gửi chỉ đếm lệnh gửi được',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true}});
  s.enqueue([tableOp('b1'),todoOp('t9')]);
  assert.match(last()[0],/Chưa đồng bộ: 1 thay đổi/);
});

test('22. triển khai lại Code.gs khi chỉ còn lệnh bị giữ: retryNow tải lại Sheet (GET) rồi gửi lệnh, hàng đợi rỗng',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true;seed([tableOp('b1')])}});
  assert.deepEqual(last(),[HOLD,true]);assert.equal(srv.posts,0);
  srv.oldCodeGs=false;   // người dùng dán Code.gs mới và triển khai Phiên bản mới
  await s.retryNow();
  assert.equal(srv.gets,1);assert.equal(srv.posts,1);assert.deepEqual(srv.bodies[0].map(op=>op.tab),['Bàn tiệc']);
  assert.deepEqual(queued(),[]);assert.equal(s.heldCount(),0);assert.ok(remotes.length>=1,'giao diện nhận bản Sheet mới');
  assert.match(last()[0],/✓ Đã đồng bộ lúc/);assert.equal(last()[1],false);
});

test('23. chỉ còn lệnh bị giữ, Code.gs vẫn cũ: retryNow tải lại 1 lần, không POST, vẫn báo HOLD; GET lỗi mạng thì hẹn thử lại',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true;seed([tableOp('b1')])}});
  await s.retryNow();
  assert.equal(srv.gets,1);assert.equal(srv.posts,0);assert.deepEqual(last(),[HOLD,true]);assert.equal(queued().length,1);
  const call0=s.call;let failed=0;s.call=async(m,b)=>{if(m==='GET'&&!failed++)throw netError();return call0(m,b)};
  await s.retryNow();
  assert.equal(timerMs(s),2000);assert.match(last()[0],/Mất kết nối · thử lại sau 2 giây · chờ gửi 1 thay đổi/);
  srv.oldCodeGs=false;
  const t=timers.get(s.timer);timers.delete(s.timer);t.fn();await new Promise(r=>setTimeout(r,0));await new Promise(r=>setTimeout(r,0));
  assert.equal(srv.posts,1);assert.deepEqual(queued(),[]);
});

// ---- So sánh dịch vụ (3 cấp) ----
const T3='Loại dịch vụ',V3='Đơn vị cung cấp',I3='Chi tiết đơn vị';
const withTypes=()=>({...base(),serviceTypes:[{id:'t1',name:'Chụp ảnh',note:'',order:1}],vendors:[{id:'v1',typeId:'t1',name:'Studio',address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:1}],vendorItems:[]});
const vendorAdd=(id,typeId,opId='w'+id)=>({opId,type:'add',tab:V3,id,row:[id,typeId,'ĐV '+id,'','','','',false,'','',2]});
const typeAdd=(id,opId='y'+id)=>({opId,type:'add',tab:T3,id,row:[id,'Dịch vụ '+id,'',2]});

test('S1. Code.gs cũ (chưa có 3 tab dịch vụ): lệnh của 3 tab bị giữ trong hàng đợi, lệnh khác được gửi, báo đúng cho cả tab mới',async()=>{
  const s=await setup({before:()=>{srv.oldCodeGs=true;seed([typeAdd('t9'),vendorAdd('v9','t9'),todoOp('t9','k9')])}});
  assert.equal(s.heldCount(),2);assert.equal(s.sendableCount(),1);
  await s.flush();
  assert.deepEqual(srv.bodies[0].map(op=>op.tab),['Công việc']);assert.deepEqual(queued().map(op=>op.tab),[T3,V3]);
  assert.deepEqual(last(),[HOLD,true]);assert.match(HOLD,/dịch vụ/);
});

test('S2. tab cha vắng trên Sheet (tiêu đề lạ) nhưng tab con có: lệnh thêm/đổi cha của dòng con được giữ, không bị từ chối rồi mất',async()=>{
  const s=await setup({sheet:withTypes(),before:()=>{srv.missingTabs=[T3];seed([vendorAdd('v9','t1')])}});
  assert.equal(s.heldCount(),1);await s.flush();assert.equal(srv.posts,0);assert.deepEqual(queued().map(op=>op.id),['v9']);
  const del={opId:'d1',type:'delete',tab:V3,id:'v1'};seed([del]);assert.equal(s.heldCount(),0,'lệnh xóa không cần tab cha');
});

test('S3. dòng cha bị xóa trên máy khác (missing-parent): báo là bản sao đã được lưu trước khi bỏ, tính vào số lệnh bị bỏ để app lưu bản sao',async()=>{
  const s=await setup({sheet:withTypes(),mine:withTypes()});
  edit(s,st=>{st.vendors.push({id:'v9',typeId:'t1',name:'Mới',address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:2})});
  srv.rows[T3]=[];srv.rows[V3]=[];   // dịch vụ bị xóa trên máy khác
  await s.flush();
  assert.deepEqual(queued(),[]);
  assert.match(remotes.at(-1).join(' '),/Đơn vị cung cấp.*đã bị xóa.*bản sao trong Cài đặt/);
  assert.deepEqual(plain(infos.at(-1)),{rejected:1},'app dựa vào số này để lưu bản sao trước khi bỏ');
});
