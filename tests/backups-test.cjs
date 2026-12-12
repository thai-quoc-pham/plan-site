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

test('makeRoom: bỏ bản cũ nhất đến khi lưu được; bỏ hết vẫn không được thì trả false', () => {
  const storage=memoryStorage();
  for(let i=0;i<3;i++)backups.add(storage,{n:i},`r${i}`);
  let tries=0;
  assert.equal(backups.makeRoom(storage,()=>{if(backups.list(storage).length>1){tries++;const e=new Error('q');e.name='QuotaExceededError';throw e}}),true);
  assert.deepEqual(backups.list(storage).map(b=>b.reason),['r2']);assert.equal(tries,1);
  backups.add(storage,{n:3},'r3');
  let seen=[];
  assert.equal(backups.makeRoom(storage,()=>{seen.push(backups.list(storage).length);const e=new Error('q');e.name='QuotaExceededError';throw e}),false);
  assert.deepEqual(seen,[1,0],'bỏ dần đến hết');
  assert.deepEqual(backups.list(storage).map(b=>b.reason),['r3','r2'],'bỏ hết vẫn không được: trả lại bản sao như cũ');
  seen=[];
  assert.equal(backups.makeRoom(storage,()=>{seen.push(1);throw new Error('khác')}),false,'lỗi không phải đầy bộ nhớ: dừng');
  assert.deepEqual(seen,[1]);assert.equal(backups.list(storage).length,2);
  assert.equal(backups.makeRoom(memoryStorage(),()=>{}),false,'không có bản sao để bỏ');
});

console.log('PASS: bản sao dữ liệu trên máy (LocalBackups)');
