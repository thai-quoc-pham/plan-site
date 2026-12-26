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
const root={SheetSchema:schema,WeddingTabData:require('../tab-data.js'),SHEET_CONFIG:{webAppUrl:URL_},navigator:{onLine:true},
  localStorage:{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key),get length(){return memory.size},key:i=>[...memory.keys()][i]??null},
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
// Code.gs mới: có `tabs` thì chỉ trả các tab đó và thêm trường `tabs` vào phản hồi; Code.gs cũ (srv.oldCodeGs) bỏ qua `tabs`, trả mọi tab nó có, không có trường `tabs`.
const matricesOut=tabs=>{const m=schema.matrixFor(schema.stateFromRows(srv.rows,base()));if(srv.oldCodeGs)NEW_TABS.forEach(t=>delete m[t]);(srv.missingTabs||[]).forEach(t=>delete m[t]);
  return !srv.oldCodeGs&&Array.isArray(tabs)?Object.fromEntries(Object.entries(m).filter(([t])=>tabs.includes(t))):m};
const tabsField=tabs=>!srv.oldCodeGs&&Array.isArray(tabs)?{tabs:tabs.filter(t=>schema.names.includes(t))}:{};
function serverPost({ops,tabs}){
  srv.bodies.push(ops);srv.postTabs.push(tabs);srv.log.push('POST');
  const fresh=ops.filter(op=>!srv.cache.has(op.opId));
  const {rows,results}=schema.applyOps(srv.rows,fresh);
  srv.rows=rows;ops.forEach(op=>srv.cache.add(op.opId));
  const status=new Map(results.map(r=>[r.opId,r.status]));
  return {ok:true,results:ops.map(op=>({opId:op.opId,status:status.get(op.opId)||'duplicate'})),...tabsField(tabs),matrices:matricesOut(tabs)};
}
async function call(method,body,tabs){
  await null;
  if(method==='GET'){
    srv.gets++;srv.getTabs.push(tabs?JSON.parse(JSON.stringify(tabs)):null);srv.log.push('GET');
    if(srv.gateGet)await srv.gateGet.p;
    if(srv.failGets>0){srv.failGets--;throw netError()}
    return {ok:true,...tabsField(tabs),matrices:matricesOut(tabs)};
  }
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
const newSrv=sheet=>{srv={rows:schema.rowsFor(sheet),gets:0,posts:0,failBefore:0,failGets:0,cache:new Set(),bodies:[],postTabs:[],getTabs:[],log:[]}};
async function setup({sheet=base(),mine=sheet,before}={}){
  memory.clear();timers.clear();fetches.length=0;
  newSrv(sheet);local=JSON.parse(JSON.stringify(mine));notices=[];remotes=[];infos=[];
  before?.();
  const store=make();local=await store.connect(local);srv.gets=0;srv.getTabs=[];srv.log=[];return store;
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
  assert.deepEqual([...s.ops()].map(op=>op.type+':'+op.id),['add:t9','update:g1']);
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
  assert.deepEqual(plain(infos.at(-1)),{rejected:1,tabs:schema.names});assert.match(last()[0],/Đã đồng bộ/);
});

test('16. exists (lệnh thêm gửi lại): không báo gì',async()=>{
  const s=await setup();
  edit(s,st=>{st.todos.push(todo('t3','Mới'))});
  replyWith(['exists']);await s.flush();
  assert.deepEqual(queued(),[]);assert.deepEqual(plain(remotes.at(-1)),[]);assert.deepEqual(plain(infos.at(-1)),{rejected:0,tabs:schema.names});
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
  assert.deepEqual(plain(infos.at(-1)),{rejected:1,tabs:[T3,V3,I3]},'app dựa vào số này để lưu bản sao trước khi bỏ');
});

// ---- Tải theo nhóm tab (spec 2026-12-16): chưa tải ≠ vắng trên Sheet ≠ trống ----
const TD=root.WeddingTabData,ALL=schema.names;
const gate=()=>{let open;const p=new Promise(r=>{open=r});return {p,open}};
const tick=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setTimeout(r,0))};
const rich=()=>({...base(),
  schedule:[{id:'e1',date:'2027-03-16',start:'08:00',end:'09:00',title:'Lễ',kind:'ceremony',venue:'',owner:'',status:'planned',notes:'',major:false,tasks:[{id:'c1',title:'Hoa',done:false}]}],
  budget:[{id:'b1',name:'Hoa',category:'Khác',estimate:1000,actual:'',paid:'',vendor:'',due:'',note:''}],
  guestGroups:[{id:'g1',name:'Nhà trai',guests:[{id:'p1',name:'An',phone:'',plus:0,rsvp:'pending',checkedCount:0,table:'',invited:false,note:''}]},{id:'g2',name:'Nhà gái',guests:[]}],
  tables:[{id:'k1',code:'B1',capacity:10,side:'chung',location:'',note:''}],seatRules:[],
  restaurants:[{id:'r1',side:'trai',name:'NH',address:'',contact:'',phone:'',hall:'',tables:5,vat:8,chosen:false,note:''}],
  restaurantServices:[{id:'s1',restaurantId:'r1',name:'Mâm',group:'',price:100,unit:'ban',qty:1,selected:false,note:''}],
  serviceTypes:[{id:'t1',name:'Chụp ảnh',note:'',order:1},{id:'t2',name:'Trang trí',note:'',order:2}],
  vendors:[{id:'v1',typeId:'t1',name:'Studio',address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:1},{id:'v2',typeId:'t2',name:'Hoa',address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:1}],
  vendorItems:[{id:'i1',vendorId:'v1',name:'Album',price:5,order:1},{id:'i2',vendorId:'v2',name:'Bó',price:1,order:1}]});
// Store chưa tải gì: dữ liệu máy là điểm xuất phát, chưa gọi connect().
function lazy({sheet=base(),mine=empty(),before}={}){
  memory.clear();timers.clear();fetches.length=0;newSrv(sheet);local=JSON.parse(JSON.stringify(mine));notices=[];remotes=[];infos=[];before?.();
  return make();
}
const rowsOf=state=>plain(schema.rowsFor(state));

test('L1. tải Công việc: hỏi đúng 2 tab, dữ liệu máy ở tab khác nguyên vẹn, lệnh chờ của tab chưa tải không bị báo HOLD',async()=>{
  const mine=rich();mine.todos=[];mine.budget[0].name='Chỉ có trên máy';
  const s=lazy({sheet:base(),mine,before:()=>{srv.missingTabs=['Bàn tiệc'];seed([tableOp('b9')])}});
  assert.equal(s.isLoaded(['Công việc']),false);
  await s.load(['Cài đặt','Công việc']);
  assert.deepEqual(srv.getTabs,[['Cài đặt','Công việc']]);   // tham số gửi đi
  assert.deepEqual(local.todos.map(t=>t.id),['t1','t2']);
  assert.equal(local.budget[0].name,'Chỉ có trên máy','tab chưa tải giữ dữ liệu máy');
  assert.deepEqual(local.guestGroups.map(g=>g.id),['g1','g2']);
  assert.equal(s.heldCount(),0);assert.notEqual(last()?.[0],HOLD);
  assert.equal(s.isLoaded(['Công việc']),true);assert.equal(s.isLoaded(['Bàn tiệc']),false);
});

test('L2. mở lần lượt 6 tab cho ra cùng rowsFor với connect() (trừ Ràng buộc chỗ ngồi)',async()=>{
  const full=await setup({sheet:rich(),mine:empty()});const want=rowsOf(full.view());
  const s=lazy({sheet:rich(),mine:empty()});
  for(const v of ['schedule','todo','guests','budget','restaurant','services'])await s.load(TD.tabsFor(v));
  const got=rowsOf(s.view());
  for(const tab of ALL.filter(t=>t!=='Ràng buộc chỗ ngồi'))assert.deepEqual(got[tab],want[tab],tab);
  assert.equal(s.isLoaded(['Ràng buộc chỗ ngồi']),false);assert.equal(s.isLoaded(ALL.filter(t=>t!=='Ràng buộc chỗ ngồi')),true);
});

test('L3. onRemote của load nhận danh sách tab vừa tải; connect() không gọi onRemote, hỏi không kèm tabs',async()=>{
  const s=lazy();await s.load(TD.tabsFor('todo'));
  assert.deepEqual(plain(infos.at(-1)),{rejected:0,tabs:['Cài đặt','Công việc']});
  const n=remotes.length;await s.connect();assert.equal(remotes.length,n);assert.equal(srv.getTabs.at(-1),null);
  assert.equal(s.isLoaded(ALL),true);
});

test('L4. lệnh chờ ở Khách mời từ lần trước, mở trang ở To-do: GET nhóm Khách mời rồi mới POST, hàng đợi về 0',async()=>{
  const s=lazy({sheet:rich(),mine:empty(),before:()=>seed([{opId:'g1u',type:'update',tab:'Khách mời',id:'p1',fields:{'Họ tên':'An Mới'}}])});
  await s.load(TD.tabsFor('todo'));
  assert.equal(srv.posts,0,'chưa gửi lệnh của tab chưa tải');assert.equal(s.heldCount(),0);assert.equal(s.sendableCount(),1);
  await s.flush();
  assert.deepEqual(srv.log,['GET','GET','POST']);
  assert.deepEqual(srv.getTabs[1],['Nhóm khách','Khách mời'],'tải cả tab cha');
  assert.deepEqual(srv.postTabs[0],['Nhóm khách','Khách mời']);assert.deepEqual(queued(),[]);
  assert.equal(srv.rows['Khách mời'][0][2],'An Mới');
});

test('L5. lệnh chờ ở tab chưa tải mà Sheet không có tab đó: GET nhóm của nó, rồi giữ, không gửi, báo HOLD',async()=>{
  const s=lazy({before:()=>{srv.missingTabs=['Bàn tiệc'];seed([tableOp('b1')])}});
  await s.load(TD.tabsFor('todo'));assert.equal(s.heldCount(),0,'chưa biết Sheet có tab hay không');
  await s.flush();
  assert.deepEqual(srv.getTabs.at(-1),['Bàn tiệc']);assert.equal(srv.posts,0);
  assert.equal(s.heldCount(),1);assert.deepEqual(queued().map(op=>op.tab),['Bàn tiệc']);assert.deepEqual(last(),[HOLD,true]);
});

test('L5b. Code.gs cũ trả mọi tab ngay lần tải đầu: lệnh Bàn tiệc bị giữ luôn, không cần GET thêm',async()=>{
  const s=lazy({before:()=>{srv.oldCodeGs=true;seed([tableOp('b1')])}});
  await s.load(TD.tabsFor('todo'));assert.equal(s.heldCount(),1);assert.deepEqual(last(),[HOLD,true]);
  await s.flush();assert.equal(srv.gets,1);assert.equal(srv.posts,0);
});

test('L6. sửa trong lúc GET đang chạy: thay đổi còn trong view(), POST chỉ đi sau khi GET xong',async()=>{
  const s=lazy({sheet:rich()});await s.load(TD.tabsFor('todo'));srv.log=[];
  srv.gateGet=gate();const loading=s.load(TD.tabsFor('budget'));
  assert.equal(s.busy,true);
  edit(s,st=>{st.todos[0].title='Sửa giữa chừng'});
  const flushed=s.flush();
  await tick();assert.equal(srv.posts,0,'POST chờ GET');
  assert.equal(s.view().todos[0].title,'Sửa giữa chừng');
  srv.gateGet.open();srv.gateGet=null;await loading;await flushed;
  assert.deepEqual(srv.log,['GET','POST']);assert.deepEqual(queued(),[]);assert.equal(srv.rows['Công việc'][0][1],'Sửa giữa chừng');
  assert.equal(local.todos[0].title,'Sửa giữa chừng');assert.equal(s.isLoaded(['Ngân sách']),true);
});

test('L7. flush bị gọi khi GET đang chạy mà chưa ai gọi lại: sau GET vẫn gửi (không rơi mất)',async()=>{
  const s=lazy({sheet:rich()});await s.load(TD.tabsFor('todo'));srv.log=[];
  srv.gateGet=gate();const loading=s.load(TD.tabsFor('budget'));
  edit(s,st=>{st.todos[1].title='X'});
  // Hẹn giờ 450 ms của kick() chạy đúng lúc đang bận: flush không được rơi mất.
  const t=timers.get(s.timer);timers.delete(s.timer);t.fn();
  srv.gateGet.open();srv.gateGet=null;await loading;await tick();
  assert.deepEqual(srv.log,['GET','POST']);assert.deepEqual(queued(),[]);
});

test('L8. request 5 tab liên tiếp khi đang bận: chỉ thêm đúng một GET cho tab cuối; các lời hứa bị thay được resolve (null), không reject',async()=>{
  const s=lazy({sheet:rich()});
  srv.gateGet=gate();const first=s.load(TD.tabsFor('todo'));
  const views=['schedule','guests','budget','restaurant','services'];
  const promises=views.map(v=>s.request(TD.tabsFor(v)));
  srv.gateGet.open();srv.gateGet=null;
  assert.ok(await first);
  const results=await Promise.all(promises);
  assert.equal(srv.gets,2);assert.deepEqual(srv.getTabs[1],TD.tabsFor('services'));
  assert.deepEqual(results.slice(0,4),[null,null,null,null]);assert.ok(results[4],'lời hứa cuối nhận view');
  assert.equal(s.isLoaded(TD.tabsFor('guests')),false);assert.equal(s.isLoaded(TD.tabsFor('services')),true);
});

test('L9. load() khi đang bận được xếp hàng và chắc chắn chạy theo thứ tự; request không chen vào trước load',async()=>{
  const s=lazy({sheet:rich()});
  srv.gateGet=gate();const a=s.load(TD.tabsFor('todo')),r=s.request(TD.tabsFor('budget')),b=s.load(TD.tabsFor('schedule'));
  srv.gateGet.open();srv.gateGet=null;await Promise.all([a,r,b]);
  assert.deepEqual(srv.getTabs.map(t=>t.join('|')),[TD.tabsFor('todo').join('|'),TD.tabsFor('schedule').join('|'),TD.tabsFor('budget').join('|')]);
  assert.equal(s.busy,false);
});

test('L10. xóa loại dịch vụ 3 cấp: POST xin cả 3 tab, view() không còn dòng con nào',async()=>{
  const s=lazy({sheet:rich()});await s.load(TD.tabsFor('services'));
  edit(s,st=>{st.serviceTypes=st.serviceTypes.filter(x=>x.id!=='t1');st.vendors=st.vendors.filter(x=>x.typeId!=='t1');st.vendorItems=st.vendorItems.filter(x=>x.vendorId!=='v1')});
  await s.flush();
  assert.deepEqual(srv.postTabs.at(-1),['Loại dịch vụ','Đơn vị cung cấp','Chi tiết đơn vị']);
  const v=s.view();
  assert.deepEqual(v.serviceTypes.map(x=>x.id),['t2']);assert.deepEqual(v.vendors.map(x=>x.id),['v2']);assert.deepEqual(v.vendorItems.map(x=>x.id),['i2']);
  assert.deepEqual(local.vendorItems.map(x=>x.id),['i2']);
});

test('L11. Code.gs cũ (không có tabs): legacy = true, mọi tab coi là đã tải; Code.gs mới: legacy = false',async()=>{
  const s=lazy({sheet:rich(),before:()=>{srv.oldCodeGs=true}});assert.equal(s.legacy,false);
  await s.load(TD.tabsFor('todo'));
  assert.equal(s.legacy,true);assert.equal(s.isLoaded(ALL),true,'đã tải đủ');
  assert.equal(s.isLoaded(['Bàn tiệc']),true);
  assert.deepEqual(local.guestGroups.map(g=>g.id),['g1','g2'],'Code.gs cũ trả cả những tab không hỏi');
  const n=lazy({sheet:rich()});await n.load(TD.tabsFor('todo'));assert.equal(n.legacy,false);assert.equal(n.isLoaded(['Ngân sách']),false);
});

test('L12. Tab tùy chọn vắng trên Sheet (không có trong matrices) là đã tải + trống, và là lý do HOLD; chưa tải thì không',async()=>{
  const s=lazy({sheet:rich(),before:()=>{srv.missingTabs=['Bàn tiệc'];seed([tableOp('b9')])}});
  await s.load(TD.tabsFor('guests'));
  assert.equal(s.isLoaded(['Bàn tiệc']),true);assert.deepEqual(plain(s.view().tables.map(t=>t.id)),['b9'],'lệnh chờ vẫn hiện');
  assert.equal(s.heldCount(),1);
  const t=lazy({sheet:rich(),before:()=>{srv.missingTabs=['Bàn tiệc'];seed([tableOp('b9')])}});
  await t.load(TD.tabsFor('todo'));assert.equal(t.heldCount(),0);
});

test('L13. tải lỗi một nhóm: giữ nguyên tab đã tải, vẫn gửi được lệnh ở các tab đó',async()=>{
  const s=lazy({sheet:rich()});await s.load(TD.tabsFor('todo'));
  srv.failGets=1;
  await assert.rejects(s.load(TD.tabsFor('budget')),/Failed to fetch/);
  assert.equal(s.isLoaded(['Công việc']),true);assert.equal(s.isLoaded(['Ngân sách']),false);
  assert.deepEqual(s.view().todos.map(t=>t.id),['t1','t2']);
  edit(s,st=>{st.todos[0].title='Vẫn gửi được'});await s.flush();
  assert.equal(srv.rows['Công việc'][0][1],'Vẫn gửi được');assert.deepEqual(queued(),[]);
});

test('L14. lệnh của tab chưa tải mà GET nhóm đó lỗi: lệnh các tab đã tải vẫn gửi, lệnh kia ở lại và hẹn thử lại',async()=>{
  const s=lazy({sheet:rich(),before:()=>seed([{opId:'bu',type:'update',tab:'Ngân sách',id:'b1',fields:{'Khoản chi':'Đổi'}},todoOp('t9')])});
  await s.load(TD.tabsFor('todo'));srv.failGets=1;
  await s.flush();
  assert.deepEqual(srv.bodies.at(-1).map(op=>op.id),['t9']);assert.deepEqual(queued().map(op=>op.id),['b1']);
  assert.equal(timerMs(s),2000);assert.match(last()[0],/Mất kết nối/);
  await s.flush();   // thử lại: GET nhóm Ngân sách rồi gửi
  assert.deepEqual(queued(),[]);assert.equal(srv.rows['Ngân sách'][0][1],'Đổi');
});

test('L15. flushOnExit gửi tabs: [] và chỉ lệnh của tab đã tải; lệnh tab chưa tải không bị gửi',async()=>{
  const s=lazy({sheet:rich(),before:()=>seed([{opId:'bu',type:'update',tab:'Ngân sách',id:'b1',fields:{'Khoản chi':'Đổi'}},todoOp('t9')])});
  await s.load(TD.tabsFor('todo'));fetches.length=0;
  s.flushOnExit();
  const body=JSON.parse(fetches[0].options.body);
  assert.deepEqual(body.ops.map(op=>op.id),['t9']);assert.deepEqual(body.tabs,[]);
  assert.deepEqual(queued().map(op=>[op.id,!!op.sent]),[['b1',false],['t9',true]]);
});

test('L16. áp lại hàng đợi lên dữ liệu máy đã có sẵn thay đổi (thêm, sửa, xóa, đổi dòng cha) cho ra y như cũ',async()=>{
  const ops=[{opId:'o1',type:'add',tab:'Công việc',id:'t9',row:['t9','Mới','Khác','normal','','','open','','']},
    {opId:'o2',type:'update',tab:'Công việc',id:'t1',fields:{'Công việc':'Đã sửa'}},
    {opId:'o3',type:'delete',tab:'Công việc',id:'t2'},
    {opId:'o4',type:'update',tab:'Khách mời',id:'p1',fields:{'ID nhóm':'g2'}}];
  const sheet=rich();
  const mine=schema.stateFromRows(schema.applyOps(schema.rowsFor(sheet),ops).rows,sheet);   // máy đã lưu bản đã áp lệnh
  const s=lazy({sheet,mine,before:()=>seed(ops)});
  assert.deepEqual(rowsOf(s.view()),rowsOf(mine),'chưa tải gì: áp lệnh lên dữ liệu đã áp không đổi gì');
  const old=lazy({sheet,mine:empty(),before:()=>seed(ops)});await old.connect();   // đường cũ: Sheet + lệnh
  await s.connect();
  assert.deepEqual(rowsOf(s.view()),rowsOf(old.view()));assert.equal(s.pendingCount(),4);
});

test('L17. GET dùng URL ?tabs=<mã hóa, nối dấu phẩy>; tải tất cả không có tham số; POST kèm tabs, bỏ tabs khi bằng cả 14 tab',async()=>{
  newSrv(rich());memory.clear();local=empty();notices=[];remotes=[];infos=[];fetches.length=0;
  const realFetch=root.fetch;
  root.fetch=async(url,options)=>{fetches.push({url,options});
    const tabs=options.method==='GET'?new URL(url).searchParams.get('tabs'):JSON.parse(options.body).tabs,list=tabs?tabs.split(',')?.filter(Boolean):null;
    const body=options.method==='GET'?undefined:JSON.parse(options.body);
    const reply=body?serverPost({ops:body.ops,tabs:body.tabs}):{ok:true,...tabsField(options.method==='GET'&&list?list:undefined),matrices:matricesOut(options.method==='GET'&&list?list:undefined)};
    return {ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(reply))};};
  try{
    const s=new root.SheetStore((m,e)=>notices.push([m,e]),()=>local,{onRemote:(st)=>{local=st}});
    await s.load(['Cài đặt','Công việc']);
    assert.equal(fetches[0].url,URL_+'?tabs='+encodeURIComponent('Cài đặt,Công việc'));assert.equal(fetches[0].options.method,'GET');
    await s.connect();assert.equal(fetches[1].url,URL_);
    edit(s,st=>{st.todos[0].title='Z'});await s.flush();
    assert.deepEqual(JSON.parse(fetches.at(-1).options.body).tabs,['Công việc']);
    await s.load(ALL);assert.equal(fetches.at(-1).url,URL_,'đủ 14 tab thì không gửi tabs');
  }finally{root.fetch=realFetch}
});

test('L18. isFresh: tab vừa tải trong khoảng ms thì true; chưa tải thì false',async()=>{
  const s=lazy();assert.equal(s.isFresh(['Công việc'],30000),false);
  await s.load(TD.tabsFor('todo'));
  assert.equal(s.isFresh(TD.tabsFor('todo'),30000),true);assert.equal(s.isFresh(['Ngân sách'],30000),false);assert.equal(s.isFresh(TD.tabsFor('todo'),-1),false);
});

test('L19. request khi rảnh chạy ngay; lỗi GET thì reject và không để store kẹt busy',async()=>{
  const s=lazy({sheet:rich()});srv.failGets=1;
  const p=s.request(TD.tabsFor('todo'));assert.equal(s.busy,true);
  await assert.rejects(p,/Failed to fetch/);assert.equal(s.busy,false);
  assert.ok(await s.request(TD.tabsFor('todo')));assert.equal(s.isLoaded(TD.tabsFor('todo')),true);
});

test('tên ngày: đặt lần đầu được thêm lên Sheet, đổi tiếp là sửa; khóa chỉ có trên máy không che mất lệnh',async()=>{
  const KEY='dayName:2027-07-03',onSheet=()=>srv.rows['Cài đặt'].filter(r=>r[0]===KEY);
  const s=await setup();
  for(const name of ['Tiệc nhà gái','Tiệc báo hỷ','']){
    const next=JSON.parse(JSON.stringify(local));next.meta[KEY]=name;
    const ops=schema.diffRows(schema.rowsFor(local),schema.rowsFor(next));local=next;
    s.enqueue(ops);await s.flush();
    assert.deepEqual(JSON.parse(JSON.stringify(onSheet())),[[KEY,name]]);assert.equal(local.meta[KEY],name);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(notices.filter(([,e])=>e))),[]);
});
