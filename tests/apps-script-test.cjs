const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const vm=require('node:vm');
const schema=require('../sheet-schema.js');
const base={version:2,meta:{bride:'Dâu',groom:'Rể',weddingDate:'2027-03-16',venue:'',tableSize:10},schedule:[],todos:[],budget:[],guestGroups:[]};
const data=schema.matrixFor(base);
const sheets=Object.fromEntries(schema.names.map(name=>[name,{
  name,maxRows:1000,
  getLastRow(){return data[name].length},
  getMaxRows(){return this.maxRows},
  insertRowsAfter(_,count){this.maxRows+=count},
  formats:{},rangeListCalls:0,singleFormatCalls:0,
  getRangeList(a1s){const sheet=this;return{setNumberFormat(format){sheet.rangeListCalls++;a1s.forEach(a1=>{const m=/^([A-Z])(\d+):([A-Z])(\d+)$/.exec(a1);assert.ok(m,'A1 không hợp lệ: '+a1);for(let i=+m[2];i<=+m[4];i++)for(let j=m[1].charCodeAt(0)-64;j<=m[3].charCodeAt(0)-64;j++)sheet.formats[i+','+j]=format});return this}}},
  getRange(row,col,height=1,width=1){const sheet=this;return{
    setNumberFormat(format){sheet.singleFormatCalls++;for(let i=row;i<row+height;i++)for(let j=col;j<col+width;j++)sheet.formats[i+','+j]=format;return this},
    getValues(){return Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>data[name][row-1+i]?.[col-1+j]??''))},
    clearContent(){for(let i=row-1;i<row-1+height;i++){data[name][i]??=[];for(let j=col-1;j<col-1+width;j++)data[name][i][j]=''}return this},
    insertCheckboxes(){return this},
    setValues(rows){for(let i=0;i<rows.length;i++){data[name][row-1+i]??=[];for(let j=0;j<rows[i].length;j++){const v=rows[i][j];data[name][row-1+i][col-1+j]=typeof v==='string'&&/^\d+$/.test(v)&&sheet.formats[(row+i)+','+(col+j)]!=='@'?Number(v):v}if(col===2&&data[name][0][0]==='STT')data[name][row-1+i][0]=row-1+i}return this},
    setFormulas(rows){for(let i=0;i<rows.length;i++){data[name][row-1+i]??=[];data[name][row-1+i][col-1]=rows[i][0]}return this}
  }}
}]));
const mime={JSON:'json',JAVASCRIPT:'javascript'};
const context={
  SpreadsheetApp:{openById:id=>{assert.equal(id,'1s2dMJTbWsNWWQVhfWqozZsfrl6300EFnG5x1euFo7qw');return{getSheetByName:name=>sheets[name]}},flush:()=>{}},
  Utilities:{sleep:()=>{},DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_,value)=>Array.from(crypto.createHash('sha256').update(value).digest()),formatDate:(d,tz,pattern)=>'FMT:'+pattern},
  Session:{getScriptTimeZone:()=> 'Asia/Ho_Chi_Minh'},
  LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},
  ContentService:{MimeType:mime,createTextOutput:content=>({content,setMimeType(type){this.type=type;return this}})},
  console:{error:()=>{}},JSON,Date,Array,Object,String,Number,Error
};
vm.createContext(context);
vm.runInContext(fs.readFileSync('apps-script/Code.gs','utf8'),context);
const get=()=>JSON.parse(context.doGet({parameter:{}}).content);
const post=body=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(body)}}).content);
data['Cài đặt'].push([99,'weddingDate',vm.runInNewContext('new Date(0)')]);   // Date thuộc realm khác
const dateCheck=get();assert.equal(dateCheck.matrices['Cài đặt'].at(-1)[2],'FMT:yyyy-MM-dd');
data['Cài đặt'].pop();
const first=get();assert.equal(first.ok,true);assert.equal(Object.keys(first.matrices).length,7);
const todo=['t1','Đặt thiệp','Thiệp & khách mời','normal','2027-03-01','Cả hai','open','',''];
const budget=['b1','Đặt cọc','Khác',1000,900,100,'','',''];
let result=post({changes:{'Công việc':[todo],'Ngân sách':[budget]},expected:{'Công việc':first.revisions['Công việc'],'Ngân sách':first.revisions['Ngân sách']}});
assert.equal(result.ok,true);
assert.equal(result.revisions['Công việc'],get().revisions['Công việc']);
assert.equal(result.matrices['Công việc'][1][2],'Đặt thiệp');assert.equal(Object.keys(result.matrices).length,2);
assert.equal(sheets['Công việc'].rangeListCalls,1);assert.equal(sheets['Ngân sách'].rangeListCalls,1);
assert.ok(schema.names.every(n=>sheets[n].singleFormatCalls===0));
const second=get();assert.equal(second.matrices['Công việc'][1][2],'Đặt thiệp');assert.equal(second.matrices['Ngân sách'][1][4],1000);
assert.equal(second.matrices['Công việc'][1][0],1);
result=post({changes:{'Công việc':[[...todo.slice(0,1),'Bị ghi đè',...todo.slice(2)]]},expected:{'Công việc':first.revisions['Công việc']}});
assert.equal(result.ok,false);assert.match(result.error,/đã thay đổi/);
assert.deepEqual(result.conflict,['Công việc']);assert.equal(Object.keys(result.matrices).length,7);
assert.equal(result.revisions['Công việc'],get().revisions['Công việc']);
result=post({changes:{'Công việc':[[...todo.slice(0,1),'=IMPORTXML("x","y")',...todo.slice(2)]]},expected:{'Công việc':second.revisions['Công việc']}});
assert.equal(result.ok,false);assert.match(result.error,/dấu =/);
result=post({changes:{'Tab lạ':[]},expected:{}});assert.equal(result.ok,false);
const jsonp=context.doGet({parameter:{callback:'__sheet_cb_test'}}).content;
assert.match(jsonp,/^__sheet_cb_test\(\{"ok":true/);
data['Ngân sách']=[schema.dataColumns['Ngân sách'],budget];
const legacy=get();assert.equal(legacy.matrices['Ngân sách'][0][0],'ID');
result=post({changes:{'Ngân sách':[budget]},expected:{'Ngân sách':legacy.revisions['Ngân sách']}});
assert.equal(result.ok,true);
const cur=get();
const guest=['p1','g1','0123','0901234567',2,'yes',0,'05',false,'007'];
result=post({changes:{'Khách mời':[guest]},expected:{'Khách mời':cur.revisions['Khách mời']}});assert.equal(result.ok,true);
const saved=get().matrices['Khách mời'][1];
assert.strictEqual(saved[4],'0901234567','số điện thoại phải giữ số 0 đầu');
assert.strictEqual(saved[3],'0123');assert.strictEqual(saved[8],'05');assert.strictEqual(saved[10],'007');
assert.strictEqual(saved[5],2);assert.strictEqual(saved[7],0);assert.strictEqual(saved[9],false);   // cột số và hộp kiểm giữ nguyên kiểu
assert.equal(sheets['Khách mời'].formats['2,6'],undefined);   // không ép định dạng cột số
const money=get();
result=post({changes:{'Ngân sách':[['b1','0001','Khác',1000,'','',  '0123','','']]},expected:{'Ngân sách':money.revisions['Ngân sách']}});assert.equal(result.ok,true);
const savedMoney=get().matrices['Ngân sách'].at(-1);assert.ok(savedMoney.includes(1000));assert.ok(savedMoney.includes('0123'));
console.log('PASS: Apps Script đọc/ghi cấu trúc cũ và mới, giữ STT, chặn xung đột và công thức');
