const assert=require('node:assert/strict');
const R=require('../restaurant.js');
const rest=(id,side,extra={})=>({id,side,name:'NH '+id,address:'',contact:'',phone:'',hall:'',tables:'',vat:'',chosen:false,note:'',...extra});
const svc=(id,restaurantId,unit,price,extra={})=>({id,restaurantId,name:'DV '+id,group:'',price,unit,qty:'',selected:false,note:'',...extra});

// quantity / lineTotal
const r30=rest('r','trai',{tables:30}),r0=rest('r0','trai');
assert.equal(R.quantity(svc('a','r','ban',1),r30,10),30);
assert.equal(R.quantity(svc('a','r','ban',1,{qty:5}),r30,10),5);
assert.equal(R.quantity(svc('a','r0','ban',1),r0,10),0);
assert.equal(R.quantity(svc('a','r','khach',1),r30,10),300);
assert.equal(R.quantity(svc('a','r','khach',1,{qty:120}),r30,10),120);
assert.equal(R.quantity(svc('a','r0','khach',1),r0,10),0);
assert.equal(R.quantity(svc('a','r','goi',1,{qty:9}),r30,10),1);
assert.equal(R.quantity(svc('a','r','cai',1),r30,10),1);
assert.equal(R.quantity(svc('a','r','cai',1,{qty:10}),r30,10),10);
assert.equal(R.quantity(svc('a','r','cai',1,{qty:0}),r30,10),0);
assert.equal(R.lineTotal(svc('a','r','ban',''),r30,10),0,'giá trống = 0');
assert.equal(R.lineTotal(svc('a','r','khach',99999.5),r30,10),Math.round(99999.5*300));
assert.equal(R.lineTotal(svc('a','r','cai',333.33,{qty:3}),r30,10),1000,'làm tròn đồng');

// ví dụ thật
const services=[svc('s1','r','ban',2890000,{selected:true}),svc('s2','r','goi',1000000,{selected:true}),svc('s3','r','cai',420000,{qty:10}),svc('s9','khac','goi',5000000,{selected:true})];
const e=R.estimate(rest('r','trai',{tables:30,vat:10}),services,10);
assert.equal(e.subtotal,87700000);assert.equal(e.vat,8770000);assert.equal(e.total,96470000);
assert.deepEqual(e.lines.map(l=>l.id),['s1','s2']);assert.equal(e.needsTables,false);
// thiếu số bàn
const e0=R.estimate(rest('r','trai',{vat:10}),services,10);
assert.equal(e0.needsTables,true);assert.equal(e0.subtotal,1000000);assert.equal(e0.total,1100000);
assert.equal(R.estimate(rest('r','trai'),[svc('x','r','ban',1,{selected:true,qty:3})],10).needsTables,false,'có số lượng riêng thì không cần số bàn');
assert.equal(R.estimate(rest('r','trai'),[],10).total,0);

// giới hạn 5
const many=[...'12345'].map(i=>rest('t'+i,'trai')).concat(rest('g1','gai'));
assert.equal(R.canAdd(many,'trai'),false);assert.equal(R.canAdd(many,'gai'),true);assert.equal(R.canAdd([],'trai'),true);
assert.deepEqual(R.bySide(many,'gai').map(r=>r.id),['g1']);assert.equal(R.MAX_PER_SIDE,5);

// chốt
let d={restaurants:[rest('A','trai'),rest('B','trai'),rest('G','gai',{chosen:true})],restaurantServices:[svc('s','A','goi',1)]};
const before=JSON.stringify(d);
let d1=R.choose(d,'A');assert.deepEqual(d1.restaurants.map(r=>r.chosen),[true,false,true]);
let d2=R.choose(d1,'B');assert.deepEqual(d2.restaurants.map(r=>r.chosen),[false,true,true],'chỉ B chốt, bên gái không đổi');
let d3=R.choose(d2,'B');assert.deepEqual(d3.restaurants.map(r=>r.chosen),[false,false,true],'chốt lại = bỏ chốt');
assert.equal(JSON.stringify(d),before,'không sửa tham số');
assert.equal(JSON.stringify(R.choose(d,'khong-co')),before);
const sel=R.setSelected(d,'s',true);assert.equal(sel.restaurantServices[0].selected,true);assert.equal(d.restaurantServices[0].selected,false);

// gợi ý số bàn
const tables=[{side:'trai'},{side:'trai'},{side:'chung'},{side:'gai'}];
assert.equal(R.suggestTables(tables,'trai'),2);assert.equal(R.suggestTables(tables,'gai'),1);assert.equal(R.suggestTables([{side:'chung'}],'trai'),null);assert.equal(R.suggestTables(undefined,'trai'),null);

// nháp
const state={restaurants:[rest('A','trai',{name:'Cũ'}),rest('B','gai')],restaurantServices:[svc('s1','A','ban',1),svc('s2','A','goi',2)]};
const stateJson=JSON.stringify(state);
const draft=R.draftFrom(state);
assert.equal(R.isDirty(draft,state),false);assert.equal(R.changeCount(state,draft),0);
draft.restaurants[0].name='Mới';draft.restaurants.push(rest('C','trai'));draft.restaurantServices.pop();draft.restaurantServices[0].price=5;
assert.equal(R.isDirty(draft,state),true);
assert.equal(R.changeCount(state,draft),4,'sửa A + thêm C + xóa s2 + sửa s1');
const d4=R.draftFrom(state);d4.restaurants.push(rest('C','trai'));d4.restaurantServices[1].name='x';d4.restaurantServices.shift();
assert.equal(R.changeCount(state,d4),3);
assert.equal(JSON.stringify(state),stateJson,'draftFrom là bản sao sâu');
assert.equal(R.isDirty(R.draftFrom({}),{}),false);
assert.deepEqual(R.UNITS,{ban:'/bàn',khach:'/khách',goi:'trọn gói',cai:'/cái'});assert.equal(R.GROUPS.length,7);
// thêm nhanh
{
  const q=R.parseQuickLines('Thực đơn 8; 2.890.000; bàn; Thực đơn\n\nMC; 1000000; trọn gói\nBia; 420,000đ; Cái; Đồ uống\nTrang trí\n');
  assert.deepEqual(q.bad,[]);
  assert.deepEqual(q.items,[{name:'Thực đơn 8',price:2890000,unit:'ban',group:'Thực đơn'},{name:'MC',price:1000000,unit:'goi',group:''},{name:'Bia',price:420000,unit:'cai',group:'Đồ uống'},{name:'Trang trí',price:'',unit:'goi',group:''}]);
  assert.deepEqual(R.parseQuickLines('Ok; 5; khách\n; 5; bàn\nSai giá; abc; bàn\nSai đơn vị; 5; mét').bad,[2,3,4]);
  assert.deepEqual(R.parseQuickLines('').items,[]);
}
console.log('PASS: restaurant');
