/* LocalBackups: bản sao dữ liệu trên máy, giới hạn số bản, chịu lỗi đầy bộ nhớ. Storage giả trong bộ nhớ. */
const test=require('node:test');
const assert=require('node:assert/strict');
const backups=require('../backups.js');
const KEY='wedding-planner-backups-v1';
const memoryStorage=()=>{
  const map=new Map();
  return {getItem:key=>map.has(key)?map.get(key):null,setItem:(key,value)=>{map.set(key,String(value))}};
};
const quotaStorage=(limit)=>{
  const base=memoryStorage();
  return {
    getItem:base.getItem,
    setItem:(key,value)=>{
      if(JSON.parse(value).length>limit){const e=new Error('quota');e.name='QuotaExceededError';throw e}
      base.setItem(key,value);
    }
  };
};

test('giữ tối đa 10 bản, bản mới nhất đứng đầu', () => {
  const storage=memoryStorage();
  for(let i=0;i<12;i++)backups.add(storage,{n:i},`r${i}`);
  const list=backups.list(storage);
  assert.equal(list.length,10);
  assert.equal(list[0].reason,'r11');
  assert.equal(list[9].reason,'r2');
});

test('lưu bản sao sâu: đổi state sau khi add không ảnh hưởng bản đã lưu', () => {
  const storage=memoryStorage();
  const state={todos:[{id:'t1',title:'A'}]};
  backups.add(storage,state,'before');
  state.todos[0].title='B';
  assert.equal(backups.list(storage)[0].state.todos[0].title,'A');
  assert.equal(typeof backups.list(storage)[0].at,'number');
});

test('JSON hỏng hoặc thiếu trong khóa → danh sách rỗng', () => {
  const storage=memoryStorage();
  assert.deepEqual(backups.list(storage),[]);
  storage.setItem(KEY,'{not json');
  assert.deepEqual(backups.list(storage),[]);
  backups.add(storage,{x:1},'after-corrupt');
  assert.equal(backups.list(storage).length,1);
});

test('đầy bộ nhớ: bỏ bản cũ nhất rồi thử lại, không ném lỗi', () => {
  const storage=quotaStorage(3);
  for(let i=0;i<5;i++)assert.doesNotThrow(()=>backups.add(storage,{n:i},`r${i}`));
  const list=backups.list(storage);
  assert.equal(list.length,3);
  assert.equal(list[0].reason,'r4');
});

test('một bản cũng không vừa: bỏ qua im lặng', () => {
  const storage={getItem:()=>null,setItem:()=>{const e=new Error('full');e.name='QuotaExceededError';throw e}};
  assert.doesNotThrow(()=>backups.add(storage,{x:1},'too-big'));
});

console.log('PASS: bản sao dữ liệu trên máy (LocalBackups)');
