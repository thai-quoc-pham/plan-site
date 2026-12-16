const assert=require('node:assert/strict');
const schema=require('../sheet-schema.js');
const state={version:2,meta:{bride:'A',groom:'B',weddingDate:'2027-03-16',venue:'Hội trường',tableSize:10},schedule:[{id:'e1',date:'2027-03-16',start:'09:00',end:'10:00',title:'Lễ cưới',kind:'Tiệc cưới',venue:'Sảnh',owner:'MC',status:'planned',notes:'Ghi chú',major:true,tasks:[{id:'c1',title:'Đón khách',done:true}]}],todos:[{id:'t1',title:'In thiệp',category:'Thiệp',priority:'high',due:'2027-03-01',assignee:'A',status:'doing',notes:'Gấp',origin:'test'}],guestGroups:[{id:'g1',name:'Nhà gái',guests:[{id:'p1',name:'Khách A',phone:'0123',plus:2,rsvp:'yes',checkedCount:1,table:'VIP1',invited:true,note:'Ăn chay'}]}],budget:[{id:'b1',name:'Nhà hàng',category:'Tiệc cưới',estimate:1000000,actual:900000,paid:300000,vendor:'ABC',due:'2027-03-10',note:'Đã cọc'}],tables:[{id:'tb1',code:'01',capacity:'',side:'trai',location:'Gần sân khấu',note:'VIP'},{id:'tb2',code:'B2',capacity:12,side:'gai',location:'',note:''},{id:'tb3',code:'3',capacity:8,side:'chung',location:'Cửa sổ',note:'Trẻ em'}],seatRules:[{id:'r1',a:'p1',b:'p9',kind:'cung'},{id:'r2',a:'p1',b:'p8',kind:'khac'}],restaurants:[{id:'n1',side:'trai',name:'Nhà hàng A',address:'1 Lê Lợi',contact:'Chị Lan',phone:'0965157789',hall:'Ruby',tables:30,vat:10,chosen:true,note:'Có sân khấu'},{id:'n2',side:'gai',name:'Nhà hàng B',address:'',contact:'',phone:'',hall:'',tables:'',vat:'',chosen:false,note:''}],restaurantServices:[{id:'s1',restaurantId:'n1',name:'Thực đơn 8',group:'Thực đơn',price:2890000,unit:'ban',qty:'',selected:true,note:''},{id:'s2',restaurantId:'n1',name:'MC',group:'Biểu diễn & MC',price:1000000,unit:'goi',qty:'',selected:false,note:'Trọn buổi'},{id:'s3',restaurantId:'n2',name:'Bia',group:'Đồ uống',price:'',unit:'cai',qty:10,selected:true,note:''}],serviceTypes:[{id:'a1',name:'Chụp ảnh',note:'Gói ngày cưới',order:1},{id:'a2',name:'Trang trí',note:'',order:2}],vendors:[{id:'b1',typeId:'a1',name:'Studio X',address:'2 Nguyễn Huệ',phone:'0901234567',link:'https://x.vn',total:8000000,chosen:true,rating:5,note:'Đẹp',order:1},{id:'b2',typeId:'a1',name:'Studio Y',address:'',phone:'',link:'',total:'',chosen:false,rating:'',note:'',order:2}],vendorItems:[{id:'c1',vendorId:'b1',name:'Album',price:1500000,order:1},{id:'c2',vendorId:'b1',name:'Ảnh cổng',price:'',order:2}]};
const parsed=schema.parse(schema.matrixFor(state),state);
assert.deepEqual(JSON.parse(JSON.stringify(parsed)),state);
const legacy=Object.fromEntries(schema.names.map(name=>[name,[schema.dataColumns[name],...schema.rowsFor(state)[name]]]));
assert.deepEqual(JSON.parse(JSON.stringify(schema.parse(legacy,state))),state);
assert.equal(schema.matrixFor(state)['Công việc'][1][0],1);
const withBlankCheckboxes=schema.matrixFor(state);withBlankCheckboxes['Lịch trình'].push([null,null,null,null,null,null,null,null,null,null,false]);withBlankCheckboxes['Khách mời'].push([null,null,null,null,null,null,null,null,false]);
assert.equal(schema.parse(withBlankCheckboxes,state).schedule.length,1);
const changed=structuredClone(parsed);changed.schedule[0].tasks[0].done=false;changed.todos[0].status='done';changed.guestGroups[0].guests[0].plus=3;changed.budget[0].paid=900000;changed.meta.tableSize=12;
const reparsed=schema.parse(schema.matrixFor(changed),state);
assert.deepEqual(JSON.parse(JSON.stringify(reparsed)),changed);
changed.schedule.push({...changed.schedule[0],id:'e2',tasks:[]});changed.todos.push({...changed.todos[0],id:'t2'});changed.guestGroups[0].guests.push({...changed.guestGroups[0].guests[0],id:'p2'});changed.budget.push({...changed.budget[0],id:'b2'});
assert.equal(schema.parse(schema.matrixFor(changed),state).schedule.length,2);
assert.equal(schema.parse(schema.matrixFor(changed),state).guestGroups[0].guests.length,2);
const blankBudget=structuredClone(state);blankBudget.budget.push({id:'b3',name:'Hoa cưới',category:'Trang trí & hoa',estimate:'',actual:'',paid:'',vendor:'',due:'',note:'Chờ báo giá'});
assert.deepEqual(schema.parse(schema.matrixFor(blankBudget),state).budget[1],blankBudget.budget[1]);
const noDate=structuredClone(state);noDate.meta.weddingDate='';
assert.equal(schema.parse(schema.matrixFor(noDate),state).meta.weddingDate,'');
const isoMatrix=schema.matrixFor(state);const wd=isoMatrix['Cài đặt'].find(r=>r[1]==='weddingDate');wd[2]='2027-03-16T05:00:00.000Z';
isoMatrix['Công việc'][1][5]='2027-01-02T05:00:00.000Z';
const fromIso=schema.parse(isoMatrix,state);assert.equal(fromIso.meta.weddingDate,'2027-03-16');assert.equal(fromIso.todos[0].due,'2027-01-02');
// Hai tab mới: thiếu tab thì parse vẫn chạy; dòng sai được làm sạch.
const {tables:_t,seatRules:_r,restaurants:_n,restaurantServices:_v,serviceTypes:_st,vendors:_vd,vendorItems:_vi,...plain}=state;
const noNew=schema.matrixFor(plain);delete noNew['Bàn tiệc'];delete noNew['Ràng buộc chỗ ngồi'];delete noNew['Nhà hàng'];delete noNew['Dịch vụ nhà hàng'];delete noNew['Loại dịch vụ'];delete noNew['Đơn vị cung cấp'];delete noNew['Chi tiết đơn vị'];
const pn=schema.parse(noNew,plain);assert.deepEqual(pn.tables,[]);assert.deepEqual(pn.seatRules,[]);assert.deepEqual(pn.restaurants,[]);assert.deepEqual(pn.restaurantServices,[]);assert.deepEqual([pn.serviceTypes,pn.vendors,pn.vendorItems],[[],[],[]]);
assert.deepEqual(schema.optionalTabs,['Bàn tiệc','Ràng buộc chỗ ngồi','Nhà hàng','Dịch vụ nhà hàng','Loại dịch vụ','Đơn vị cung cấp','Chi tiết đơn vị']);assert.equal(schema.names.length,14);assert.equal(schema.parents['Dịch vụ nhà hàng'],'Nhà hàng');
assert.ok(!('Bàn tiệc' in schema.parents)&&!('Ràng buộc chỗ ngồi' in schema.parents));
assert.deepEqual(schema.dataColumns['Bàn tiệc'],['ID','Mã bàn','Sức chứa','Phía','Vị trí','Ghi chú','Thứ tự']);
assert.deepEqual(schema.dataColumns['Ràng buộc chỗ ngồi'],['ID','Khách A','Khách B','Loại']);
const noGuests=schema.matrixFor(state);delete noGuests['Khách mời'];assert.throws(()=>schema.parse(noGuests,state),/Thiếu tab Khách mời/);
const dirty=schema.matrixFor(state);
// [STT, ID, Mã bàn, Sức chứa, Phía, Vị trí, Ghi chú, Thứ tự]
dirty['Bàn tiệc']=[dirty['Bàn tiệc'][0],[1,'t0','A',0,'x','','',4],[2,'t1','B','abc','trai','','',3],[3,'t2','C',-3,'gai','','',2],[4,'t3','D',7.8,'xyz','','',1]];
assert.deepEqual(schema.parse(dirty,state).tables.map(t=>[t.id,t.capacity,t.side]),[['t3',7,'chung'],['t2','','gai'],['t1','','trai'],['t0','','chung']]);
dirty['Bàn tiệc']=[dirty['Bàn tiệc'][0],[1,'',  'A','','','',1],[2,'ok','B','Infinity','','',2],[3,'ok2','C',true,'','',3],[4,'ok3','D',Infinity,'','',4]];
assert.deepEqual(schema.parse(dirty,state).tables.map(t=>[t.id,t.capacity]),[['ok',''],['ok2',''],['ok3','']]);
const badHead=schema.matrixFor(state);for(const t of ['Bàn tiệc','Ràng buộc chỗ ngồi']){badHead[t][0]=[...badHead[t][0]];badHead[t][0][2]='Sai';}
assert.deepEqual([schema.parse(badHead,state).tables,schema.parse(badHead,state).seatRules],[[],[]]);
const noIdRule=schema.matrixFor(state);noIdRule['Ràng buộc chỗ ngồi'].push([9,'','p1','p2','cung']);
assert.deepEqual(schema.parse(noIdRule,state).seatRules.map(r=>r.id),['r1','r2']);
const badRules=schema.matrixFor(state);
// [STT, ID, Khách A, Khách B, Loại]
badRules['Ràng buộc chỗ ngồi']=[badRules['Ràng buộc chỗ ngồi'][0],[1,'a','p1','p2','cung'],[2,'b','p1','p2','la'],[3,'c','','p2','cung'],[4,'d','p3','p3','khac']];
assert.deepEqual(schema.parse(badRules,state).seatRules,[{id:'a',a:'p1',b:'p2',kind:'cung'}]);
// Nhà hàng: tiêu đề sai coi như rỗng; dòng bẩn được làm sạch.
const badRest=schema.matrixFor(state);for(const t of ['Nhà hàng','Dịch vụ nhà hàng']){badRest[t][0]=[...badRest[t][0]];badRest[t][0][2]='Sai';}
assert.deepEqual([schema.parse(badRest,state).restaurants,schema.parse(badRest,state).restaurantServices],[[],[]]);
const dirtyR=schema.matrixFor(state);
// [STT, ID, Phía, Tên, Địa chỉ, Liên hệ, SĐT, Sảnh, Số bàn, VAT, Chốt, Ghi chú, Thứ tự]
dirtyR['Nhà hàng']=[dirtyR['Nhà hàng'][0],[1,'a','la','A','','','','',5,10,false,'',1],[2,'b','trai','B','','','','',-2,150,true,'',3],[3,'c','trai','C','','','','',7.6,0,true,'',2],[4,'d','gai','D','','','','','abc','x',true,'',4],[5,'e','gai','E','','','','',0,100,true,'',5]];
const pr=schema.parse(dirtyR,state).restaurants;
assert.deepEqual(pr.map(r=>[r.id,r.tables,r.vat,r.chosen]),[['c',7,0,true],['b','','',false],['d','','',true],['e',0,100,false]]);
// [STT, ID, ID nhà hàng, Tên, Nhóm, Giá, Đơn vị, SL, Chọn, Ghi chú, Thứ tự]
dirtyR['Nhà hàng']=[dirtyR['Nhà hàng'][0],[1,'a','trai','A','','','','','','',false,'',1]];
dirtyR['Dịch vụ nhà hàng']=[dirtyR['Dịch vụ nhà hàng'][0],[1,'x1','a','Một','',-5,'lạ','',false,'',2],[2,'x2','zzz','Mồ côi','',1,'ban','',true,'',1],[3,'x3','a','Ba','',100,'khach',-1,true,'',1],[4,'','a','Không ID','',1,'ban','',true,'',3]];
assert.deepEqual(schema.parse(dirtyR,state).restaurantServices.map(x=>[x.id,x.price,x.unit,x.qty]),[['x3',100,'khach',''],['x1','','goi','']]);
console.log('PASS: roundtrip, thêm/sửa dữ liệu của 5 phần và checklist');
