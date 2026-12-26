/* Chạy toàn bộ mã giao diện trong Node với DOM giả để bắt lỗi dựng giao diện (không thay thế kiểm thử trên trình duyệt thật). */
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
function boot(saved,extra={},opts={}){
  const els={},handlers={},winHandlers={},writes=[];
  const mk=()=>({innerHTML:'',textContent:'',inert:false,dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(){},append(){},remove(){},setAttribute(){},focus(){},closest(){return null},matches(){return false},querySelector(){return null},querySelectorAll(){return[]}});
  const store={...(saved?{'wedding-planner-local-v1':JSON.stringify(saved)}:{}),...extra};
  const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{writes.push(k);store[k]=v},removeItem:k=>{delete store[k]},get length(){return Object.keys(store).length},key:i=>Object.keys(store)[i]??null};
  const win={SHEET_CONFIG:{webAppUrl:''},localStorage:ls,addEventListener:(t,f)=>{(winHandlers[t]??=[]).push(f)},location:{hash:'',pathname:'/',search:''},history:{replaceState(){}},confirm:()=>true,prompt:()=>null,scrollTo(){}};
  const doc={querySelector:s=>els[s]??=mk(),querySelectorAll:()=>[],addEventListener:(t,f)=>{(handlers[t]??=[]).push(f)},createElement:()=>mk(),head:mk(),body:mk(),documentElement:mk()};
  Object.assign(win,{window:win,document:doc,localStorage:ls,location:win.location,history:win.history,console,Intl,Date,JSON,Math,crypto:require('node:crypto').webcrypto,setTimeout:()=>0,clearTimeout(){},Object,Array,String,Number,Map,Set,Error,Promise,URL,Blob:class{},CSS:{escape:s=>s},FormData:opts.FormData||class{},TextEncoder,TextDecoder,navigator:opts.navigator||{},...(opts.fetch?{fetch:opts.fetch}:{}),requestAnimationFrame:f=>f()});
  vm.createContext(win);
  for(const f of ['sheet-config.js','sheet-schema.js','tab-data.js','sheet-sync.js','stats.js','seating.js','restaurant.js','charts.js','xlsx.js','backups.js','services.js','day-names.js','app.js']){
    if(f==='sheet-schema.js'&&opts.webAppUrl!==undefined)win.SHEET_CONFIG.webAppUrl=opts.webAppUrl;
    vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),win,{filename:f});
  }
  return {html:()=>els['#app'].innerHTML,modal:()=>els['#modal-root'].innerHTML,toast:()=>els['#toast-root'].innerHTML,store,writes,win,
    fire:(type,ev={})=>{for(const h of winHandlers[type]||[])h(ev)},fireDoc:(type,ev={})=>{for(const h of handlers[type]||[])h(ev)},has:type=>!!winHandlers[type]?.length,
    change:(filter,value)=>{for(const h of handlers.change)h({target:{matches:q=>q==='[data-filter]',dataset:{filter},value}})},
    submit:(form,id,data,rows)=>{for(const h of handlers.submit)h({preventDefault(){},target:{id:'editor-form',dataset:{form,id},__data:data,querySelectorAll:()=>rows||[]}})},
    click:(action,dataset={})=>{const el={dataset:{action,...dataset},type:'button'};for(const h of handlers.click)h({target:{closest:()=>el,matches:()=>false}})}};
}
const base=extra=>({version:2,meta:{bride:'A',groom:'B',weddingDate:'',venue:'',tableSize:4,budgetTarget:'',...extra},schedule:[],todos:[],budget:[],guestGroups:[]});

// 1) Ngày cưới trống
let app=boot(base());
assert.match(app.html(),/<h1>Lịch trình/);
app=boot(base({weddingDate:'2027-03-16'}));
app.click('wedding-info');assert.match(app.modal(),/2027-03-16/);

// 1b) Sửa tên ngày ở tab Lịch trình
{
  const FD=class{constructor(f){this.d=f.__data}entries(){return Object.entries(this.d)}};
  const s=base({weddingDate:'2027-07-09'}),ev=(id,date,title)=>({id,date,start:'08:00',end:'',title,kind:'',venue:'',owner:'',status:'planned',notes:'',major:false,tasks:[]});
  const none=boot(s);assert.doesNotMatch(none.html(),/data-action="day-names"/,'chưa có ngày nào thì không hiện nút');
  s.schedule=[ev('1','2027-03-28','Dạm ngõ'),ev('2','2027-07-03','Ra nhà hàng'),ev('3','2027-07-09','Rước dâu')];
  const a=boot(s,{},{FormData:FD}),titles=()=>[...a.html().matchAll(/class="day-title">([^·]+) ·/g)].map(m=>m[1]);
  assert.deepEqual(titles(),['Dạm ngõ','Sự kiện khác','Ngày cưới']);
  a.click('day-names');assert.equal((a.modal().match(/name="day-\d{4}-\d{2}-\d{2}"/g)||[]).length,3);assert.match(a.modal(),/value="Sự kiện khác"/);
  a.submit('day-names','',{'day-2027-03-28':'Dạm ngõ','day-2027-07-03':'Tiệc <b>nhà gái</b>','day-2027-07-09':'Lễ thành hôn'});
  assert.deepEqual(titles(),['Dạm ngõ','Tiệc &lt;b&gt;nhà gái&lt;/b&gt;','Lễ thành hôn']);assert.match(a.html(),/03\/07 · Tiệc &lt;b&gt;/);
  assert.equal(a.modal(),'','lưu xong thì đóng popup');
  const saved=JSON.parse(a.store['wedding-planner-local-v1']);
  assert.deepEqual(Object.keys(saved.meta).filter(k=>k.startsWith('dayName:')),['dayName:2027-07-03','dayName:2027-07-09']);
  const again=boot(saved);assert.match(again.html(),/Lễ thành hôn · /);
}

// 1c) Cảnh báo sự kiện: dưới tiêu đề, trên các thẻ số liệu, ở mọi tab
{
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);const p=x=>String(x).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
  const ev=(id,date)=>({id,date,start:'08:00',end:'',title:'Mốc '+id,kind:'',venue:'',owner:'',status:'planned',notes:'',major:false,tasks:[]});
  const s=base();s.meta['dayName:'+day(3)]='Tiệc <i>';s.schedule=[ev('0',day(0)),ev('1',day(3)),ev('2',day(3)),ev('3',day(8)),ev('4',day(-1))];
  const a=boot(s),h=a.html();
  assert.equal((h.match(/<li class="notice/g)||[]).length,2,'mỗi ngày một cảnh báo');
  assert.match(h,/Hôm nay là ngày Sự kiện khác/);assert.match(h,/Còn 3 ngày nữa đến Tiệc &lt;i&gt;/);
  assert.ok(h.indexOf('<h1>Lịch trình')<h.indexOf('event-alerts')&&h.indexOf('event-alerts')<h.indexOf('class="metrics"'));
  for(const key of ['todo','guests','budget','restaurant','services']){
    a.click('tab',{key});const t=a.html();assert.equal((t.match(/<li class="notice/g)||[]).length,2,key);
    assert.ok(t.indexOf('</h1>')<t.indexOf('event-alerts'),key);
  }
  s.schedule=[ev('3',day(8))];assert.doesNotMatch(boot(s).html(),/event-alerts/,'không có cảnh báo thì không có khung trống');
}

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
assert.match(h,/Cơ cấu xác nhận/);assert.match(h,/stackbar/);assert.match(h,/Trùng tên/);assert.match(h,/Bàn 1 có 7 người chắc chắn, vượt sức chứa 4/);
assert.match(h,/href="tel:09012345\d+"/);assert.match(h,/zalo\.me\/0901234567/);
assert.match(h,/aria-pressed="true"/);assert.match(h,/1 người chưa được xếp bàn|2 người chưa được xếp bàn/);
app.click('toggle-invited',{id:'5',group:'g2'});assert.match(JSON.stringify(JSON.parse(app.store['wedding-planner-local-v1']).guestGroups[1].guests[1].invited),/true/);
app.change('guestInvite','unsent');h=app.html();const list=h.slice(h.indexOf('guest-list'));
assert.doesNotMatch(list,/Trần B/);assert.doesNotMatch(list,/Lê C/);assert.match(list,/nguyen van a/);
app.change('guestInvite','all');app.change('guestSort','name');assert.match(app.html(),/Võ D/);
app.click('invite-group',{id:'g1'});assert.ok(JSON.parse(app.store['wedding-planner-local-v1']).guestGroups[0].guests.filter(x=>x.rsvp!=='no').every(x=>x.invited));
app=boot(base());app.click('tab',{key:'guests'});assert.doesNotMatch(app.html(),/Cơ cấu xác nhận/);
// 3b) Thêm khách nhanh bằng Enter: bộ gõ tiếng Việt có thể báo Enter hai lần (lúc chốt chữ và Enter thật)
{
  const qg=base();qg.guestGroups=[{id:'g1',name:'Nhà trai',guests:[]},{id:'g2',name:'Nhà gái',guests:[]}];
  app=boot(qg);app.click('tab',{key:'guests'});
  const guestsOf=g=>JSON.parse(app.store['wedding-planner-local-v1']).guestGroups.find(x=>x.id===g).guests;
  const type=(g,value)=>{app.win.document.querySelector(`input[data-action="quick-guest"][data-group="${g}"]`).value=value};
  const enter=(g,ev={})=>app.fireDoc('keydown',{key:'Enter',keyCode:13,isComposing:false,preventDefault(){},target:{dataset:{action:'quick-guest',group:g}},...ev});
  type('g1','Lan');enter('g1',{isComposing:true,keyCode:229});
  assert.equal(guestsOf('g1').length,0,'Enter lúc bộ gõ đang ghép chữ không thêm khách');
  enter('g1',{keyCode:229});
  assert.equal(guestsOf('g1').length,0,'Enter mang mã 229 của bộ gõ (Safari) không thêm khách');
  enter('g1');enter('g1');
  assert.equal(guestsOf('g1').length,1,'Enter báo hai lần liền nhau với cùng tên chỉ thêm 1 khách');
  assert.equal(guestsOf('g1')[0].name,'Lan');assert.equal(guestsOf('g1')[0].plus,0,'chỉ nhập tên: đi 1 mình');
  type('g1','Lan');app.click('quick-guest-button',{group:'g1'});
  assert.equal(guestsOf('g1').length,1,'bấm nút Enter ↵ ngay sau Enter cùng tên không thêm trùng');
  type('g1','Minh Anh +2');enter('g1');
  assert.deepEqual(guestsOf('g1').map(p=>[p.name,p.plus]),[['Lan',0],['Minh Anh',2]],'tên khác vẫn thêm được ngay');
  type('g2','Lan');enter('g2');
  assert.equal(guestsOf('g2').length,1,'cùng tên ở nhóm khác vẫn thêm được');
  assert.match(app.html(),/Lan/);
}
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

// 4b) To-do: Đang làm → Chưa làm → Hoàn thành, trong mỗi nhóm hạn gần trước, chưa đặt hạn xuống cuối
const sortSt=base();const tk=(id,status,due)=>({id,title:'Sắp '+id,category:'Khác',priority:'normal',due,assignee:'',status,notes:''});
sortSt.todos=[tk('a','done','2027-01-01'),tk('b','open',''),tk('c','open','2027-03-01'),tk('d','doing','2027-05-01'),tk('e','open','2027-02-01'),tk('f','doing','2027-04-01'),tk('g','done','2026-12-01'),tk('h','lạ','2026-01-01')];
app=boot(sortSt);app.click('tab',{key:'todo'});
assert.deepEqual([...app.html().matchAll(/data-action="edit-todo" data-id="([a-z])"/g)].map(m=>m[1]),['f','d','h','e','c','b','g','a']);

// 4c) Thanh tiêu đề không có ngày cưới hay nút: nút thêm đã có trong panel bên dưới ở mọi tab
for(const [key,action] of [['schedule','new-schedule'],['todo','new-todo'],['budget','new-budget'],['guests','bulk-guests']]){
  app=boot(base({weddingDate:'2027-07-09'}));app.click('tab',{key});h=app.html();
  const head=h.slice(h.indexOf('class="masthead"'),h.indexOf('</section>',h.indexOf('class="masthead"')));
  assert.doesNotMatch(head,/date-pill|còn \d+ ngày|09\/07\/2027|data-action=/,key);
  assert.ok(h.includes(`data-action="${action}"`),key+': vẫn còn nút thêm trong panel');
}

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


// 6) Đồng bộ theo lệnh ID: nhiều tab, bản sao trên máy, cảnh báo khi rời trang, máy trống không làm trống Sheet
const Schema=require('../sheet-schema.js');
const KEY='wedding-planner-local-v1',OKEY='wedding-planner-sheet-ops-v1',QKEY='wedding-planner-sheet-pending-v1',FAKE='https://script.google.com/macros/s/TEST/exec';
const INBOX='wedding-planner-sheet-inbox-v1:';
// Lệnh chờ = hàng đợi + thư của tab không giữ việc đồng bộ
const ops=app=>[OKEY,...Object.keys(app.store).filter(k=>k.startsWith(INBOX)).sort()].flatMap(k=>JSON.parse(app.store[k]??'[]'));
const mkTodo=(id,title,status='open')=>({id,title,category:'Khác',priority:'normal',due:'',assignee:'',status,notes:'',origin:''});
const t9=base();t9.todos=[mkTodo('t9','Việc từ tab khác')];
const tst2=base();tst2.todos=[mkTodo('t1','Việc một')];
// Server giả áp lệnh như Code.gs
function server(sheetState){
  const srv={rows:Schema.rowsFor(sheetState),gets:0,posts:[],fail:false};
  const reply=extra=>({ok:true,json:async()=>({ok:true,matrices:Schema.matrixFor(Schema.stateFromRows(srv.rows,sheetState)),...extra})});
  srv.fetch=async(url,o)=>{
    if(srv.fail)throw new TypeError('Failed to fetch');
    if(o.method==='GET'){srv.gets++;return reply({})}
    const b=JSON.parse(o.body);srv.posts.push(b);assert.ok(!('changes' in b),'không bao giờ gửi cả tab');
    // srv.reject: Code.gs từ chối riêng lệnh đầu tiên của lượt gửi (không ghi), các lệnh khác vẫn áp.
    const rejected=srv.reject?b.ops.slice(0,1):[];srv.reject=false;
    const r=Schema.applyOps(srv.rows,b.ops.slice(rejected.length));srv.rows=r.rows;
    return reply({results:[...rejected.map(o=>({opId:o.opId,status:'rejected',error:'Một ô có quá nhiều ký tự.'})),...r.results]});
  };
  return srv;
}
const tick=async(n=10)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};
const runTimers=app=>{app.win.setTimeout=f=>{setImmediate(f);return 1}};

// Tab khác ghi dữ liệu (kể cả dữ liệu trống) vào localStorage: chỉ dựng lại giao diện, không sinh lệnh
app=boot(base(),{},{webAppUrl:FAKE});app.click('tab',{key:'todo'});
let before=app.writes.length;app.store[KEY]=JSON.stringify(t9);
app.fire('storage',{key:KEY,newValue:app.store[KEY]});
assert.match(app.html(),/Việc từ tab khác/);
assert.ok(!app.writes.slice(before).includes(KEY),'nhận state từ tab khác không được ghi lại vào localStorage');
assert.deepEqual(ops(app),[],'không sinh lệnh từ dữ liệu của tab khác');
app.store[KEY]=JSON.stringify(base());app.fire('storage',{key:KEY,newValue:app.store[KEY]});assert.deepEqual(ops(app),[]);
{ // thư của tab khác: tab đồng bộ gộp vào hàng đợi; bị xóa (newValue null) thì không làm gì
  const a=boot(base(),{},{webAppUrl:''}),key=INBOX+'000000000000001:khac0000:00000001',op={opId:'mail-1',type:'update',tab:'Công việc',id:'t1',fields:{'Công việc':'Từ tab khác'}};
  a.store[key]=JSON.stringify([op]);a.fire('storage',{key,newValue:a.store[key]});
  assert.deepEqual(JSON.parse(a.store[OKEY]),[op]);assert.equal(a.store[key],undefined);
}
app.fire('storage',{key:'khac',newValue:'{}'});app.fire('storage',{key:KEY,newValue:'không phải JSON'});

// Mỗi thao tác chỉ sinh lệnh cho đúng dòng đó
app=boot(tst2,{},{webAppUrl:FAKE});app.click('complete-todo',{id:'t1'});
assert.deepEqual(ops(app).map(o=>[o.type,o.tab,o.id,o.fields]),[['update','Công việc','t1',{'Trạng thái':'done'}]]);
const gst2=base();gst2.guestGroups=[{id:'g1',name:'Nhà trai',guests:[1,2,3,4,5].map(i=>gp(String(i),'Khách '+i,'yes'))},{id:'g2',name:'Nhà gái',guests:[]}];
app=boot(gst2,{},{webAppUrl:FAKE});app.click('delete-group',{id:'g1'});
assert.deepEqual(ops(app).map(o=>o.type+':'+o.tab+':'+o.id),['update:Nhóm khách:g2','delete:Nhóm khách:g1'],'xóa nhóm: một lệnh xóa, khách do Sheet xóa theo');

// beforeunload: chỉ cảnh báo khi còn lệnh chưa gửi
assert.ok(app.has('beforeunload')&&app.has('pagehide')&&app.has('online')&&app.has('storage'));
const leave=()=>{const ev={prevented:false,preventDefault(){this.prevented=true}};app.fire('beforeunload',ev);return ev};
app=boot(base(),{},{webAppUrl:FAKE});assert.equal(leave().prevented,false);
app.click('budget-target');app.click('close-modal');
app=boot(tst2,{},{webAppUrl:FAKE});app.click('complete-todo',{id:'t1'});
let ev=leave();assert.equal(ev.prevented,true);assert.equal(ev.returnValue,'');

// Cài đặt: không còn nút xóa tất cả / ghi đè; có nút bỏ thay đổi chưa gửi
app=boot(base());app.click('settings');
assert.doesNotMatch(app.modal(),/reset-data|upload-sheet|Xóa tất cả dữ liệu|Ghi dữ liệu máy lên Sheets/);
assert.doesNotMatch(app.modal(),/data-action="discard-pending"/,'không có gì chờ gửi thì không hiện nút xóa');assert.match(app.modal(),/Chưa có bản sao/);

// Nội dung mẫu chỉ nằm trong Cài đặt, không còn ở các tab
// (T-04: các nút này chờ tải đủ dữ liệu từ Sheet; ở đây chưa cấu hình Sheet nên chạy ngay)
app=boot(base({weddingDate:'2027-03-16'}),{},{webAppUrl:''});
for(const key of ['schedule','todo','guests','budget']){app.click('tab',{key});assert.doesNotMatch(app.html(),/data-action="seed-/,`tab ${key} không còn nút mẫu`)}
app.click('settings');
assert.match(app.modal(),/Nội dung mẫu/);
for(const a of ['seed-schedule','seed-todo','seed-todo-extended','seed-budget'])assert.match(app.modal(),new RegExp(`data-action="${a}"`));
app.click('seed-schedule');assert.ok(JSON.parse(app.store[KEY]).schedule.length>0);
app.click('seed-todo');assert.equal(JSON.parse(app.store[KEY]).todos.length,12);
app.click('seed-budget');const nBudget=JSON.parse(app.store[KEY]).budget.length;assert.ok(nBudget>0);
app.click('seed-budget');assert.equal(JSON.parse(app.store[KEY]).budget.length,nBudget,'bấm lại không tạo khoản trùng');

// Bản sao trên máy: khôi phục chỉ thêm/sửa, không xóa; "Thêm dòng thiếu" chỉ thêm
const backupState=base({bride:'Cô dâu bản sao'});backupState.todos=[mkTodo('b1','Việc trong bản sao')];
const backups=JSON.stringify([{at:Date.UTC(2026,11,12,7,32),reason:'Trước khi tải từ Sheets',state:backupState}]);
const at=String(Date.UTC(2026,11,12,7,32));
app=boot(tst2,{'wedding-planner-backups-v1':backups},{webAppUrl:''});app.click('settings');
assert.match(app.modal(),/Bản sao trên máy/);assert.match(app.modal(),/Trước khi tải từ Sheets/);
assert.match(app.modal(),/data-action="restore-backup" data-id="0"[^>]*aria-label="Khôi phục bản sao lúc [^"]+"/);
assert.match(app.modal(),/<div class="backup-actions">/);assert.match(app.modal(),/data-action="add-missing-backup" data-id="0"[^>]*aria-label="Thêm lên Sheet các dòng chỉ có trong bản sao lúc [^"]+"/);
app.click('add-missing-backup',{id:'0',at});
assert.deepEqual(ops(app).map(o=>o.type+':'+o.id),['add:b1']);
assert.deepEqual(JSON.parse(app.store[KEY]).todos.map(t=>t.id),['t1','b1']);assert.equal(JSON.parse(app.store[KEY]).meta.bride,'A','không sửa dòng đã có');
app=boot(tst2,{'wedding-planner-backups-v1':backups},{webAppUrl:''});app.click('settings');
app.click('restore-backup',{id:'0',at});
assert.equal(JSON.parse(app.store[KEY]).meta.bride,'Cô dâu bản sao');assert.equal(app.modal(),'');
assert.ok(ops(app).length&&ops(app).every(o=>o.type!=='delete'),'khôi phục không xóa dòng trên Sheet');
assert.equal(JSON.parse(app.store['wedding-planner-backups-v1'])[0].reason,'Trước khi khôi phục bản sao','lưu dữ liệu hiện tại trước khi khôi phục');
app=boot(base(),{'wedding-planner-backups-v1':backups},{webAppUrl:''});app.win.confirm=()=>false;app.click('settings');app.click('restore-backup',{id:'0',at});
assert.equal(JSON.parse(app.store[KEY]).meta.bride,'A','Hủy thì không khôi phục');assert.deepEqual(ops(app),[]);

// Tab phụ: thao tác vào hàng đợi chung, không tự gửi, không cảnh báo khi đóng
let waitLock=null;
const locks={request:(name,o,cb)=>{assert.equal(name,'wedding-planner-sync');if(typeof o==='function'){waitLock=o;return new Promise(()=>{})}return Promise.resolve(cb(null))}};
app=boot(tst2,{},{webAppUrl:FAKE,navigator:{locks}});
assert.match(app.html(),/Tab khác đang đồng bộ Google Sheets/);assert.equal(typeof waitLock,'function','tab phụ xếp hàng chờ khóa');
app.click('complete-todo',{id:'t1'});
assert.equal(JSON.parse(app.store[KEY]).todos[0].status,'done');assert.deepEqual(ops(app).map(o=>o.id),['t1'],'tab phụ thêm lệnh vào hàng đợi chung');
assert.equal(leave().prevented,false,'tab phụ không cảnh báo khi đóng');
app.click('retry-sheet');assert.match(app.toast(),/Tab khác đang đồng bộ/);
app.store[KEY]=JSON.stringify(t9);app.fire('storage',{key:KEY,newValue:app.store[KEY]});app.click('tab',{key:'todo'});
assert.match(app.html(),/Việc từ tab khác/);assert.equal(ops(app).length,1);
app.store['wedding-planner-sync-status']=JSON.stringify({message:'✓ Đã đồng bộ lúc 14:32',error:false});
app.fire('storage',{key:'wedding-planner-sync-status',newValue:app.store['wedding-planner-sync-status']});
app.click('tab',{key:'schedule'});assert.match(app.html(),/Tab khác đang đồng bộ Google Sheets · ✓ Đã đồng bộ lúc 14:32/);
app.store['wedding-planner-sync-status']=JSON.stringify({message:'Mất kết nối · thử lại sau 5 giây',error:true});
app.fire('storage',{key:'wedding-planner-sync-status',newValue:app.store['wedding-planner-sync-status']});app.click('tab',{key:'todo'});
assert.match(app.html(),/class="save-caption sync-error">Tab khác đang đồng bộ Google Sheets · Mất kết nối/,'lỗi của tab ghi vẫn tô đỏ sau khi dựng lại');
// Sửa lúc chưa biết vai trò: lệnh vẫn nằm trong hàng đợi chung
let grant=null;
app=boot(tst2,{},{webAppUrl:FAKE,navigator:{locks:{request:(n,o,cb)=>{grant=cb;return new Promise(()=>{})}}}});
app.click('complete-todo',{id:'t1'});grant({name:'wedding-planner-sync'});
assert.deepEqual(ops(app).map(o=>o.id),['t1']);

// Tab Nhà hàng (nháp): chỉ Lưu mới sinh lệnh
const DKEY='wedding-planner-restaurant-draft-v1';
const mkRest=(id,side,extra={})=>({id,side,name:'NH '+id,address:'',contact:'',phone:'',hall:'',tables:30,vat:10,chosen:false,note:'',...extra});
const mkSvc=(id,restaurantId,extra={})=>({id,restaurantId,name:'DV '+id,group:'Thực đơn',price:1000,unit:'ban',qty:'',selected:false,note:'',...extra});
const withRest=(restaurants,restaurantServices)=>({...base(),restaurants,restaurantServices});
const draftOf=(b,d)=>JSON.stringify({base:{restaurants:b[0],restaurantServices:b[1]},draft:{restaurants:d[0],restaurantServices:d[1]}});
{
  // nháp có sẵn: tải trang không sinh lệnh; Lưu sinh đúng lệnh thêm; xóa khóa nháp
  let a=boot(base(),{[DKEY]:draftOf([[],[]],[[mkRest('n1','trai')],[mkSvc('s1','n1',{selected:true})]])},{webAppUrl:FAKE});
  assert.deepEqual(ops(a),[],'nháp không sinh lệnh');assert.deepEqual(JSON.parse(a.store[KEY]).restaurants,[],'nháp không đổi state');
  a.fire('beforeunload',{preventDefault(){this.prevented=true}});
  const ev={prevented:false,preventDefault(){this.prevented=true}};a.fire('beforeunload',ev);assert.equal(ev.prevented,true,'nháp chưa lưu: hỏi trước khi rời trang');
  a.click('restaurant-save');
  assert.deepEqual(ops(a).map(o=>o.type+':'+o.tab+':'+o.id),['add:Nhà hàng:n1','add:Dịch vụ nhà hàng:s1']);
  assert.equal(a.store[DKEY],undefined,'Lưu xong xóa nháp');assert.equal(JSON.parse(a.store[KEY]).restaurants[0].id,'n1');assert.match(a.toast(),/Đã lưu dịch vụ nhà hàng/);
  // Bỏ nháp: không lệnh, mất nháp; Hủy confirm thì còn
  a=boot(base(),{[DKEY]:draftOf([[],[]],[[mkRest('n1','trai')],[]])},{webAppUrl:FAKE});
  a.win.confirm=()=>false;a.click('restaurant-discard');assert.ok(a.store[DKEY]);
  a.win.confirm=()=>true;a.click('restaurant-discard');assert.equal(a.store[DKEY],undefined);assert.deepEqual(ops(a),[]);
  // Không có thay đổi: beforeunload không hỏi, Lưu không làm gì
  a=boot(base(),{[DKEY]:draftOf([[],[]],[[],[]])},{webAppUrl:FAKE});
  const ev2={prevented:false,preventDefault(){this.prevented=true}};a.fire('beforeunload',ev2);assert.equal(ev2.prevented,false);
  a.click('restaurant-save');assert.deepEqual(ops(a),[]);
  // Gộp ba chiều: nháp đổi tên, Sheet (state hiện tại) đổi sảnh trong lúc soạn nháp
  const r0=mkRest('n1','trai',{name:'A',hall:'Ruby'});
  a=boot(withRest([{...r0,hall:'Diamond'}],[]),{[DKEY]:draftOf([[r0],[]],[[{...r0,name:'B'}],[]])},{webAppUrl:FAKE});
  a.click('restaurant-save');
  const saved=JSON.parse(a.store[KEY]).restaurants[0];assert.equal(saved.name,'B');assert.equal(saved.hall,'Diamond');
  assert.deepEqual(ops(a).map(o=>[o.type,o.id,o.fields]),[['update','n1',{'Tên nhà hàng':'B'}]]);
  // Dòng bị xóa trên Sheet mà nháp sửa: không tạo lại, báo bằng toast
  a=boot(base(),{[DKEY]:draftOf([[r0],[]],[[{...r0,name:'B'}],[]])},{webAppUrl:FAKE});
  a.click('restaurant-save');assert.deepEqual(ops(a),[]);assert.deepEqual(JSON.parse(a.store[KEY]).restaurants,[]);assert.match(a.toast(),/1 thay đổi bỏ qua vì dòng đã bị xóa trên Google Sheets/);
  // Xóa nhà hàng có 4 dịch vụ: đúng 1 lệnh xóa, không hỏi
  const svcs=[1,2,3,4].map(i=>mkSvc('s'+i,'n1'));
  a=boot(withRest([r0],svcs),{[DKEY]:draftOf([[r0],svcs],[[],[]])},{webAppUrl:FAKE});
  let asked=0;a.win.confirm=()=>{asked++;return true};a.click('restaurant-save');
  assert.deepEqual(ops(a).map(o=>o.type+':'+o.tab+':'+o.id),['delete:Nhà hàng:n1']);assert.equal(asked,0);assert.deepEqual(JSON.parse(a.store[KEY]).restaurantServices,[]);
  // Xóa 4 dịch vụ lẻ: hỏi xác nhận; Hủy thì không lệnh và còn nháp; Đồng ý thì gửi cả 4 lệnh xóa
  const keep=[r0],draftSvcs=[];
  a=boot(withRest(keep,svcs),{[DKEY]:draftOf([keep,svcs],[keep,draftSvcs])},{webAppUrl:FAKE});
  asked=0;a.win.confirm=m=>{asked++;return false};a.click('restaurant-save');
  assert.equal(asked,1);assert.deepEqual(ops(a),[]);assert.ok(a.store[DKEY]);
  a.win.confirm=m=>{asked++;assert.match(m,/Lưu sẽ xóa 4 dòng trên Google Sheets/);return true};a.click('restaurant-save');
  assert.deepEqual(ops(a).map(o=>o.type),['delete','delete','delete','delete']);assert.equal(a.store[DKEY],undefined);
  // Dữ liệu từ Sheet (storage từ tab khác) không đụng nháp
  a=boot(base(),{[DKEY]:draftOf([[],[]],[[mkRest('n1','trai')],[]])},{webAppUrl:FAKE});
  a.store[KEY]=JSON.stringify(withRest([mkRest('z','gai')],[]));a.fire('storage',{key:KEY,newValue:a.store[KEY]});assert.ok(a.store[DKEY]);
  // Chốt không bị mất khi gộp: nháp chốt B, Sheet chốt A cùng bên trong lúc soạn
  {
    const A=mkRest('A','trai'),B=mkRest('B','trai');
    a=boot(withRest([{...A,chosen:true},B],[]),{[DKEY]:draftOf([[A,B],[]],[[A,{...B,chosen:true}],[]])},{webAppUrl:FAKE});
    a.click('restaurant-save');
    assert.deepEqual(JSON.parse(a.store[KEY]).restaurants.map(r=>[r.id,r.chosen]),[['A',false],['B',true]]);
    assert.deepEqual(ops(a).map(o=>[o.id,o.fields]),[['A',{'Đã chốt':false}],['B',{'Đã chốt':true}]]);
    // nhà hàng được chốt trong nháp đã bị xóa trên Sheet: báo bỏ qua
    a=boot(withRest([{...A,chosen:true}],[]),{[DKEY]:draftOf([[A,B],[]],[[A,{...B,chosen:true}],[]])},{webAppUrl:FAKE});
    a.click('restaurant-save');assert.match(a.toast(),/bỏ qua/);assert.equal(JSON.parse(a.store[KEY]).restaurants[0].chosen,true);
    // Nháp xóa A, Sheet đã xóa B: lệnh đổi Thứ tự của B không bị báo là thay đổi bị bỏ qua
    a=boot(withRest([A],[]),{[DKEY]:draftOf([[A,B],[]],[[B],[]])},{webAppUrl:FAKE});
    a.click('restaurant-save');assert.doesNotMatch(a.toast(),/bỏ qua/);assert.match(a.toast(),/Đã lưu dịch vụ nhà hàng/);
  }
  // Nháp hỏng: bỏ qua, không lỗi
  a=boot(base(),{[DKEY]:'không phải JSON'},{webAppUrl:FAKE});a.click('restaurant-save');assert.deepEqual(ops(a),[]);
}

// Giao diện tab Nhà hàng
{
  const FormData=class{constructor(form){this.form=form}entries(){return Object.entries(this.form.__data)}};
  const opts={FormData,webAppUrl:FAKE};
  const restForm=(name,extra={})=>({name,address:'',contact:'',phone:'',hall:'',tables:'',vat:'',note:'',...extra});
  const svcForm=(name,extra={})=>({name,group:'Thực đơn',price:'1000',unit:'ban',qty:'',note:'',...extra});
  const draftOf=a=>JSON.parse(a.store[DKEY]).draft;
  const total=a=>/class="rest-total"><span>Tổng dự kiến<\/span><b>([^<]*)</.exec(a.html())[1];
  let a=boot(base(),{},opts);a.click('tab',{key:'restaurant'});
  assert.match(a.html(),/data-key="restaurant"[^>]*>[^]*?Nhà hàng/);assert.equal(a.store['wedding-planner-view-v1'],'restaurant');
  assert.match(a.html(),/role="tablist"/);assert.match(a.html(),/role="tab"[^>]*aria-selected="true"[^>]*>Nhà trai/);assert.match(a.html(),/role="tab"[^>]*aria-selected="false"[^>]*>Nhà gái/);
  assert.match(a.html(),/class="empty"/);assert.match(a.html(),/data-action="rest-new"/);assert.match(a.html(),/data-action="restaurant-save"[^>]*disabled/,'chưa có thay đổi thì nút Lưu bị khóa');
  a=boot(base(),{'wedding-planner-view-v1':'restaurant'},opts);assert.match(a.html(),/Đã đủ|Thêm nhà hàng/);
  // Giới hạn 5 nhà hàng mỗi bên
  a=boot(base(),{},opts);a.click('tab',{key:'restaurant'});
  for(let i=1;i<=5;i++)a.submit('rest','',restForm('NH '+i));
  assert.equal(draftOf(a).restaurants.length,5);assert.match(a.html(),/data-action="rest-new"[^>]*disabled/);assert.match(a.html(),/Đã đủ 5 nhà hàng tham khảo cho bên này/);
  a.submit('rest','',restForm('NH 6'));assert.equal(draftOf(a).restaurants.length,5,'chặn ở cả bộ xử lý');assert.match(a.toast(),/Đã đủ 5/);
  a.click('rest-side',{side:'gai'});assert.doesNotMatch(a.html(),/data-action="rest-new"[^>]*disabled/);assert.match(a.html(),/aria-selected="true"[^>]*>Nhà gái/);
  assert.deepEqual(ops(a),[],'nháp không sinh lệnh');
  // Dịch vụ, chọn bằng bấm, tổng tiền
  a=boot(base(),{},opts);a.click('tab',{key:'restaurant'});
  a.submit('rest','',restForm('Nhà hàng A',{tables:'30',vat:'10'}));
  const rid=draftOf(a).restaurants[0].id;
  a.submit('rest-svc',rid+'|',svcForm('Thực đơn 8',{price:'2890000'}));
  const sid=draftOf(a).restaurantServices[0].id;
  assert.match(a.html(),new RegExp(`data-rest-zone="pool"[^]*data-svc="${sid}"[^]*data-rest-zone="chosen"`),'thẻ nằm ở bảng giá');
  a.click('svc-toggle',{id:sid});
  assert.match(a.html(),new RegExp(`data-rest-zone="chosen"[^]*data-svc="${sid}"`));assert.match(total(a),/95\.370\.000/,'đã cộng VAT 10%');assert.match(a.html(),/86\.700\.000/);
  assert.match(a.html(),/aria-pressed="true"[^>]*aria-label="Chọn dịch vụ Thực đơn 8"/);assert.match(a.html(),/Có 2 thay đổi chưa lưu/);
  a.click('svc-toggle',{id:sid});assert.match(total(a),/^0\s/);assert.match(a.html(),new RegExp(`data-rest-zone="pool"[^]*data-svc="${sid}"[^]*data-rest-zone="chosen"`));
  assert.deepEqual(ops(a),[]);
  // Kéo thả cho kết quả giống bấm
  const zone=name=>({dataset:{restZone:name},classList:{marks:new Set(),add(c){this.marks.add(c)},remove(c){this.marks.delete(c)},contains(c){return this.marks.has(c)}}});
  const target=(card,z)=>({closest:sel=>sel.includes('data-svc')?card:sel.includes('data-rest-zone')?z:null});
  const dt={setData(){}};
  let chosenZone=zone('chosen'),poolZone=zone('pool'),card={dataset:{svc:sid}};
  a.fireDoc('dragstart',{target:target(card,null),dataTransfer:dt});
  let prevented=0;a.fireDoc('dragover',{target:target(card,chosenZone),preventDefault(){prevented++}});assert.equal(prevented,1);
  a.fireDoc('drop',{target:target(card,chosenZone),preventDefault(){}});
  assert.match(total(a),/95\.370\.000/,'thả vào Dịch vụ chốt sử dụng = chọn');
  a.fireDoc('dragstart',{target:target(card,null),dataTransfer:dt});a.fireDoc('drop',{target:target(card,poolZone),preventDefault(){}});
  assert.match(total(a),/^0\s/,'thả về Bảng giá = bỏ chọn');
  a.fireDoc('drop',{target:target(card,chosenZone),preventDefault(){}});assert.match(total(a),/^0\s/,'không kéo thì thả không làm gì');
  assert.deepEqual(ops(a),[]);
  // Thiếu số bàn thì báo bằng chữ
  a.submit('rest','',restForm('Nhà hàng B'));const rb=draftOf(a).restaurants[1].id;a.click('rest-view',{id:rb});
  a.submit('rest-svc',rb+'|',svcForm('Bàn tiệc',{price:'100'}));a.click('svc-toggle',{id:draftOf(a).restaurantServices.at(-1).id});
  assert.match(a.html(),/Chưa nhập số bàn dự kiến nên dịch vụ tính theo bàn\/khách đang là 0/);
  // Chốt: chỉ một nhà hàng mỗi bên
  a.click('rest-choose');assert.equal((a.html().match(/data-chosen-badge/g)||[]).length,1);
  a.click('rest-view',{id:rid});a.click('rest-choose');assert.equal((a.html().match(/data-chosen-badge/g)||[]).length,1);
  assert.deepEqual(draftOf(a).restaurants.map(r=>r.chosen),[true,false]);assert.match(a.html(),/data-action="rest-choose"[^>]*aria-pressed="true"[^>]*>[^<]*(<[^>]*>)*[^<]*Bỏ chốt/);
  // Thêm nhanh: dòng sai thì không thêm gì
  const n0=draftOf(a).restaurantServices.length;
  a.submit('rest-quick',rid,{lines:'Hoa; 500000; bàn; Trang trí\nSai; abc; bàn'});assert.equal(draftOf(a).restaurantServices.length,n0);assert.match(a.toast(),/Dòng 2/);
  a.submit('rest-quick',rid,{lines:'Hoa; 500.000; bàn; Trang trí\nMC; 1000000; gói'});assert.equal(draftOf(a).restaurantServices.length,n0+2);
  assert.deepEqual(ops(a),[],'toàn bộ thao tác chỉ ở nháp');
  // Xóa nhà hàng: nói rõ xóa cả dịch vụ
  let msg='';a.win.confirm=m=>{msg=m;return true};a.click('rest-delete');assert.match(msg,/cả \d+ dịch vụ/);
  // Nhãn nút Chọn ổn định (chỉ aria-pressed đổi); ô số lượng không nằm trong vùng kéo
  a=boot(base(),{},opts);a.click('tab',{key:'restaurant'});a.submit('rest','',restForm('NH',{tables:'10'}));
  const r1=draftOf(a).restaurants[0].id;a.submit('rest-svc',r1+'|',svcForm('Thực đơn'));const s1=draftOf(a).restaurantServices[0].id;
  assert.match(a.html(),/aria-pressed="false"[^>]*aria-label="Chọn dịch vụ Thực đơn"/);a.click('svc-toggle',{id:s1});
  assert.match(a.html(),/aria-pressed="true"[^>]*aria-label="Chọn dịch vụ Thực đơn"/);assert.match(a.html(),/<input type="number"[^>]*draggable="false"/);
  // Xóa dịch vụ: hỏi lại, nói rõ dữ liệu mất luôn khi Lưu; Hủy thì giữ nguyên; xóa xong có thông báo
  {let asked='';a.win.confirm=m=>{asked=m;return false};a.click('svc-delete',{id:s1});
   assert.match(asked,/Xóa dịch vụ "Thực đơn"/);assert.match(asked,/đang nằm trong Dịch vụ chốt sử dụng/);assert.match(asked,/mất luôn/);
   assert.match(asked,/Lưu dịch vụ nhà hàng/);assert.match(asked,/Google Sheets/);assert.match(asked,/Bỏ nháp/);
   assert.equal(draftOf(a).restaurantServices.length,1,'Hủy thì không xóa');
   a.win.confirm=()=>true;a.click('svc-delete',{id:s1});assert.equal(draftOf(a).restaurantServices.length,0);
   assert.match(a.toast(),/Đã xóa dịch vụ &quot;Thực đơn&quot; khỏi bản nháp/);assert.deepEqual(ops(a),[],'xóa vẫn chỉ ở nháp');}
  // Escape HTML
  a=boot(base(),{},opts);a.click('tab',{key:'restaurant'});a.submit('rest','',restForm('<script>alert(1)</script>',{hall:'"><img onerror=x>'}));
  assert.doesNotMatch(a.html(),/<script>alert/);assert.match(a.html(),/&lt;script&gt;alert/);assert.doesNotMatch(a.html(),/"><img/);
  // Bấm Lưu: lệnh lên hàng đợi đúng một lần
  a.click('restaurant-save');assert.deepEqual(ops(a).map(o=>o.type+':'+o.tab),['add:Nhà hàng']);
  // Ba chiều kéo về bàn tiệc: gợi ý số bàn
  const st=base();st.tables=[{id:'b1',code:'1',capacity:'',side:'trai',location:'',note:''},{id:'b2',code:'2',capacity:'',side:'trai',location:'',note:''}];
  a=boot(st,{},opts);a.click('tab',{key:'restaurant'});a.submit('rest','',restForm('Nhà hàng C'));assert.match(a.html(),/Gợi ý 2 bàn theo tab Xếp bàn/);
}

(async()=>{
  // Code.gs cũ (thiếu 2 tab nhà hàng): lệnh bị giữ, thanh lưu và toast không được nói "đã lưu lên Google Sheets"
  {
    const old=server(base()),inner=old.fetch;
    old.fetch=async(u,o)=>{const r=await inner(u,o),j=await r.json();delete j.matrices['Nhà hàng'];delete j.matrices['Dịch vụ nhà hàng'];return{ok:true,json:async()=>j}};
    const R1={id:'n1',side:'trai',name:'NH',address:'',contact:'',phone:'',hall:'',tables:'',vat:'',chosen:false,note:''};
    app=boot(base(),{'wedding-planner-restaurant-draft-v1':JSON.stringify({base:{restaurants:[],restaurantServices:[]},draft:{restaurants:[R1],restaurantServices:[]}}),'wedding-planner-view-v1':'restaurant'},{webAppUrl:FAKE,fetch:old.fetch});await tick();
    app.click('restaurant-save');await tick();
    assert.match(app.toast(),/Đã lưu trên máy; chờ gửi lên Google Sheets/);assert.doesNotMatch(app.toast(),/^Đã lưu dịch vụ nhà hàng/);
    assert.match(app.html(),/Đã lưu trên máy, chờ gửi lên Google Sheets/);assert.doesNotMatch(app.html(),/Đã lưu lên Google Sheets/);
    assert.equal(old.posts.length,0);
  }
  // Mở trang: dữ liệu máy khác Sheet → lưu bản sao rồi lấy dữ liệu Sheet; không gửi gì
  const remoteState=base({bride:'Cô dâu trên Sheet'});remoteState.todos=[mkTodo('r1','Việc trên Sheet')];
  let srv=server(remoteState);
  app=boot(t9,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
  assert.equal(JSON.parse(app.store[KEY]).meta.bride,'Cô dâu trên Sheet');assert.equal(srv.posts.length,0);
  const saved=JSON.parse(app.store['wedding-planner-backups-v1']);
  assert.equal(saved.length,1);assert.equal(saved[0].reason,'Trước khi tải từ Sheets');assert.equal(saved[0].state.todos[0].id,'t9');
  srv=server(remoteState);app=boot(remoteState,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick();   // giống Sheet: không lưu bản sao
  assert.equal(app.store['wedding-planner-backups-v1'],undefined);
  // Lỗi cũ: dữ liệu máy hỏng + hàng đợi bản cũ còn tab chờ gửi → Sheet không bị ghi gì
  const sheetRows=Schema.rowsFor(remoteState);
  const oldQueue={pending:['Công việc','Lịch trình','Nhóm khách'],revisions:{},baseline:{'Công việc':JSON.stringify(sheetRows['Công việc'])},sent:{}};
  srv=server(remoteState);
  app=boot(null,{[KEY]:'không phải JSON','wedding-planner-anonymous-sync-v1':'1',[QKEY]:JSON.stringify(oldQueue)},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
  assert.equal(srv.posts.length,0,'dữ liệu máy hỏng không được gửi lên Sheet');assert.deepEqual(srv.rows,sheetRows);
  assert.equal(app.store[QKEY],undefined);assert.deepEqual(JSON.parse(app.store[KEY]).todos.map(t=>t.id),['r1']);
  // Dữ liệu máy đọc được nhưng trống + hàng đợi cũ: không gửi lệnh xóa, báo cho người dùng
  {
    const baseline=Object.fromEntries(Schema.names.map(n=>[n,JSON.stringify(sheetRows[n])]));
    srv=server(remoteState);
    app=boot(base(),{[QKEY]:JSON.stringify({pending:Schema.names,revisions:{},baseline,sent:{}})},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    assert.ok(srv.posts.every(b=>b.ops.every(o=>o.type!=='delete')),'không gửi lệnh xóa');assert.deepEqual(srv.rows['Công việc'],sheetRows['Công việc']);
    assert.match(app.toast(),/không được xóa trên Sheet/);
  }
  // Không có dữ liệu máy: chỉ tải Sheet
  // Không có dữ liệu máy (dữ liệu mẫu) nhưng còn hàng đợi cũ: bỏ hàng đợi, không đẩy dữ liệu mẫu lên Sheet
  srv=server(remoteState);
  app=boot(null,{[QKEY]:JSON.stringify({pending:Schema.names,revisions:{},baseline:Object.fromEntries(Schema.names.map(n=>[n,JSON.stringify(sheetRows[n])])),sent:{}})},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
  assert.equal(srv.posts.length,0,'không gửi dữ liệu mẫu');assert.equal(app.store[QKEY],undefined);assert.deepEqual(srv.rows,sheetRows);
  srv=server(remoteState);app=boot(null,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
  assert.equal(srv.posts.length,0);assert.deepEqual(JSON.parse(app.store[KEY]).todos.map(t=>t.id),['r1']);
  // Sửa sau khi tải: gửi đúng một lệnh, Sheet giữ các dòng khác
  runTimers(app);app.click('complete-todo',{id:'r1'});await tick(20);
  assert.equal(srv.posts.length,1);assert.deepEqual(srv.posts[0].ops.map(o=>o.type+':'+o.id),['update:r1']);
  assert.equal(srv.rows['Công việc'][0][6],'done');assert.deepEqual(ops(app),[]);app.click('tab',{key:'todo'});assert.match(app.html(),/✓ Đã đồng bộ lúc/);
  // navigator.locks lỗi: vẫn đồng bộ như một tab
  app=boot(base(),{},{webAppUrl:FAKE,navigator:{locks:{request:()=>Promise.reject(Error('SecurityError'))}}});
  await tick(3);assert.doesNotMatch(app.html(),/Tab khác đang đồng bộ/);
  app=boot(base(),{},{webAppUrl:FAKE,navigator:{locks:{request:(n,o,cb)=>typeof o==='function'?Promise.reject(Error('AbortError')):Promise.resolve(cb(null))}}});
  await tick(3);assert.doesNotMatch(app.html(),/Tab khác đang đồng bộ/,'khóa chờ lỗi: tab phụ thành tab ghi');
  // Lần tải đầu thất bại, sửa trong lúc chờ: có mạng lại thì tải Sheet, hiện Sheet + thay đổi, gửi đúng lệnh đó
  {
    srv=server(remoteState);srv.fail=true;
    app=boot(remoteState,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick(5);
    assert.equal(srv.gets,0);app.click('complete-todo',{id:'r1'});assert.equal(ops(app).length,1);
    srv.rows['Công việc'].push(['r2','Máy khác thêm','Khác','normal','','','open','','']);
    srv.fail=false;app.fire('online');app.fire('online');await tick(20);
    assert.equal(srv.gets,1,'có mạng lại: tải lại đúng một lần');
    assert.deepEqual(srv.posts.map(b=>b.ops.map(o=>o.type+':'+o.id)),[['update:r1']]);
    assert.deepEqual(JSON.parse(app.store[KEY]).todos.map(t=>t.id+':'+t.status),['r1:done','r2:open']);
    app.fire('online');await tick(5);assert.equal(srv.gets,1,'đã tải được: không tải lại');
    srv=server(remoteState);srv.fail=true;
    app=boot(t9,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick(5);
    srv.fail=false;app.win.document.visibilityState='visible';app.fireDoc('visibilitychange');await tick(10);
    assert.equal(srv.gets,1,'quay lại trang: tải lại');assert.equal(JSON.parse(app.store[KEY]).meta.bride,'Cô dâu trên Sheet');
  }
  // Tải từ Sheets: giữ lệnh chưa gửi rồi gửi tiếp; Bỏ thay đổi chưa gửi: lưu bản sao rồi trở về bản Sheet
  {
    srv=server(remoteState);app=boot(remoteState,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    app.click('complete-todo',{id:'r1'});assert.equal(ops(app).length,1);srv.rows['Công việc'][0][1]='Sửa trên Sheet';
    app.click('reload-sheet');await tick();
    assert.deepEqual(JSON.parse(app.store[KEY]).todos.map(t=>t.title+':'+t.status),['Sửa trên Sheet:done']);
    assert.deepEqual(srv.posts.map(b=>b.ops.map(o=>o.type+':'+o.id+':'+Object.keys(o.fields||{}).join())),[['update:r1:Trạng thái']]);
    assert.deepEqual(srv.rows['Công việc'][0].slice(0,2).concat(srv.rows['Công việc'][0][6]),['r1','Sửa trên Sheet','done'],'giữ ô sửa trên Sheet');
    srv.fail=true;app.click('complete-todo',{id:'r1'});assert.equal(ops(app).length,1);
    app.click('settings');assert.match(app.modal(),/class="settings-danger"[\s\S]*Có 1 thay đổi chưa gửi[\s\S]*data-action="discard-pending"[^>]*>[\s\S]*Bỏ 1 thay đổi chưa gửi/);
    app.click('discard-pending');await tick();
    assert.deepEqual(ops(app),[]);assert.equal(JSON.parse(app.store[KEY]).todos[0].status,'done','trở về bản trên Sheet');
    assert.equal(JSON.parse(app.store['wedding-planner-backups-v1'])[0].reason,'Trước khi bỏ thay đổi chưa gửi');
  }
  // Lệnh bị Sheets từ chối: lưu bản sao trước khi bỏ, báo người dùng, lệnh khác vẫn lên Sheet
  {
    srv=server(remoteState);app=boot(remoteState,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    const toasts=[];let shown='';Object.defineProperty(app.win.document.querySelector('#toast-root'),'innerHTML',{get:()=>shown,set:v=>{shown=v;toasts.push(v)}});
    runTimers(app);srv.reject=true;app.click('complete-todo',{id:'r1'});await tick(20);
    assert.deepEqual(ops(app),[]);assert.equal(srv.rows['Công việc'][0][6],'open','lệnh bị từ chối không được ghi');
    const saved=JSON.parse(app.store['wedding-planner-backups-v1']||'[]');
    assert.match(saved[0]?.reason||'',/từ chối/,'lưu bản sao trước khi bỏ thay đổi bị từ chối');assert.equal(saved[0].state.todos[0].status,'done');
    assert.ok(toasts.some(t=>/bị Google Sheets từ chối/.test(t)),toasts.join(' | '));
  }
  // Form sửa: giữ cột không có trên form và giá trị lạ từ Sheet; lưu mà không đổi gì thì không sinh lệnh
  {
    const FormData=class{constructor(form){this.form=form}entries(){return Object.entries(this.form.__data)}};
    const st=base();st.todos=[{...mkTodo('t1','Việc gốc'),origin:'reference',category:'Tài chính',priority:'gấp',due:'20/03/2027'}];
    st.schedule=[{id:'e1',date:'2027-03-16',start:'7h30',end:'14h',title:'Lễ',kind:'Lễ nhà thờ',venue:'',owner:'',status:'hoãn',notes:'',major:false,tasks:[]}];
    app=boot(st,{},{FormData});
    app.click('edit-todo',{id:'t1'});let m=app.modal();
    assert.match(m,/<option value="Tài chính" selected>/);assert.match(m,/<option value="gấp" selected>/);
    assert.match(m,/name="due" type="text" value="20\/03\/2027"/);
    assert.match(m,/name="title" type="text" value="Việc gốc"[^>]*maxlength="500"/);assert.match(m,/<textarea[^>]*name="notes"[^>]*maxlength="5000"/);
    const shown={title:'Việc gốc',category:'Tài chính',priority:'gấp',due:'20/03/2027',assignee:'',status:'open',notes:''};
    app.submit('todo','t1',shown);await tick();
    assert.deepEqual(ops(app),[],'lưu mà không đổi gì: không có lệnh');
    assert.equal(JSON.parse(app.store[KEY]).todos[0].origin,'reference','giữ cột Nguồn');
    app.click('edit-todo',{id:'t1'});app.submit('todo','t1',{...shown,title:'Đổi tên'});await tick();
    assert.deepEqual(ops(app).map(o=>[o.type,o.id,o.fields]),[['update','t1',{'Công việc':'Đổi tên'}]],'chỉ gửi ô đã đổi');
    app.click('edit-schedule',{id:'e1'});m=app.modal();
    assert.match(m,/name="start" type="text" value="7h30"/);assert.match(m,/name="end" type="text" value="14h"/);
    assert.match(m,/<option value="Lễ nhà thờ" selected>/);assert.match(m,/<option value="hoãn" selected>/);
    // Ô chọn trống (dòng gõ tay trên Sheet) giữ trống khi lưu, không thành lựa chọn đầu tiên
    const blank=base();blank.todos=[{...mkTodo('t2','Việc trống'),category:'',priority:''}];
    app=boot(blank,{},{FormData});app.click('edit-todo',{id:'t2'});m=app.modal();
    assert.match(m,/name="category" class="field"><option value="" selected>—<\/option>/);assert.match(m,/name="priority" class="field"><option value="" selected>—<\/option>/);
    app.submit('todo','t2',{title:'Việc trống',category:'',priority:'',due:'',assignee:'',status:'open',notes:''});await tick();
    assert.deepEqual(ops(app),[],'lưu mà không đổi gì: không có lệnh');
    // Ô dán nhiều dòng (mỗi dòng thành một dòng trên Sheet) không bị giới hạn độ dài
    const withGroup=base();withGroup.guestGroups=[{id:'g1',name:'Nhà trai',guests:[]}];
    app=boot(withGroup,{},{FormData});app.click('bulk-guests');
    assert.match(app.modal(),/<textarea[^>]*name="lines"/);assert.doesNotMatch(app.modal(),/<textarea[^>]*name="lines"[^>]*maxlength/);
    app=boot(st,{},{FormData});app.click('edit-schedule',{id:'e1'});
    assert.doesNotMatch(app.modal(),/<textarea[^>]*name="taskLines"[^>]*maxlength/);assert.match(app.modal(),/<textarea[^>]*name="notes"[^>]*maxlength="5000"/);
    app=boot(base(),{},{FormData});app.click('new-todo');
    assert.match(app.modal(),/name="due" type="date" value=""/,'ô ngày trống vẫn là ô chọn ngày');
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
  // Xếp bàn: quản lý danh sách bàn
  {
    const FormData=class{constructor(form){this.form=form}entries(){return Object.entries(this.form.__data)}};
    const saved=a=>JSON.parse(a.store[KEY]);
    const mk=(tables,guests)=>{const s=base();s.guestGroups=[{id:'g1',name:'Nhà trai',guests}];if(tables)s.tables=tables;return s};
    const gu=(id,table,x={})=>({id,name:'K'+id,rsvp:'yes',plus:0,phone:'',table,invited:false,checkedCount:0,note:'',...x});
    const tb=(id,code,x={})=>({id,code,capacity:'',side:'chung',location:'',note:'',...x});
    // Trạng thái cũ không có tables/seatRules
    app=boot(base(),{},{FormData});app.click('tab',{key:'guests'});app.click('guest-mode',{mode:'tables'});
    assert.deepEqual(saved(app).tables,[]);assert.deepEqual(saved(app).seatRules,[]);
    assert.match(app.html(),/data-action="new-table"/);assert.match(app.html(),/data-action="tables-bulk"/);
    // Thêm: trùng mã (Bàn 1 ~ 1) thì báo lỗi; mã mới thêm với mặc định
    app=boot(mk([tb('t1','1')],[]),{},{FormData});app.click('new-table');assert.match(app.modal(),/name="code"/);assert.match(app.modal(),/data-action="note-tag"/);assert.match(app.modal(),/aria-pressed="false"/);
    app.submit('table','',{code:'Bàn 1',capacity:'',side:'chung',location:'',note:''});
    assert.match(app.toast(),/Mã bàn đã có/);assert.match(app.toast(),/error/);await tick();assert.equal(saved(app).tables.length,1);
    app.submit('table','',{code:'  ',capacity:'',side:'chung',location:'',note:''});await tick();assert.equal(saved(app).tables.length,1);
    app.submit('table','',{code:'VIP1',capacity:'',side:'chung',location:'',note:''});await tick();
    assert.deepEqual(saved(app).tables.map(t=>[t.code,t.capacity,t.side]),[['1','','chung'],['VIP1','','chung']]);
    app.click('new-table');app.submit('table','',{code:'B',capacity:'8.7',side:'trai',location:'',note:''});await tick();assert.equal(saved(app).tables[2].capacity,8);
    app.submit('table','',{code:'C',capacity:'0',side:'trai',location:'',note:''});await tick();assert.equal(saved(app).tables.length,3);
    // Sửa mã: khách đổi theo (kể cả '01'), không mất khách
    app=boot(mk([tb('t1','1'),tb('t2','2')],[gu('a','1'),gu('b','01'),gu('c','Bàn 1'),gu('d','2'),gu('e','')]),{},{FormData});
    app.click('edit-table',{id:'t1'});assert.match(app.modal(),/name="code" type="text" value="1"/);
    app.submit('table','t1',{code:'A1',capacity:'',side:'chung',location:'',note:''});await tick();
    assert.deepEqual(saved(app).guestGroups[0].guests.map(p=>p.table),['A1','A1','A1','2','']);assert.equal(saved(app).tables[0].code,'A1');
    app.submit('table','t1',{code:'2',capacity:'',side:'chung',location:'',note:''});await tick();assert.equal(saved(app).tables[0].code,'A1','đổi sang mã đã có bị chặn');
    app.submit('table','t1',{code:'a1',capacity:'',side:'chung',location:'',note:''});await tick();assert.equal(saved(app).tables[0].code,'a1','đổi hoa thường của chính nó thì được');
    // Xóa bàn
    app=boot(mk([tb('t1','1'),tb('t2','2')],[gu('a','1'),gu('b','01'),gu('c','1',{plus:2}),gu('d','2')]),{},{FormData});
    let asked='';app.win.confirm=m=>{asked=m;return false};app.click('delete-table',{id:'t1'});
    assert.equal(saved(app).tables.length,2);assert.match(asked,/3 khách/);assert.match(asked,/Chưa xếp/);
    app.win.confirm=m=>{asked=m;return true};app.click('delete-table',{id:'t1'});
    assert.deepEqual(saved(app).tables.map(t=>t.id),['t2']);assert.deepEqual(saved(app).guestGroups[0].guests.map(p=>p.table),['','','','2']);
    // Hai bàn trùng mã ('1' và '01'): xóa hay đổi mã một bàn không đụng khách của bàn còn lại
    const dupTables=()=>mk([tb('t1','1'),tb('t2','01')],[gu('a','1'),gu('b','1'),gu('c','1')]);
    app=boot(dupTables(),{},{FormData});asked='';app.win.confirm=m=>{asked=m;return true};app.click('delete-table',{id:'t2'});
    assert.deepEqual(saved(app).tables.map(t=>t.id),['t1']);assert.deepEqual(saved(app).guestGroups[0].guests.map(p=>p.table),['1','1','1'],'xóa bàn trùng mã: khách vẫn ở Bàn 1');
    assert.doesNotMatch(asked,/\d+ khách/,'không báo số khách sẽ về Chưa xếp');assert.match(asked,/Bàn 1/);
    app=boot(dupTables(),{},{FormData});app.click('edit-table',{id:'t2'});
    app.submit('table','t2',{code:'9',capacity:'',side:'chung',location:'',note:''});await tick();
    assert.deepEqual(saved(app).tables.map(t=>t.code),['1','9']);assert.deepEqual(saved(app).guestGroups[0].guests.map(p=>p.table),['1','1','1'],'đổi mã bàn trùng mã: khách không chuyển sang Bàn 9');
    // Thêm nhiều bàn
    app=boot(mk([tb('t1','1'),tb('t2','2')],[]),{},{FormData});app.click('tables-bulk');assert.match(app.modal(),/name="count"/);assert.match(app.modal(),/name="capacity"/);
    app.submit('tables-bulk','',{count:'3',capacity:'12'});await tick();
    assert.deepEqual(saved(app).tables.map(t=>t.code),['1','2','3','4','5']);assert.equal(saved(app).tables[4].capacity,12);assert.equal(saved(app).tables[4].side,'chung');
    app.submit('tables-bulk','',{count:'0',capacity:''});await tick();assert.equal(saved(app).tables.length,5);
    app.submit('tables-bulk','',{count:'51',capacity:''});await tick();assert.equal(saved(app).tables.length,5);
    // Tạo từ mã đang dùng
    const used=mk([],[gu('a','2'),gu('b','01'),gu('c','VIP'),gu('d','vip'),gu('e','Bàn 2'),gu('f','',{}),gu('g','10',{rsvp:'no'}),gu('h','Alpha')]);
    app=boot(used,{},{FormData});app.click('tab',{key:'guests'});app.click('guest-mode',{mode:'tables'});assert.match(app.html(),/data-action="tables-from-codes"/);
    app.click('tables-from-codes');assert.deepEqual(saved(app).tables.map(t=>t.code),['01','2','10','Alpha','VIP']);
    app.click('tables-from-codes');assert.equal(saved(app).tables.length,5,'đã có bàn thì không chạy lại');
    assert.doesNotMatch(app.html(),/data-action="tables-from-codes"/);
    // Khai báo mã chưa có
    app=boot(mk([tb('t1','1')],[gu('a','VIP'),gu('b','Vip')]),{},{FormData});app.click('tab',{key:'guests'});app.click('guest-mode',{mode:'tables'});
    assert.match(app.html(),/data-action="declare-table" data-key="vip"/);
    app.click('declare-table',{key:'vip'});assert.deepEqual(saved(app).tables.map(t=>t.code),['1','VIP']);
    app.click('declare-table',{key:'vip'});assert.equal(saved(app).tables.length,2);
    // Đổi chỗ
    app=boot(mk([tb('t1','1'),tb('t2','2'),tb('t3','3')],[]),{},{FormData});
    app.click('move-table',{id:'t1',dir:'1'});assert.deepEqual(saved(app).tables.map(t=>t.id),['t2','t1','t3']);
    app.click('move-table',{id:'t2',dir:'-1'});assert.deepEqual(saved(app).tables.map(t=>t.id),['t2','t1','t3'],'đầu danh sách không đi lên nữa');
    // Nút nhãn trong form khách
    app=boot(mk([],[gu('a','1')]),{},{FormData});app.click('edit-guest',{group:'g1',id:'a'});assert.match(app.modal(),/data-action="note-tag" data-tag="chay"/);
    // Nút nhãn giữ tiêu điểm bàn phím trên chính nút, không nhảy sang ô ghi chú
    {const ta=app.win.document.querySelector('#editor-form [name="note"]');ta.value='Bạn đại học';let focused=false;ta.focus=()=>{focused=true};
     app.click('note-tag',{tag:'chay'});assert.equal(ta.value,'Bạn đại học #chay');assert.equal(focused,false,'note-tag không chuyển tiêu điểm sang ô ghi chú')}
  }
  // Xếp bàn: màn hình xếp chỗ, chuyển khách nhanh, cảnh báo
  {
    const FormData=class{constructor(form){this.form=form}entries(){return Object.entries(this.form.__data)}};
    const saved=a=>JSON.parse(a.store[KEY]);
    const guestOf=(a,id)=>saved(a).guestGroups.flatMap(g=>g.guests).find(p=>p.id===id);
    const tb=(id,code,x={})=>({id,code,capacity:'',side:'chung',location:'',note:'',...x});
    const seatState=()=>{const s=base({tableSize:10});
      s.tables=[tb('t1','1',{note:'Gần sân khấu #chay'}),tb('t2','2',{capacity:8,side:'gai'}),tb('t3','3')];
      s.guestGroups=[
        {id:'g1',name:'Họ hàng nhà trai',guests:[gp('a','Nguyễn Văn Hùng','yes',2,{table:'1',note:'#chay'}),gp('b','Trần Thị Mai','maybe',1,{table:'01',note:'ăn chay trường #chay'}),gp('c','Lê Văn Tâm','no',0,{table:'1'}),gp('d','Phạm Thu Hà','pending',0)]},
        {id:'g2',name:'Bạn bè cô dâu',guests:[gp('e','Võ Minh Anh','yes',1),gp('f','Đặng Quốc Bảo','yes',0,{table:'VIP'}),gp('g','Bùi Văn Long','yes',8,{table:'2'})]}];
      return s};
    const open=s=>{const a=boot(s,{},{FormData});a.click('tab',{key:'guests'});a.click('guest-mode',{mode:'tables'});return a};
    const looseOf=h=>h.slice(h.indexOf('data-seat-loose'),h.indexOf('</details>'));
    const cardOf=(h,key)=>{const i=h.indexOf(`data-seat-table="${key}"`);return i<0?'':h.slice(i,h.indexOf('</article>',i))};
    app=open(seatState());h=app.html();
    assert.doesNotMatch(h,/Bản local mở đầy đủ tính năng/);
    assert.match(looseOf(h),/Chưa xếp/);assert.match(looseOf(h),/Phạm Thu Hà/);assert.match(looseOf(h),/Võ Minh Anh/);
    assert.doesNotMatch(looseOf(h),/Nguyễn Văn Hùng|Lê Văn Tâm/);
    assert.match(cardOf(h,'1'),/Bàn 1/);assert.match(cardOf(h,'1'),/3 chắc \+ 2 chưa chắc \/ 10/);assert.match(cardOf(h,'1'),/2 chay/);
    assert.match(cardOf(h,'1'),/Lê Văn Tâm[^<]*<\/span>[\s\S]*?đã từ chối/);assert.match(cardOf(h,'1'),/class="seat-declined"/);
    assert.match(cardOf(h,'2'),/9 chắc \+ 0 chưa chắc \/ 8/);assert.match(cardOf(h,'2'),/Vượt sức chứa/,'vượt có chữ, không chỉ màu');
    assert.match(cardOf(h,'vip'),/data-action="declare-table" data-key="vip"[^>]*>Thêm vào danh sách bàn/);
    // Khung cảnh báo: đỏ trước vàng, chữ của seatingStats
    const warnBox=h.slice(h.indexOf('id="seat-warnings"')),red=warnBox.indexOf('<li class="bad"><strong>Cần sửa:</strong> Bàn 2 có 9 người chắc chắn, vượt sức chứa 8.'),yellow=warnBox.indexOf('<strong>Lưu ý:</strong> Bàn 1 trống 1 chỗ do khách từ chối.');
    assert.ok(red>0&&yellow>0&&red<yellow,'cảnh báo đỏ trước vàng');assert.match(h,/Bàn VIP có khách nhưng chưa khai báo trong danh sách bàn\./);
    // Bàn rỗng mà khách đã có mã: nút tạo danh sách bàn từ mã đang dùng
    {const s=seatState();s.tables=[];const a=open(s);assert.match(a.html(),/data-action="tables-from-codes"[^>]*>Tạo danh sách bàn từ 3 mã đang dùng/)}
    // Chọn khách rồi chọn bàn
    app.click('seat-pick',{group:'g1',id:'d'});h=app.html();
    assert.match(h,/data-action="seat-pick" data-group="g1" data-id="d"[^>]*aria-pressed="true"/);
    for(const [key,label] of [['1','Bàn 1'],['2','Bàn 2'],['3','Bàn 3'],['vip','Bàn VIP']])assert.match(cardOf(h,key),new RegExp(`data-action="seat-place" data-key="${key}"[^>]*aria-label="Xếp Phạm Thu Hà vào ${label}">(?:<svg[\\s\\S]*?</svg>)? *Xếp Phạm Thu Hà vào ${label}</button>`),'chữ hiển thị nằm trong tên truy cập (WCAG 2.5.3)');
    assert.match(cardOf(h,'1'),/data-id="a" aria-pressed="false" aria-label="Chọn Nguyễn Văn Hùng để chuyển khỏi Bàn 1 \(3 người · Sẽ đến · Ăn chay\)"/,'tên nút khách có xác nhận và nhãn');
    assert.match(looseOf(h),/aria-label="Chọn Phạm Thu Hà để xếp bàn \(1 người · Chưa phản hồi · Họ hàng nhà trai\)"/);
    app.click('seat-place',{key:'1'});h=app.html();
    assert.equal(guestOf(app,'d').table,'1');assert.doesNotMatch(h,/aria-pressed="true"[^>]*>[^<]*<span class="seat-guest-name"/);assert.doesNotMatch(h,/data-action="seat-place"/,'đã bỏ chọn');
    assert.match(cardOf(h,'1'),/Phạm Thu Hà/);assert.match(app.toast(),/Đã xếp Phạm Thu Hà vào Bàn 1/);
    // Bàn đầy vẫn xếp được, có cảnh báo
    app.click('seat-pick',{group:'g2',id:'e'});app.click('seat-place',{key:'2'});
    assert.equal(guestOf(app,'e').table,'2');assert.match(app.toast(),/error/);assert.match(app.toast(),/vượt sức chứa/);
    assert.equal(saved(app).guestGroups.flatMap(g=>g.guests).length,7,'không xóa khách');
    // Bỏ khỏi bàn, bỏ chọn, phím Esc
    app.click('seat-clear',{group:'g1',id:'a'});assert.equal(guestOf(app,'a').table,'');assert.match(looseOf(app.html()),/Nguyễn Văn Hùng/);
    app.click('seat-pick',{group:'g1',id:'a'});app.click('seat-cancel');h=app.html();
    assert.doesNotMatch(h,/data-action="seat-place"/);assert.doesNotMatch(h,/data-id="a"[^>]*aria-pressed="true"/);
    app.click('seat-pick',{group:'g1',id:'a'});app.click('seat-pick',{group:'g1',id:'a'});assert.doesNotMatch(app.html(),/data-action="seat-place"/,'bấm lại khách đang chọn thì bỏ chọn');
    app.click('seat-pick',{group:'g1',id:'a'});app.fireDoc('keydown',{key:'Escape',target:{dataset:{}},preventDefault(){}});assert.doesNotMatch(app.html(),/data-action="seat-place"/,'Esc bỏ chọn');
    // Tiêu điểm không rơi về <body> khi khách không còn nút chọn nhìn thấy được (đã từ chối, Chưa xếp thu gọn hay bị lọc)
    {
      const a=open(seatState()),doc=a.win.document,orig=doc.querySelector,focused=[];let pick='shown';
      doc.querySelector=s=>{
        if(s.includes('data-action="seat-pick"')&&pick==='gone')return null;
        if(s.includes('data-action="seat-pick"')&&pick==='closed')return {focus(){focused.push(s)},closest:q=>/details/.test(q)?{}:null};
        // Như trình duyệt: summary.closest('details:not([open])') trả về chính khung details đang thu gọn chứa nó.
        if(s==='[data-seat-loose] > summary'&&pick==='closed'){const box={};return {tagName:'SUMMARY',parentElement:box,focus(){focused.push(s)},closest:q=>/details/.test(q)?box:null}}
        const el=orig(s);el.focus=()=>focused.push(s);return el;
      };
      assert.match(cardOf(a.html(),'1'),/<h3 tabindex="-1">Bàn 1<\/h3>/,'tiêu đề thẻ bàn nhận được tiêu điểm');
      assert.match(looseOf(a.html()),/<summary>/);
      pick='gone';a.click('seat-clear',{group:'g1',id:'c'});
      assert.equal(guestOf(a,'c').table,'');assert.match(String(focused.at(-1)),/data-seat-table="1"\] h3/,'bỏ khách đã từ chối: tiêu điểm về tiêu đề Bàn 1');
      pick='closed';a.click('seat-clear',{group:'g1',id:'a'});
      assert.equal(guestOf(a,'a').table,'');assert.match(String(focused.at(-1)),/data-seat-table="1"\] h3/,'Chưa xếp thu gọn: không đặt tiêu điểm vào nút bị ẩn');
      a.change('seatSearch','không ai');pick='gone';a.click('seat-clear',{group:'g1',id:'b'});
      assert.equal(guestOf(a,'b').table,'');assert.match(String(focused.at(-1)),/data-seat-table="1"\] h3/,'khách bị lọc khỏi Chưa xếp');
      a.change('seatSearch','');pick='shown';a.click('seat-pick',{group:'g1',id:'d'});
      pick='closed';a.fireDoc('keydown',{key:'Escape',target:{dataset:{}},preventDefault(){}});
      assert.match(String(focused.at(-1)),/data-seat-loose\] > summary/,'Esc khi Chưa xếp thu gọn: tiêu điểm về tiêu đề Chưa xếp');
    }
    // Lọc nhóm và tìm tên chỉ lọc cột Chưa xếp
    app=open(seatState());
    app.change('seatGroup','g2');h=app.html();
    assert.match(looseOf(h),/Võ Minh Anh/);assert.doesNotMatch(looseOf(h),/Phạm Thu Hà/);assert.match(cardOf(h,'1'),/Nguyễn Văn Hùng/);
    app.change('seatGroup','all');app.change('seatSearch','phạm');h=app.html();
    assert.match(looseOf(h),/Phạm Thu Hà/);assert.doesNotMatch(looseOf(h),/Võ Minh Anh/);assert.match(cardOf(h,'vip'),/Đặng Quốc Bảo/);
    // Danh sách khách: cột Bàn là ô chọn
    app=boot(seatState(),{},{FormData});app.click('tab',{key:'guests'});h=app.html();
    const selectOf=id=>(h.match(new RegExp(`<select[^>]*data-action="seat-change"[^>]*data-id="${id}"[\\s\\S]*?</select>`))||[''])[0];
    assert.match(selectOf('d'),/data-group="g1"/);assert.match(selectOf('d'),/aria-label="Bàn của Phạm Thu Hà"/);
    // Mỗi dòng chỉ dựng Chưa xếp + bàn hiện tại (danh sách 400 khách × 40 bàn không thành 18.000 option);
    // đủ danh sách bàn được điền khi ô nhận tiêu điểm hoặc bị chạm/bấm.
    const optionsOf=html=>[...html.matchAll(/<option value="([^"]*)" (selected)?>([^<]*)<\/option>/g)].map(m=>[m[1],m[3],!!m[2]]);
    assert.match(selectOf('d'),/data-seat-lazy/);
    assert.deepEqual(optionsOf(selectOf('d')),[['','Chưa xếp',true]],'khách chưa xếp: chỉ có Chưa xếp');
    assert.deepEqual(optionsOf(selectOf('a')),[['','Chưa xếp',false],['1','Bàn 1 · còn 5 chỗ',true]],'chỉ bàn hiện tại, cùng nhãn như trước');
    assert.deepEqual(optionsOf(selectOf('f')),[['','Chưa xếp',false],['VIP','Bàn VIP · chưa khai báo',true]]);
    assert.deepEqual(optionsOf(selectOf('b')),[['','Chưa xếp',false],['01','Bàn 1 · còn 5 chỗ',true]],'giữ cách viết của khách để lưu không đổi gì');
    const fill=(type,id,group='g1')=>{const t={dataset:{action:'seat-change',seatLazy:'',group,id},innerHTML:'',matches:()=>false};app.fireDoc(type,{target:t});return t};
    let filled=fill('focusin','d');
    assert.ok(!('seatLazy' in filled.dataset),'điền xong thì bỏ cờ, lần sau không dựng lại');
    assert.deepEqual(optionsOf(filled.innerHTML),[['','Chưa xếp',true],['1','Bàn 1 · còn 5 chỗ',false],['2','Bàn 2 · vượt 1 chỗ',false],['3','Bàn 3 · còn 10 chỗ',false]],'mã chưa khai báo chỉ hiện ở khách đang ngồi đó');
    filled=fill('pointerdown','b');
    assert.deepEqual(optionsOf(filled.innerHTML).map(o=>o[0]),['','01','2','3']);assert.deepEqual(optionsOf(filled.innerHTML)[1],['01','Bàn 1 · còn 5 chỗ',true]);
    assert.deepEqual(optionsOf(fill('focusin','f','g2').innerHTML).map(o=>o.slice(0,2)).at(-1),['VIP','Bàn VIP · chưa khai báo']);
    {const t={dataset:{action:'seat-change',group:'g1',id:'d'},innerHTML:'giữ nguyên'};app.fireDoc('focusin',{target:t});assert.equal(t.innerHTML,'giữ nguyên','đã điền thì không dựng lại')}
    app.fireDoc('change',{target:{matches:()=>false,dataset:{action:'seat-change',group:'g1',id:'d'},value:'3'}});
    assert.equal(guestOf(app,'d').table,'3');
    // Form khách: ô Bàn là ô chọn cùng danh sách, có nút nhãn
    app.click('edit-guest',{group:'g1',id:'d'});const m=app.modal();
    assert.match(m,/<select id="f-table" name="table" class="field">/);assert.match(m,/Bàn 1 · còn 5 chỗ/);assert.match(m,/>Chưa xếp</);assert.match(m,/data-action="note-tag"/);
    // Xuất CSV: tên bàn theo bàn đã khai báo
    {let csv='';app.win.Blob=class{constructor(p){csv=p.join('')}};app.win.URL={createObjectURL:()=>'blob:x',revokeObjectURL(){}};app.win.document.createElement=()=>({click(){},remove(){}});
     app.click('export-tables-csv');assert.match(csv,/Bàn 1,Họ hàng nhà trai,Trần Thị Mai/);assert.match(csv,/Bàn VIP,Bạn bè cô dâu,Đặng Quốc Bảo/);assert.match(csv,/Chưa xếp,Bạn bè cô dâu,Võ Minh Anh/)}
    // Nhập Excel: '01' khi đã có bàn '1' → lưu '1'
    {const s=base();s.tables=[tb('t1','1')];s.guestGroups=[{id:'g1',name:'Họ hàng nhà trai',guests:[]}];
     const a=boot(s,{},{FormData,webAppUrl:''});a.click('import-excel');   // T-04: nhập Excel chờ tải đủ nhóm Khách mời từ Sheet; ở đây chưa cấu hình Sheet
     a.submit('import-excel','',{upload:{name:'khach.csv',text:async()=>'Họ tên,Bàn\nHoàng Lan,01\nNgô Bình,VIP2\n'},groupId:'g1'});await tick();
     assert.deepEqual(saved(a).guestGroups[0].guests.map(p=>[p.name,p.table]),[['Hoàng Lan','1'],['Ngô Bình','VIP2']])}
    // Cần kiểm tra: dòng vượt sức chứa từ seatingStats (gộp mã theo tableKey, sức chứa riêng)
    {const s=base({tableSize:4});s.guestGroups=[{id:'g1',name:'Họ hàng nhà trai',guests:[gp('a','Nguyễn Văn Hùng','yes',1,{table:'1'}),gp('b','Trần Thị Mai','yes',2,{table:'01'})]}];
     let a=boot(s);a.click('tab',{key:'guests'});assert.match(a.html(),/Bàn 1 có 5 người chắc chắn, vượt sức chứa 4\./);
     s.tables=[tb('t1','1',{capacity:12})];a=boot(s);a.click('tab',{key:'guests'});assert.doesNotMatch(a.html(),/Bàn 1 có \d+ người chắc chắn/);assert.match(a.html(),/Không có khách trùng và không có bàn vượt sức chứa/)
     // Chỉ có lưu ý vàng (bàn có thể vượt nếu khách chưa chắc đều đến): không được nói "không có bàn vượt sức chứa"
     const card=h=>h.slice(h.indexOf('<h3>Cần kiểm tra</h3>')-80,h.indexOf('</section>',h.indexOf('<h3>Cần kiểm tra</h3>')));
     s.tables=[tb('t1','1',{capacity:4})];s.guestGroups[0].guests[1].rsvp='maybe';a=boot(s);a.click('tab',{key:'guests'});
     assert.doesNotMatch(card(a.html()),/không có bàn vượt sức chứa/);assert.match(card(a.html()),/2 lưu ý về xếp bàn/,'có thể vượt sức chứa + thiếu chỗ cho 1 người');assert.match(card(a.html()),/tone-wait/);
     // Chưa có bàn nào: không báo lưu ý xếp bàn (thiếu chỗ là đương nhiên)
     s.tables=[];s.guestGroups[0].guests.forEach(p=>{p.table=''});a=boot(s);a.click('tab',{key:'guests'});assert.doesNotMatch(card(a.html()),/lưu ý về xếp bàn/)}
  }
  // Thanh "Đang chọn" và cột Chưa xếp cùng dính ở trên: trên máy tính thanh chỉ nằm trên cột thẻ bàn (lệch đúng bằng
  // cột Chưa xếp + khoảng cách) nên không che tiêu đề Chưa xếp; màn hẹp (một cột, Chưa xếp không dính) thanh rộng hết.
  {
    const css=fs.readFileSync(path.join(root,'styles.css'),'utf8'),wide=css.slice(0,css.indexOf('@media')),narrow=css.slice(css.indexOf('@media (max-width: 820px)'));
    assert.match(wide,/\.seat-body \{[^}]*--seat-loose-w: 300px/);
    assert.match(wide,/\.seat-layout \{[^}]*grid-template-columns: minmax\(240px, var\(--seat-loose-w\)\) minmax\(0, 1fr\); gap: 16px/);
    assert.match(wide,/\.seat-picking \{[^}]*margin-left: calc\(var\(--seat-loose-w\) \+ 16px\)/);
    assert.match(narrow.slice(0,narrow.indexOf('}\n@media')),/\.seat-picking \{ margin-left: 0; \}/);
    // .panel có overflow: hidden nên thành khung cuộn của phần tử dính: thanh và cột không dính được. Khung Xếp bàn dùng clip.
    assert.match(wide,/\.panel\.seat-panel \{ overflow: clip; \}/);
    const s=base();s.guestGroups=[{id:'g1',name:'Nhà trai',guests:[]}];const a=boot(s);a.click('tab',{key:'guests'});
    assert.doesNotMatch(a.html(),/seat-panel/);a.click('guest-mode',{mode:'tables'});assert.match(a.html(),/<div class="panel seat-panel">/);
  }
  // So sánh dịch vụ: normalizeState làm sạch 3 mảng mới (order thiếu → vị trí+1, sắp theo order, dòng mồ côi bị bỏ), JSON cũ không có 3 mảng vẫn nhập được
  {
    const s=base();s.todos=[mkTodo('t1','Việc')];
    s.serviceTypes=[{id:'a',name:'Ảnh'},{id:'b',name:'Hoa',order:0.5},{name:'Không ID',order:9}];
    s.vendors=[{id:'x1',typeId:'a',name:'N1',total:'-1',rating:9,chosen:1,order:2},{id:'x2',typeId:'a',name:'N2',total:'3000000',rating:'4',phone:'0901',link:'https://a.vn'},{id:'x3',typeId:'zzz',name:'Mồ côi'},null];
    s.vendorItems=[{id:'y1',vendorId:'x1',name:'M1',price:'abc'},{id:'y2',vendorId:'x3',name:'Mồ côi cháu'},{id:'y3',vendorId:'x2',name:'M3',price:0,order:1}];
    const a=boot(s);a.click('complete-todo',{id:'t1'});const saved=JSON.parse(a.store['wedding-planner-local-v1']);
    assert.deepEqual(saved.serviceTypes.map(x=>[x.name,x.order]),[['Hoa',0.5],['Ảnh',1],['Không ID',9]]);assert.ok(saved.serviceTypes.every(x=>x.id&&typeof x.note==='string'));
    assert.deepEqual(saved.vendors.map(x=>[x.id,x.total,x.rating,x.chosen,x.order]),[['x1','','',true,2],['x2',3000000,4,false,2]]);
    assert.equal(saved.vendors[1].phone+saved.vendors[1].link,'0901https://a.vn');
    assert.deepEqual(saved.vendorItems.map(x=>[x.id,x.price,x.order]),[['y1','',1],['y3',0,1]]);
    const old=base();old.todos=[mkTodo('t1','Việc')];const b=boot(old);b.click('complete-todo',{id:'t1'});
    const got=JSON.parse(b.store['wedding-planner-local-v1']);assert.deepEqual([got.serviceTypes,got.vendors,got.vendorItems],[[],[],[]]);
  }
  // Sheet không nhận thay đổi vì dòng cha đã bị xóa (missing-parent): lưu bản sao trước khi bỏ, lý do đúng cho cả hai trường hợp
  {
    const s=base();s.todos=[mkTodo('t1','Việc')];s.serviceTypes=[{id:'a',name:'Ảnh',note:'',order:1}];
    const sheetOnly=structuredClone(s);
    const srv=server(sheetOnly);const a=boot(s,{},{webAppUrl:FAKE,fetch:srv.fetch});await tick();runTimers(a);
    srv.rows['Loại dịch vụ']=[];   // dịch vụ bị xóa trên máy khác
    const toasts=[];let shown='';Object.defineProperty(a.win.document.querySelector('#toast-root'),'innerHTML',{get:()=>shown,set:v=>{shown=v;toasts.push(v)}});
    a.win.SheetStore.append(a.win.localStorage,[{opId:'op-missing-parent',type:'add',tab:'Đơn vị cung cấp',id:'v9',row:['v9','a','Mới','','','','',false,'','',1]}]);
    a.click('complete-todo',{id:'t1'});await tick(30);
    assert.deepEqual(ops(a),[],'lệnh bị bỏ khỏi hàng đợi');assert.ok(!srv.rows['Đơn vị cung cấp'].some(r=>r[0]==='v9'));
    assert.ok(toasts.some(t=>/bản sao trong Cài đặt/.test(t)&&/Đơn vị cung cấp/.test(t)),toasts.join(' | '));
    const backups=JSON.parse(a.store['wedding-planner-backups-v1']||'[]');
    assert.ok(backups.length>=1,'có bản sao trước khi bỏ');assert.match(backups[0].reason,/từ chối/);assert.match(backups[0].reason,/dòng cha/);
  }

  // Tab So sánh dịch vụ: dựng giao diện, chọn mặc định, xóa 2 lần hỏi, popup đơn vị kèm dịch vụ con, chọn/bỏ chọn, tìm và sắp xếp, link và escape
  {
    const FormData=class{constructor(form){this.form=form}entries(){return Object.entries(this.form.__data)}};
    const opts={FormData,webAppUrl:FAKE};
    const mk=()=>{const s=base();
      s.serviceTypes=[{id:'ty1',name:'Chụp ảnh',note:'',order:1},{id:'ty2',name:'Hoa cưới',note:'',order:2},{id:'ty3',name:'Xe cưới',note:'',order:3}];
      const v=(id,typeId,name,x={})=>({id,typeId,name,address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:Number(id.slice(1)),...x});
      s.vendors=[v('v1','ty1','Studio A',{address:'1 Lê Lợi',phone:'0901234567',link:'https://a.vn',total:5000000,chosen:true,rating:5,note:'Tốt'}),v('v2','ty1','Studio B',{rating:3}),v('v3','ty1','Studio C',{total:3000000,rating:4}),v('v4','ty1','Studio D'),v('v5','ty2','Hoa X',{total:2000000,chosen:true})];
      s.vendorItems=[{id:'i1',vendorId:'v1',name:'Album',price:1000000,order:1},{id:'i2',vendorId:'v1',name:'Ảnh gốc',price:'',order:2},{id:'i3',vendorId:'v2',name:'Gói 1',price:2500000,order:1},{id:'i4',vendorId:'v2',name:'Gói 2',price:500000,order:2}];
      return s};
    const md=x=>x.win.document.querySelector('#modal-root').innerHTML;
    const R=(id,name,price)=>({dataset:{id},querySelector:q=>({value:q.includes('name')?name:price,focus(){}})});
    const form=(x={})=>({name:'Studio Mới',typeId:'ty1',address:'',phone:'',link:'',total:'',rating:'',note:'',...x});
    const sv=a=>JSON.parse(a.store[KEY]);const op=a=>ops(a);
    const open=(s=mk(),o=opts)=>{const a=boot(s,{},o);a.click('tab',{key:'services'});return a};
    const vendorSection=h=>h.slice(h.indexOf('id="cmp-vendors-h"'));

    // Nav: tab đứng sau Nhà hàng; nhãn ngắn trên thanh đáy vẫn có aria-label đủ
    let a=open();let h=a.html();
    assert.ok(h.indexOf('data-key="restaurant"')<h.indexOf('data-key="services"'));
    assert.match(h,/<nav class="nav"[^>]*>.*So sánh dịch vụ<\/button><\/nav>/s);
    assert.match(h,/data-key="services"[^>]*aria-label="So sánh dịch vụ"[^>]*><svg[^>]*>.*<\/svg> Dịch vụ<\/button>/s);
    assert.equal(a.store['wedding-planner-view-v1'],'services');
    assert.match(boot(base(),{'wedding-planner-view-v1':'services'}).html(),/nav-btn active" data-action="tab" data-key="services"/);

    // Mặc định chọn dịch vụ đầu; chart có số; dịch vụ chưa chọn đơn vị có chữ
    assert.match(h,/data-action="stype-view" data-id="ty1" aria-pressed="true"/);assert.match(h,/data-action="stype-view" data-id="ty2" aria-pressed="false"/);
    assert.equal((h.match(/Đang xem<\/span>/g)||[]).length,1);
    assert.match(h,/class="donut"/);assert.match(h,/Cơ cấu chi phí theo dịch vụ/);assert.match(h,/7[.,]000[.,]000/);   // 5tr + 2tr
    assert.match(h,/2\/3/);assert.match(h,/Chưa chọn đơn vị/);
    assert.match(vendorSection(h),/Đơn vị dự kiến chọn/);assert.match(vendorSection(h),/Studio A/);
    // Chỉ dựng đơn vị của dịch vụ đang chọn
    assert.doesNotMatch(vendorSection(h),/Hoa X/);
    // Giá nổi bật, Tổng chi tiết khi lệch, dịch vụ con cộng lên khi để trống tổng
    assert.match(h,/class="cmp-price-value money">[^<]*5[.,]000[.,]000/);assert.match(h,/Tổng chi tiết: [^<]*1[.,]000[.,]000/);
    assert.match(h,/Cộng từ các dịch vụ con/);assert.match(h,/Chưa có giá/);
    // Tab khác: đổi dịch vụ xóa ô tìm
    a.change('vendorSearch','Studio');assert.match(a.html(),/value="Studio"/);
    a.click('stype-view',{id:'ty2'});h=a.html();assert.match(vendorSection(h),/Hoa X/);assert.doesNotMatch(vendorSection(h),/Studio A/);assert.doesNotMatch(h,/value="Studio"/);
    assert.match(vendorSection(h),/Hoa X/);

    // Trống: thông báo, nút thêm đơn vị bị khóa, không có chart
    a=open(base());h=a.html();
    assert.match(h,/Chưa có dịch vụ nào/);assert.match(h,/data-action="vendor-new"[^>]*disabled/);assert.doesNotMatch(h,/class="donut"/);
    a.click('vendor-new');assert.doesNotMatch(md(a),/editor-form/);assert.match(a.toast(),/chọn một dịch vụ/);
    assert.deepEqual(op(a),[]);

    // Xóa dịch vụ: đúng 2 lần hỏi, hủy lần nào cũng không đổi gì
    const mkBig=()=>{const s=mk();for(let i=6;i<=9;i++)s.vendors.push({id:'v'+i,typeId:'ty1',name:'Studio '+i,address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:i});
      s.vendorItems.push({id:'i9',vendorId:'v6',name:'X',price:1,order:1});return s};
    {
      a=open(mkBig());const asked=[];let answers=[];a.win.confirm=m=>{asked.push(m);return answers.shift()};
      const before=JSON.stringify(sv(a));
      answers=[false];a.click('stype-delete',{id:'ty1'});assert.equal(asked.length,1);assert.match(asked[0],/Chụp ảnh/);assert.deepEqual(op(a),[]);assert.equal(JSON.stringify(sv(a)),before);
      answers=[true,false];asked.length=0;a.click('stype-delete',{id:'ty1'});assert.equal(asked.length,2);assert.match(asked[1],/8 đơn vị cung cấp/);assert.deepEqual(op(a),[]);assert.equal(JSON.stringify(sv(a)),before);
      answers=[true,true];asked.length=0;a.click('stype-delete',{id:'ty1'});assert.equal(asked.length,2);
      assert.deepEqual(op(a).map(o=>[o.type,o.tab,o.id]),[['delete','Loại dịch vụ','ty1']],'đúng 1 lệnh xóa, Sheet xóa dây chuyền');
      const st=sv(a);assert.deepEqual(st.serviceTypes.map(x=>x.id),['ty2','ty3']);assert.deepEqual(st.vendors.map(x=>x.id),['v5']);assert.equal(st.vendorItems.length,0);
      // Dịch vụ đang xem bị xóa: về dịch vụ đầu còn lại
      assert.match(a.html(),/data-action="stype-view" data-id="ty2" aria-pressed="true"/);
    }
    // Xóa hết dịch vụ → trạng thái trống
    {a=open(base());const t=base();t.serviceTypes=[{id:'t',name:'Một',note:'',order:1}];a=open(t);a.win.confirm=()=>true;a.click('stype-delete',{id:'t'});assert.match(a.html(),/Chưa có dịch vụ nào/);assert.deepEqual(op(a).map(o=>o.type),['delete'])}

    // Thêm dịch vụ: bắt buộc tên (khoảng trắng là lỗi), order = lớn nhất + 1, tự xem dịch vụ mới
    a=open();a.click('stype-new');assert.match(md(a),/name="name"/);
    a.submit('service-type','',{name:'   ',note:''});assert.match(a.toast(),/nhập tên dịch vụ/);assert.equal(sv(a).serviceTypes.length,3);assert.match(md(a),/editor-form/,'lỗi nhập giữ popup');assert.deepEqual(op(a),[]);
    a.submit('service-type','',{name:'  Make-up <b>  ',note:'Ghi\r\nchú'});
    let st=sv(a);assert.deepEqual(st.serviceTypes.map(x=>[x.name,x.order]).at(-1),['Make-up <b>',4]);assert.equal(st.serviceTypes.at(-1).note,'Ghi\nchú');
    assert.deepEqual(op(a).map(o=>[o.type,o.tab]),[['add','Loại dịch vụ']]);assert.doesNotMatch(md(a),/editor-form/);
    assert.match(a.html(),/Make-up &lt;b&gt;/);assert.doesNotMatch(a.html(),/Make-up <b>/);
    assert.match(a.html(),new RegExp(`data-id="${st.serviceTypes.at(-1).id}" aria-pressed="true"`));
    // Sửa dịch vụ không đổi gì → không lệnh; đổi tên → 1 lệnh sửa; dịch vụ đã bị xóa ở máy khác → lỗi, giữ popup
    a=open();a.click('stype-edit',{id:'ty1'});a.submit('service-type','ty1',{name:'Chụp ảnh',note:''});assert.deepEqual(op(a),[]);
    a.click('stype-edit',{id:'ty1'});a.submit('service-type','ty1',{name:'Ảnh cưới',note:''});assert.deepEqual(op(a).map(o=>[o.type,o.id,o.fields]),[['update','ty1',{'Tên dịch vụ':'Ảnh cưới'}]]);
    a.click('stype-edit',{id:'ty3'});a.submit('service-type','khong-co',{name:'Gõ dở',note:''});assert.match(a.toast(),/đã bị xóa ở máy khác/);assert.match(md(a),/editor-form/);assert.equal(sv(a).serviceTypes.length,3);

    // Thêm đơn vị kèm dịch vụ con; dòng trống bị bỏ; có giá không tên thì lỗi và giữ popup
    a=open();a.click('vendor-new');assert.match(md(a),/data-item-row/);assert.match(md(a),/<option value="ty1" selected>/);assert.match(md(a),/data-action="item-add"/);assert.match(md(a),/id="item-sum"/);
    a.submit('vendor','',form({name:' '}),[]);assert.match(a.toast(),/nhập tên đơn vị/);
    a.submit('vendor','',form(),[R('','','50000')]);assert.match(a.toast(),/Dịch vụ con 1: nhập tên/);assert.equal(sv(a).vendors.length,5);assert.match(md(a),/editor-form/);assert.deepEqual(op(a),[]);
    a.submit('vendor','',form({link:'javascript:alert(1)'}),[]);assert.match(a.toast(),/Link không hợp lệ/);assert.equal(sv(a).vendors.length,5);
    a.submit('vendor','',form({total:'abc'}),[]);assert.match(a.toast(),/Giá tiền tổng không hợp lệ/);
    for(const bad of ['9','0,5','5,1','4,65','abc']){a.submit('vendor','',form({total:'1',rating:bad}),[]);assert.match(a.toast(),/1 đến 5/,bad)}
    // Đánh giá là số có một chữ số thập phân, nhận cả dấu phẩy và dấu chấm
    for(const good of ['4,6','4.6']){const b=open(mk());b.click('vendor-edit',{id:'v2'});assert.match(b.modal(),/name="rating"[^>]*value="3,0"/);b.submit('vendor','v2',form({name:'Studio B',rating:good}),[R('i3','Gói 1','2500000'),R('i4','Gói 2','500000')]);
     assert.equal(JSON.parse(b.store[KEY]).vendors.find(x=>x.id==='v2').rating,4.6);assert.match(b.html(),/4,6\/5/);assert.doesNotMatch(b.html(),/★|☆/)}
    a.submit('vendor','',form({name:' Ảnh Z ',typeId:'ty1',link:'zalo.me/z',total:'12.500.000',rating:'4',phone:' 0912 ',address:'  HN '}),[R('','Album','2.000.000'),R('','',''),R('','Thợ phụ',''),R('','Phụ kiện','0')]);
    st=sv(a);const nv=st.vendors.find(x=>x.name==='Ảnh Z');
    assert.deepEqual([nv.typeId,nv.link,nv.total,nv.rating,nv.phone,nv.address,nv.chosen,nv.order],['ty1','https://zalo.me/z',12500000,4,'0912','HN',false,5]);
    const its=st.vendorItems.filter(x=>x.vendorId===nv.id);assert.deepEqual(its.map(x=>[x.name,x.price,x.order]),[['Album',2000000,1],['Thợ phụ','',2],['Phụ kiện',0,3]]);
    assert.deepEqual(op(a).map(o=>o.type+':'+o.tab),['add:Đơn vị cung cấp','add:Chi tiết đơn vị','add:Chi tiết đơn vị','add:Chi tiết đơn vị']);
    assert.doesNotMatch(md(a),/editor-form/);assert.match(a.html(),/Ảnh Z/);
    // Thêm đơn vị vào dịch vụ khác với dịch vụ đang xem → hiển thị dịch vụ đó
    a.click('vendor-new');a.submit('vendor','',form({name:'Hoa Y',typeId:'ty2'}),[]);assert.match(a.html(),/data-action="stype-view" data-id="ty2" aria-pressed="true"/);assert.match(vendorSection(a.html()),/Hoa Y/);

    // Máy khác sửa lúc popup mở (T-03): dữ liệu đó được hoãn tới khi đóng popup, không thay giữa chừng; form lưu theo dữ liệu đang hiện, rồi mới áp
    a=open();a.click('vendor-new');const ty=sv(a);ty.serviceTypes=ty.serviceTypes.filter(x=>x.id!=='ty3');a.store[KEY]=JSON.stringify(ty);a.fire('storage',{key:KEY,newValue:a.store[KEY]});
    assert.match(a.html(),/Xe cưới/,'popup đang mở: chưa thay dữ liệu');assert.match(md(a),/editor-form/);
    a.submit('vendor','',form({name:'Mồ côi',typeId:'ty3'}),[]);assert.match(a.toast(),/Đã thêm đơn vị/);await tick();
    assert.doesNotMatch(a.html(),/Xe cưới/,'đóng popup xong mới áp dữ liệu của máy khác');assert.doesNotMatch(a.html(),/Mồ côi/,'không hiện dòng mồ côi');
    a.click('vendor-edit',{id:'v2'});const vd=sv(a);vd.vendors=vd.vendors.filter(x=>x.id!=='v2');a.store[KEY]=JSON.stringify(vd);a.fire('storage',{key:KEY,newValue:a.store[KEY]});assert.match(md(a),/editor-form/);
    a.submit('vendor','v2',form(),[]);await tick();assert.doesNotMatch(a.html(),/Studio B|Studio Mới/,'v2 đã bị xóa ở máy khác: sau khi đóng popup không còn hiện');

    // Sửa: popup có ID dòng con; không đổi gì thì không sinh lệnh; bỏ nhiều hơn 3 dòng con không bị lưới an toàn chặn
    a=open();a.click('vendor-edit',{id:'v1'});
    assert.match(md(a),/data-item-row data-id="i1"/);assert.match(md(a),/data-item-row data-id="i2"/);assert.match(md(a),/value="Album"/);assert.match(md(a),/name="typeId"/);
    const same=form({name:'Studio A',address:'1 Lê Lợi',phone:'0901234567',link:'https://a.vn',total:'5000000',rating:'5',note:'Tốt'});
    a.submit('vendor','v1',same,[R('i1','Album','1000000'),R('i2','Ảnh gốc','')]);assert.deepEqual(op(a),[],'sửa không đổi gì không sinh lệnh');
    {const s=mk();for(let i=3;i<=8;i++)s.vendorItems.push({id:'i1'+i,vendorId:'v1',name:'Mục '+i,price:i*1000,order:i});
     a=open(s);a.click('vendor-edit',{id:'v1'});a.submit('vendor','v1',same,[R('i1','Album','1000000')]);
     const del=op(a).filter(o=>o.type==='delete');assert.equal(del.length,7);assert.ok(del.every(o=>o.tab==='Chi tiết đơn vị'));assert.doesNotMatch(a.toast(),/Không gửi lệnh xóa/);
     assert.equal(sv(a).vendorItems.filter(x=>x.vendorId==='v1').length,1)}
    // Sửa giữ ID cũ, đổi giá một dòng và thêm dòng mới (order sau cùng)
    a=open();a.click('vendor-edit',{id:'v1'});a.submit('vendor','v1',same,[R('i1','Album','1500000'),R('i2','Ảnh gốc',''),R('','Video','800000')]);
    assert.deepEqual(op(a).map(o=>[o.type,o.tab,o.fields?.['Giá tiền (VND)']]),[['update','Chi tiết đơn vị',1500000],['add','Chi tiết đơn vị',undefined]]);
    assert.deepEqual(sv(a).vendorItems.filter(x=>x.vendorId==='v1').map(x=>[x.id.startsWith('id-')?'new':x.id,x.order]),[['i1',1],['i2',2],['new',3]]);
    // Link không an toàn đã có sẵn trên Sheet: sửa trường khác vẫn lưu được, link giữ nguyên
    {const s=mk();s.vendors[1].link='javascript:alert(1)';a=open(s);a.click('vendor-edit',{id:'v2'});a.submit('vendor','v2',form({name:'Studio B',link:'javascript:alert(1)',rating:'3',note:'mới'}),[R('i3','Gói 1','2500000'),R('i4','Gói 2','500000')]);
     assert.equal(sv(a).vendors[1].link,'javascript:alert(1)');assert.deepEqual(op(a).map(o=>[o.type,Object.keys(o.fields)]),[['update',['Ghi chú']]]);
     a.click('vendor-edit',{id:'v2'});a.submit('vendor','v2',form({name:'Studio B',link:'vbscript:x',rating:'3',note:'mới'}),[]);assert.match(a.toast(),/Link không hợp lệ/)}
    // Chuyển sang dịch vụ khác: bỏ chọn, order nối tiếp, hiển thị dịch vụ mới và có thông báo
    a=open();a.click('vendor-edit',{id:'v1'});a.submit('vendor','v1',{...same,typeId:'ty2'},[R('i1','Album','1000000'),R('i2','Ảnh gốc','')]);
    {const m=sv(a).vendors.find(x=>x.id==='v1');assert.deepEqual([m.typeId,m.chosen,m.order],['ty2',false,6])}
    assert.match(a.html(),/data-action="stype-view" data-id="ty2" aria-pressed="true"/);assert.match(a.toast(),/chuyển “Studio A” sang dịch vụ “Hoa cưới”/);
    assert.deepEqual(op(a).map(o=>Object.keys(o.fields).sort()),[['Dự kiến chọn','ID dịch vụ','Thứ tự']]);

    // Chọn / bỏ chọn: nút đổi chữ, có aria-label kèm tên; khối dự kiến luôn trên đầu, hiện tổng khi từ 2 đơn vị; bỏ chọn trả về danh sách
    a=open();h=vendorSection(a.html());
    assert.match(h,/data-action="vendor-choose" data-id="v3"[^>]*aria-label="Chọn đơn vị Studio C"/);assert.match(h,/data-action="vendor-choose" data-id="v1"[^>]*aria-label="Bỏ chọn đơn vị Studio A"/);
    assert.doesNotMatch(h,/Tổng chi phí dịch vụ/);
    a.click('vendor-choose',{id:'v3'});h=vendorSection(a.html());
    assert.deepEqual(op(a).map(o=>[o.type,o.id,o.fields]),[['update','v3',{'Dự kiến chọn':true}]]);
    assert.match(h,/Tổng chi phí dịch vụ Chụp ảnh<\/span><b class="money">[^<]*8[.,]000[.,]000/);
    assert.ok(h.indexOf('Studio A')<h.indexOf('Các đơn vị khác')&&h.indexOf('Studio C')<h.indexOf('Các đơn vị khác'));
    a.click('vendor-choose',{id:'v3'});a.click('vendor-choose',{id:'v1'});h=vendorSection(a.html());
    assert.match(h,/Dịch vụ Chụp ảnh chưa chọn được đơn vị/);assert.ok(h.indexOf('Studio A')>h.indexOf('Các đơn vị khác'));assert.deepEqual(op(a).map(o=>o.type+o.id),['updatev3','updatev1'],'chọn rồi bỏ chọn cùng đơn vị gộp thành một lệnh sửa');
    // Chọn đơn vị chưa có giá: báo và tính 0
    a.click('vendor-choose',{id:'v4'});assert.match(a.html(),/1 đơn vị đã chọn chưa có giá/);assert.match(a.html(),/Đơn vị chưa có giá/);

    // Tìm (không dấu) và sắp xếp: đơn vị chưa có giá cuối khi sắp theo giá; dự kiến chọn không bị lọc ẩn
    a=open();a.change('vendorSort','price-asc');
    const others=()=>{const x=vendorSection(a.html());return x.slice(x.indexOf('Các đơn vị khác'))};
    const nameAt=(x,n)=>x.indexOf(n);
    h=others();assert.ok(nameAt(h,'Studio B')<nameAt(h,'Studio C')&&nameAt(h,'Studio C')<nameAt(h,'Studio D'),'giá tăng dần, chưa có giá cuối');
    a.change('vendorSort','price-desc');h=others();assert.ok(nameAt(h,'Studio D')>nameAt(h,'Studio B')&&nameAt(h,'Studio D')>nameAt(h,'Studio C'),'giá giảm dần, chưa có giá vẫn cuối');
    a.change('vendorSort','rating-desc');h=vendorSection(a.html());assert.ok(h.indexOf('Studio C',h.indexOf('Các đơn vị khác'))<h.indexOf('Studio B',h.indexOf('Các đơn vị khác')));
    a.change('vendorSearch','studio d');h=vendorSection(a.html());assert.match(h,/Studio D/);assert.doesNotMatch(h.slice(h.indexOf('Các đơn vị khác')),/Studio C/);assert.match(h,/Studio A/,'đơn vị chọn vẫn hiện');
    a.change('vendorSearch','zzz');h=vendorSection(a.html());assert.match(h,/Không có đơn vị nào khớp “zzz”/);assert.match(h,/vendor-clear-search/);
    a.click('vendor-clear-search');assert.match(vendorSection(a.html()),/Studio C/);

    // Xóa đơn vị: 1 lần hỏi; hủy không đổi; đồng ý → 1 lệnh xóa
    a=open();const asked2=[];let ans=false;a.win.confirm=m=>{asked2.push(m);return ans};
    a.click('vendor-delete',{id:'v1'});assert.equal(asked2.length,1);assert.match(asked2[0],/Studio A.*2 dịch vụ con/s);assert.deepEqual(op(a),[]);
    ans=true;a.click('vendor-delete',{id:'v1'});assert.equal(asked2.length,2);assert.deepEqual(op(a).map(o=>[o.type,o.tab,o.id]),[['delete','Đơn vị cung cấp','v1']]);assert.equal(sv(a).vendorItems.filter(x=>x.vendorId==='v1').length,0);

    // Link và nội dung escape
    {const s=mk();s.vendors[0]={...s.vendors[0],name:'<script>alert(1)</script>',address:'"><img onerror=x>',link:'javascript:alert(1)',note:'<b>đậm</b>'};s.vendors[1]={...s.vendors[1],link:'a.vn/trang?x=1&y=2'};
     a=open(s);h=vendorSection(a.html());
     assert.doesNotMatch(h,/<script>alert|<img onerror|<b>đậm/);assert.match(h,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
     assert.doesNotMatch(h,/href="javascript/i);assert.match(h,/<span>javascript:alert\(1\)<\/span>/);
     assert.match(h,/<a href="https:\/\/a\.vn\/trang\?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">/);
     assert.match(h,/href="tel:0901234567"/);
     // Tên dịch vụ cũng escape ở card, chart
     s.serviceTypes[0].name='<i>Ảnh</i>';a=open(s);assert.doesNotMatch(a.html(),/<i>Ảnh<\/i>/);assert.match(a.html(),/&lt;i&gt;Ảnh&lt;\/i&gt;/)}
    // Nhiều dịch vụ con (trên 5) dùng <details>
    {const s=mk();for(let i=3;i<=7;i++)s.vendorItems.push({id:'ix'+i,vendorId:'v1',name:'Mục '+i,price:'',order:i});a=open(s);assert.match(a.html(),/<details class="cmp-items"><summary>Dịch vụ con \(7\)/);assert.doesNotMatch(a.html(),/<h5>Dịch vụ con \(7\)/);assert.match(a.html(),/<h5>Dịch vụ con \(2\)/)}
    // Mỗi thẻ dịch vụ: vùng chọn và nút Sửa/Xóa là các nút riêng (không lồng nút), có aria-label
    a=open();h=a.html();assert.match(h,/<div class="cmp-type active"><button type="button" class="cmp-type-main"[^>]*>(?:(?!<button)[\s\S])*?<\/button><div class="cmp-type-tools"><button[^>]*aria-label="Sửa dịch vụ Chụp ảnh"/);
    assert.match(h,/aria-label="Xóa dịch vụ Chụp ảnh"/);
    // Đồng bộ: lệnh chọn đơn vị và các thao tác đều gửi đúng theo ID, hàng đợi không nhân đôi khi thêm rồi xóa trước khi gửi
    a=open(base());a.click('stype-new');a.submit('service-type','',{name:'Tạm',note:''});a.click('vendor-new');a.submit('vendor','',form({name:'Tạm V',typeId:sv(a).serviceTypes[0].id}),[R('','Mục','1')]);
    a.win.confirm=()=>true;a.click('stype-delete',{id:sv(a).serviceTypes[0].id});assert.deepEqual(op(a),[],'thêm rồi xóa cả cây khi chưa gửi: không còn lệnh nào');
  }
  console.log('PASS: dựng giao diện ngày cưới trống, ngân sách, khách mời, nút hoàn thành To-do, nhớ tab khi tải lại, nhiều tab, bản sao trên máy, cảnh báo rời trang, đồng bộ theo lệnh ID');
})().catch(err=>{console.error(err);process.exit(1)});

/* T-03: tải dữ liệu theo từng tab. Sheet giả hiểu `?tabs=`, có cổng giữ GET, có thể lỗi hoặc giả Code.gs cũ (legacy). */
(async()=>{
  const TabData=require('../tab-data.js'),sortTabs=l=>[...l].sort();
  function lazy(sheet,{legacy=false}={}){
    const srv={rows:Schema.rowsFor(sheet),gets:[],posts:[],gate:null,failGets:0};
    const matrices=tabs=>{const m=Schema.matrixFor(Schema.stateFromRows(srv.rows,sheet));return !legacy&&tabs?Object.fromEntries(Object.entries(m).filter(([t])=>tabs.includes(t))):m};
    srv.fetch=async(url,o)=>{
      if(o.method==='GET'){
        const q=new URL(url).searchParams.get('tabs'),tabs=q?q.split(','):null;srv.gets.push(tabs);
        if(srv.gate)await srv.gate.p;
        if(srv.failGets>0){srv.failGets--;throw new TypeError('Failed to fetch')}
        return {ok:true,json:async()=>({ok:true,...(!legacy&&tabs?{tabs}:{}),matrices:matrices(tabs)})};
      }
      const b=JSON.parse(o.body);srv.posts.push(b);const r=Schema.applyOps(srv.rows,b.ops);srv.rows=r.rows;const tabs=Array.isArray(b.tabs)?b.tabs:null;
      return {ok:true,json:async()=>({ok:true,results:r.results,...(!legacy&&tabs?{tabs}:{}),matrices:matrices(tabs)})};
    };
    srv.hold=()=>{let open;srv.gate={p:new Promise(r=>{open=r})};srv.release=()=>{srv.gate=null;open()}};
    return srv;
  }
  const VIEW='wedding-planner-view-v1',FormData=class{constructor(form){this.form=form}entries(){return Object.entries(this.form.__data)}};
  const full=()=>{const s=base({weddingDate:'2027-03-16'});
    s.schedule=[{id:'e1',date:'2027-03-16',start:'08:00',end:'09:00',title:'Lễ vu quy',kind:'Lễ gia tiên',venue:'',owner:'',status:'planned',notes:'',major:false,tasks:[{id:'c1',title:'Mua hoa',done:false}]}];
    s.todos=[{...mkTodo('t1','Đặt nhà hàng'),due:'2027-01-01'}];s.budget=[{id:'b1',name:'Khoản chi một',category:'Khác',estimate:1000,actual:'',paid:'',vendor:'',due:'',note:''}];
    s.guestGroups=[{id:'g1',name:'Nhà trai',guests:[gp('p1','Khách một','pending')]}];
    s.restaurants=[mkRest('r1','trai',{name:'Nhà hàng Hoa'})];s.serviceTypes=[{id:'ty1',name:'Chụp ảnh',note:'',order:1}];return s};
  const SHOWS={schedule:/Lễ vu quy/,todo:/Đặt nhà hàng/,guests:/Khách một/,budget:/Khoản chi một/,restaurant:/Nhà hàng Hoa/,services:/Chụp ảnh/};
  const views=Object.keys(SHOWS);

  // Mỗi tab web: mở trang là GET đầu tiên hỏi đúng nhóm tab Sheet; máy trống thì sau đó có dữ liệu thật
  for(const v of views){
    const srv=lazy(full());const a=boot(null,{[VIEW]:v},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    assert.deepEqual(sortTabs(srv.gets[0]),sortTabs(TabData.tabsFor(v)),v);assert.equal(srv.gets.length,1);
    assert.match(a.html(),SHOWS[v],`${v}: có dữ liệu sau khi tải`);assert.doesNotMatch(a.html(),/aria-busy/);
    assert.deepEqual(sortTabs(JSON.parse(a.store[KEY]).cachedTabs),sortTabs(TabData.tabsFor(v)),'cachedTabs nằm cùng JSON với dữ liệu');
    assert.deepEqual(ops(a),[],'tải không sinh lệnh');
  }
  // Có dữ liệu máy: nội dung và nút thao tác có mặt trước khi GET trả lời, không khóa trang
  {
    const srv=lazy(full());srv.hold();const a=boot(full(),{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});
    assert.match(a.html(),/Đặt nhà hàng/);assert.match(a.html(),/data-action="new-todo"/);assert.match(a.html(),/data-action="complete-todo"/);assert.doesNotMatch(a.html(),/aria-busy/);
    assert.equal(a.win.document.querySelector('#app').inert,false,'không còn khóa trang');
    srv.release();await tick();assert.equal(srv.gets.length,1);
  }
  // Chưa có dữ liệu máy: khung đang tải, không nút thêm, không dữ liệu mẫu; GET lỗi thì có Thử lại bấm được
  {
    const srv=lazy(full());srv.hold();const a=boot(null,{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch});
    assert.match(a.html(),/role="status" aria-busy="true"/);assert.doesNotMatch(a.html(),/data-action="new-schedule"/);assert.doesNotMatch(a.html(),/Lễ gia tiên|Lễ vu quy/);
    assert.match(a.html(),/data-action="tab" data-key="todo"/,'menu vẫn dùng được');
    const saved=JSON.parse(a.store[KEY]);assert.deepEqual([saved.schedule,saved.todos,saved.guestGroups,saved.cachedTabs],[[],[],[],[]],'không lịch mẫu, không nhóm khách mẫu');
    assert.match(a.html(),/<button[^>]*data-action="wedding-info"[^>]*disabled/);assert.doesNotMatch(a.html(),/Dâu|Rể/,'chưa tải Cài đặt: ẩn tên mặc định');
    srv.failGets=1;srv.release();await tick();
    assert.match(a.html(),/role="alert"/);assert.match(a.html(),/data-action="retry-tab"/);assert.doesNotMatch(a.html(),/Lễ vu quy/);assert.doesNotMatch(a.html(),/data-action="new-schedule"/);
    a.click('retry-tab');assert.match(a.html(),/aria-busy="true"/,'bấm Thử lại: hiện khung đang tải');await tick();
    assert.match(a.html(),/Lễ vu quy/);assert.equal(srv.gets.length,2);assert.doesNotMatch(a.html(),/role="alert"/);
  }
  // Chưa có dữ liệu mà chưa cấu hình Sheet: dữ liệu mẫu như cũ
  {const a=boot(null,{},{webAppUrl:''});assert.match(a.html(),/data-action="new-schedule"/);assert.doesNotMatch(a.html(),/aria-busy/);assert.equal(JSON.parse(a.store[KEY]).cachedTabs.length,14)}
  // Tab chưa tải không sinh lệnh, và các thao tác ghi nhiều tab không chạy
  {
    const srv=lazy(full());srv.hold();const a=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch,FormData});runTimers(a);
    a.submit('todo','',{title:'Thêm khi chưa tải',category:'Khác',priority:'normal',due:'',assignee:'',status:'open',notes:''});   // lưới an toàn: form cũng không sinh lệnh
    a.click('complete-todo',{id:'t1'});a.click('seed-todo');a.click('seed-budget');
    assert.deepEqual(ops(a),[],'đang chờ tải: các thao tác ghi nhiều tab chưa chạy, không sinh lệnh');
    srv.release();await tick(20);assert.ok(ops(a).every(o=>o.type==='add'),'sau khi tải đủ mới chạy (thêm mẫu, không sửa việc chưa có)');
  }
  // Dữ liệu localStorage của bản cũ (không có cachedTabs): hiện đủ cả 6 tab, không sinh lệnh
  {
    const srv=lazy(full());srv.hold();const a=boot(full(),{},{webAppUrl:FAKE,fetch:srv.fetch});
    for(const v of views){a.click('tab',{key:v});assert.match(a.html(),SHOWS[v],v);assert.doesNotMatch(a.html(),/aria-busy/)}
    assert.deepEqual(ops(a),[]);srv.release();await tick();assert.deepEqual(ops(a),[]);
  }
  // Chuyển tab: thêm một GET; quay lại trong 30 giây: không thêm
  {
    const srv=lazy(full());const a=boot(full(),{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();assert.equal(srv.gets.length,1);
    a.click('tab',{key:'todo'});await tick();assert.equal(srv.gets.length,2);assert.deepEqual(sortTabs(srv.gets[1]),sortTabs(TabData.tabsFor('todo')));
    a.click('tab',{key:'schedule'});await tick();a.click('tab',{key:'todo'});await tick();assert.equal(srv.gets.length,2,'tab vừa tải chưa quá 30 giây thì không tải lại');
  }
  // Chuyển nhanh khi mạng chậm: dừng đúng ở tab cuối, mỗi lúc một yêu cầu
  {
    const srv=lazy(full());srv.hold();const a=boot(full(),{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch});
    for(const v of ['todo','guests','budget','restaurant','services'])a.click('tab',{key:v});
    srv.release();await tick(20);
    assert.equal(srv.gets.length,2,'GET đầu (tab mở trang) + đúng một GET cho tab cuối');assert.deepEqual(sortTabs(srv.gets[1]),sortTabs(TabData.tabsFor('services')));
  }
  // Code.gs cũ: mở trang một GET, chuyển tab không thêm GET
  {
    const srv=lazy(full(),{legacy:true});const a=boot(full(),{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    for(const v of views){a.click('tab',{key:v});await tick()}
    assert.equal(srv.gets.length,1);assert.deepEqual(JSON.parse(a.store[KEY]).cachedTabs.length,14,'legacy: cả 14 tab');
  }
  // Cảnh báo ở tab khác: tab đang mở tải trước, rồi tải ngầm Lịch trình đúng một lần; lỗi thì báo và thử lại ở lần mở tab sau
  {
    const now=new Date(),p=n=>String(n).padStart(2,'0'),iso=`${now.getFullYear()}-${p(now.getMonth()+1)}-${p(now.getDate())}`;
    const near=full();near.schedule[0].date=iso;near.meta['dayName:'+iso]='Lễ vu quy nhà gái';
    const alarms=a=>{const q=[];a.win.setTimeout=(f,ms)=>{if(ms===1000)q.push(f);return 0};return ()=>q.splice(0).forEach(f=>f())};
    const srv=lazy(near);srv.hold();const a=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch}),fire=alarms(a);
    srv.release();await tick();
    assert.deepEqual(srv.gets.map(sortTabs),[sortTabs(TabData.tabsFor('todo'))]);assert.doesNotMatch(a.html(),/event-alerts/);
    srv.failGets=1;fire();await tick();
    assert.match(a.html(),/Đặt nhà hàng/,'tải ngầm lỗi: tab đang mở vẫn dùng được');assert.match(a.win.localStorage.getItem('wedding-planner-sync-status'),/Chưa cập nhật được Lịch trình/);
    a.click('tab',{key:'budget'});await tick();fire();await tick();
    assert.deepEqual(sortTabs(srv.gets.at(-1)),sortTabs(['Lịch trình','Checklist']),'chỉ tải phần còn thiếu');
    assert.match(a.html(),/Hôm nay là ngày Lễ vu quy nhà gái/);assert.match(a.html(),/Khoản chi một/);
    const n=srv.gets.length;a.click('tab',{key:'services'});await tick();fire();await tick();
    assert.equal(srv.gets.length,n+1,'chỉ tải tab mới mở, không tải ngầm lần hai');assert.deepEqual(ops(a),[],'tải ngầm không sinh lệnh');
    // Bản Lịch trình cũ trên máy được lưu thành bản sao trước khi bị thay
    const old=structuredClone(near);old.schedule[0].title='Tên cũ trên máy';
    const srv2=lazy(near);srv2.hold();const b=boot(old,{[VIEW]:'todo','wedding-planner-backups-v1':'[]'},{webAppUrl:FAKE,fetch:srv2.fetch}),fire2=alarms(b);
    assert.match(b.html(),/Hôm nay là ngày Lễ vu quy nhà gái/,'có dữ liệu máy thì hiện ngay');
    srv2.release();await tick();fire2();await tick();
    assert.equal(JSON.parse(b.store[KEY]).schedule[0].title,'Lễ vu quy');assert.match(b.store['wedding-planner-backups-v1'],/Tên cũ trên máy/);
  }
  // Form mở trên dữ liệu cũ, Sheet về giữa chừng, người dùng chỉ đổi Ghi chú rồi lưu: lệnh chỉ có Ghi chú; Hạn mới hiện ra sau đó
  {
    const sheet=full(),srv=lazy(sheet);srv.hold();
    const a=boot(full(),{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch,FormData});runTimers(a);
    a.click('edit-todo',{id:'t1'});assert.match(a.modal(),/editor-form/);
    srv.rows['Công việc'][0][4]='2027-02-02';   // người khác sửa Hạn trên Sheet
    srv.release();await tick();
    assert.equal(JSON.parse(a.store[KEY]).todos[0].due,'2027-01-01','popup đang mở: chưa thay dữ liệu');
    a.submit('todo','t1',{title:'Đặt nhà hàng',category:'Khác',priority:'normal',due:'2027-01-01',assignee:'',status:'open',notes:'Ghi chú mới'});
    await tick(20);
    assert.equal(srv.posts.length,1);assert.deepEqual(srv.posts[0].ops.map(o=>[o.type,o.id,o.fields]),[['update','t1',{'Ghi chú':'Ghi chú mới'}]],'chỉ ô người dùng sửa');
    const t=JSON.parse(a.store[KEY]).todos[0];assert.deepEqual([t.due,t.notes],['2027-02-02','Ghi chú mới'],'Hạn mới từ Sheet hiện ra sau khi lưu');
    assert.equal(srv.rows['Công việc'][0][4],'2027-02-02');
  }
  // Đang gõ ở ô thêm nhanh khách thì Sheet về: chữ, tiêu điểm và vị trí con trỏ còn nguyên (dựng lại thay phần tử mới)
  {
    const sheet=full();sheet.guestGroups[0].guests.push(gp('p2','Khách từ Sheet','pending'));
    const srv=lazy(sheet);srv.hold();const a=boot(full(),{[VIEW]:'guests'},{webAppUrl:FAKE,fetch:srv.fetch});
    const doc=a.win.document,SEL='[data-action="quick-guest"][data-group="g1"]',q0=doc.querySelector;
    const typing={dataset:{action:'quick-guest',group:'g1'},type:'text',value:'Minh An +2',selectionStart:4,selectionEnd:4};
    doc.activeElement=typing;let fresh=null;
    doc.querySelector=s=>s===SEL?(fresh={value:'',focused:0,sel:null,focus(){this.focused++},setSelectionRange(x,y){this.sel=[x,y]}}):q0.call(doc,s);
    srv.release();await tick();
    assert.match(a.html(),/Khách từ Sheet/,'dữ liệu mới đã được áp');
    assert.ok(fresh,'ô được tìm lại sau khi dựng');assert.equal(fresh.value,'Minh An +2');assert.ok(fresh.focused>0);assert.deepEqual(fresh.sel,[4,4]);
  }
  // Dữ liệu không đổi thì không dựng lại trang
  {
    const srv=lazy(full());srv.hold();const a=boot(full(),{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});
    const doc=a.win.document,app=doc.querySelector('#app');let writes=0,html=app.innerHTML;
    Object.defineProperty(app,'innerHTML',{get:()=>html,set:v=>{html=v;writes++}});
    srv.release();await tick();assert.equal(writes,0);
  }
  // Bản sao "Trước khi tải từ Sheets": chuyển qua nhiều tab có dữ liệu khác Sheet chỉ thêm một bản sao
  {
    const sheet=full();sheet.todos[0].title='Việc trên Sheet';sheet.budget[0].name='Chi trên Sheet';sheet.schedule[0].title='Lịch trên Sheet';
    const srv=lazy(sheet);const a=boot(full(),{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    a.click('tab',{key:'budget'});await tick();a.click('tab',{key:'schedule'});await tick();
    assert.match(a.html(),/Lịch trên Sheet/);
    const list=JSON.parse(a.store['wedding-planner-backups-v1']||'[]').filter(b=>b.reason==='Trước khi tải từ Sheets');assert.equal(list.length,1);
  }
  // Máy mới (cachedTabs rỗng) mà Sheet về: không lưu bản sao (không có gì để mất)
  {
    const srv=lazy(full());const a=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    assert.deepEqual(JSON.parse(a.store['wedding-planner-backups-v1']||'[]'),[]);
  }
  // Dữ liệu tab khác ghi vào lúc đang mở popup: hoãn; lệnh vừa tạo ở tab này vẫn còn sau khi áp (ghép lại hàng đợi chung)
  {
    const a=boot(tst2,{[VIEW]:'todo'},{webAppUrl:FAKE,navigator:{locks},FormData});
    a.click('edit-todo',{id:'t1'});a.store[KEY]=JSON.stringify(t9);a.fire('storage',{key:KEY,newValue:a.store[KEY]});
    assert.match(a.html(),/Việc một/);assert.doesNotMatch(a.html(),/Việc từ tab khác/);
    a.submit('todo','t1',{title:'Việc một sửa',category:'Khác',priority:'normal',due:'',assignee:'',status:'open',notes:''});await tick();
    assert.match(a.html(),/Việc từ tab khác/,'đóng popup xong mới áp dữ liệu tab khác');assert.deepEqual(ops(a).map(o=>[o.type,o.id]),[['update','t1']]);
  }
  // ---- Sửa sau review T-03 (Phần A) ----
  // A1. Tab phụ ghi state thiếu nhóm mà tab chính đã tải: tab chính giữ dữ liệu theo sheetStore, không hiện khung đang tải, và ghi lại KEY cho đủ
  {
    const srv=lazy(full());const a=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();assert.match(a.html(),/Đặt nhà hàng/);
    const stale=JSON.parse(a.store[KEY]);stale.todos=[];stale.cachedTabs=['Cài đặt'];   // tab phụ ghi bản thiếu Công việc
    const w0=a.writes.filter(k=>k===KEY).length;
    a.store[KEY]=JSON.stringify(stale);a.fire('storage',{key:KEY,newValue:a.store[KEY]});await tick();
    assert.match(a.html(),/Đặt nhà hàng/);assert.doesNotMatch(a.html(),/aria-busy/,'không kẹt ở khung đang tải');
    assert.ok(JSON.parse(a.store[KEY]).cachedTabs.includes('Công việc'),'ghi lại để KEY đủ tab');
    assert.equal(a.writes.filter(k=>k===KEY).length-w0,1,'chỉ ghi một lần, không vòng ghi qua lại');
    const again=a.store[KEY];a.fire('storage',{key:KEY,newValue:again});await tick();assert.equal(a.writes.filter(k=>k===KEY).length-w0,1,'bản đã đủ thì không ghi nữa');
  }
  // A2. Thay đổi lúc đang hoãn storage vẫn vào KEY (một lần sau khi áp)
  {
    const a=boot(tst2,{[VIEW]:'todo'},{webAppUrl:FAKE,navigator:{locks},FormData});
    a.click('edit-todo',{id:'t1'});a.store[KEY]=JSON.stringify({...t9,todos:[mkTodo('t1','Việc một'),...t9.todos]});a.fire('storage',{key:KEY,newValue:a.store[KEY]});
    a.submit('todo','t1',{title:'Việc một sửa',category:'Khác',priority:'normal',due:'',assignee:'',status:'open',notes:''});await tick();
    const saved=JSON.parse(a.store[KEY]).todos.map(t=>t.title).sort();
    assert.deepEqual(saved,['Việc một sửa','Việc từ tab khác'].sort(),'KEY gồm cả dữ liệu tab khác lẫn thay đổi vừa làm');
  }
  // A3. Đang ghép chữ (IME): hoãn tới compositionend
  {
    const sheet=full();sheet.todos[0].title='Việc mới từ Sheet';const srv=lazy(sheet);srv.hold();
    const a=boot(full(),{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);
    a.fireDoc('compositionstart');srv.release();await tick();assert.match(a.html(),/Đặt nhà hàng/);assert.doesNotMatch(a.html(),/Việc mới từ Sheet/);
    a.fireDoc('compositionend');await tick();assert.match(a.html(),/Việc mới từ Sheet/);
  }
  // A4. Đang ở ô đổi tên nhóm hoặc select: hoãn; áp sau khi change/focusout đã xử lý
  {
    const sheet=full();sheet.guestGroups[0].guests[0].name='Khách đổi trên Sheet';
    const srv=lazy(sheet);srv.hold();const a=boot(full(),{[VIEW]:'guests'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);
    const inApp=()=>({});
    a.fireDoc('focusin',{target:{dataset:{action:'rename-group',group:'g1'},tagName:'INPUT',closest:inApp}});
    srv.release();await tick();assert.match(a.html(),/Khách một/);assert.doesNotMatch(a.html(),/Khách đổi trên Sheet/,'đang ở ô đổi tên: chưa dựng lại');
    a.fireDoc('change',{target:{matches:()=>false,dataset:{action:'rename-group',group:'g1'},value:'Tên mới',tagName:'INPUT'}});
    a.fireDoc('focusout',{target:{dataset:{action:'rename-group'},tagName:'INPUT',closest:inApp}});await tick();
    assert.match(a.html(),/Khách đổi trên Sheet/,'sau focusout thì áp');
  }
  // Trình duyệt thật: update() trong change dựng lại trang, ô đổi tên bị gỡ nên KHÔNG có focusout. Vẫn phải áp, và giữ tên vừa đổi.
  {
    const sheet=full();sheet.guestGroups[0].guests[0].name='Khách đổi trên Sheet';
    const srv=lazy(sheet);srv.hold();const a=boot(full(),{[VIEW]:'guests'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);
    a.fireDoc('focusin',{target:{dataset:{action:'rename-group',id:'g1'},tagName:'INPUT',closest:()=>({})}});
    srv.release();await tick();assert.doesNotMatch(a.html(),/Khách đổi trên Sheet/,'đang ở ô đổi tên: chưa dựng lại');
    a.fireDoc('change',{target:{matches:()=>false,dataset:{action:'rename-group',id:'g1'},value:'Tên nhóm mới',tagName:'INPUT'}});await tick();
    assert.match(a.html(),/Khách đổi trên Sheet/,'đổi tên xong (change) thì áp dù không có focusout');
    assert.match(a.html(),/Tên nhóm mới/,'tên vừa đổi còn nguyên');
  }
  {
    const sheet=full();sheet.guestGroups[0].guests[0].name='Khách đổi lần hai';
    const srv=lazy(sheet);srv.hold();const a=boot(full(),{[VIEW]:'guests'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);
    const sel={dataset:{filter:'guestStatus'},tagName:'SELECT',closest:()=>({}),matches:q=>q==='[data-filter]',value:'all'};
    a.fireDoc('focusin',{target:sel});srv.release();await tick();assert.doesNotMatch(a.html(),/Khách đổi lần hai/,'select đang mở: chưa dựng lại');
    a.fireDoc('change',{target:sel});await tick();assert.match(a.html(),/Khách đổi lần hai/,'chọn xong (change) thì áp dù select còn tiêu điểm');
  }
  // A5. Màu lỗi của dòng trạng thái giữ sau khi dựng lại
  {
    const srv=lazy(full());srv.failGets=1;const a=boot(full(),{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    a.change('todoSearch','x');assert.match(a.html(),/save-caption sync-error/,'render lại vẫn tô đỏ');
  }
  // A6. Bỏ thay đổi chưa gửi thuộc tab chưa tải trong phiên: tải lại tab đó, không hiện lại dữ liệu đã bỏ
  for(const fail of [false,true]){
    const sheet=full(),srv=lazy(sheet);const mine=full();mine.budget[0].name='Đổi trên máy';
    const op={opId:'bo1',type:'update',tab:'Ngân sách',id:'b1',fields:{'Khoản chi':'Đổi trên máy'}};
    srv.failGets=0;const a=boot(mine,{[VIEW]:'todo',[OKEY]:JSON.stringify([op])},{webAppUrl:FAKE,fetch:srv.fetch});
    srv.hold();await tick();srv.failGets=1;srv.release();await tick(20);   // GET Ngân sách của flush lỗi: tab chưa tải trong phiên
    if(fail)srv.failGets=2;   // tải lại sau khi bỏ lỗi, rồi mở tab cũng lỗi
    a.click('settings');a.click('discard-pending');
    await tick(20);
    a.click('tab',{key:'budget'});
    if(fail){await tick(20);assert.match(a.html(),/role="alert"/);assert.doesNotMatch(a.html(),/Đổi trên máy/);a.click('retry-tab');await tick();}
    assert.match(a.html(),/Khoản chi một/);assert.doesNotMatch(a.html(),/Đổi trên máy/);assert.deepEqual(ops(a),[]);
  }
  // ---- T-04: thao tác cần đủ dữ liệu, nhiều tab trình duyệt ----
  const LOADREQ='wedding-planner-load-request-v1',BKEY='wedding-planner-backups-v1';
  const settingsOf=a=>{a.click('settings');return a};
  // Mở trang ở Lịch trình rồi thêm việc mẫu To-do khi Sheet đã có đủ: không sinh lệnh add nào
  {
    const un=boot(base(),{},{webAppUrl:''});un.click('settings');un.click('seed-todo');
    const templates=JSON.parse(un.store[KEY]).todos;assert.equal(templates.length,12);
    const sheet=full();sheet.todos=templates;const mine=full();mine.todos=[];
    const srv=lazy(sheet);const a=boot(mine,{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    settingsOf(a);a.click('seed-todo');await tick(20);
    assert.deepEqual(ops(a).filter(o=>o.type==='add'),[],'tab To-do được tải trước nên không thêm trùng');assert.match(a.toast(),/đã có đủ/);
  }
  // Xuất JSON khi mới mở một tab: tệp có dữ liệu cả 14 tab
  {
    const srv=lazy(full());const a=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);await tick();
    let json='';a.win.Blob=class{constructor(p){json=p.join('')}};a.win.URL={createObjectURL:()=>'blob:x',revokeObjectURL(){}};a.win.document.createElement=()=>({click(){},remove(){}});
    settingsOf(a);a.click('export-json');await tick(20);
    const out=JSON.parse(json);
    assert.equal(out.schedule[0].title,'Lễ vu quy');assert.equal(out.budget[0].name,'Khoản chi một');assert.equal(out.guestGroups[0].guests[0].name,'Khách một');assert.equal(out.restaurants[0].name,'Nhà hàng Hoa');assert.equal(out.serviceTypes[0].name,'Chụp ảnh');
    assert.ok(!('cachedTabs' in out),'bản xuất không có cachedTabs');
    assert.deepEqual(ops(a),[]);
  }
  // Xuất JSON không tải được: đủ 14 tab trên máy thì hỏi xác nhận; thiếu thì báo tên tab thiếu
  {
    const srv=lazy(full());const a=boot(full(),{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();srv.failGets=9;
    let json='',asked=0;a.win.Blob=class{constructor(p){json=p.join('')}};a.win.URL={createObjectURL:()=>'blob:x',revokeObjectURL(){}};a.win.document.createElement=()=>({click(){},remove(){}});
    a.win.confirm=m=>{asked++;assert.match(m,/Xuất bản đang có trên máy/);return true};
    settingsOf(a);a.click('export-json');await tick(20);assert.equal(asked,1);assert.ok(json.includes('Lễ vu quy'));
    const b=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();settingsOf(b);b.click('export-json');await tick(20);
    assert.match(b.toast(),/Không xuất được: chưa có dữ liệu của tab .*Ngân sách/);
  }
  // Khôi phục bản sao thiếu Ngân sách: không có lệnh nào ở tab Ngân sách
  {
    const mine=full();mine.budget=[];const srv=lazy(full());
    const bk=JSON.stringify([{at:Date.UTC(2026,11,12,7,32),reason:'Bản sao cũ',state:mine}]);
    const a=boot(mine,{[VIEW]:'schedule',[BKEY]:bk},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);await tick();
    settingsOf(a);a.click('restore-backup',{id:'0',at:String(Date.UTC(2026,11,12,7,32))});await tick(20);
    assert.ok(srv.gets.length>=2,'đã tải đủ trước khi khôi phục');assert.ok(!ops(a).some(o=>o.tab==='Ngân sách'));assert.ok(ops(a).every(o=>o.type!=='delete'));
  }
  // Tải đủ 14 tab bị lỗi: khôi phục, nhập JSON, thêm mẫu không chạy, không sinh lệnh
  {
    const srv=lazy(full());srv.failGets=99;const mine=full();
    const bk=JSON.stringify([{at:Date.UTC(2026,11,12,7,32),reason:'Bản sao cũ',state:{...mine,todos:[mkTodo('zz','Từ bản sao')]}}]);
    const a=boot(mine,{[VIEW]:'schedule',[BKEY]:bk},{webAppUrl:FAKE,fetch:srv.fetch,FormData});await tick();
    settingsOf(a);let asked=0;a.win.confirm=()=>{asked++;return true};
    a.click('restore-backup',{id:'0',at:String(Date.UTC(2026,11,12,7,32))});await tick(20);assert.match(a.toast(),/Không tải được dữ liệu/);
    a.click('seed-todo');await tick(20);assert.match(a.toast(),/Không tải được dữ liệu/);
    a.click('import-json');a.submit('import-json','',{upload:{text:async()=>JSON.stringify({...mine,todos:[mkTodo('yy','Từ JSON')]})}});await tick(20);
    assert.deepEqual(ops(a),[]);assert.equal(asked,0,'không hỏi xác nhận vì không chạy');
    assert.deepEqual(JSON.parse(a.store[KEY]).todos.map(t=>t.id),['t1']);
  }
  // Form Cài đặt đang mở, thao tác trong popup tải bản mới: ô chưa sửa theo bản mới, ô đã sửa giữ nguyên; Lưu không ghi đè tên người khác vừa đổi
  {
    const other=full();other.meta.bride='Tên mới trên Sheet';const srv=lazy(other);srv.hold();   // form mở trên dữ liệu máy, trước khi Sheet trả lời
    const a=boot(full(),{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch,FormData});await tick();
    a.win.Blob=class{};a.win.URL={createObjectURL:()=>'blob:x',revokeObjectURL(){}};a.win.document.createElement=()=>({click(){},remove(){}});
    a.click('settings');const keys=['groom','bride','weddingDate','tableSize','budgetTarget','venue'];
    const els=Object.fromEntries(keys.map(k=>[k,a.win.document.querySelector(`#editor-form [name="${k}"]`)]));
    for(const k of keys)els[k].value=String(full().meta[k]??'');els.venue.value='Địa điểm đang gõ';
    a.click('export-json');srv.release();await tick(20);
    assert.equal(els.bride.value,'Tên mới trên Sheet');assert.equal(els.venue.value,'Địa điểm đang gõ');
    a.submit('settings','',Object.fromEntries(keys.map(k=>[k,els[k].value])));await tick();
    assert.deepEqual(ops(a).map(o=>[o.type,o.tab,o.id]),[['update','Cài đặt','venue']]);
  }
  // Bấm hai lần khi đang tải: chạy một lần. Đóng popup giữa chừng: vẫn hỏi xác nhận như cũ, không lỗi
  {
    const mine=full(),srv=lazy(full());const at=String(Date.UTC(2026,11,12,7,32));
    const bk=JSON.stringify([{at:Date.UTC(2026,11,12,7,32),reason:'Bản sao cũ',state:{...mine,meta:{...mine.meta,bride:'Cô dâu bản sao'}}}]);
    const a=boot(mine,{[VIEW]:'schedule',[BKEY]:bk},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);await tick();
    let asked=0;a.win.confirm=()=>{asked++;return true};srv.hold();const n0=srv.gets.length;
    settingsOf(a);a.click('restore-backup',{id:'0',at});a.click('restore-backup',{id:'0',at});a.click('close-modal');
    srv.release();await tick(20);
    assert.equal(srv.gets.length,n0+1,'bấm hai lần chỉ tải một lần');    assert.equal(asked,1,'một lần xác nhận dù bấm hai lần và đã đóng popup');assert.equal(JSON.parse(a.store[KEY]).meta.bride,'Cô dâu bản sao');
  }
  // Code.gs cũ (legacy) và webAppUrl trống: thao tác chạy như trước, không GET thừa
  {
    const srv=lazy(full(),{legacy:true});const a=boot(full(),{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);await tick();
    settingsOf(a);a.click('seed-schedule');await tick(20);assert.equal(srv.gets.length,1,'legacy: không GET thêm');
    const b=boot(full(),{[VIEW]:'schedule'},{webAppUrl:''});settingsOf(b);b.click('seed-todo');assert.match(b.toast(),/Đã thêm|đã có đủ/,'chưa cấu hình: chạy ngay, đồng bộ');
  }
  // Tải từ Sheets (đủ 14 tab) đưa mọi tab vào cached
  {
    const srv=lazy(full());const a=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});await tick();assert.equal(JSON.parse(a.store[KEY]).cachedTabs.length,2);
    settingsOf(a);a.click('reload-sheet');await tick(20);assert.equal(JSON.parse(a.store[KEY]).cachedTabs.length,14);assert.equal(srv.gets.at(-1),null,'tải đủ: GET không kèm tabs');
  }
  // Bản sao ghi rõ tab chưa có: ví dụ "(chưa gồm: ...)"
  {
    const sheet=full();sheet.todos[0].title='Khác Sheet';const srv=lazy(sheet);
    const mine=full();const a=boot(mine,{[VIEW]:'todo',[BKEY]:'[]'},{webAppUrl:FAKE,fetch:srv.fetch});
    a.store[KEY]=JSON.stringify({...mine,cachedTabs:['Cài đặt','Công việc']});   // máy chỉ có 2 tab đã tải
    const b=boot(null,{[VIEW]:'todo',[KEY]:a.store[KEY]},{webAppUrl:FAKE,fetch:srv.fetch});await tick();
    const reasons=JSON.parse(b.store[BKEY]||'[]').map(x=>x.reason);assert.equal(reasons.length,1);assert.match(reasons[0],/^Trước khi tải từ Sheets \(chưa gồm: .*Ngân sách/);
  }
  // resumeSync: tab đang mở chưa tải được trong phiên thì tải lại
  {
    const srv=lazy(full());const a=boot(full(),{[VIEW]:'schedule'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(a);await tick();
    srv.failGets=1;a.click('tab',{key:'todo'});await tick();const n=srv.gets.length;
    a.fire('online');await tick(20);assert.equal(srv.gets.length,n+1,'tải lại tab To-do');assert.deepEqual(sortTabs(srv.gets.at(-1)),sortTabs(TabData.tabsFor('todo')));
  }
  // Tab phụ mở Nhà hàng khi tab chính chưa tải: tab chính gửi một GET, tab phụ hiện dữ liệu
  {
    const srv=lazy(full());const A=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(A);await tick();
    const B=boot(null,{[VIEW]:'restaurant'},{webAppUrl:FAKE,navigator:{locks}});
    assert.match(B.html(),/aria-busy="true"/);assert.ok(B.store[LOADREQ],'tab phụ ghi yêu cầu tải');
    assert.deepEqual(sortTabs(JSON.parse(B.store[LOADREQ]).tabs),sortTabs(TabData.tabsFor('restaurant')));
    const n=srv.gets.length;A.store[LOADREQ]=B.store[LOADREQ];A.fire('storage',{key:LOADREQ,newValue:A.store[LOADREQ]});
    A.fire('storage',{key:LOADREQ,newValue:A.store[LOADREQ]});   // yêu cầu trùng được gộp
    await tick(20);assert.equal(srv.gets.length,n+1,'một GET duy nhất');assert.deepEqual(sortTabs(srv.gets.at(-1)),sortTabs(TabData.tabsFor('restaurant')));
    B.store[KEY]=A.store[KEY];B.fire('storage',{key:KEY,newValue:B.store[KEY]});
    assert.match(B.html(),/Nhà hàng Hoa/);assert.doesNotMatch(B.html(),/aria-busy/);
    // đã tải rồi thì tab chính chỉ ghi lại KEY, không GET thêm
    const m=srv.gets.length;A.fire('storage',{key:LOADREQ,newValue:JSON.stringify({tabs:TabData.tabsFor('restaurant'),at:Date.now()+1})});await tick();assert.equal(srv.gets.length,m);
  }
  // Yêu cầu của tab phụ không thay mất yêu cầu tab đang mở của tab chính
  {
    const srv=lazy(full());srv.hold();const A=boot(null,{[VIEW]:'todo'},{webAppUrl:FAKE,fetch:srv.fetch});runTimers(A);
    A.fire('storage',{key:LOADREQ,newValue:JSON.stringify({tabs:TabData.tabsFor('budget'),at:1})});
    srv.release();await tick(20);
    assert.ok(srv.gets.some(g=>sortTabs(g).join()===sortTabs(TabData.tabsFor('todo')).join()),'GET của tab đang mở vẫn chạy');
    assert.ok(srv.gets.some(g=>sortTabs(g).join()===sortTabs(TabData.tabsFor('budget')).join()),'GET theo yêu cầu tab phụ cũng chạy');
    assert.match(A.html(),/Đặt nhà hàng/);
  }
  console.log('PASS: tải theo từng tab (GET đúng nhóm, khung đang tải, hoãn khi popup, bản sao một lần, Code.gs cũ)');
})().catch(err=>{console.error(err);process.exit(1)});
