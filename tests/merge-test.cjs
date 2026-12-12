const assert=require('node:assert/strict');
const schema=require('../sheet-schema.js');
const {mergeRows,mergeState}=schema;
const A=['a','x','1'],A2=['a','y','1'],A3=['a','x','2'],A23=['a','y','2'];
// 9 ca của bảng quy tắc
assert.deepEqual(mergeRows([A],[A2],[A2]),[A2],'l==r');
assert.deepEqual(mergeRows([A],[A2],[A]),[A2],'r==b giữ l');
assert.deepEqual(mergeRows([A],[A],[A2]),[A2],'l==b lấy r');
assert.deepEqual(mergeRows([A],[A2],[A3]),[A23],'cả hai đổi, gộp từng ô');
assert.deepEqual(mergeRows([['a','x','1']],[['a','L','1']],[['a','R','1']]),[['a','L','1']],'cùng ô: máy này thắng');
assert.deepEqual(mergeRows([],[A],[]),[A],'chỉ l, không có b');
assert.deepEqual(mergeRows([A],[A],[]),[],'chỉ l, l==b: nơi khác đã xóa');
assert.deepEqual(mergeRows([A],[A2],[]),[A2],'chỉ l, l≠b: giữ sửa');
assert.deepEqual(mergeRows([],[],[A]),[A],'chỉ r, không có b');
assert.deepEqual(mergeRows([A],[],[A]),[],'chỉ r, r==b: máy này đã xóa');
assert.deepEqual(mergeRows([A],[],[A2]),[A2],'chỉ r, r≠b: giữ');
// thứ tự: theo local, dòng mới của remote nối cuối
assert.deepEqual(mergeRows([],[['b',1],['a',1]],[['c',1],['a',1]]).map(r=>r[0]),['b','a','c']);
// mergeState
const state=(groups,extra={})=>({version:2,meta:{bride:'',groom:'',weddingDate:'',venue:'',tableSize:10},schedule:[],todos:[],budget:[],guestGroups:groups,...extra});
const guest=(id,name)=>({id,name,phone:'',plus:0,rsvp:'pending',checkedCount:0,table:'',invited:false,note:''});
const baseState=state([{id:'g1',name:'Nhóm 1',guests:[guest('p1','An')]}]);
const local=state([{id:'g1',name:'Nhóm 1',guests:[guest('p1','An local')]}]);
const remote=state([{id:'g1',name:'Nhóm 1',guests:[guest('p1','An')]},{id:'g2',name:'Nhóm 2',guests:[guest('p2','Bình')]}]);
const merged=mergeState(local,remote,schema.rowsFor(baseState),['Khách mời']);
assert.deepEqual(merged.guestGroups.map(g=>g.id),['g1','g2']);
assert.deepEqual(merged.guestGroups.find(g=>g.id==='g2').guests.map(p=>p.id),['p2']);
assert.equal(merged.guestGroups[0].guests[0].name,'An local');
// cha mồ côi: nhóm g2 chỉ có ở remote nên được thêm lại từ remote dù chỉ gộp tab Khách mời
const orphan=mergeState(state([]),remote,{},['Khách mời']);
assert.deepEqual(orphan.guestGroups.map(g=>g.id),['g1','g2']);
// không còn dòng con nào cần cha: không dựng lại nhóm chỉ vì nhóm có trong base
const gone=mergeState(state([]),state([]),schema.rowsFor(remote),['Khách mời']);
assert.deepEqual(gone.guestGroups,[]);
// cha chỉ còn ở base: nơi khác xóa nhóm g1, máy này vẫn sửa khách p1 trong nhóm → gộp cả hai tab, nhóm được dựng lại từ base
const deleted=state([]);
const kept=mergeState(local,deleted,schema.rowsFor(baseState),['Nhóm khách','Khách mời']);
assert.deepEqual(kept.guestGroups.map(g=>g.id),['g1']);
assert.equal(kept.guestGroups[0].guests[0].name,'An local');
// tab con và tab cha luôn đi cùng nhau, theo thứ tự names
assert.deepEqual(schema.linked(['Khách mời']),['Nhóm khách','Khách mời']);
assert.deepEqual(schema.linked(['Nhóm khách']),['Nhóm khách','Khách mời']);
assert.deepEqual(schema.linked(['Checklist','Công việc']),['Lịch trình','Checklist','Công việc']);
assert.deepEqual(schema.linked(['Cài đặt']),['Cài đặt']);assert.deepEqual(schema.linked([]),[]);
console.log('PASS: gộp ba chiều theo ID dòng');
