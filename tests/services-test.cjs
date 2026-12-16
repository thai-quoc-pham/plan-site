/* Logic so sánh dịch vụ: giá đơn vị, tổng theo dịch vụ, tìm/sắp xếp, link an toàn, dòng con từ popup, order. */
const assert=require('node:assert/strict');
const S=require('../services.js');
const type=(id,order=1)=>({id,name:'DV '+id,note:'',order});
const vendor=(id,typeId,extra={})=>({id,typeId,name:'Đơn vị '+id,address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:1,...extra});
const item=(id,vendorId,price='',extra={})=>({id,vendorId,name:'Mục '+id,price,order:1,...extra});

// vendorPrice: tổng tiền nhập thì lấy tổng; trống thì cộng các dịch vụ con có giá; không có cả hai thì null
{
  const v=vendor('a','t',{total:5000000}),its=[item('1','a',2000000),item('2','a',1000000),item('3','a','')];
  assert.deepEqual(S.vendorPrice(v,its),{value:5000000,source:'total',itemsTotal:3000000,mismatch:true});
  assert.deepEqual(S.vendorPrice(vendor('a','t',{total:3000000}),its),{value:3000000,source:'total',itemsTotal:3000000,mismatch:false},'khớp: không ghi chú');
  assert.deepEqual(S.vendorPrice(vendor('a','t'),its),{value:3000000,source:'items',itemsTotal:3000000,mismatch:false});
  assert.deepEqual(S.vendorPrice(vendor('a','t'),[item('3','a','')]),{value:null,source:null,itemsTotal:0,mismatch:false});
  assert.deepEqual(S.vendorPrice(vendor('a','t'),[]),{value:null,source:null,itemsTotal:0,mismatch:false});
  assert.deepEqual(S.vendorPrice(vendor('a','t',{total:0}),[]),{value:0,source:'total',itemsTotal:0,mismatch:false},'nhập 0 là đã có giá');
  assert.deepEqual(S.vendorPrice(vendor('a','t'),[item('1','a',0)]),{value:0,source:'items',itemsTotal:0,mismatch:false},'dịch vụ con giá 0 vẫn là có giá');
  assert.deepEqual(S.vendorPrice(vendor('a','t',{total:100}),[item('1','a',''),]),{value:100,source:'total',itemsTotal:0,mismatch:false},'không có dịch vụ con có giá: không báo lệch');
  assert.equal(S.vendorPrice(vendor('a','t'),[item('1','khac',500)]).value,null,'chỉ tính dịch vụ con của đơn vị đó');
  assert.equal(S.vendorPrice(vendor('a','t'),null).value,null);
}

// summary: một lượt cho mọi dịch vụ
{
  const types=[type('t1'),type('t2'),type('t3')];
  const vendors=[vendor('a','t1',{chosen:true,total:5000000}),vendor('b','t1',{chosen:true}),vendor('c','t1'),vendor('d','t2',{chosen:true}),vendor('e','t2',{chosen:true}),vendor('x','khong-co',{chosen:true,total:9})];
  const items=[item('1','b',1500000),item('2','b',500000),item('3','e',''),item('4','c',999),item('5','mo-coi',77)];
  const r=S.summary(types,vendors,items);
  assert.equal(r.total,7000000);assert.equal(r.decidedCount,2);
  assert.deepEqual(r.rows,[
    {id:'t1',name:'DV t1',vendorCount:3,chosenCount:2,cost:7000000,unpriced:0},
    {id:'t2',name:'DV t2',vendorCount:2,chosenCount:2,cost:0,unpriced:2},
    {id:'t3',name:'DV t3',vendorCount:0,chosenCount:0,cost:0,unpriced:0}]);
  assert.deepEqual(S.summary([],[],[]),{total:0,rows:[],decidedCount:0});
  assert.deepEqual(S.summary(null,undefined,null),{total:0,rows:[],decidedCount:0});
  // Hiệu năng: 200 dịch vụ × 50 đơn vị × 5 chi tiết chạy một lượt, không O(n²)
  const bt=[],bv=[],bi=[];for(let t=0;t<200;t++){bt.push(type('t'+t));for(let v=0;v<50;v++){bv.push(vendor(`v${t}_${v}`,'t'+t,{chosen:v%2===0}));for(let i=0;i<5;i++)bi.push(item(`i${t}_${v}_${i}`,`v${t}_${v}`,1000))}}
  const t0=Date.now(),big=S.summary(bt,bv,bi);assert.ok(Date.now()-t0<500,'summary 50 nghìn dòng dưới 0,5 giây');assert.equal(big.total,200*25*5000);
}

// list: nhóm dự kiến chọn luôn ở trên, không bị lọc; tìm không dấu; sắp xếp, chưa có giá xuống cuối
{
  const vendors=[
    vendor('a','t1',{name:'Studio Hạnh Phúc',total:5000000,rating:3,order:1}),
    vendor('b','t1',{name:'Ảnh viện Đẹp',rating:5,order:2}),
    vendor('c','t1',{name:'Mây Trắng',total:2000000,chosen:true,order:3}),
    vendor('d','t1',{name:'Đại Dương',total:9000000,rating:5,chosen:true,order:4}),
    vendor('e','t1',{name:'Hoa Tươi',total:1000000,rating:'',order:5}),
    vendor('z','t2',{name:'Khác dịch vụ',total:1,order:1})];
  const items=[item('1','b',700000),item('2','b',300000)];
  const ids=l=>l.map(x=>x.vendor.id).join('');
  let r=S.list('t1',vendors,items);
  assert.equal(ids(r.chosen),'cd');assert.equal(ids(r.others),'abe');assert.equal(r.otherCount,3);
  assert.equal(r.chosenTotal,11000000);assert.equal(r.chosenUnpriced,0);
  assert.equal(r.others[1].price.value,1000000,'giá lấy từ tổng chi tiết của đơn vị b');assert.deepEqual(r.others[1].items.map(x=>x.id),['1','2']);
  r=S.list('t1',vendors,items,{search:'  ANH vien '});assert.equal(ids(r.others),'b','tìm không dấu, không hoa thường');assert.equal(ids(r.chosen),'cd','nhóm dự kiến chọn không bị lọc');assert.equal(r.otherCount,3,'đếm trước khi lọc');
  assert.equal(ids(S.list('t1',vendors,items,{search:'khong co ten nay'}).others),'');
  assert.equal(ids(S.list('t1',vendors,items,{search:'dai duong'}).others),'','đơn vị đã chọn không lặp lại ở nhóm còn lại');
  assert.equal(ids(S.list('t1',vendors,items,{sort:'price-asc'}).others),'bea','b=1tr, e=1tr hòa theo order; a=5tr');
  assert.equal(ids(S.list('t1',vendors,items,{sort:'price-desc'}).others),'abe','5tr, rồi 1tr: b trước e theo order');
  const noPrice=[...vendors,vendor('f','t1',{name:'Chưa giá',order:6})];
  assert.equal(ids(S.list('t1',noPrice,items,{sort:'price-asc'}).others),'beaf');
  assert.equal(S.list('t1',noPrice,items,{sort:'price-asc'}).others.at(-1).vendor.id,'f','chưa có giá luôn cuối khi sắp tăng dần');
  assert.equal(S.list('t1',noPrice,items,{sort:'price-desc'}).others.at(-1).vendor.id,'f','và cả khi giảm dần');
  assert.equal(ids(S.list('t1',vendors,items,{sort:'rating-desc'}).others),'bae','đánh giá cao trước, chưa đánh giá cuối');
  assert.equal(ids(S.list('t1',vendors,items,{sort:'khong-biet'}).others),'abe','sort lạ → mặc định');
  // Nhóm dự kiến chọn có đơn vị chưa có giá: tính 0, báo số chưa có giá
  const v2=[vendor('p','t1',{chosen:true,total:100}),vendor('q','t1',{chosen:true})];
  r=S.list('t1',v2,[]);assert.equal(r.chosenTotal,100);assert.equal(r.chosenUnpriced,1);
  r=S.list('khong-co',vendors,items);assert.deepEqual([r.chosen,r.others,r.otherCount,r.chosenTotal],[[],[],0,0]);
  assert.deepEqual(S.list('t1',null,null).others,[]);
}

// normalizeLink
{
  const ok=(input,url)=>assert.deepEqual(S.normalizeLink(input),{url,safe:true},input);
  const bad=input=>assert.equal(S.normalizeLink(input).safe,false,String(input));
  ok('https://a.vn/x?y=1','https://a.vn/x?y=1');ok('http://a.vn','http://a.vn');ok('  HTTPS://A.vn  ','HTTPS://A.vn');
  ok('a.vn','https://a.vn');ok('www.a.vn/trang','https://www.a.vn/trang');ok('localhost:3000/x','https://localhost:3000/x');ok('//a.vn/x','https://a.vn/x');
  ok('facebook.com/studio.hanh.phuc','https://facebook.com/studio.hanh.phuc');
  for(const x of ['javascript:alert(1)','JavaScript:alert(1)','  javascript:alert(1)','jav\tascript:alert(1)','java\nscript:alert(1)','data:text/html,<script>1</script>','vbscript:x','file:///etc/passwd','ftp://a.vn','mailto:a@b.c','tel:0901234567','blob:https://a.vn/1','https://','http://','https:///x','a b.vn','https://a.vn/ x','https://exa mple.com','<script>','javascript://a.vn/%0aalert(1)'])bad(x);
  assert.deepEqual(S.normalizeLink(''),{url:'',safe:false});assert.deepEqual(S.normalizeLink(null),{url:'',safe:false});assert.deepEqual(S.normalizeLink('   '),{url:'',safe:false});
  assert.equal(S.normalizeLink('javascript:alert(1)').url,'javascript:alert(1)','không an toàn: giữ nguyên chữ để hiển thị, không biến thành link');
  assert.equal(S.normalizeLink(5).safe,false);
}

// parseMoney, parseItemRows
{
  assert.deepEqual(S.parseMoney(''),{ok:true,value:''});assert.deepEqual(S.parseMoney(null),{ok:true,value:''});assert.deepEqual(S.parseMoney('  '),{ok:true,value:''});
  assert.deepEqual(S.parseMoney('1.500.000'),{ok:true,value:1500000});assert.deepEqual(S.parseMoney('2,000,000 đ'),{ok:true,value:2000000});assert.deepEqual(S.parseMoney('3 000 000 VND'),{ok:true,value:3000000});
  assert.deepEqual(S.parseMoney(0),{ok:true,value:0});assert.deepEqual(S.parseMoney('0'),{ok:true,value:0});assert.deepEqual(S.parseMoney(1500),{ok:true,value:1500});
  for(const x of ['abc','-5',-5,'1e3','12abc',NaN,Infinity,true,'1.5.x'])assert.equal(S.parseMoney(x).ok,false,String(x));
  const r=S.parseItemRows([{name:'Album',price:'1.500.000'},{name:'',price:''},{name:'  ',price:' '},{name:' Ảnh cổng ',price:''},{name:'',price:'500000'},{name:'Giá sai',price:'abc'},{name:'Giá 0',price:'0'}]);
  assert.deepEqual(r.items,[{name:'Album',price:1500000},{name:'Ảnh cổng',price:''},{name:'Giá 0',price:0}]);
  assert.deepEqual(r.errors.map(e=>[e.row,e.field]),[[5,'name'],[6,'price']],'báo theo số dòng (tính từ 1) kể cả dòng trống bị bỏ');
  assert.ok(r.errors.every(e=>typeof e.message==='string'&&e.message.length>0));
  assert.deepEqual(S.parseItemRows([]),{items:[],errors:[]});assert.deepEqual(S.parseItemRows(null),{items:[],errors:[]});
  assert.deepEqual(S.parseItemRows([null,{},{name:'A'}]).items,[{name:'A',price:''}],'dòng thiếu trường');
}

// nextOrder: lớn nhất trong cùng cha + 1
{
  const list=[{id:'a',typeId:'t1',order:3},{id:'b',typeId:'t1',order:7},{id:'c',typeId:'t2',order:99},{id:'d',typeId:'t1',order:''}];
  assert.equal(S.nextOrder(list,'typeId','t1'),8);assert.equal(S.nextOrder(list,'typeId','t2'),100);assert.equal(S.nextOrder(list,'typeId','moi'),1);
  assert.equal(S.nextOrder(list),100,'không nêu cha: lớn nhất toàn danh sách');assert.equal(S.nextOrder([]),1);assert.equal(S.nextOrder(null),1);
  assert.equal(S.nextOrder([{id:'x',order:'abc'}]),1,'order sai bị bỏ qua');
}
console.log('PASS: services');
