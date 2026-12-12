/* SheetStore với server giả (đếm GET/POST); cờ legacy giả lập Code.gs cũ. Đồng hồ giả: không có hẹn giờ thật. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const schema=require('../sheet-schema.js');
const KEY='wedding-planner-sheet-pending-v1';
const URL_='https://script.google.com/macros/s/test/exec';
const memory=new Map(),timers=new Map(),fetches=[];
let timerId=0,fetchReply=()=>({ok:true,status:200,json:async()=>({ok:true})});
const root={SheetSchema:schema,SHEET_CONFIG:{webAppUrl:URL_},navigator:{onLine:true},
  localStorage:{getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)},
  setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId},clearTimeout:id=>{timers.delete(id)},
  fetch:async(url,options)=>{fetches.push({url,options});return fetchReply(url,options)}};
vm.runInNewContext(fs.readFileSync('sheet-sync.js','utf8'),{window:root});

const todo=(id,title,status='open')=>({id,title,category:'Khác',priority:'normal',due:'',assignee:'',status,notes:'',origin:''});
const base=()=>({version:2,meta:{bride:'A',groom:'B',weddingDate:'2027-03-16',venue:'',tableSize:10},schedule:[],todos:[todo('t1','Việc 1'),todo('t2','Việc 2')],budget:[],guestGroups:[]});
const pick=(o,names)=>Object.fromEntries(names.map(n=>[n,o[n]]));
const rowsText=(state,name)=>JSON.stringify(schema.rowsFor(state)[name]);
let srv,local,notices,merges;
const revs=()=>Object.fromEntries(schema.names.map(n=>[n,'r'+rowsText(srv.remote,n)]));
const netError=()=>Object.assign(new TypeError('Failed to fetch'),{transient:true});
// Áp dụng POST như Code.gs: kiểm phiên bản, ghi, trả phiên bản + dữ liệu đọc lại (hoặc chỉ {ok:true} nếu legacy).
function apply({changes,expected}){
  const names=Object.keys(changes),current=revs(),conflict=names.filter(n=>expected[n]!==current[n]);
  srv.lastChanges=names;
  if(conflict.length)return srv.legacy?{ok:false,error:`Tab ${conflict[0]} đã thay đổi.`}
    :{ok:false,conflict,error:`Tab ${conflict[0]} đã thay đổi.`,matrices:schema.matrixFor(srv.remote),revisions:current};
  const matrices=schema.matrixFor(srv.remote);
  for(const n of names)matrices[n]=[schema.columns[n],...changes[n].map((row,i)=>[i+1,...row])];
  srv.remote=schema.parse(matrices,srv.remote);
  if(srv.failAfter){srv.failAfter=false;throw netError()}
  return srv.legacy?{ok:true}:{ok:true,revisions:pick(revs(),names),matrices:pick(schema.matrixFor(srv.remote),names)};
}
async function call(method,body){
  await null;
  if(method==='GET'){srv.gets++;return {ok:true,matrices:schema.matrixFor(srv.remote),revisions:revs()}}
  srv.posts++;body=JSON.parse(JSON.stringify(body));
  const hook=srv.hook;srv.hook=null;hook?.();
  if(srv.failBefore>0){srv.failBefore--;throw netError()}
  if(srv.reply){const reply=srv.reply;srv.reply=null;return reply}
  await null;
  return apply(body);
}
function make(){
  const store=new root.SheetStore((m,e)=>notices.push([m,e]),()=>local,{onMerge:(state,tabs)=>{merges.push([...tabs]);local=state}});
  store.call=call;return store;
}
async function setup(legacy=false){
  memory.clear();timers.clear();
  srv={remote:base(),legacy,gets:0,posts:0,failBefore:0};local=base();notices=[];merges=[];
  const store=make();await store.connect(local);srv.gets=0;return store;
}
const last=()=>notices.at(-1);
const timerMs=store=>timers.get(store.timer)?.ms;

test('1. ghi 2 tab: đúng 1 POST, 0 GET, trạng thái có giờ đồng bộ',async()=>{
  const s=await setup();
  local.budget.push({id:'b1',name:'Chi thử',category:'Khác',estimate:1000,actual:900,paid:100,vendor:'',due:'',note:''});
  local.todos[0].title='Sửa';
  s.queue(['Ngân sách','Công việc']);
  assert.equal(last()[0],'Chưa đồng bộ: Công việc, Ngân sách');assert.equal(timerMs(s),450);
  await s.flush();
  assert.equal(srv.posts,1);assert.equal(srv.gets,0);
  assert.equal(srv.remote.budget[0].name,'Chi thử');assert.equal(srv.remote.todos[0].title,'Sửa');
  assert.equal(s.pending.size,0);assert.equal(s.dirty.size,0);
  assert.match(last()[0],/^✓ Đã đồng bộ lúc \d\d:\d\d$/);assert.equal(last()[1],false);
  assert.equal(typeof s.lastSyncedAt,'number');assert.equal(s.retryIn,null);
  // lần ghi kế dùng phiên bản server trả về: không xung đột, không gộp
  local.todos[1].status='done';s.queue(['Công việc']);await s.flush();
  assert.equal(srv.posts,2);assert.equal(srv.remote.todos[1].status,'done');assert.equal(merges.length,0);
});

test('2. legacy: 1 POST + 1 GET xác nhận',async()=>{
  const s=await setup(true);
  local.todos[0].title='Sửa';s.queue(['Công việc']);await s.flush();
  assert.equal(srv.posts,1);assert.equal(srv.gets,1);
  assert.equal(srv.remote.todos[0].title,'Sửa');assert.equal(s.pending.size,0);
  assert.match(last()[0],/Đã đồng bộ lúc \d\d:\d\d/);
  local.todos[1].title='Sửa 2';s.queue(['Công việc']);await s.flush();
  assert.equal(srv.posts,2);assert.equal(srv.gets,2);assert.equal(srv.remote.todos[1].title,'Sửa 2');assert.equal(merges.length,0);
});

test('3. bấm tiếp khi POST đang chạy: không lỗi, lần flush kế ghi giá trị mới nhất',async()=>{
  const s=await setup();
  local.todos[0].status='doing';s.queue(['Công việc']);
  srv.hook=()=>{local.todos[0].status='done';s.queue(['Công việc'])};
  await s.flush();
  assert.equal(last()[1],false,last()[0]);assert.equal(last()[0],'Chưa đồng bộ: Công việc');
  assert.equal(srv.remote.todos[0].status,'doing');assert.ok(s.pending.has('Công việc'));assert.equal(timerMs(s),450);
  await s.flush();
  assert.equal(srv.remote.todos[0].status,'done');assert.equal(s.pending.size,0);assert.equal(s.dirty.size,0);
  assert.equal(merges.length,0);assert.equal(srv.posts,2);assert.match(last()[0],/Đã đồng bộ lúc/);
});

for(const legacy of [false,true])test(`4. ghi được nhưng mất phản hồi: lần sau nhận ra bản của mình${legacy?' (legacy)':''}`,async()=>{
  const s=await setup(legacy);
  local.todos[0].status='doing';local.todos.splice(1,1);s.queue(['Công việc']);srv.failAfter=true;
  await s.flush();
  assert.equal(srv.remote.todos[0].status,'doing');assert.equal(srv.remote.todos.length,1);
  assert.equal(s.retryIn,2000);assert.ok(s.pending.has('Công việc'));
  local.todos[0].status='done';s.queue(['Công việc']);await s.flush();
  assert.equal(merges.length,0,'không gộp với chính bản mình đã gửi');
  assert.equal(srv.remote.todos[0].status,'done');assert.equal(srv.remote.todos.length,1,'không hồi sinh dòng đã xóa');
  assert.equal(local.todos.length,1);assert.equal(s.pending.size,0);assert.equal(s.retryIn,null);assert.equal(last()[1],false,last()[0]);
});

test('5. như 4 nhưng tải lại trang (SheetStore mới) vẫn tự phục hồi',async()=>{
  const s=await setup();
  local.todos[0].status='doing';s.queue(['Công việc']);srv.failAfter=true;await s.flush();
  const saved=JSON.parse(memory.get(KEY));
  assert.ok(Array.isArray(saved.sent['Công việc']));assert.equal(typeof saved.baseline['Công việc'],'string');
  const again=make();assert.ok(again.pending.has('Công việc'));
  local.todos[0].status='done';await again.connect(local);await again.flush();
  assert.equal(merges.length,0);assert.equal(srv.remote.todos[0].status,'done');
  assert.equal(again.pending.size,0);assert.equal(last()[1],false,last()[0]);
  assert.equal(make().pending.size,0);
});

test('5b. hàng đợi định dạng cũ (sent là chuỗi, không có baseline) vẫn nhận ra bản đã gửi',async()=>{
  await setup();
  const stale=revs();
  srv.remote.todos[0].status='doing';
  memory.set(KEY,JSON.stringify({pending:['Công việc'],revisions:stale,sent:{'Công việc':rowsText(srv.remote,'Công việc')}}));
  local=structuredClone(srv.remote);srv.posts=0;
  const again=make();await again.connect(local);await again.flush();
  assert.equal(merges.length,0);assert.equal(srv.posts,1);assert.equal(again.pending.size,0);assert.equal(again.dirty.size,0);
  assert.match(last()[0],/Đã đồng bộ lúc/);
});

test('4c. bỏ chọn lại trong lúc lần ghi trước mất phản hồi: vẫn gửi bản hoàn tác',async()=>{
  const s=await setup();
  local.todos[0].status='done';s.queue(['Công việc']);
  srv.failAfter=true;srv.hook=()=>{local.todos[0].status='open';s.queue(['Công việc'])};
  await s.flush(); // Sheet đã ghi 'done', phản hồi mất; trên web đã về 'open' (= baseline)
  assert.equal(srv.remote.todos[0].status,'done');assert.equal(s.retryIn,2000);
  await s.flush();
  assert.equal(srv.remote.todos[0].status,'open','bản hoàn tác phải lên Sheet');assert.equal(local.todos[0].status,'open');
  assert.equal(merges.length,0);assert.equal(s.dirty.size,0);assert.match(last()[0],/Đã đồng bộ lúc/);
  // lần sửa kế không kéo 'done' về như thay đổi của nơi khác
  local.todos[1].title='Khác';s.queue(['Công việc']);await s.flush();
  assert.equal(local.todos[0].status,'open');assert.equal(srv.remote.todos[0].status,'open');assert.equal(merges.length,0);
});

test('6b. không có onMerge: không ghi đè sửa của nơi khác, báo lỗi như cũ, không tự thử lại',async()=>{
  await setup();
  const s=new root.SheetStore((m,e)=>notices.push([m,e]),()=>local);s.call=call;await s.connect(local);srv.posts=0;
  srv.remote.todos[1].title='Thiết bị khác';
  local.todos[0].status='doing';s.queue(['Công việc']);
  for(let i=0;i<2;i++){
    await s.flush();
    assert.equal(srv.remote.todos[1].title,'Thiết bị khác');assert.equal(srv.remote.todos[0].status,'open');
    assert.equal(last()[1],true);assert.match(last()[0],/đã thay đổi/);assert.match(last()[0],/Tải từ Sheets/);
    assert.equal(s.retryIn,null);assert.equal(s.timer,null);assert.ok(s.pending.has('Công việc'));assert.ok(s.dirty.has('Công việc'));
  }
  assert.equal(srv.posts,2);
});

test('6. thiết bị khác sửa dòng khác cùng tab: tự gộp, giữ cả hai',async()=>{
  const s=await setup();
  srv.remote.todos[1].title='Thiết bị khác sửa';
  local.todos[0].status='doing';s.queue(['Công việc']);
  // người dùng gõ tiếp trong lúc POST (bị từ chối) đang chạy: gộp phải dùng state hiện tại
  srv.hook=()=>{local.todos[0].notes='gõ trong lúc gửi';s.queue(['Công việc'])};
  await s.flush();
  assert.equal(JSON.stringify(merges),JSON.stringify([['Công việc']]));
  assert.equal(srv.remote.todos[0].status,'doing');assert.equal(srv.remote.todos[0].notes,'gõ trong lúc gửi');
  assert.equal(srv.remote.todos[1].title,'Thiết bị khác sửa');assert.equal(local.todos[1].title,'Thiết bị khác sửa');
  assert.equal(srv.posts,2);assert.equal(srv.gets,0);assert.equal(s.pending.size,0);assert.equal(last()[1],false,last()[0]);
});

test('7. cùng ô: giá trị máy này thắng, ô khác của nơi kia vẫn giữ',async()=>{
  const s=await setup();
  srv.remote.todos[0].title='Người khác sửa';srv.remote.todos[0].priority='high';
  local.todos[0].title='Sửa trên web';s.queue(['Công việc']);await s.flush();
  assert.equal(merges.length,1);
  assert.equal(srv.remote.todos[0].title,'Sửa trên web');assert.equal(srv.remote.todos[0].priority,'high');
  assert.equal(local.todos[0].priority,'high');assert.equal(s.pending.size,0);
});

test('8. legacy + xung đột: GET rồi gộp, không báo lỗi',async()=>{
  const s=await setup(true);
  srv.remote.todos[1].title='Thiết bị khác';local.todos[0].status='doing';s.queue(['Công việc']);await s.flush();
  assert.equal(srv.posts,2);assert.equal(srv.gets,2);
  assert.equal(JSON.stringify(merges),JSON.stringify([['Công việc']]));
  assert.equal(srv.remote.todos[0].status,'doing');assert.equal(srv.remote.todos[1].title,'Thiết bị khác');
  assert.equal(last()[1],false,last()[0]);assert.equal(s.pending.size,0);
});

test('9. lỗi tạm thời: thử lại 2/5/15/30/60/60 s, thành công thì retryIn=null',async()=>{
  const s=await setup();
  local.todos[0].status='doing';s.queue(['Công việc']);
  srv.failBefore=1;await s.flush();
  assert.equal(s.retryIn,2000);assert.equal(timerMs(s),2000);
  assert.equal(last()[0],'Mất kết nối · thử lại sau 2 giây · chờ gửi: Công việc');
  // gõ thêm trong lúc chờ: không gọi sớm hơn lịch đã hẹn
  local.todos[0].notes='x';s.queue(['Công việc']);assert.equal(timerMs(s),2000);
  srv.failBefore=1;await s.flush();assert.equal(s.retryIn,5000);
  srv.reply={ok:false,error:'Sheet đang được cập nhật, vui lòng thử lại.'};await s.flush();assert.equal(s.retryIn,15000);
  for(const ms of [30000,60000,60000]){srv.failBefore=1;await s.flush();assert.equal(s.retryIn,ms)}
  assert.equal(srv.remote.todos[0].status,'open');
  await s.flush();
  assert.equal(s.retryIn,null);assert.equal(s.timer,null);assert.equal(srv.remote.todos[0].notes,'x');assert.equal(s.pending.size,0);
  // retryNow đặt lại số lần lỗi
  local.todos[0].notes='y';s.queue(['Công việc']);srv.failBefore=3;await s.flush();await s.flush();assert.equal(s.retryIn,5000);
  await s.retryNow();assert.equal(s.retryIn,2000,'retryNow bắt đầu lại từ 2 s');
  await s.retryNow();assert.equal(s.retryIn,null);assert.equal(srv.remote.todos[0].notes,'y');
});

test('10. server từ chối dữ liệu: dừng tự thử lại, báo lỗi, giữ hàng đợi qua tải lại',async()=>{
  const s=await setup();
  const message='Nội dung bắt đầu bằng dấu = không được chấp nhận.';
  local.todos[0].title='=1+1';s.queue(['Công việc']);srv.reply={ok:false,error:message};await s.flush();
  assert.equal(s.retryIn,null);assert.equal(s.timer,null);
  assert.deepEqual([...last()],[message,true]);assert.equal(s.error,message);
  assert.ok(s.pending.has('Công việc'));assert.ok(make().pending.has('Công việc'));
  local.todos[0].title='Đã sửa';s.queue(['Công việc']);assert.equal(timerMs(s),450);
  await s.flush();assert.equal(srv.remote.todos[0].title,'Đã sửa');assert.equal(s.error,'');
});

test('11. ngoại tuyến: không gọi server, báo đang ngoại tuyến',async()=>{
  const s=await setup();
  root.navigator.onLine=false;
  try{
    local.todos[0].status='doing';s.queue(['Công việc']);await s.flush();
    assert.equal(srv.posts,0);assert.equal(last()[0],'Đang ngoại tuyến · chờ gửi: Công việc');assert.match(last()[0],/ngoại tuyến/);
  }finally{root.navigator.onLine=true}
  await s.retryNow();assert.equal(srv.posts,1);assert.equal(srv.remote.todos[0].status,'doing');
});

test('12. flushOnExit: gửi keepalive, ghi sent trước; lần mở sau nhận ra bản đã gửi',async()=>{
  const s=await setup();
  local.todos[0].status='doing';s.queue(['Công việc']);
  fetches.length=0;s.flushOnExit();
  assert.equal(fetches.length,1);
  const {url,options}=fetches[0];
  assert.equal(url,URL_);assert.equal(options.method,'POST');assert.equal(options.keepalive,true);assert.equal(options.mode,'no-cors');
  const body=JSON.parse(options.body);
  assert.deepEqual(Object.keys(body.changes),['Công việc']);assert.equal(body.expected['Công việc'],revs()['Công việc']);
  assert.ok(JSON.parse(memory.get(KEY)).sent['Công việc'].includes(rowsText(local,'Công việc')));
  apply(body);srv.posts=0; // keepalive đã tới server, trang đã đóng
  const again=make();await again.connect(local);await again.flush();
  assert.equal(merges.length,0);assert.equal(srv.posts,1);assert.equal(again.dirty.size,0);assert.equal(srv.remote.todos[0].status,'doing');
  // không gửi khi: không có thay đổi, chưa connect, hoặc quá 60000 ký tự
  fetches.length=0;again.flushOnExit();
  const cold=make();cold.queue(['Công việc']);local.todos[0].status='done';cold.flushOnExit();
  local.todos[0].notes='x'.repeat(61000);again.queue(['Công việc']);again.flushOnExit();
  assert.equal(fetches.length,0);
});

for(const legacy of [false,true])test(`13. overwrite ghi đè cả 7 tab${legacy?' (legacy)':''}`,async()=>{
  const s=await setup(legacy);
  srv.remote.todos[1].title='Người khác';
  local.todos[0].title='Máy này';local.budget.push({id:'b1',name:'Chi',category:'Khác',estimate:1,actual:'',paid:'',vendor:'',due:'',note:''});
  await s.overwrite(local);
  assert.equal(srv.lastChanges.length,7);
  for(const name of schema.names)assert.equal(rowsText(srv.remote,name),rowsText(local,name),name);
  assert.equal(s.pending.size,0);assert.equal(s.dirty.size,0);assert.equal(make().pending.size,0);
  assert.match(last()[0],/Đã ghi dữ liệu lên Google Sheets/);
  local.todos[1].title='Tiếp';s.queue(['Công việc']);await s.flush();assert.equal(srv.remote.todos[1].title,'Tiếp');assert.equal(merges.length,0);
});

test('14. call: fetch CORS, text/plain, hết giờ 45 s; lỗi mạng/5xx là tạm thời',async()=>{
  memory.clear();timers.clear();fetches.length=0;
  const s=new root.SheetStore(()=>{},()=>base());
  fetchReply=()=>({ok:true,status:200,json:async()=>({ok:true,x:1})});
  assert.equal((await s.call('POST',{a:1})).x,1);
  const {url,options}=fetches[0];
  assert.equal(url,URL_);assert.equal(options.method,'POST');assert.equal(options.mode,'cors');assert.equal(options.redirect,'follow');
  assert.equal(options.headers['Content-Type'],'text/plain;charset=utf-8');assert.equal(options.body,'{"a":1}');
  assert.equal(timers.size,0,'xóa hẹn giờ hủy sau khi xong');
  fetchReply=()=>{throw new TypeError('Failed to fetch')};
  await assert.rejects(s.call('GET'),e=>e.transient===true);
  fetchReply=()=>({ok:false,status:503});await assert.rejects(s.call('GET'),e=>e.transient===true);
  fetchReply=()=>({ok:false,status:404});await assert.rejects(s.call('GET'),e=>!e.transient);
  root.AbortController=AbortController;
  try{
    fetchReply=(u,o)=>new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'}))));
    const pending=s.call('GET');
    const [timeout]=[...timers.values()];assert.equal(timeout.ms,45000);timeout.fn();
    await assert.rejects(pending,e=>e.transient===true&&/Hết thời gian/.test(e.message));
  }finally{delete root.AbortController}
  fetchReply=()=>({ok:true,status:200,json:async()=>({ok:true,matrices:schema.matrixFor(base()),revisions:{}})});
  fetches.length=0;const snap=await s.snapshot(base());
  assert.equal(snap.state.todos[0].id,'t1');assert.equal(fetches[0].options.method,'GET');assert.equal(fetches[0].options.body,undefined);
  fetchReply=()=>({ok:true,status:200,json:async()=>({ok:false,error:'Sheet đang được cập nhật, vui lòng thử lại.'})});
  await assert.rejects(s.snapshot(base()),e=>e.transient===true);
});

// ---- Sheet giả lưu ma trận thô như Google Sheets thật (không kiểm ID cha khi ghi), để thấy Sheet hỏng ----
const clone=x=>JSON.parse(JSON.stringify(x));
const guest=(id,name)=>({id,name,phone:'',plus:0,rsvp:'pending',checkedCount:0,table:'',invited:false,note:''});
const event=(id,title,tasks=[])=>({id,date:'2027-03-16',start:'',end:'',title,kind:'Khác',venue:'',owner:'',status:'planned',notes:'',major:false,tasks});
const guestsBase=()=>({...base(),guestGroups:[{id:'g1',name:'Bạn',guests:[guest('p1','An')]},{id:'g2',name:'Họ',guests:[guest('p2','Bình')]},{id:'g3',name:'Trống',guests:[]}],
  schedule:[event('e1','Lễ',[{id:'k1',title:'Việc lễ',done:false}]),event('e2','Tiệc')]});
function rawSheet(state,legacy=false){
  const sheet={M:schema.matrixFor(state),posts:0,gets:0};
  const revs=()=>Object.fromEntries(schema.names.map(n=>[n,'r'+JSON.stringify(sheet.M[n].slice(1).map(r=>r.slice(1)))]));
  sheet.set=st=>{sheet.M=schema.matrixFor(st)};
  sheet.parse=()=>schema.parse(sheet.M,base());
  sheet.names=()=>sheet.M['Khách mời'].slice(1).map(r=>r[3]);
  sheet.call=async(method,body)=>{
    await null;
    if(method==='GET'){sheet.gets++;return {ok:true,matrices:clone(sheet.M),revisions:revs()}}
    sheet.posts++;body=clone(body);sheet.last=body;
    const names=Object.keys(body.changes),current=revs(),conflict=names.filter(n=>body.expected[n]!==current[n]);
    if(conflict.length)return legacy?{ok:false,error:`Tab ${conflict[0]} đã thay đổi.`}:{ok:false,conflict,error:`Tab ${conflict[0]} đã thay đổi.`,matrices:clone(sheet.M),revisions:current};
    for(const n of names)sheet.M[n]=[schema.columns[n],...body.changes[n].map((r,i)=>[i+1,...r])];
    const after=revs();
    return legacy?{ok:true}:{ok:true,revisions:pick(after,names),matrices:pick(clone(sheet.M),names)};
  };
  return sheet;
}
function device(sheet,state){
  const d={state,notices:[],merges:[]};
  d.store=new root.SheetStore((m,e)=>d.notices.push([m,e]),()=>d.state,{onMerge:(st,tabs)=>{d.merges.push([...tabs]);d.state=st}});
  d.store.call=sheet.call;
  // giống startSheet trong app.js khi còn tab chờ gửi: lấy Sheet, thay các tab chờ gửi bằng dữ liệu máy, rồi gửi
  d.open=async()=>{const remote=await d.store.connect(d.state);d.state=schema.mergeLocal(remote,d.state,[...d.store.dirty]);await d.store.flush()};
  return d;
}

for(const legacy of [false,true])test(`15. sửa trước khi tải được Sheet + nơi khác sửa cùng tab: gộp giữ cả hai${legacy?' (legacy)':''}`,async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase(),legacy);
  const laptop=device(sheet,guestsBase());await laptop.store.connect(laptop.state);   // phiên 1: đồng bộ sạch, đóng trang
  const saved=JSON.parse(memory.get(KEY));
  assert.deepEqual(Object.keys(saved.baseline).sort(),[...schema.names].sort(),'lưu baseline cho cả 7 tab cùng revisions');
  const phone=guestsBase();phone.guestGroups[1].guests[0].name='Bình (điện thoại)';phone.guestGroups[1].guests.push(guest('p3','Cường'));sheet.set(phone);
  const again=device(sheet,laptop.state);   // phiên 2: mở khi mất mạng, thêm khách trước khi tải được Sheet
  again.state=clone(again.state);again.state.guestGroups[0].guests.push(guest('p4','Duy'));again.store.queue(['Khách mời']);
  await again.open();
  assert.deepEqual(sheet.names(),['An','Duy','Bình (điện thoại)','Cường']);
  assert.equal(again.store.error,'',again.notices.at(-1)?.[0]);assert.equal(again.store.pending.size,0);
  assert.deepEqual(again.merges,[['Khách mời']]);assert.doesNotThrow(()=>sheet.parse());
});

test('16. hàng đợi bản cũ không có baseline + nơi khác sửa: báo xung đột như cũ, không gộp, Sheet giữ nguyên',async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase());const stale=Object.fromEntries(schema.names.map(n=>[n,'r'+JSON.stringify(sheet.M[n].slice(1).map(r=>r.slice(1)))]));
  const other=guestsBase();other.guestGroups[1].guests.push(guest('p3','Cường'));sheet.set(other);
  memory.set(KEY,JSON.stringify({pending:['Khách mời'],revisions:stale,sent:{}}));
  const local=guestsBase();local.guestGroups[0].guests[0].name='An trên máy';
  const d=device(sheet,local);const before=clone(sheet.M);
  for(let i=0;i<2;i++){
    if(i===0)await d.open();else await d.store.flush();
    assert.deepEqual(sheet.M,before,'Sheet không bị ghi');assert.equal(d.merges.length,0);
    assert.equal(d.notices.at(-1)[1],true);assert.match(d.notices.at(-1)[0],/đã thay đổi/);assert.match(d.notices.at(-1)[0],/Tải từ Sheets/);
    assert.equal(d.store.retryIn,null);assert.equal(d.store.timer,null);
    assert.ok(d.store.pending.has('Khách mời'));assert.ok(d.store.dirty.has('Khách mời'));
  }
  assert.equal(d.store.baseline['Khách mời'],undefined,'không ghép phiên bản cũ với baseline mới tải');
  assert.equal(d.store.baseline['Nhóm khách'],rowsText(guestsBase(),'Nhóm khách'),'phiên bản cũ trùng phiên bản trên Sheet: baseline mới tải là đúng cặp');
});

for(const legacy of [false,true])test(`17. nơi khác xóa nhóm, máy này sửa khách trong nhóm: Sheet vẫn đọc được, giữ khách${legacy?' (legacy)':''}`,async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase(),legacy);const a=device(sheet,guestsBase());await a.store.connect(a.state);
  const b=guestsBase();b.guestGroups.splice(0,1);sheet.set(b);
  a.state.guestGroups[0].guests[0].name='An (sửa)';a.store.queue(['Khách mời']);await a.store.flush();
  assert.equal(a.store.error,'',a.notices.at(-1)?.[0]);
  const parsed=sheet.parse();
  assert.equal(parsed.guestGroups.find(g=>g.id==='g1')?.guests[0]?.name,'An (sửa)');
});

for(const legacy of [false,true])test(`18. nơi khác xóa sự kiện, máy này sửa checklist của sự kiện: Sheet vẫn đọc được${legacy?' (legacy)':''}`,async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase(),legacy);const a=device(sheet,guestsBase());await a.store.connect(a.state);
  const b=guestsBase();b.schedule.splice(0,1);sheet.set(b);
  a.state.schedule[0].tasks[0].title='Việc lễ (sửa)';a.store.queue(['Checklist']);await a.store.flush();
  assert.equal(a.store.error,'',a.notices.at(-1)?.[0]);
  assert.equal(sheet.parse().schedule.find(x=>x.id==='e1')?.tasks[0]?.title,'Việc lễ (sửa)');
});

test('19. nơi khác xóa nhóm trống, máy này thêm khách vào nhóm đó: Sheet vẫn đọc được',async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase());const a=device(sheet,guestsBase());await a.store.connect(a.state);
  const b=guestsBase();b.guestGroups.splice(2,1);sheet.set(b);
  a.state.guestGroups[2].guests.push(guest('p9','Dũng'));a.store.queue(['Khách mời']);await a.store.flush();
  assert.equal(a.store.error,'',a.notices.at(-1)?.[0]);
  assert.deepEqual(sheet.parse().guestGroups.find(g=>g.id==='g3')?.guests.map(p=>p.name),['Dũng']);
  assert.deepEqual(Object.keys(sheet.last.changes),['Nhóm khách','Khách mời'],'gửi tab con kèm tab cha');
  assert.deepEqual(Object.keys(sheet.last.expected),['Nhóm khách','Khách mời'],'Sheet kiểm phiên bản cả hai');
  assert.equal(a.store.dirty.size,0);assert.equal(a.store.pending.size,0);
});

test('20. nơi khác thêm khách vào nhóm trống, máy này (chưa biết) xóa nhóm đó: Sheet vẫn đọc được, giữ khách',async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase());const a=device(sheet,guestsBase());await a.store.connect(a.state);
  const b=guestsBase();b.guestGroups[2].guests.push(guest('p9','Dũng'));sheet.set(b);   // tab Nhóm khách trên Sheet không đổi
  a.state.guestGroups.splice(2,1);a.store.queue(['Nhóm khách']);await a.store.flush();
  assert.equal(a.store.error,'',a.notices.at(-1)?.[0]);
  assert.deepEqual(sheet.parse().guestGroups.find(g=>g.id==='g3')?.guests.map(p=>p.name),['Dũng']);
});

test('21. sửa khách trước khi tải được Sheet, nơi khác đã xóa nhóm: mở trang không lỗi, Sheet đọc được',async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase());const laptop=device(sheet,guestsBase());await laptop.store.connect(laptop.state);
  const b=guestsBase();b.guestGroups.splice(0,1);sheet.set(b);
  const again=device(sheet,clone(laptop.state));again.state.guestGroups[0].guests[0].name='An (sửa)';again.store.queue(['Khách mời']);
  await again.open();   // trước đây mergeLocal ném "Khách mời có ID nhóm không tồn tại"
  assert.equal(again.store.error,'',again.notices.at(-1)?.[0]);
  assert.equal(sheet.parse().guestGroups.find(g=>g.id==='g1')?.guests[0]?.name,'An (sửa)');
});

test('22. overwrite gặp xung đột rồi lỗi: revisions và baseline vẫn đi cặp',async()=>{
  const s=await setup();
  srv.remote.todos[1].title='Người khác';
  let replies=0;const conflictThenFail=s.call;
  s.call=async(method,body)=>{if(method==='POST'&&replies++===1)return {ok:false,error:'Nội dung bắt đầu bằng dấu = không được chấp nhận.'};return conflictThenFail(method,body)};
  local.todos[0].title='Máy này';
  await assert.rejects(s.overwrite(local),/dấu =/);
  assert.equal(s.revisions['Công việc'],revs()['Công việc']);
  assert.equal(s.baseline['Công việc'],rowsText(srv.remote,'Công việc'),'baseline khớp phiên bản mới nhận');
});

test('23. flushOnExit gửi tab con kèm tab cha',async()=>{
  memory.clear();timers.clear();
  const sheet=rawSheet(guestsBase());const a=device(sheet,guestsBase());await a.store.connect(a.state);
  a.state.schedule[0].tasks[0].done=true;a.store.queue(['Checklist']);
  fetches.length=0;a.store.flushOnExit();
  assert.equal(fetches.length,1);
  const body=JSON.parse(fetches[0].options.body);
  assert.deepEqual(Object.keys(body.changes),['Lịch trình','Checklist']);assert.deepEqual(Object.keys(body.expected),['Lịch trình','Checklist']);
});
