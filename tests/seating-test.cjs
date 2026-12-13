const assert=require('node:assert/strict');
const S=require('../seating.js');

// tableKey
for(const [i,o] of [['1','1'],['01','1'],['Bàn 1','1'],[' bàn  1 ','1'],['VIP1','vip1'],['Bàn dài','dai'],['Bàn2','2'],['Banh','banh'],['','']]) assert.equal(S.tableKey(i),o,JSON.stringify(i));

// nhãn
assert.equal(S.TAGS.chay,'Ăn chay');assert.equal(S.TAGS.ekip,'Ê-kíp');
assert.deepEqual(S.parseTags('Ăn #Chay2, #xelan #lạ'),{chay:2,xelan:1,la:1});
assert.deepEqual(S.parseTags('#chay:3 #chay'),{chay:4});
assert.deepEqual(S.parseTags(''),{});
assert.equal(S.toggleTag('Bạn #chay','chay'),'Bạn');
assert.equal(S.toggleTag('a #chay2 b','chay'),'a b');
assert.equal(S.toggleTag('','vip'),'#vip');
assert.equal(S.toggleTag('Bạn','vip'),'Bạn #vip');
assert.equal(S.toggleTag('#chayy','chay'),'#chayy #chay');

// nextCodes
assert.deepEqual(S.nextCodes([{code:'1'},{code:'02'},{code:'VIP'}],3),['3','4','5']);
assert.deepEqual(S.nextCodes([],2),['1','2']);

// dữ liệu mẫu
const p=(id,name,rsvp,plus=0,extra={})=>({id,name,rsvp,plus,phone:'',table:'',invited:false,checkedCount:0,note:'',...extra});
const g=(id,name,guests)=>({id,name,guests});
const tb=(code,capacity='',note='')=>({id:'t'+code,code,capacity,side:'chung',location:'',note});
const types=r=>r.warnings.map(w=>w.type);
const find=(r,t)=>r.warnings.filter(w=>w.type===t);

// đếm chỗ + sức chứa mặc định
{
  const groups=[g('g',"G",[p('1','A','yes',2,{table:'1'}),p('2','B','pending',1,{table:'1'}),p('3','C','maybe',0,{table:'1'}),p('4','D','no',3,{table:'1'})])];
  const r=S.seatingStats(groups,[tb('1')],{tableSize:10});
  const t=r.tables[0];
  assert.equal(t.sure,3);assert.equal(t.unsure,3);assert.equal(t.declined.length,1);assert.equal(t.guests.length,3);
  assert.equal(t.capacity,10);assert.equal(t.declared,true);
  assert.equal(r.sure,3);assert.equal(r.unsure,3);
  assert.equal(S.seatingStats(groups,[tb('1')],{tableSize:4}).capacity,4);
  assert.equal(t.guests[0].seats,3);
  assert.deepEqual(Object.keys(t.guests[0]).sort(),['groupId','groupName','id','name','rsvp','seats','tags']);
}
// gộp mã
{
  const groups=[g('g','G',[p('1','A','yes',0,{table:'01'}),p('2','B','yes',0,{table:'Bàn 1'})])];
  const r=S.seatingStats(groups,[tb('1')],{tableSize:10});
  assert.equal(r.tables.length,1);assert.equal(r.tables[0].guests.length,2);assert.deepEqual(r.warnings,[]);
}
// khách chưa xếp, từ chối không vào unassigned; bàn chưa khai báo
{
  const groups=[g('g','G',[p('1','A','yes',0),p('2','B','no',0),p('3','C','pending',0,{table:'Bàn 12'}),p('4','D','yes',0,{table:'3'})])];
  const r=S.seatingStats(groups,[tb('1')],{tableSize:10});
  assert.deepEqual(r.unassigned.map(x=>x.id),['1']);
  assert.deepEqual(r.tables.map(t=>[t.key,t.declared,t.id]),[['1',true,'t1'],['3',false,null],['12',false,null]]);
  assert.equal(r.tables[2].code,'Bàn 12');assert.equal(r.tables[2].capacity,10);
  assert.equal(find(r,'undeclared').length,2);
  assert.ok(find(r,'undeclared').every(w=>w.level==='yellow'));
  assert.equal(r.capacity,30);
}
// over-sure / over-unsure
{
  const mk=n=>[g('g','G',[p('1','A','yes',n-1,{table:'1'})])];
  let r=S.seatingStats(mk(11),[tb('1')],{tableSize:10});
  let w=find(r,'over-sure');assert.equal(w.length,1);assert.equal(w[0].level,'red');assert.equal(w[0].text,'Bàn 1 có 11 người chắc chắn, vượt sức chứa 10.');
  assert.equal(r.warnings[0].level,'red');
  const groups=[g('g','G',[p('1','A','yes',7,{table:'1'}),p('2','B','pending',2,{table:'1'})])];
  r=S.seatingStats(groups,[tb('1')],{tableSize:10});
  assert.deepEqual(types(r).filter(t=>t.startsWith('over')),['over-unsure']);
  assert.equal(find(r,'over-unsure')[0].level,'yellow');
}
// declined-holding
{
  const groups=[g('g','G',[p('1','A','no',1,{table:'5'})])];
  const r=S.seatingStats(groups,[tb('5')],{tableSize:10});
  const w=find(r,'declined-holding');assert.equal(w.length,1);assert.equal(w[0].level,'yellow');assert.equal(w[0].text,'Bàn 5 trống 2 chỗ do khách từ chối.');
  assert.equal(r.tables[0].declined.length,1);assert.equal(r.sure+r.unsure,0);
}
// trùng mã bàn
{
  const groups=[g('g','G',[p('1','A','yes',0,{table:'1'})])];
  const r=S.seatingStats(groups,[tb('1'),tb('01')],{tableSize:10});
  assert.equal(find(r,'duplicate-code').length,1);assert.equal(find(r,'duplicate-code')[0].level,'yellow');
  assert.equal(r.tables[0].guests.length,1);
}
// trùng khách
{
  const groups=[g('g','G',[p('1','Nguyễn A','yes',0,{table:'1'}),p('2','nguyen a','yes',0,{table:'2'}),p('3','X','yes',0,{table:'1',phone:'0901 234 567'}),p('4','Y','yes',0,{table:'2',phone:'0901234567'}),
    p('5','Z','yes',0,{phone:'0911111111'}),p('6','Z2','yes',0,{table:'1',phone:'0911111111'}),p('7','Q','no',0,{table:'1',phone:'0922222222'}),p('8','Q2','yes',0,{table:'1',phone:'0922222222'})])];
  const r=S.seatingStats(groups,[tb('1'),tb('2')],{tableSize:10});
  const w=find(r,'duplicate-guest');
  assert.deepEqual(w.map(x=>x.guestIds.slice().sort()),[['1','2'],['3','4']]);
  assert.ok(w.every(x=>x.level==='yellow'));
}
// need-tables
{
  const groups=[g('g','G',[p('1','A','yes',14,{table:'1'}),p('2','B','pending',4)])];
  const r=S.seatingStats(groups,[tb('1')],{tableSize:10});
  assert.equal(r.neededTables,1);
  assert.equal(find(r,'need-tables').length,1);assert.equal(find(r,'need-tables')[0].level,'yellow');
  const ok=S.seatingStats([g('g','G',[p('1','A','yes',0,{table:'1'})])],[tb('1')],{tableSize:10});
  assert.equal(ok.neededTables,0);assert.equal(find(ok,'need-tables').length,0);
}
// access / veg
{
  const groups=[g('g','G',[p('1','A','yes',0,{table:'1',note:'#xelan'}),p('2','B','yes',0,{table:'2',note:'#nguoigia'}),p('3','C','yes',0,{table:'1',note:'#chay'}),p('4','D','yes',0,{table:'2',note:'#chay'})])];
  const none=S.seatingStats(groups,[tb('1'),tb('2')],{tableSize:10});
  assert.equal(find(none,'access').length,0);assert.equal(find(none,'veg').length,0);
  const r=S.seatingStats(groups,[tb('1','','#loidi'),tb('2','','#chay')],{tableSize:10});
  assert.deepEqual(find(r,'access').map(w=>w.guestIds),[['2']]);   // bàn 1 có #loidi → chỉ khách bàn 2 vi phạm
  assert.deepEqual(find(r,'veg').map(w=>w.guestIds),[['3']]);     // bàn 2 có #chay → khách #chay ở bàn 1 vi phạm
  const r2=S.seatingStats(groups,[tb('1','','#loidi'),tb('2')],{tableSize:10});
  assert.deepEqual(find(r2,'access').map(w=>[w.guestIds,w.key]),[[['2'],'2']]);
  assert.equal(find(r2,'veg').length,0);
}
// need cộng nhãn, bỏ khách từ chối
{
  const groups=[g('g','G',[p('1','A','yes',0,{table:'1',note:'#chay'}),p('2','B','yes',0,{table:'1',note:'#chay'}),p('3','C','yes',0,{table:'1',note:'#chay2'}),p('4','D','no',0,{table:'1',note:'#chay'})])];
  const r=S.seatingStats(groups,[tb('1','','Bàn #vip')],{tableSize:10});
  assert.deepEqual(r.tables[0].need,{chay:4});assert.deepEqual(r.tables[0].tags,{vip:1});
}
// tableLabel + không lặp "Bàn"
for(const [i,o] of [['5','Bàn 5'],['Bàn 5','Bàn 5'],['bàn  5','Bàn 5'],['VIP1','Bàn VIP1']]) assert.equal(S.tableLabel(i),o);
{
  const groups=[g('g','G',[p('1','A','no',0,{table:'Bàn 5'}),p('2','B','yes',0,{table:'Bàn 12'})])];
  const r=S.seatingStats(groups,[tb('Bàn 5')],{tableSize:10});
  assert.equal(find(r,'declined-holding')[0].text,'Bàn 5 trống 1 chỗ do khách từ chối.');
  assert.equal(find(r,'undeclared')[0].text,'Bàn 12 có khách nhưng chưa khai báo trong danh sách bàn.');
  assert.ok(r.warnings.every(w=>!/Bàn bàn|Bàn Bàn|bàn Bàn/i.test(w.text)));
}
console.log('seating ok');
