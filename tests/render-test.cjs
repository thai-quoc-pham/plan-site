/* Chạy toàn bộ mã giao diện trong Node với DOM giả để bắt lỗi dựng giao diện (không thay thế kiểm thử trên trình duyệt thật). */
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
function boot(saved,extra={},opts={}){
  const els={},handlers={},winHandlers={},writes=[];
  const mk=()=>({innerHTML:'',textContent:'',inert:false,dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(){},append(){},remove(){},setAttribute(){},focus(){},closest(){return null},matches(){return false},querySelector(){return null},querySelectorAll(){return[]}});
  const store={...(saved?{'wedding-planner-local-v1':JSON.stringify(saved)}:{}),...extra};
  const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{writes.push(k);store[k]=v},removeItem:k=>{delete store[k]}};
  const win={SHEET_CONFIG:{webAppUrl:''},localStorage:ls,addEventListener:(t,f)=>{(winHandlers[t]??=[]).push(f)},location:{hash:'',pathname:'/',search:''},history:{replaceState(){}},confirm:()=>true,prompt:()=>null,scrollTo(){}};
  const doc={querySelector:s=>els[s]??=mk(),querySelectorAll:()=>[],addEventListener:(t,f)=>{(handlers[t]??=[]).push(f)},createElement:()=>mk(),head:mk(),body:mk(),documentElement:mk()};
  Object.assign(win,{window:win,document:doc,localStorage:ls,location:win.location,history:win.history,console,Intl,Date,JSON,Math,crypto:require('node:crypto').webcrypto,setTimeout:()=>0,clearTimeout(){},Object,Array,String,Number,Map,Set,Error,Promise,URL,Blob:class{},CSS:{escape:s=>s},FormData:class{},TextEncoder,TextDecoder,navigator:opts.navigator||{},...(opts.fetch?{fetch:opts.fetch}:{}),requestAnimationFrame:f=>f()});
  vm.createContext(win);
  for(const f of ['sheet-config.js','sheet-schema.js','sheet-sync.js','stats.js','charts.js','xlsx.js','backups.js','app.js']){
    if(f==='sheet-schema.js'&&opts.webAppUrl!==undefined)win.SHEET_CONFIG.webAppUrl=opts.webAppUrl;
    vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),win,{filename:f});
  }
  return {html:()=>els['#app'].innerHTML,modal:()=>els['#modal-root'].innerHTML,toast:()=>els['#toast-root'].innerHTML,store,writes,win,
    fire:(type,ev={})=>{for(const h of winHandlers[type]||[])h(ev)},fireDoc:(type,ev={})=>{for(const h of handlers[type]||[])h(ev)},has:type=>!!winHandlers[type]?.length,
    change:(filter,value)=>{for(const h of handlers.change)h({target:{matches:q=>q==='[data-filter]',dataset:{filter},value}})},
    click:(action,dataset={})=>{const el={dataset:{action,...dataset},type:'button'};for(const h of handlers.click)h({target:{closest:()=>el,matches:()=>false}})}};
}
const base=extra=>({version:2,meta:{bride:'A',groom:'B',weddingDate:'',venue:'',tableSize:4,budgetTarget:'',...extra},schedule:[],todos:[],budget:[],guestGroups:[]});

// 1) Ngày cưới trống
let app=boot(base());
assert.match(app.html(),/Đang chọn ngày lành/);assert.doesNotMatch(app.html(),/còn \d+ ngày|đã qua/);
app=boot(base({weddingDate:'2027-03-16'}));
assert.doesNotMatch(app.html(),/Đang chọn ngày lành/);assert.match(app.html(),/16\/03\/2027/);

// 2) Ngân sách: trống, rồi có dữ liệu
app=boot(base());app.click('tab',{key:'budget'});
assert.match(app.html(),/Chưa đặt tổng ngân sách mục tiêu/);assert.match(app.html(),/Lịch thanh toán/);assert.doesNotMatch(app.html(),/class="donut"/);
const b=(id,category,estimate,actual,paid,due='')=>({id,name:'Khoản '+id,category,estimate,actual,paid,vendor:'NCC',due,note:''});
const st=base({budgetTarget:'140000000'});
st.budget=[b('1','Nhà hàng',100000000,120000000,50000000,'2020-01-01'),b('2','Hoa',10000000,'','','2999-01-01'),b('3','Trang phục',30000000,20000000,20000000)];
app=boot(st);app.click('tab',{key:'budget'});
let h=app.html();
assert.match(h,/class="donut"/);assert.match(h,/chart-progress over/);assert.match(h,/Vượt mục tiêu/);
assert.match(h,/Quá hạn/);assert.match(h,/Khoản 1/);assert.match(h,/hbar-row/);
const toneOf=(html,label)=>html.split('class="metric tone-').slice(1).map(part=>[part.split('"')[0],part.slice(0,part.indexOf('metric-value'))]).find(([,head])=>head.includes('</svg>'+label))?.[0];
assert.equal(toneOf(h,'Chi phí thực tế'),'wait');      // 140tr thực tế = 140tr dự trù
assert.equal(toneOf(h,'Chưa thanh toán'),'danger');     // còn nợ
assert.equal(toneOf(h,'Tổng dự trù'),'info');
const over=base({budgetTarget:'1'});over.budget=[b('1','A',100,150,150),b('2','B',50,50,50)];
app=boot(over);app.click('tab',{key:'budget'});h=app.html();
assert.equal(toneOf(h,'Chi phí thực tế'),'danger');     // 200 thực tế > 150 dự trù
assert.equal(toneOf(h,'Chưa thanh toán'),'good');       // đã trả hết
const under=base();under.budget=[b('1','A',100,60,10)];app=boot(under);app.click('tab',{key:'budget'});
assert.equal(toneOf(app.html(),'Chi phí thực tế'),'info');
app=boot(st);app.click('tab',{key:'budget'});
app.click('budget-target');assert.match(app.modal(),/Tổng ngân sách mục tiêu/);

// 2b) Lọc và sắp xếp khoản chi
app.change('budgetSort','cost-desc');
h=app.html();assert.ok(h.indexOf('Khoản 1')<h.indexOf('Khoản 3')&&h.indexOf('Khoản 3')<h.indexOf('Khoản 2</div>'));
app.change('budgetStatus','paid');h=app.html();
const rows=h.slice(h.indexOf('<tbody>'));assert.match(rows,/Khoản 3/);assert.doesNotMatch(rows,/Khoản 1</);
app.change('budgetStatus','all');app.change('budgetSort','default');

// 3) Khách mời: thống kê, cảnh báo, thiệp, bộ lọc
const gp=(id,name,rsvp,plus=0,x={})=>({id,name,rsvp,plus,phone:'',table:'',invited:false,checkedCount:0,note:'',...x});
const gst=base();gst.guestGroups=[{id:'g1',name:'Nhà trai',guests:[gp('1','Nguyễn Văn A','yes',1,{table:'1',invited:true,phone:'0901 234 567'}),gp('2','Trần B','pending',0,{invited:true}),gp('3','Lê C','no')]},{id:'g2',name:'Nhà gái',guests:[gp('4','nguyen van a','yes',4,{table:'1'}),gp('5','Võ D','pending')]}];
app=boot(gst);app.click('tab',{key:'guests'});h=app.html();
assert.match(h,/Cơ cấu xác nhận/);assert.match(h,/stackbar/);assert.match(h,/Trùng tên/);assert.match(h,/Bàn 1 có 7 người, vượt sức chứa 4/);
assert.match(h,/href="tel:09012345\d+"/);assert.match(h,/zalo\.me\/0901234567/);
assert.match(h,/aria-pressed="true"/);assert.match(h,/1 người chưa được xếp bàn|2 người chưa được xếp bàn/);
app.click('toggle-invited',{id:'5',group:'g2'});assert.match(JSON.stringify(JSON.parse(app.store['wedding-planner-local-v1']).guestGroups[1].guests[1].invited),/true/);
app.change('guestInvite','unsent');h=app.html();const list=h.slice(h.indexOf('guest-list'));
assert.doesNotMatch(list,/Trần B/);assert.doesNotMatch(list,/Lê C/);assert.match(list,/nguyen van a/);
app.change('guestInvite','all');app.change('guestSort','name');assert.match(app.html(),/Võ D/);
app.click('invite-group',{id:'g1'});assert.ok(JSON.parse(app.store['wedding-planner-local-v1']).guestGroups[0].guests.filter(x=>x.rsvp!=='no').every(x=>x.invited));
app=boot(base());app.click('tab',{key:'guests'});assert.doesNotMatch(app.html(),/Cơ cấu xác nhận/);
// 4) To-do: nút hoàn thành / hoàn tác thay cho nhân bản
const tst=base();tst.todos=[{id:'t1',title:'Việc một',category:'Khác',priority:'normal',due:'',assignee:'',status:'doing',notes:''}];
app=boot(tst);app.click('tab',{key:'todo'});h=app.html();
assert.doesNotMatch(h,/duplicate-todo|Nhân bản/);
assert.match(h,/data-action="complete-todo" data-id="t1"[^>]*aria-label="Đánh dấu hoàn thành: Việc một"/);
const savedTodos=()=>JSON.parse(app.store['wedding-planner-local-v1']).todos;
app.click('complete-todo',{id:'t1'});h=app.html();
assert.equal(savedTodos()[0].status,'done');assert.equal(savedTodos().length,1);
assert.match(h,/class="icon-btn small is-done" data-action="complete-todo"/);
assert.match(h,/aria-label="Chuyển về chưa hoàn thành: Việc một"/);assert.match(h,/todo-completed/);
app.click('complete-todo',{id:'t1'});h=app.html();
assert.equal(savedTodos()[0].status,'open');assert.match(h,/aria-label="Đánh dấu hoàn thành: Việc một"/);assert.doesNotMatch(h,/is-done|todo-completed/);

// 5) To-do: nút Đang làm và thứ tự Đang làm / Hoàn thành / Sửa / Xóa
const pst=base();pst.todos=[{id:'t1',title:'Việc một',category:'Khác',priority:'normal',due:'',assignee:'',status:'open',notes:''}];
app=boot(pst);app.click('tab',{key:'todo'});
const order=()=>[...app.html().matchAll(/data-action="(progress-todo|complete-todo|edit-todo|delete-todo)"/g)].map(m=>m[1]);
const todo=()=>JSON.parse(app.store['wedding-planner-local-v1']).todos[0].status;
assert.deepEqual(order(),['progress-todo','complete-todo','edit-todo','delete-todo']);
assert.match(app.html(),/class="icon-btn small can-start" data-action="progress-todo" data-id="t1"[^>]*aria-label="Chuyển sang đang làm: Việc một"/);
app.click('progress-todo',{id:'t1'});assert.equal(todo(),'doing');
assert.match(app.html(),/class="icon-btn small is-doing" data-action="progress-todo"[^>]*aria-label="Tạm dừng, chuyển về chưa làm: Việc một"/);
app.click('progress-todo',{id:'t1'});assert.equal(todo(),'open');
app.click('progress-todo',{id:'t1'});app.click('complete-todo',{id:'t1'});assert.equal(todo(),'done');   // đang làm -> hoàn thành
assert.match(app.html(),/class="icon-btn small can-start" data-action="progress-todo"/);
app.click('progress-todo',{id:'t1'});assert.equal(todo(),'doing');                                       // đã xong -> làm lại
assert.doesNotMatch(app.html(),/todo-completed/);

// 5) Nhớ tab đang xem khi tải lại trang
app=boot(base());assert.match(app.html(),/nav-btn active" data-action="tab" data-key="schedule"/);
app.click('tab',{key:'guests'});assert.equal(app.store['wedding-planner-view-v1'],'guests');
app=boot(base(),{'wedding-planner-view-v1':'guests'});
assert.match(app.html(),/nav-btn active" data-action="tab" data-key="guests"/);
app=boot(base(),{'wedding-planner-view-v1':'khong-co'});                 // giá trị lạ: về Lịch trình
assert.match(app.html(),/nav-btn active" data-action="tab" data-key="schedule"/);


// 6) Nhiều tab, bản sao trên máy, cảnh báo khi rời trang
const KEY='wedding-planner-local-v1',QKEY='wedding-planner-sheet-pending-v1',FAKE='https://script.google.com/macros/s/TEST/exec';
const t9=base();t9.todos=[{id:'t9',title:'Việc từ tab khác',category:'Khác',priority:'normal',due:'',assignee:'',status:'open',notes:''}];
app=boot(base(),{},{webAppUrl:FAKE});app.click('tab',{key:'todo'});
let before=app.writes.length;app.store[KEY]=JSON.stringify(t9);
app.fire('storage',{key:KEY,newValue:app.store[KEY]});
assert.match(app.html(),/Việc từ tab khác/);
assert.ok(!app.writes.slice(before).includes(KEY),'nhận state từ tab khác không được ghi lại vào localStorage');
assert.equal(app.store[KEY],JSON.stringify(t9));
assert.ok(JSON.parse(app.store[QKEY]).pending.includes('Công việc'),'tab ghi xếp hàng tab đã đổi');
app.fire('storage',{key:'khac',newValue:'{}'});app.fire('storage',{key:KEY,newValue:'không phải JSON'});assert.match(app.html(),/Việc từ tab khác/);

// beforeunload: chỉ cảnh báo khi còn thay đổi chưa gửi
assert.ok(app.has('beforeunload')&&app.has('pagehide')&&app.has('online')&&app.has('storage'));
const leave=()=>{const ev={prevented:false,preventDefault(){this.prevented=true}};app.fire('beforeunload',ev);return ev};
app=boot(base(),{},{webAppUrl:FAKE});assert.equal(leave().prevented,false);
app.click('budget-target');app.click('close-modal');
const tst2=base();tst2.todos=[{id:'t1',title:'Việc một',category:'Khác',priority:'normal',due:'',assignee:'',status:'open',notes:''}];
app=boot(tst2,{},{webAppUrl:FAKE});app.click('complete-todo',{id:'t1'});
let ev=leave();assert.equal(ev.prevented,true);assert.equal(ev.returnValue,'');

// Bản sao trên máy: liệt kê trong Cài đặt và khôi phục
const backupState=base({bride:'Cô dâu bản sao'});
const backups=JSON.stringify([{at:Date.UTC(2026,11,12,7,32),reason:'Trước khi tải từ Sheets',state:backupState}]);
app=boot(base(),{'wedding-planner-backups-v1':backups});app.click('settings');
assert.match(app.modal(),/Bản sao trên máy/);assert.match(app.modal(),/Trước khi tải từ Sheets/);
assert.match(app.modal(),/data-action="restore-backup" data-id="0"[^>]*aria-label="Khôi phục bản sao lúc [^"]+"/);
assert.doesNotMatch(app.modal(),/hãy tải lại dữ liệu trước khi tiếp tục/);
app.click('restore-backup',{id:'0',at:String(Date.UTC(2026,11,12,7,32))});
assert.equal(JSON.parse(app.store[KEY]).meta.bride,'Cô dâu bản sao');assert.equal(app.modal(),'');
assert.equal(JSON.parse(app.store['wedding-planner-backups-v1'])[0].reason,'Trước khi khôi phục bản sao','lưu dữ liệu hiện tại trước khi khôi phục');
app=boot(base());app.click('settings');assert.match(app.modal(),/Chưa có bản sao/);
app=boot(base(),{'wedding-planner-backups-v1':backups});app.win.confirm=()=>false;app.click('settings');app.click('restore-backup',{id:'0',at:String(Date.UTC(2026,11,12,7,32))});
assert.equal(JSON.parse(app.store[KEY]).meta.bride,'A','Hủy thì không khôi phục');
// Xóa tất cả dữ liệu: lưu bản sao trước
app=boot(t9);app.click('reset-data');assert.equal(JSON.parse(app.store['wedding-planner-backups-v1'])[0].state.todos[0].id,'t9');

// Tab phụ: không có khóa đồng bộ
let waitLock=null;
const locks={request:(name,o,cb)=>{assert.equal(name,'wedding-planner-sync');if(typeof o==='function'){waitLock=o;return new Promise(()=>{})}return Promise.resolve(cb(null))}};
app=boot(tst2,{},{webAppUrl:FAKE,navigator:{locks}});
assert.match(app.html(),/Tab khác đang đồng bộ Google Sheets/);assert.equal(typeof waitLock,'function','tab phụ xếp hàng chờ khóa');
before=app.writes.length;app.click('complete-todo',{id:'t1'});
assert.equal(JSON.parse(app.store[KEY]).todos[0].status,'done');assert.ok(!app.writes.slice(before).includes(QKEY),'tab phụ không ghi hàng đợi đồng bộ');
assert.equal(leave().prevented,false,'tab phụ không cảnh báo khi đóng');
app.click('retry-sheet');assert.match(app.toast(),/Tab khác đang đồng bộ/);
app.store[KEY]=JSON.stringify(t9);before=app.writes.length;app.fire('storage',{key:KEY,newValue:app.store[KEY]});app.click('tab',{key:'todo'});
assert.match(app.html(),/Việc từ tab khác/);assert.ok(!app.writes.slice(before).some(k=>k===KEY||k===QKEY));
app.store['wedding-planner-sync-status']=JSON.stringify({message:'✓ Đã đồng bộ lúc 14:32',error:false});
app.fire('storage',{key:'wedding-planner-sync-status',newValue:app.store['wedding-planner-sync-status']});
app.click('tab',{key:'schedule'});assert.match(app.html(),/Tab khác đang đồng bộ Google Sheets · ✓ Đã đồng bộ lúc 14:32/);
app.store['wedding-planner-sync-status']=JSON.stringify({message:'Mất kết nối · thử lại sau 5 giây',error:true});
app.fire('storage',{key:'wedding-planner-sync-status',newValue:app.store['wedding-planner-sync-status']});app.click('tab',{key:'todo'});
assert.match(app.html(),/class="save-caption sync-error">Tab khác đang đồng bộ Google Sheets · Mất kết nối/,'lỗi của tab ghi vẫn tô đỏ sau khi dựng lại');
// Tab phụ được khóa khi tab ghi đóng: hàng đợi đã lưu sạch → không gửi gì (tab ghi cũ đã nhận và gửi thay đổi qua storage)
app=boot(tst2,{},{webAppUrl:FAKE,navigator:{locks}});app.click('complete-todo',{id:'t1'});
waitLock({name:'wedding-planner-sync'});
assert.deepEqual(JSON.parse(app.store[QKEY]??'{"pending":[]}').pending,[],'tab phụ không tự xếp hàng thay đổi đã giao cho tab ghi');assert.doesNotMatch(app.html(),/Tab khác đang đồng bộ/);
// Sửa lúc chưa biết vai trò rồi được khóa ngay: vẫn xếp hàng
let grant=null;
app=boot(tst2,{},{webAppUrl:FAKE,navigator:{locks:{request:(n,o,cb)=>{grant=cb;return new Promise(()=>{})}}}});
app.click('complete-todo',{id:'t1'});grant({name:'wedding-planner-sync'});
assert.deepEqual(JSON.parse(app.store[QKEY]).pending,['Công việc']);
// Sửa lúc chờ rồi thành tab phụ: bỏ, tab ghi lo
app=boot(tst2,{},{webAppUrl:FAKE,navigator:{locks:{request:(n,o,cb)=>{if(typeof o==='function'){waitLock=o;return new Promise(()=>{})}grant=cb;return new Promise(()=>{})}}}});
app.click('complete-todo',{id:'t1'});grant(null);waitLock({name:'wedding-planner-sync'});
assert.deepEqual(JSON.parse(app.store[QKEY]??'{"pending":[]}').pending,[]);

// Mở trang: dữ liệu máy khác Sheet và không có thay đổi chờ gửi → lưu bản sao rồi lấy dữ liệu Sheet (fetch giả, không gọi mạng)
const Schema=require('../sheet-schema.js');
const remoteState=base({bride:'Cô dâu trên Sheet'}),revisions=Object.fromEntries(Schema.names.map(n=>[n,'r2']));
const fakeFetch=async()=>({ok:true,json:async()=>({ok:true,matrices:Schema.matrixFor(remoteState),revisions})});
(async()=>{
  app=boot(t9,{'wedding-planner-anonymous-sync-v1':'1'},{webAppUrl:FAKE,fetch:fakeFetch});
  for(let i=0;i<5;i++)await new Promise(r=>setImmediate(r));
  assert.equal(JSON.parse(app.store[KEY]).meta.bride,'Cô dâu trên Sheet');
  const saved=JSON.parse(app.store['wedding-planner-backups-v1']);
  assert.equal(saved.length,1);assert.equal(saved[0].reason,'Trước khi tải từ Sheets');assert.equal(saved[0].state.todos[0].id,'t9');
  app=boot(remoteState,{'wedding-planner-anonymous-sync-v1':'1'},{webAppUrl:FAKE,fetch:fakeFetch});   // giống Sheet: không lưu bản sao
  for(let i=0;i<5;i++)await new Promise(r=>setImmediate(r));
  assert.equal(app.store['wedding-planner-backups-v1'],undefined);
  // navigator.locks lỗi: vẫn đồng bộ như một tab
  app=boot(base(),{},{webAppUrl:FAKE,navigator:{locks:{request:()=>Promise.reject(Error('SecurityError'))}}});
  for(let i=0;i<3;i++)await new Promise(r=>setImmediate(r));
  assert.doesNotMatch(app.html(),/Tab khác đang đồng bộ/);
  before=app.writes.length;app.click('complete-todo',{id:'x'});app.store[KEY]=JSON.stringify(t9);app.fire('storage',{key:KEY,newValue:app.store[KEY]});
  assert.ok(JSON.parse(app.store[QKEY]).pending.includes('Công việc'),'khóa lỗi: tab này là tab ghi');
  // Yêu cầu chờ khóa (lần hai) lỗi: vẫn thành tab ghi
  app=boot(base(),{},{webAppUrl:FAKE,navigator:{locks:{request:(n,o,cb)=>typeof o==='function'?Promise.reject(Error('AbortError')):Promise.resolve(cb(null))}}});
  for(let i=0;i<3;i++)await new Promise(r=>setImmediate(r));
  assert.doesNotMatch(app.html(),/Tab khác đang đồng bộ/,'khóa chờ lỗi: tab phụ thành tab ghi');
  // Hàng đợi đã lưu còn tab chờ gửi: tab mới được khóa giữ cặp phiên bản + baseline cũ và gộp, không ghi đè mù
  {
    const todo=(id,title)=>({id,title,category:'Khác',priority:'normal',due:'',assignee:'',status:'open',notes:''});
    const synced=base();synced.todos=[todo('t1','Việc một')];
    const local=base();local.todos=[{...todo('t1','Việc một'),status:'done'}];          // tab phụ sửa, tab ghi cũ chưa gửi xong
    let sheet=base();sheet.todos=[todo('t1','Việc một'),todo('t2','Thêm từ điện thoại')];   // máy khác thêm t2
    const rev=n=>Object.fromEntries(Schema.names.map(name=>[name,n]));let sheetRev=rev('r5');
    const posts=[],matrices=()=>Schema.matrixFor(sheet);
    const fetch=async(url,o)=>{
      if(o.method!=='POST')return{ok:true,json:async()=>({ok:true,matrices:matrices(),revisions:sheetRev})};
      const b=JSON.parse(o.body);posts.push(b);
      if(Object.keys(b.expected).some(n=>b.expected[n]!==sheetRev[n]))return{ok:true,json:async()=>({ok:false,conflict:Object.keys(b.expected),matrices:matrices(),revisions:sheetRev})};
      const rows=Schema.rowsFor(sheet);Object.assign(rows,b.changes);
      sheet=Schema.parse(Object.fromEntries(Schema.names.map(n=>[n,[Schema.columns[n],...rows[n].map((r,i)=>[i+1,...r])]])),sheet);sheetRev={...sheetRev,...Object.fromEntries(Object.keys(b.changes).map(n=>[n,'r6']))};
      return{ok:true,json:async()=>({ok:true,matrices:matrices(),revisions:sheetRev})};
    };
    const queue={pending:['Công việc'],revisions:rev('r4'),baseline:{'Công việc':JSON.stringify(Schema.rowsFor(synced)['Công việc'])},sent:{}};
    let take;const lk={request:(n,o,cb)=>{if(typeof o==='function'){take=o;return new Promise(()=>{})}return Promise.resolve(cb(null))}};
    app=boot(local,{'wedding-planner-anonymous-sync-v1':'1',[QKEY]:JSON.stringify(queue)},{webAppUrl:FAKE,fetch,navigator:{locks:lk}});
    assert.deepEqual(JSON.parse(app.store[QKEY]).pending,['Công việc'],'tab phụ không đụng hàng đợi');
    take({name:'wedding-planner-sync'});
    assert.deepEqual(JSON.parse(app.store[QKEY]).pending,['Công việc']);
    for(let i=0;i<30;i++)await new Promise(r=>setImmediate(r));
    assert.equal(posts[0].expected['Công việc'],'r4','giữ phiên bản đã biết của tab chờ gửi');
    assert.ok(posts.length>=2,'xung đột → gộp rồi gửi lại');
    const sentIds=posts.at(-1).changes['Công việc'].map(r=>r[0]);
    assert.deepEqual(sentIds.sort(),['t1','t2'],'không xóa dòng máy khác thêm');
    assert.equal(sheet.todos.find(x=>x.id==='t1').status,'done');assert.ok(sheet.todos.some(x=>x.id==='t2'));
    assert.deepEqual(JSON.parse(app.store[KEY]).todos.map(x=>x.id).sort(),['t1','t2']);
    assert.deepEqual(JSON.parse(app.store[QKEY]).pending,[]);
  }
  // Lần tải Sheet đầu tiên thất bại: có mạng lại hoặc quay lại trang thì tự tải lại, không chồng hai lần tải
  {
    const tick=()=>new Promise(r=>setImmediate(r));
    let gets=0,fail=true;
    const fetch=async(url,o)=>{if(o.method==='GET')gets++;if(fail)throw new TypeError('Failed to fetch');return{ok:true,json:async()=>({ok:true,matrices:Schema.matrixFor(remoteState),revisions})}};
    app=boot(t9,{'wedding-planner-anonymous-sync-v1':'1'},{webAppUrl:FAKE,fetch});
    for(let i=0;i<5;i++)await tick();
    assert.equal(gets,1);assert.equal(JSON.parse(app.store[KEY]).meta.bride,'A','chưa tải được Sheet');
    fail=false;app.fire('online');app.fire('online');
    for(let i=0;i<5;i++)await tick();
    assert.equal(gets,2,'có mạng lại: tải lại đúng một lần');
    assert.equal(JSON.parse(app.store[KEY]).meta.bride,'Cô dâu trên Sheet');
    app.fire('online');for(let i=0;i<5;i++)await tick();
    assert.equal(gets,2,'đã tải được: chỉ thử gửi hàng đợi, không tải lại');
    gets=0;fail=true;
    app=boot(t9,{'wedding-planner-anonymous-sync-v1':'1'},{webAppUrl:FAKE,fetch});
    for(let i=0;i<5;i++)await tick();
    fail=false;app.win.document.visibilityState='visible';app.fireDoc('visibilitychange');
    for(let i=0;i<5;i++)await tick();
    assert.equal(gets,2,'quay lại trang: tải lại');assert.equal(JSON.parse(app.store[KEY]).meta.bride,'Cô dâu trên Sheet');
  }
  // Bộ nhớ đầy khi lưu: bỏ bớt bản sao cũ nhất rồi lưu lại; bỏ hết vẫn không vừa thì báo như cũ
  {
    const BKEY='wedding-planner-backups-v1',quota=()=>Object.assign(new Error('full'),{name:'QuotaExceededError'});
    const three=JSON.stringify(['r2','r1','r0'].map((reason,i)=>({at:i,reason,state:base()})));
    app=boot(tst2,{[BKEY]:three});
    const ls=app.win.localStorage,set=ls.setItem,toasts=[];
    let shown='';Object.defineProperty(app.win.document.querySelector('#toast-root'),'innerHTML',{get:()=>shown,set:v=>{shown=v;toasts.push(v)}});
    ls.setItem=(k,v)=>{if(k===KEY&&JSON.parse(app.store[BKEY]||'[]').length>1)throw quota();set(k,v)};
    app.click('complete-todo',{id:'t1'});
    assert.equal(JSON.parse(app.store[KEY]).todos[0].status,'done');
    assert.deepEqual(JSON.parse(app.store[BKEY]).map(b=>b.reason),['r2'],'bỏ bản cũ nhất đến khi vừa');
    assert.ok(!toasts.some(t=>/bộ nhớ/.test(t)),toasts.join(' | '));
    ls.setItem=(k,v)=>{if(k===KEY)throw quota();set(k,v)};
    app.click('complete-todo',{id:'t1'});
    assert.ok(toasts.some(t=>/bộ nhớ trình duyệt đã đầy/.test(t)),toasts.join(' | '));
    assert.deepEqual(JSON.parse(app.store[BKEY]).map(b=>b.reason),['r2'],'không giúp được thì giữ lại bản sao');
  }
  console.log('PASS: dựng giao diện ngày cưới trống, ngân sách, khách mời, nút hoàn thành To-do, nhớ tab khi tải lại, nhiều tab, bản sao trên máy, cảnh báo rời trang');
})().catch(err=>{console.error(err);process.exit(1)});
