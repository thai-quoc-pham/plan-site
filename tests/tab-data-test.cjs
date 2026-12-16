/* tabsFor / withFamily: tab web cần tab Sheet nào (spec tải theo tab, mục 3). */
const test=require('node:test');
const assert=require('node:assert/strict');
const schema=require('../sheet-schema.js');
const {tabsFor,withFamily}=require('../tab-data.js');
const SPEC={
  schedule:['Cài đặt','Lịch trình','Checklist'],
  todo:['Cài đặt','Công việc'],
  guests:['Cài đặt','Nhóm khách','Khách mời','Bàn tiệc'],
  budget:['Cài đặt','Ngân sách','Nhóm khách','Khách mời'],
  restaurant:['Cài đặt','Nhà hàng','Dịch vụ nhà hàng','Bàn tiệc'],
  services:['Cài đặt','Loại dịch vụ','Đơn vị cung cấp','Chi tiết đơn vị']
};
const sorted=list=>[...list].sort();

test('tabsFor khớp bảng spec cho cả 6 tab web',()=>{
  for(const [view,want] of Object.entries(SPEC))assert.deepEqual(sorted(tabsFor(view)),sorted(want),view);
});

test('tabsFor: mỗi nhóm có đủ tab cha và tab con của mọi tab trong nhóm, không trùng, đúng thứ tự Sheet',()=>{
  for(const view of Object.keys(SPEC)){
    const got=tabsFor(view);
    assert.equal(new Set(got).size,got.length,view);
    for(const tab of got){
      if(schema.parents[tab])assert.ok(got.includes(schema.parents[tab]),`${view}: ${tab} thiếu cha`);
      for(const [child,parent] of Object.entries(schema.parents))if(parent===tab)assert.ok(got.includes(child),`${view}: ${tab} thiếu con ${child}`);
    }
    assert.deepEqual(got,schema.names.filter(name=>got.includes(name)),view+': thứ tự theo tab Sheet');
  }
});

test('tabsFor: tab lạ dùng Lịch trình; mỗi lần trả mảng mới (sửa kết quả không ảnh hưởng lần sau)',()=>{
  assert.deepEqual(tabsFor('khong-co'),tabsFor('schedule'));assert.deepEqual(tabsFor(undefined),tabsFor('schedule'));
  tabsFor('todo').push('x');assert.deepEqual(sorted(tabsFor('todo')),sorted(SPEC.todo));
});

test('withFamily: thêm cha, con, cháu nhiều cấp; bỏ tên lạ và tên trùng',()=>{
  assert.deepEqual(sorted(withFamily(['Chi tiết đơn vị'])),sorted(['Loại dịch vụ','Đơn vị cung cấp','Chi tiết đơn vị']));
  assert.deepEqual(sorted(withFamily(['Loại dịch vụ'])),sorted(['Loại dịch vụ','Đơn vị cung cấp','Chi tiết đơn vị']));
  assert.deepEqual(sorted(withFamily(['Khách mời','Khách mời','Lạ'])),sorted(['Nhóm khách','Khách mời']));
  assert.deepEqual(withFamily(['Công việc']),['Công việc']);assert.deepEqual(withFamily([]),[]);assert.deepEqual(withFamily(),[]);
});
