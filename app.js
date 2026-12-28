/* Kế hoạch đám cưới — lưu trên máy và tự đồng bộ Google Sheets qua Apps Script.
 * Các chức năng được xây dựng lại từ phần giao diện tham khảo truy cập được
 * và bản đặc tả độc lập; không phải mã nguồn của website gốc.
 */
(() => {
'use strict';
const KEY='wedding-planner-local-v1', CURRENT_VERSION=2;
const Stats=window.WeddingStats,Charts=window.WeddingCharts;
const $=(s,root=document)=>root.querySelector(s);
const $$=(s,root=document)=>Array.from(root.querySelectorAll(s));
const Seat=window.WeddingSeating,Rest=window.WeddingRestaurant,Svc=window.WeddingServices,DayNames=window.WeddingDayNames;
const id=()=>('id-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)));
const e=v=>String(v==null?'':v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const val=(v,f='')=>(v==null?f:String(v));
const num=v=>{const x=Number(v);return Number.isFinite(x)?x:0};
const nonneg=v=>Math.max(0,num(v));
const optionalMoney=v=>v==null||String(v).trim()===''?'':nonneg(v);
const currency=n=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(num(n));
const budgetMoney=n=>n==null||String(n).trim()===''?'—':currency(n);
const miniMoney=n=>Math.abs(n)>=1000000000?(num(n)/1000000000).toLocaleString('vi-VN',{maximumFractionDigits:2})+' tỷ':Math.abs(n)>=1000000?(num(n)/1000000).toLocaleString('vi-VN',{maximumFractionDigits:1})+' tr':currency(n);
const dateVN=d=>{if(!d)return 'Chưa đặt';const t=new Date(d+'T12:00:00');return Number.isNaN(t.getTime())?'Chưa đặt':new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}).format(t)};
const dayVN=d=>{const t=new Date(d+'T12:00:00');return Number.isNaN(t.getTime())?d:new Intl.DateTimeFormat('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}).format(t)};
const dateShort=d=>d?dateVN(d).slice(0,5):'—';
const today=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
const incDate=(d,n)=>{const t=new Date((d||today())+'T12:00:00');t.setDate(t.getDate()+n);return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')};
const iconPaths={
calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
check:'<path d="m5 12 4 4L19 6"/>',checkCircle:'<circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 6-6"/>',
clipboard:'<rect x="5" y="4" width="14" height="18" rx="2"/><rect x="9" y="2" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.2a4 4 0 0 1 0 7.6M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
wallet:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M16 15h2"/>',
plus:'<path d="M12 5v14M5 12h14"/>',search:'<circle cx="10.8" cy="10.8" r="7"/><path d="m16 16 5 5"/>',
chevron:'<path d="m9 18 6-6-6-6"/>',down:'<path d="m6 9 6 6 6-6"/>',up:'<path d="m6 15 6-6 6 6"/>',
trash:'<path d="M3 6h18M8 6V4h8v2M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',edit:'<path d="m15 5 4 4M4 20l5-1 11-11a3 3 0 0 0-4-4L5 15z"/>',
more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>',
briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18"/>',
arrowDown:'<path d="M12 3v17m-7-7 7 7 7-7"/>',arrowUp:'<path d="M12 21V4m-7 7 7-7 7 7"/>',
settings:'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
file:'<path d="M6 2h8l5 5v15H6zM14 2v6h5M9 13h7M9 17h7"/>',
share:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7h.01"/>',
heart:'<path d="M20.6 4.6a5.6 5.6 0 0 0-7.9 0L12 5.3l-.7-.7a5.6 5.6 0 0 0-7.9 7.9L12 21l8.6-8.5a5.6 5.6 0 0 0 0-7.9z"/>',
list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
table:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
play:'<path d="M8 5.5v13l10.5-6.5z"/>',
pause:'<path d="M9 5v14M15 5v14"/>',
copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
filter:'<path d="M3 5h18l-7 8v5l-4 3v-8z"/>',
cloudOff:'<path d="m3 3 18 18M7 7A6 6 0 0 1 18 9a5 5 0 0 1 2 8M5 11a5 5 0 0 0 0 9h12"/>',
alert:'<path d="m12 3 10 18H2zM12 9v5M12 17h.01"/>',
people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6M21 20v-2a6 6 0 0 0-4-5.7"/>',
listCheck:'<path d="m3 7 2 2 3-4M12 7h9m-18 9 2 2 3-4m4 2h9"/>',
maximize:'<path d="M3 9V3h6M21 15v6h-6M3 3l7 7M21 21l-7-7"/>',
undo:'<path d="M3 9V3m0 6h6M3 9a9 9 0 1 1 1.3 7"/>',
restaurant:'<path d="M7 3v7a2 2 0 0 0 2 2v9M11 3v7a2 2 0 0 1-2 2M17 21V3c-2.2 1.6-3 4.2-3 7.5V13h3"/>',
compare:'<path d="M12 3v18M5 21h14M5 7h14M7 7l-3.5 7a3.5 3.5 0 0 0 7 0zM17 7l-3.5 7a3.5 3.5 0 0 0 7 0z"/>',
star:'<path d="m12 2 3 6 7 .9-5 5 .9 7.1-5.9-3.4-5.9 3.4.9-7.1-5-5L9 8z"/>',
};
const ico=(name)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75">${iconPaths[name]||iconPaths.info}</svg>`;
const btn=(txt,act,cls='btn',attrs='')=>`<button type="button" class="${cls}" data-action="${act}" ${attrs}>${txt}</button>`;
const initialGroups=['Họ hàng nhà trai','Bạn bè chú rể','Đồng nghiệp chú rể','Họ hàng nhà gái','Bạn bè cô dâu','Đồng nghiệp cô dâu'];
const SCHEDULE_TYPES=['Lễ gia tiên','Tiệc cưới','Chuẩn bị','Di chuyển','Chụp ảnh','Khác'];
const TODO_CATS=['Địa điểm & nhà hàng','Trang phục & làm đẹp','Chụp ảnh & quay phim','Thiệp & khách mời','Nghi lễ','Trang trí & hoa','Âm thanh & MC','Hậu cần','Khác'];
const BUDGET_CATS=['Nhà hàng & tiệc cưới','Trang phục','Nhẫn cưới & lễ vật','Chụp ảnh & quay phim','Trang trí & hoa','Thiệp & quà tặng','MC & âm thanh','Di chuyển','Khác'];
const PRIORITIES={low:'Thấp',normal:'Bình thường',high:'Quan trọng',urgent:'Khẩn cấp'};
const RSVP={pending:'Chưa phản hồi',yes:'Sẽ đến',maybe:'Đang cân nhắc',no:'Không đến'};
const TASK_STATES={open:'Chưa làm',doing:'Đang làm',done:'Hoàn thành'};
const todoRank=x=>x.status==='doing'?0:x.status==='done'?2:1;
const EVENT_STATES={planned:'Dự kiến',ready:'Đã chuẩn bị',done:'Hoàn thành'};
/* Lịch ngày cưới dưới đây đối chiếu được từ website tham khảo (16/03/2027).
 * Hai ngày Dạm ngõ, Ăn hỏi và bộ To-do là phương án tham khảo do chúng ta biên soạn,
 * không phải dữ liệu đã xác minh từ các tab tương ứng trên website gốc. */
function scheduleTemplate(d){
 if(!d)return [];
 const day1=incDate(d,-31),day2=incDate(d,-2);
 const make=(date,start,end,title,kind,venue,owner,notes,tasks=[],major=false)=>({id:id(),date,start,end,title,kind,venue,owner,notes,status:'planned',major,tasks:tasks.map(title=>({id:id(),title,done:false}))});
 return [
  make(day1,'07:30','08:30','Chuẩn bị lễ dạm ngõ','Chuẩn bị','Nhà trai & nhà gái','Hai gia đình','Kiểm tra lễ vật, trang phục, thành phần tham dự và giờ di chuyển.',['Chuẩn bị trầu cau, lễ vật','Xác nhận người đại diện hai họ','Kiểm tra xe và lộ trình']),
  make(day1,'09:00','10:00','Nghi thức dạm ngõ','Lễ gia tiên','Nhà gái','Đại diện hai gia đình','1. Nhà trai chào hỏi và giới thiệu thành phần.\n2. Đại diện hai họ trao đổi dự định tổ chức hôn lễ.\n3. Thống nhất các mốc chuẩn bị tiếp theo.',['Sắp chỗ ngồi và trà nước','Thống nhất lịch ăn hỏi, đón dâu'],true),
  make(day1,'10:00','11:00','Gặp mặt, dùng trà và chụp ảnh','Khác','Nhà gái','Hai gia đình','Chụp ảnh lưu niệm, thống nhất các đầu mối liên hệ.',['Chụp ảnh hai gia đình']),
  make(day2,'06:30','07:30','Chuẩn bị mâm quả, trang phục','Chuẩn bị','Nhà trai','Đội bưng quả','Đếm số mâm quả, phân công người bê lễ, kiểm tra trang phục và phương tiện.',['Kiểm tra mâm quả đủ số lượng','Tập trung đội bưng quả','Kiểm tra phong bì, lễ vật']),
  make(day2,'08:00','09:00','Di chuyển đến nhà gái','Di chuyển','Từ nhà trai đến nhà gái','Người điều phối','Đi sớm để dự phòng tắc đường, xác nhận giờ đến với nhà gái.',['Báo giờ xuất phát cho nhà gái']),
  make(day2,'09:00','10:00','Lễ ăn hỏi','Lễ gia tiên','Nhà gái','Hai gia đình','1. Đón đoàn nhà trai và trao mâm quả.\n2. Giới thiệu đại diện hai họ.\n3. Phát biểu, trao lễ, thắp hương gia tiên.\n4. Cô dâu chú rể ra mắt và chụp ảnh.',['Nhận và sắp lễ vật','Chuẩn bị trà mời hai họ','Kiểm tra máy ảnh / quay phim'],true),
  make(day2,'10:00','11:30','Dùng tiệc, lại quả và kết thúc','Khác','Nhà gái','Đại diện hai gia đình','Nhắc đội bưng quả nhận lại mâm; kiểm kê lễ vật và đồ đạc.',['Lại quả cho nhà trai','Chụp hình hai gia đình']),
  make(d,'06:00','08:00','Trang điểm, chuẩn bị','Chuẩn bị','Nhà riêng','Cô dâu / chú rể','Chuẩn bị trang phục, phụ kiện và vật dụng mang theo.',['Cô dâu trang điểm','Chú rể chuẩn bị','Bố mẹ hai bên trang điểm']),
  make(d,'09:00','10:30','Lễ rước dâu','Lễ gia tiên','Nhà gái → nhà trai','Hai gia đình','1. Nhà trai đến, đại diện xin rước dâu\n2. Chú rể trao hoa cưới, cô dâu chú rể thắp hương\n3. Rót trà mời bố mẹ, nhận lời dặn dò\n4. Rước dâu về nhà trai',[],true),
  make(d,'10:30','11:00','Đón khách','Tiệc cưới','Sảnh tiệc','Đội lễ tân','Người hỗ trợ đứng đón khách, hướng dẫn chỗ ngồi.',[]),
  make(d,'11:00','12:00','Lễ thành hôn','Tiệc cưới','Sân khấu / sảnh cưới','MC / hai gia đình','1. MC khai mạc, giới thiệu hai gia đình\n2. Cô dâu chú rể tiến vào lễ đường\n3. Trao nhẫn, đọc lời hứa\n4. Đại diện gia đình phát biểu\n5. Rót rượu, cắt bánh, nâng ly',[],true),
  make(d,'12:00','14:00','Tiệc cưới','Tiệc cưới','Sảnh tiệc','Nhà hàng / điều phối','Phối hợp nhà hàng phục vụ đúng thực đơn, ghi nhận các tình huống phát sinh.',['Cô dâu chú rể đi chào bàn'],true)
 ];
}
function todoTemplate(d,includeExtended=false){
 const reference=[
  ['Nghi lễ','Chốt ngày cưới và xem ngày',181,'high','Cả hai','Thống nhất ngày cưới với hai gia đình.'],
  ['Địa điểm & nhà hàng','Đặt nhà hàng, địa điểm',151,'urgent','Cả hai','So sánh sảnh, thực đơn, số bàn; lưu hợp đồng và phiếu cọc.'],
  ['Thiệp & khách mời','Lên danh sách khách mời',121,'high','Cả hai','Tách nhóm nhà trai, nhà gái; thêm số người đi cùng.'],
  ['Chụp ảnh & quay phim','Chọn ảnh viện, chụp ảnh cưới',91,'normal','Cả hai','Chọn studio, lịch chụp, gói chỉnh ảnh và video.'],
  ['Trang phục & làm đẹp','Đặt váy cưới, vest',76,'high','Cả hai','Kiểm tra size, phụ kiện, ngày nhận và ngày trả.'],
  ['Nghi lễ','Mua nhẫn cưới',46,'high','Chú rể','Kiểm tra kích cỡ, khắc nhẫn và hóa đơn.'],
  ['Thiệp & khách mời','In thiệp cưới',36,'normal','Cả hai','Duyệt tên, ngày giờ và địa chỉ trước khi in.'],
  ['Thiệp & khách mời','Gửi thiệp cưới',22,'high','Cả hai','Theo dõi trạng thái đã gửi và khách cần nhắc.'],
  ['Nghi lễ','Đặt tráp ăn hỏi',21,'high','Nhà trai','Chốt số tráp, nội dung, thời gian giao và phí vận chuyển.'],
  ['Trang phục & làm đẹp','Thử trang điểm',15,'normal','Cô dâu','Lưu ảnh mẫu, hẹn lịch với makeup artist.'],
  ['Địa điểm & nhà hàng','Chốt số khách với nhà hàng',8,'urgent','Cả hai','Dựa trên RSVP, số người đi cùng và số bàn dự phòng.'],
  ['Hậu cần','Chuẩn bị phong bì cảm ơn',4,'normal','Cả hai','Lập số lượng và phân công người giữ.']
 ];
 const rows=[ 
 ['Nghi lễ','Thống nhất ngày cưới và phong tục hai bên',120,'urgent','Hai gia đình','Chốt ngày dạm ngõ, ăn hỏi, ngày cưới và thứ tự nghi lễ; xác nhận với người lớn.'],
 ['Nghi lễ','Phân công người đại diện phát biểu hai họ',45,'high','Hai gia đình','Lưu thông tin liên hệ và thời lượng phát biểu dự kiến.'],
 ['Nghi lễ','Lên danh sách lễ vật dạm ngõ',45,'high','Nhà trai','Thống nhất lễ vật, số lượng và người mang.'],
 ['Nghi lễ','Chốt số mâm quả ăn hỏi, người bưng quả',45,'high','Hai gia đình','Xác nhận số mâm, số người bê lễ và trang phục đồng bộ.'],
 ['Nghi lễ','Đặt trầu cau, mâm quả và lễ vật ăn hỏi',30,'high','Nhà trai','Làm rõ giờ giao, địa chỉ và phương án nếu giao trễ.'],
 ['Nghi lễ','Kiểm tra lễ vật, phong bì và nhẫn cưới',3,'urgent','Người phụ trách lễ','Đối chiếu đủ số lượng; để đúng người cầm.'],
 ['Địa điểm & nhà hàng','Khảo sát, so sánh nhà hàng và địa điểm tiệc',110,'urgent','Cô dâu & chú rể','Sức chứa, gói bàn, menu, vị trí, bãi xe, phí phát sinh.'],
 ['Địa điểm & nhà hàng','Đặt cọc nhà hàng và ký hợp đồng',100,'urgent','Cô dâu & chú rể','Chụp hợp đồng và biên nhận; kiểm tra điều khoản đổi bàn/hủy.'],
 ['Địa điểm & nhà hàng','Chốt thời gian sử dụng sảnh và thứ tự chương trình',35,'high','Điều phối / nhà hàng','Làm việc với MC, bàn lễ tân và bộ phận kỹ thuật.'],
 ['Địa điểm & nhà hàng','Thử món và chốt thực đơn, suất ăn đặc biệt',21,'high','Hai gia đình','Xác nhận món chay, trẻ em, người ăn kiêng và đồ uống.'],
 ['Địa điểm & nhà hàng','Chốt số bàn dự kiến và bàn dự phòng',10,'urgent','Hai gia đình','Đối chiếu dữ liệu khách xác nhận và điều khoản tính bàn.'],
 ['Địa điểm & nhà hàng','Xác nhận số bàn cuối cùng với nhà hàng',3,'urgent','Đầu mối nhà hàng','Ghi lại số bàn đặt, bàn dự phòng, giờ nhận sảnh và chi phí.'],
 ['Trang phục & làm đẹp','Chọn concept trang phục cưới',90,'normal','Cô dâu & chú rể','Tone màu, hình thức lễ và tiệc, ngân sách thuê/mua.'],
 ['Trang phục & làm đẹp','Đặt váy cưới, áo dài, vest và phụ kiện',70,'high','Cô dâu & chú rể','Lưu hợp đồng thuê, ngày nhận và ngày trả.'],
 ['Trang phục & làm đẹp','Thử, chỉnh sửa váy cưới và vest',20,'high','Cô dâu & chú rể','Kiểm tra chiều dài, size, khả năng đi lại và phụ kiện.'],
 ['Trang phục & làm đẹp','Đặt lịch makeup, hair và lịch thử makeup',60,'high','Cô dâu','Gửi giờ bắt đầu, địa chỉ, số người cần trang điểm.'],
 ['Trang phục & làm đẹp','Nhận và kiểm tra toàn bộ trang phục',2,'urgent','Cô dâu & chú rể','Giày, hoa cài, khăn voan, kẹp tóc, đồ thay sau tiệc.'],
 ['Chụp ảnh & quay phim','Chọn studio và gói ảnh cưới',90,'high','Cô dâu & chú rể','Kiểm tra số ảnh chỉnh, video, album, phí phát sinh.'],
 ['Chụp ảnh & quay phim','Thống nhất lịch chụp, bối cảnh và trang phục',75,'normal','Cô dâu & chú rể','Chuẩn bị trang phục, đạo cụ và phương án thời tiết xấu.'],
 ['Chụp ảnh & quay phim','Chọn ảnh, duyệt album và slide chiếu tiệc',30,'high','Cô dâu & chú rể','Gửi định dạng file cho nhà hàng, kiểm tra lỗi font/âm thanh.'],
 ['Chụp ảnh & quay phim','Đặt ekip quay phim, chụp phóng sự ngày cưới',60,'high','Người điều phối','Chốt số người, giờ có mặt, danh sách khoảnh khắc bắt buộc.'],
 ['Chụp ảnh & quay phim','Gửi timeline và địa chỉ cho ekip media',7,'urgent','Người điều phối','Gửi số điện thoại liên hệ của hai nhà và nhà hàng.'],
 ['Thiệp & khách mời','Tạo danh sách khách mời hai bên theo nhóm',80,'high','Hai gia đình','Tách nhóm họ hàng, bạn bè và đồng nghiệp; kiểm tra trùng.'],
 ['Thiệp & khách mời','Xác định mẫu thiệp, nội dung và cách gửi',65,'normal','Cô dâu & chú rể','Kiểm tra chính tả ngày, giờ, địa chỉ và bản đồ.'],
 ['Thiệp & khách mời','In và gửi thiệp mời chính thức',45,'high','Hai gia đình','Ưu tiên khách ở xa; theo dõi đã gửi/chưa gửi.'],
 ['Thiệp & khách mời','Nhắc khách RSVP lần một',21,'high','Hai gia đình','Nhắn những khách chưa phản hồi, cập nhật số người đi cùng.'],
 ['Thiệp & khách mời','Chốt RSVP và số lượng khách thực tế',7,'urgent','Hai gia đình','Đối chiếu khách từ chối, dự kiến và khách đi kèm.'],
 ['Thiệp & khách mời','Xếp bàn theo nhóm và nhu cầu đặc biệt',5,'high','Người phụ trách khách','Ưu tiên người lớn tuổi, khách có trẻ em và lối di chuyển.'],
 ['Thiệp & khách mời','In sơ đồ bàn và phân công lễ tân',2,'urgent','Đội lễ tân','Chuẩn bị 1 bản giấy dự phòng khi mất Internet.'],
 ['Thiệp & khách mời','Chuẩn bị bàn nhận quà và sổ ghi phong bì',2,'high','Hai gia đình','Phân công hai người ký nhận và kiểm đếm sau tiệc.'],
 ['Trang trí & hoa','Chọn bảng màu, mẫu hoa và backdrop',65,'normal','Cô dâu & chú rể','Thống nhất hình ảnh mẫu trước khi đặt cọc.'],
 ['Trang trí & hoa','Đặt dịch vụ trang trí nhà, gia tiên và sảnh tiệc',55,'high','Người phụ trách trang trí','Chốt danh sách hạng mục có và chưa bao gồm.'],
 ['Trang trí & hoa','Xác nhận hoa cầm tay, hoa cài áo và xe hoa',14,'high','Cô dâu','Xác nhận giờ lấy/giao, màu sắc, phương án thay hoa.'],
 ['Trang trí & hoa','Kiểm tra lắp đặt cổng hoa và backdrop',1,'urgent','Người điều phối','Chụp ảnh đối chiếu với mẫu thiết kế và kiểm tra an toàn.'],
 ['Âm thanh & MC','Đặt MC, ban nhạc hoặc DJ',60,'high','Người điều phối','Xác nhận thù lao, thời gian tập và kịch bản chương trình.'],
 ['Âm thanh & MC','Soạn kịch bản MC chi tiết từng phút',25,'high','MC / người điều phối','Họ tên chuẩn, cách xưng hô, bài phát biểu, người lên sân khấu.'],
 ['Âm thanh & MC','Chọn nhạc mở màn, trao nhẫn và tiễn khách',14,'normal','Cô dâu & chú rể','Tải file offline, kiểm tra phát thử trong sảnh.'],
 ['Âm thanh & MC','Kiểm thử micro, màn hình LED và file trình chiếu',1,'urgent','MC / kỹ thuật','Test âm lượng, pin micro, video và dự phòng USB.'],
 ['Hậu cần','Dự trù ngân sách và lập quỹ dự phòng phát sinh',100,'high','Cô dâu & chú rể','Theo dõi dự kiến, đã cọc và khoản còn phải thanh toán.'],
 ['Hậu cần','Lưu hợp đồng, hóa đơn và thông tin nhà cung cấp',60,'high','Người quản lý ngân sách','Lưu bản scan và số điện thoại trong một nơi.'],
 ['Hậu cần','Lên danh sách người phụ trách mỗi đầu việc',30,'high','Hai gia đình','Mỗi việc một người phụ trách chính và một người dự phòng.'],
 ['Hậu cần','Đặt xe cưới và phương tiện đi lại',40,'high','Người điều phối','Kiểm tra biển số, giờ có mặt, đường đi và phí chờ.'],
 ['Hậu cần','Lập bản timeline cho nhà trai, nhà gái và nhà hàng',14,'urgent','Điều phối','Thống nhất thời gian di chuyển, đệm trễ 15–30 phút.'],
 ['Hậu cần','Họp điều phối và xác nhận các đầu mối',7,'urgent','Hai gia đình','Có danh bạ MC, nhà hàng, trang trí, media, xe cưới.'],
 ['Hậu cần','Kiểm tra dự báo thời tiết và chuẩn bị phương án mưa',3,'high','Người điều phối','Ô dù, mái che, thay đổi đường di chuyển nếu cần.'],
 ['Hậu cần','Chuẩn bị bộ đồ khẩn cấp ngày cưới',2,'normal','Cô dâu / người hỗ trợ','Kim chỉ, băng dán, sạc dự phòng, thuốc cá nhân.'],
 ['Hậu cần','Nhắc giờ tập trung tất cả ekip và gia đình',1,'urgent','Người điều phối','Nhắn lại địa điểm, giờ có mặt, số liên lạc chính.'],
 ['Hậu cần','Đối soát chi phí nhà hàng và các bên sau tiệc',-1,'high','Người quản lý ngân sách','Kiểm tra hóa đơn cuối, cọc đã trừ, bàn sử dụng thực tế.'],
 ['Hậu cần','Trả váy/vest thuê và nhận ảnh/video theo hợp đồng',-7,'normal','Cô dâu & chú rể','Chốt thời hạn nhận bàn giao và kiểm tra đủ file.']
 ];
 return (includeExtended?[...reference,...rows]:reference).map(([category,title,days,priority,assignee,notes])=>({id:id(),title,category,priority,due:d?incDate(d,-days):'',assignee,status:'open',notes,origin:includeExtended&&rows.some(r=>r[1]===title)?'extra':'reference'}));
}
const defaultState=()=>{const meta={bride:'Dâu',groom:'Rể',weddingDate:'',venue:'',tableSize:10,budgetTarget:''};return{version:CURRENT_VERSION,meta,schedule:scheduleTemplate(meta.weddingDate),todos:todoTemplate(meta.weddingDate),budget:[],guestGroups:initialGroups.map(name=>({id:id(),name,guests:[]})),tables:[],seatRules:[],restaurants:[],restaurantServices:[],serviceTypes:[],vendors:[],vendorItems:[]}};
function normalizeState(o){
 if(!o||typeof o!=='object')throw Error('Tệp dữ liệu không hợp lệ.');
 const meta={bride:'Dâu',groom:'Rể',weddingDate:'',venue:'',tableSize:10,budgetTarget:'',...(o.meta||{})};
 const isOld=(Number(o.version)||1)<2;
 const x={version:CURRENT_VERSION,meta,schedule:Array.isArray(o.schedule)?o.schedule:[],todos:Array.isArray(o.todos)?o.todos:[],budget:Array.isArray(o.budget)?o.budget:[],guestGroups:Array.isArray(o.guestGroups)?o.guestGroups:initialGroups.map(name=>({id:id(),name,guests:[]})),tables:Array.isArray(o.tables)?o.tables:[],seatRules:Array.isArray(o.seatRules)?o.seatRules:[]};
 if(isOld&&x.schedule.length===0)x.schedule=scheduleTemplate(meta.weddingDate);
 if(isOld&&x.todos.length===0)x.todos=todoTemplate(meta.weddingDate);
 x.guestGroups=x.guestGroups.map(g=>({id:g.id||id(),name:String(g.name||'Nhóm mới'),guests:Array.isArray(g.guests)?g.guests.map(p=>({...p,id:p.id||id()})):[]}));
 x.schedule=x.schedule.map(i=>({...i,id:i.id||id(),tasks:Array.isArray(i.tasks)?i.tasks.map(t=>typeof t==='string'?{id:id(),title:t,done:false}:{...t,id:t.id||id()}):[]}));
 x.todos=x.todos.map(i=>({...i,id:i.id||id()}));x.budget=x.budget.map(i=>({...i,id:i.id||id()}));
 x.tables=x.tables.filter(t=>t&&typeof t==='object').map(t=>{const cap=t.capacity===''||t.capacity==null||typeof t.capacity==='boolean'?NaN:Number(t.capacity);return{...t,id:t.id||id(),code:String(t.code??''),capacity:Number.isFinite(cap)&&cap>=1?Math.floor(cap):'',side:['trai','gai','chung'].includes(t.side)?t.side:'chung',location:String(t.location??''),note:String(t.note??'')}});
 x.seatRules=x.seatRules.filter(r=>r&&typeof r==='object').map(r=>({...r,id:r.id||id()}));
 // Nhà hàng: giữ nguyên quy tắc của sheet-schema (phía lạ → bỏ, số ≥ 0, VAT 0–100, mỗi bên chỉ một nhà hàng chốt, dịch vụ mồ côi → bỏ).
 const optNum=(v,max,int)=>{if(v==null||typeof v==='boolean'||String(v).trim()==='')return '';const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=max?(int?Math.floor(n):n):''};
 const chosenSides=new Set();
 x.restaurants=(Array.isArray(o.restaurants)?o.restaurants:[]).filter(r=>r&&typeof r==='object'&&Object.hasOwn(Rest.SIDES,r.side)).map(r=>{const chosen=!!r.chosen&&!chosenSides.has(r.side);if(chosen)chosenSides.add(r.side);return{id:r.id||id(),side:r.side,name:String(r.name??''),address:String(r.address??''),contact:String(r.contact??''),phone:String(r.phone??''),hall:String(r.hall??''),tables:optNum(r.tables,Infinity,true),vat:optNum(r.vat,100),chosen,note:String(r.note??'')}});
 const known=new Set(x.restaurants.map(r=>r.id));
 x.restaurantServices=(Array.isArray(o.restaurantServices)?o.restaurantServices:[]).filter(v=>v&&typeof v==='object'&&known.has(v.restaurantId)).map(v=>({id:v.id||id(),restaurantId:v.restaurantId,name:String(v.name??''),group:String(v.group??''),price:optNum(v.price,Infinity),unit:Object.hasOwn(Rest.UNITS,v.unit)?v.unit:'goi',qty:optNum(v.qty,Infinity),selected:!!v.selected,note:String(v.note??'')}));
 // So sánh dịch vụ: cùng quy tắc với sheet-schema (tiền ≥ 0 hoặc trống, đánh giá 1-5 có một chữ số thập phân hoặc trống, dòng mồ côi bị bỏ).
 // `order` được giữ nguyên; thiếu hoặc sai thì lấy vị trí trong mảng + 1; sắp theo order (hòa giữ thứ tự mảng).
 const ordered=(a,keep)=>(Array.isArray(a)?a:[]).map((v,i)=>[v,i]).filter(([v])=>v&&typeof v==='object').map(([v,i])=>({...keep(v),order:optNum(v.order,Infinity)===''?i+1:Number(v.order)})).sort((p,q)=>p.order-q.order);
 x.serviceTypes=ordered(o.serviceTypes,v=>({id:v.id||id(),name:String(v.name??''),note:String(v.note??'')}));
 const typeIds=new Set(x.serviceTypes.map(v=>v.id));
 x.vendors=ordered(o.vendors,v=>({id:v.id||id(),typeId:String(v.typeId??''),name:String(v.name??''),address:String(v.address??''),phone:String(v.phone??''),link:String(v.link??''),total:optNum(v.total,Infinity),chosen:!!v.chosen,rating:SheetSchema.rating(v.rating),note:String(v.note??'')})).filter(v=>typeIds.has(v.typeId));
 const vendorIds=new Set(x.vendors.map(v=>v.id));
 x.vendorItems=ordered(o.vendorItems,v=>({id:v.id||id(),vendorId:String(v.vendorId??''),name:String(v.name??''),price:optNum(v.price,Infinity)})).filter(v=>vendorIds.has(v.vendorId));
 x.meta.tableSize=Math.max(1,Math.floor(num(x.meta.tableSize)||10));return x;
}
let localUnreadable=false;
/* cachedTabs (cùng một JSON ở KEY, ghi một lần): các tab Sheet mà dữ liệu trên máy là bản đã tải từ Sheet. Tab không có ở đây là
 * "chưa tải", khác với "trống": không hiện như danh sách trống và không sinh lệnh. Dữ liệu bản cũ không có trường này = đủ 14 tab. */
const ALL_TABS=SheetSchema.names,TabData=window.WeddingTabData;
const readCached=o=>new Set(Array.isArray(o?.cachedTabs)?o.cachedTabs.filter(t=>ALL_TABS.includes(t)):ALL_TABS);
let cached=new Set(ALL_TABS);
const emptyState=()=>({...defaultState(),schedule:[],todos:[],budget:[],guestGroups:[]});
let state=(()=>{
 try{const v=localStorage.getItem(KEY);if(v){const o=JSON.parse(v),next=normalizeState(o);cached=readCached(o);return next}}
 catch(ex){localUnreadable=true}
 // Chưa có dữ liệu máy: đã cấu hình Sheet thì chờ tải thật (mảng rỗng, chưa tải tab nào, không dữ liệu mẫu); chưa cấu hình thì dữ liệu mẫu như cũ.
 if(SheetStore.isConfigured()){cached=new Set();return emptyState()}
 return defaultState();
})();
const hadLocalData=!!localStorage.getItem(KEY)&&!localUnreadable;
/* Không có dữ liệu máy đọc được (đang là dữ liệu mẫu): bỏ hàng đợi bản cũ, không đổi nó thành lệnh từ dữ liệu mẫu. */
if(!hadLocalData)try{localStorage.removeItem(SheetStore.OLD_KEY)}catch{}
let localChangedSinceBoot=false;
let view={tab:'schedule',scheduleSearch:'',scheduleDate:'all',todoSearch:'',todoStatus:'all',todoCategory:'all',budgetSearch:'',budgetCategory:'all',budgetStatus:'all',budgetSort:'default',guestSearch:'',guestStatus:'all',guestInvite:'all',guestSort:'default',guestMode:'list',seatPick:null,seatGroup:'all',seatSearch:'',seatLooseClosed:false,restaurantSide:'trai',restaurantId:'',restGroup:'all',serviceTypeId:'',vendorSearch:'',vendorSort:'default',menu:false};
/* Nhớ tab đang xem (qua các lần mở web) và vị trí cuộn (khi tải lại trong cùng thẻ trình duyệt). */
const VIEW_KEY='wedding-planner-view-v1',SCROLL_KEY='wedding-planner-scroll-v1',TABS=['schedule','todo','guests','budget','restaurant','services'];
try{const saved=localStorage.getItem(VIEW_KEY);if(TABS.includes(saved))view.tab=saved}catch{}
let restoreScroll=(()=>{try{const y=Number(window.sessionStorage?.getItem(SCROLL_KEY));return y>0?y:null}catch{return null}})();
try{if('scrollRestoration' in history)history.scrollRestoration='manual'}catch{}
const applyScroll=()=>{if(restoreScroll!=null)window.scrollTo(0,restoreScroll)};
window.addEventListener('pagehide',()=>{try{window.sessionStorage?.setItem(SCROLL_KEY,String(Math.round(window.scrollY||0)))}catch{}});
let modal=null;let toastTimer=null;
let syncStatus='✓ Đã lưu trên máy',syncStatusError=false;
/* Chỉ một tab (giữ khóa SYNC_LOCK) đồng bộ Sheets; tab phụ chỉ lưu máy, tab ghi nhận thay đổi qua sự kiện storage. */
const SYNC_LOCK='wedding-planner-sync',STATUS_KEY='wedding-planner-sync-status',FOLLOWER='Tab khác đang đồng bộ Google Sheets';
let syncRole=navigator.locks?'waiting':'leader';   // waiting → leader | follower; không có navigator.locks thì như trước
const setSyncStatus=(message,error=false)=>{syncStatus=message;syncStatusError=error;$$('[data-sync-status]').forEach(el=>{el.textContent=message;el.title=error?message:'';el.classList.toggle('sync-error',error)});if(syncRole==='leader')try{localStorage.setItem(STATUS_KEY,JSON.stringify({message,error}))}catch{}};
const showFollowerStatus=()=>{let s=null;try{s=JSON.parse(localStorage.getItem(STATUS_KEY))}catch{}setSyncStatus(s?.message?`${FOLLOWER} · ${s.message}`:FOLLOWER,!!s?.error)};
const followerToast=()=>toast(`${FOLLOWER}. Hãy thao tác ở tab đó, hoặc đóng tab đó rồi thử lại.`,true);
// Bản sao thiếu tab nào (chưa tải) thì ghi rõ trong tên; chưa tải tab nào thì không có gì để lưu.
const backup=reason=>{if(!cached.size)return;const lack=ALL_TABS.filter(t=>!cached.has(t));LocalBackups.add(localStorage,state,lack.length?`${reason} (chưa gồm: ${lack.join(', ')})`:reason)};
const rowsDiffer=other=>{const a=SheetSchema.rowsFor(state),b=SheetSchema.rowsFor(other);return SheetSchema.names.some(name=>JSON.stringify(a[name])!==JSON.stringify(b[name]))};
/* Sau mỗi lần gửi: dữ liệu web = bản Sheet vừa ghi + lệnh còn chờ gửi. */
// info.rejected: số lệnh bị bỏ vì Google Sheets từ chối hoặc vì dòng cha đã bị xóa trên máy khác; cả hai đều lưu bản sao trước.
// info.tabs: các tab Sheet vừa nhận (Code.gs cũ: cả 14 tab).
/* Đang mở popup, đang kéo thả hoặc đang xử lý form (kể cả lúc chờ đọc tệp) thì hoãn việc thay dữ liệu: thay ngay thì form đang mở giữ giá trị
 * cũ và khi lưu sẽ ghi đè ô người khác vừa sửa. Không giữ bản dữ liệu cũ để áp sau: lúc áp lấy lại sheetStore.view(), nên đã gồm cả lệnh
 * mà thao tác của người dùng vừa sinh ra. Hoãn không đổi state và previousRows, nên update() vẫn so với dữ liệu đang hiện. */
let submitting=0,pendingRemote=null,backedUpOnLoad=false,composing=false,holdUi=null,persistSkipped=false;
const tabErrors={},pendingTabs=new Map();
const FRESH_MS=30000,ALERTS_DELAY_MS=1000;
let alertsLoad='';   // tải ngầm Lịch trình cho cảnh báo: '' | 'waiting' | 'loading'
/* composing: đang ghép chữ (bộ gõ tiếng Việt), dựng lại sẽ làm hỏng chữ đang gõ. holdUi: tiêu điểm ở ô đổi tên nhóm (lưu bằng change khi rời ô)
 * hoặc ô chọn (select) trong trang: dựng lại làm mất change hoặc đóng danh sách; select tự hết hạn sau 10 giây để không hoãn mãi. */
const uiBusy=()=>!!modal||submitting>0||!!dragging||!!seatDrag||!!svcDrag||composing||(!!holdUi&&holdUi.until>Date.now());
const queueApply=()=>{Promise.resolve().then(applyPending)};
const tabsMissing=tab=>TabData.tabsFor(tab).some(t=>!cached.has(t));
/* Dựng lại mà giữ tiêu điểm, vị trí con trỏ, chữ đang gõ (ô tìm, ô thêm nhanh khách) và vị trí cuộn. */
function renderKeepUi(){
 const a=document.activeElement,d=a&&a.dataset;let snap=null;
 if(d&&a!==document.body){
  let sel='';
  if(d.filter)sel=`[data-filter="${CSS.escape(d.filter)}"]`;
  else if(d.action)sel=`[data-action="${CSS.escape(d.action)}"]${d.id?`[data-id="${CSS.escape(d.id)}"]`:''}${d.group?`[data-group="${CSS.escape(d.group)}"]`:''}`;
  else if(a.id)sel='#'+CSS.escape(a.id);
  if(sel)snap={sel,value:a.value,start:a.selectionStart,end:a.selectionEnd,text:/^(text|search)$/.test(a.type||'')||a.tagName==='TEXTAREA'};
 }
 const y=window.scrollY||0;
 render();
 const el=snap&&$(snap.sel);
 if(el){
  if(snap.text&&el.value!==snap.value)el.value=snap.value;
  try{el.focus({preventScroll:true});if(snap.text&&typeof snap.start==='number')el.setSelectionRange(snap.start,snap.end)}catch{}
 }
 if((window.scrollY||0)!==y)window.scrollTo(0,y);
}
function applyRemote(next,tabs=[],fromLoad=false){
 const incoming=normalizeState(next),rows=SheetSchema.rowsFor(incoming),now=SheetSchema.rowsFor(state),differs=n=>JSON.stringify(rows[n])!==JSON.stringify(now[n]);
 // Bản sao "Trước khi tải từ Sheets": tối đa một lần mỗi lần mở trang, chỉ khi tab đã có trên máy mà bản vừa nhận khác thật.
 if(fromLoad&&!backedUpOnLoad&&(hadLocalData||localChangedSinceBoot)&&ALL_TABS.some(n=>tabs.includes(n)&&cached.has(n)&&differs(n))){backup('Trước khi tải từ Sheets');backedUpOnLoad=true}
 localChangedSinceBoot=false;
 const grew=tabs.some(t=>!cached.has(t));
 tabs.forEach(t=>cached.add(t));
 state=incoming;previousRows=rows;persist();
 if(grew||ALL_TABS.some(differs))renderKeepUi();   // dữ liệu không đổi thì không dựng lại trang
}
/* Dữ liệu tab khác ghi vào KEY + lệnh còn trong hàng đợi chung (đã áp rồi thì áp lại không đổi gì): giữ cả thay đổi vừa làm ở tab này.
 * Tab chính: tab nào sheetStore đã tải thì dữ liệu và cached lấy theo sheetStore.view() (Sheet + hàng đợi chung, đã gồm lệnh của tab phụ), vì tab phụ
 * có thể ghi bản thiếu nhóm. Trả true khi bản nhận được thiếu tab mà tab chính đã tải: cần ghi lại KEY cho đủ (tab phụ nhận bản đủ rồi không ghi nữa). */
function applyStorage(raw){
 let o,next;try{o=JSON.parse(raw);next=normalizeState(o)}catch{return false}
 let rows=SheetSchema.rowsFor(next),fill=false;
 try{const ops=sheetStore.ops();if(ops.length)rows=SheetSchema.applyOps(rows,ops).rows}catch{}
 const incoming=readCached(o);
 if(syncRole==='leader'&&sheetStore.loaded.size){
  try{
   const own=SheetSchema.rowsFor(sheetStore.view());
   for(const t of sheetStore.loaded){rows[t]=own[t];if(!incoming.has(t)){incoming.add(t);fill=true}}
  }catch{}
 }
 try{next=normalizeState(SheetSchema.stateFromRows(rows,next))}catch{return false}
 cached=incoming;state=next;previousRows=SheetSchema.rowsFor(state);renderKeepUi();
 return fill;
}
function applyPending(){
 if(!pendingRemote||uiBusy())return;
 const p=pendingRemote;pendingRemote=null;
 let fill=false;
 if(p.storage&&p.raw!=null)fill=applyStorage(p.raw);
 if(p.remote&&syncRole==='leader'){try{applyRemote(sheetStore.view(),p.tabs,p.load)}catch(ex){setSyncStatus(ex.message||'Không áp được dữ liệu từ Google Sheets.',true)}}
 // Thay đổi của người dùng lúc đang hoãn chưa vào KEY (persist bị bỏ qua): ghi một lần sau khi áp.
 if(persistSkipped||fill){persistSkipped=false;persist()}
}
/* Form Cài đặt đang mở khi dữ liệu mới được áp: ô người dùng chưa sửa đổi theo bản mới (nếu không, Lưu sẽ ghi giá trị cũ đè lên Sheet); ô đã sửa giữ nguyên. */
function syncSettingsForm(before){
 if(modal?.formType!=='settings')return;
 for(const k of ['groom','bride','weddingDate','tableSize','budgetTarget','venue']){
  const el=$(`#editor-form [name="${k}"]`);
  if(el&&el.value===val(before[k]))el.value=val(state.meta[k]);
 }
}
/* Áp ngay (không chờ popup đóng) dữ liệu sheetStore vừa tải: dùng khi một thao tác cần dữ liệu đủ trước khi chạy. Popup không bị dựng lại. */
function applyNow(tabs){
 const before=state.meta;
 try{applyRemote(sheetStore.view(),tabs,false);syncSettingsForm(before)}catch(ex){setSyncStatus(ex.message||'Không áp được dữ liệu từ Google Sheets.',true)}
 if(pendingRemote){pendingRemote.remote=false;if(!pendingRemote.storage)pendingRemote=null}
}
const deferRemote=(extra,tabs=[])=>{
 pendingRemote={...(pendingRemote||{}),...extra,tabs:[...new Set([...(pendingRemote?.tabs||[]),...tabs])]};
 if(holdUi&&Number.isFinite(holdUi.until))setTimeout(queueApply,Math.max(0,holdUi.until-Date.now())+20);   // select hết hạn giữ thì áp
};
const onRemote=(next,notices,info)=>{
 if(info?.rejected)backup('Trước khi bỏ thay đổi bị Google Sheets từ chối hoặc không còn dòng cha');
 if(notices.length)toast(notices.join(' '),true);
 // Phản hồi của lần tải tab (đang có request chờ) khác phản hồi sau khi ghi: chỉ lần tải mới lưu bản sao "Trước khi tải từ Sheets".
 const fromLoad=(pendingTabs.size>0||alertsLoad==='loading')&&!info?.rejected;
 if(uiBusy()){deferRemote({remote:true,load:fromLoad||!!pendingRemote?.load},info?.tabs);return}
 applyRemote(next,info?.tabs||[],fromLoad);
};
const makeStore=()=>new SheetStore(setSyncStatus,()=>state,{onRemote});
let sheetStore=makeStore();
let previousRows=SheetSchema.rowsFor(state);
const localStatus=()=>setSyncStatus(sheetStore.configured()?'✓ Đã lưu trên máy · Chờ tải Sheets':'Chỉ lưu trên máy · Chưa triển khai Apps Script',!sheetStore.configured());
/* Đầy bộ nhớ: bỏ bớt bản sao trên máy cũ nhất rồi lưu lại, trước khi báo lỗi. */
const persist=()=>{if(pendingRemote?.storage){persistSkipped=true;return}   // đang hoãn dữ liệu của tab khác: không ghi đè nó bằng bản cũ (lệnh đã nằm trong hàng đợi chung)
 const save=()=>localStorage.setItem(KEY,JSON.stringify({...state,cachedTabs:[...cached]}));try{try{save()}catch(err){if(!LocalBackups.isQuota(err)||!LocalBackups.makeRoom(localStorage,save))throw err}if(syncRole==='follower')showFollowerStatus();else if(!sheetStore.connected)localStatus()}catch(err){toast('Không lưu được dữ liệu: bộ nhớ trình duyệt đã đầy hoặc bị chặn.',true)}};
/* Mỗi thao tác: so dòng trước/sau theo ID, sinh lệnh thêm/sửa/xóa cho đúng các dòng đó và xếp vào hàng đợi
 * (tab đồng bộ gửi; tab phụ chỉ bỏ lệnh vào hộp thư, xem sheet-sync.js). sync=false: dữ liệu vừa lấy từ Sheet, không sinh lệnh.
 * allowDelete=false: khôi phục bản sao / JSON chỉ thêm hoặc sửa, không xóa dòng trên Sheet. */
const MAX_DELETES_PER_ACTION=3;
const queueOps=list=>{list=list.filter(o=>cached.has(o.tab));   // tab chưa tải không bao giờ sinh lệnh
 if(!list.length)return;if(syncRole==='leader')sheetStore.enqueue(list);else if(!SheetStore.append(localStorage,list))toast('Không lưu được thay đổi chờ gửi: bộ nhớ trình duyệt đã đầy.',true)};
const update=(sync=true,{allowDelete=true,maxDeletes=MAX_DELETES_PER_ACTION}={})=>{
 const rows=SheetSchema.rowsFor(state);let list=sync?SheetSchema.diffRows(previousRows,rows,{allowDelete}):[];previousRows=rows;
 if(list.length)localChangedSinceBoot=true;
 // Lưới an toàn: không thao tác nào trên giao diện xóa nhiều dòng một lúc; nếu có thì giữ nguyên Sheet.
 // Không đếm Checklist và Chi tiết đơn vị: sửa danh sách việc của một sự kiện hay các dịch vụ con của một đơn vị có thể xóa nhiều dòng cùng lúc một cách hợp lệ.
 const blocked=list.filter(o=>o.type==='delete'&&o.tab!=='Checklist'&&o.tab!=='Chi tiết đơn vị').length>maxDeletes;
 if(blocked)list=list.filter(o=>o.type!=='delete');
 persist();render();queueOps(list);
 if(blocked)toast('Không gửi lệnh xóa nhiều dòng cùng lúc lên Google Sheets; các dòng đó vẫn còn trên Sheet.',true);
};
/* Nhà hàng: nháp. Mọi thao tác ở tab Nhà hàng chỉ sửa bản nháp trên máy (giữ qua lần tải lại); chỉ Lưu mới sinh lệnh lên Sheet.
 * Nháp lưu kèm `base` (bản state lúc bắt đầu soạn): Lưu = diff(base, nháp) áp lên dữ liệu hiện tại, nên thay đổi từ Sheet trong lúc soạn không bị ghi đè. */
const RDRAFT_KEY='wedding-planner-restaurant-draft-v1',RTABS=['Nhà hàng','Dịch vụ nhà hàng'];
const validDraft=d=>!!d&&['base','draft'].every(k=>d[k]&&Array.isArray(d[k].restaurants)&&Array.isArray(d[k].restaurantServices));
let rDraft=(()=>{try{const d=JSON.parse(localStorage.getItem(RDRAFT_KEY));return validDraft(d)?d:null}catch{return null}})();
const restaurantDirty=()=>!!rDraft&&Rest.isDirty(rDraft.draft,rDraft.base);
const restaurantDraft=()=>rDraft?rDraft.draft:Rest.draftFrom(state);
const storeRDraft=()=>{try{if(restaurantDirty())localStorage.setItem(RDRAFT_KEY,JSON.stringify(rDraft));else{rDraft=null;localStorage.removeItem(RDRAFT_KEY)}}catch{toast('Không lưu được nháp nhà hàng: bộ nhớ trình duyệt đã đầy hoặc bị chặn.',true)}};
function editDraft(fn){const cur=rDraft||{base:Rest.draftFrom(state),draft:Rest.draftFrom(state)};cur.draft=fn(Rest.draftFrom(cur.draft));rDraft=cur;storeRDraft();render()}
function discardRestaurantDraft(){if(!rDraft)return;if(restaurantDirty()&&!confirm('Bỏ nháp nhà hàng? Các thay đổi chưa lưu sẽ mất, Google Sheets không đổi.'))return;rDraft=null;try{localStorage.removeItem(RDRAFT_KEY)}catch{}render()}
function saveRestaurantDraft(){
 if(!restaurantDirty())return;
 const {base,draft}=rDraft,two=d=>{const r=SheetSchema.rowsFor({...state,restaurants:d.restaurants,restaurantServices:d.restaurantServices});return Object.fromEntries(RTABS.map(t=>[t,r[t]]))};
 const list=SheetSchema.diffRows(two(base),two(draft)),deletes=list.filter(o=>o.type==='delete').length;
 if(deletes>MAX_DELETES_PER_ACTION&&!confirm(`Lưu sẽ xóa ${deletes} dòng trên Google Sheets. Tiếp tục?`))return;
 let merged,skipped;
 try{const out=SheetSchema.applyOps(SheetSchema.rowsFor(state),list);const byOp=new Map(list.map(o=>[o.opId,o]));
  // Lệnh chỉ đổi Thứ tự (đánh số lại sau khi xóa) không phải thay đổi người dùng chủ động làm: không báo bỏ qua.
  skipped=out.results.filter(x=>(x.status==='missing'||x.status==='missing-parent')&&!(byOp.get(x.opId).type==='update'&&Object.keys(byOp.get(x.opId).fields).every(k=>k==='Thứ tự'))).length;merged=normalizeState(SheetSchema.stateFromRows(out.rows,state))}
 catch(ex){toast('Không lưu được dịch vụ nhà hàng: '+(ex.message||'dữ liệu không hợp lệ'),true);return}
 // Nhà hàng vừa được chốt trong nháp thắng chốt cũ trên Sheet cùng bên (normalizeState chỉ giữ dòng đầu); đã bị xóa trên Sheet thì báo bỏ qua.
 for(const r of draft.restaurants.filter(x=>x.chosen&&!base.restaurants.find(b=>b.id===x.id)?.chosen)){
  const m=merged.restaurants.find(x=>x.id===r.id);
  if(!m){skipped++;continue}
  merged.restaurants.forEach(x=>{if(x.side===m.side)x.chosen=false});m.chosen=true;
 }
 state.restaurants=merged.restaurants;state.restaurantServices=merged.restaurantServices;
 rDraft=null;try{localStorage.removeItem(RDRAFT_KEY)}catch{}
 update(true,{maxDeletes:Infinity});render();   // dựng lại sau khi lệnh đã vào hàng đợi, để thanh lưu nói đúng trạng thái
 const held=syncRole==='leader'&&sheetStore.configured()&&sheetStore.heldCount()>0,done=held?'Đã lưu trên máy; chờ gửi lên Google Sheets (cần dán Code.gs mới và triển khai lại Apps Script)':'Đã lưu dịch vụ nhà hàng';
 toast(skipped?`${done}. ${skipped} thay đổi bỏ qua vì dòng đã bị xóa trên Google Sheets.`:`${done}.`,!!skipped||held);
}
const findById=(list,target)=>list.find(i=>i.id===target);
const flatGuests=()=>state.guestGroups.flatMap(g=>g.guests.map(p=>({...p,groupId:g.id,groupName:g.name})));
const party=p=>1+Math.max(0,Math.floor(num(p.plus)));
const checked=p=>p.rsvp==='no'?0:Math.min(party(p),Math.max(0,Math.floor(num(p.checkedCount))));
const metricsGuest=()=>{const all=flatGuests(),expected=all.filter(p=>p.rsvp!=='no').reduce((s,p)=>s+party(p),0),yes=all.filter(p=>p.rsvp==='yes').reduce((s,p)=>s+party(p),0),arrived=all.reduce((s,p)=>s+checked(p),0);return{all,expected,yes,arrived,tables:Math.ceil(expected/state.meta.tableSize)}};
const sumBudget=()=>{const b=state.budget,est=b.reduce((s,r)=>s+nonneg(r.estimate),0),actual=b.reduce((s,r)=>s+nonneg(r.actual),0),paid=b.reduce((s,r)=>s+nonneg(r.paid),0);return{est,actual,paid,pending:Math.max(0,actual-paid),remain:est-actual}};
const escOpt=(options,sel,allLabel)=>`${allLabel===undefined?'':`<option value="all">${e(allLabel)}</option>`}${options.map(([v,t])=>`<option value="${e(v)}" ${String(sel)===String(v)?'selected':''}>${e(t)}</option>`).join('')}`;
const select=(options,current,attrs='')=>`<select class="field" ${attrs}>${escOpt(options,current)}</select>`;
function toast(message,error=false){const el=$('#toast-root');el.innerHTML=`<div class="toast ${error?'error':''}">${e(message)}</div>`;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.innerHTML='',3500)}
function tabTitle(){return{schedule:'Lịch trình',todo:'To-do',budget:'Ngân sách',guests:'Khách mời',restaurant:'Nhà hàng',services:'So sánh dịch vụ'}[view.tab]||'Lịch trình'}
function tabDescription(){return{schedule:'Sắp xếp từng mốc thời gian để ngày trọng đại diễn ra thật suôn sẻ.',todo:'Theo dõi tiến độ chuẩn bị, người phụ trách và thời hạn công việc.',budget:'Quản lý dự trù, chi phí thực tế và những khoản tiền đã thanh toán.',guests:'Quản lý nhóm khách, xác nhận tham dự và sắp xếp bàn tiệc.',restaurant:'So sánh nhà hàng tham khảo cho từng bên, chọn dịch vụ và ước tính chi phí tiệc.',services:'So sánh giá các đơn vị cung cấp theo từng dịch vụ, chọn đơn vị dự kiến và xem tổng chi phí.'}[view.tab]}
/* mobile: thanh đáy hẹp nên tên dài dùng nhãn ngắn (short), aria-label vẫn đủ tên. */
function nav(mobile=false){return[['schedule','Lịch trình','calendar'],['todo','To-do','listCheck'],['guests','Khách mời','users'],['budget','Ngân sách','wallet'],['restaurant','Nhà hàng','restaurant'],['services','So sánh dịch vụ','compare','Dịch vụ']].map(([key,label,ic,short])=>`<button class="nav-btn ${view.tab===key?'active':''}" data-action="tab" data-key="${key}" aria-current="${view.tab===key?'page':'false'}"${mobile&&short?` aria-label="${label}"`:''}>${ico(ic)} ${mobile&&short?short:label}</button>`).join('')}
/* Cảnh báo sự kiện ở mọi tab: hiện từ 7 ngày trước đến hết ngày đó, dưới tiêu đề. Máy chưa có dữ liệu Lịch trình thì chưa hiện (loadAlerts tải ngầm). */
function eventAlerts(){
 if(tabsMissing('schedule'))return '';
 const list=DayNames.upcoming(state.schedule,state.meta,today()).map(x=>`<li class="notice ${x.days?'':'is-today'}">${ico(x.days?'clock':'heart')}<span><strong>${e(x.text)}</strong> · ${dayVN(x.date)}</span></li>`).join('');
 return list&&`<ul class="event-alerts" aria-label="Sự kiện sắp tới">${list}</ul>`;
}
function layout(body){
 const metaReady=cached.has('Cài đặt'),lock=metaReady?'':' disabled';   // chưa tải Cài đặt: không hiện tên mặc định, khóa nút sửa tên và Cài đặt
 const syncError=syncStatusError||syncStatus.startsWith('Không tải được');
 $('#app').innerHTML=`<div class="shell">
 <header class="topbar"><div class="brand"><div class="brand-mark">${ico('heart')}</div><div class="brand-text"><div class="brand-title">Kế hoạch đám cưới</div><div class="brand-sub">${metaReady?`${e(state.meta.groom)} &amp; ${e(state.meta.bride)}`:''}</div></div></div>
 <nav class="nav" aria-label="Điều hướng chính">${nav()}</nav>
 <div class="top-actions"><span id="save-status" data-sync-status role="status" aria-atomic="true" class="save-caption ${syncError?'sync-error':''}">${e(syncStatus)}</span>${btn(ico('edit')+`<span class="quick-profile-copy">Sửa tên và ngày cưới</span>`,'wedding-info','btn quick-profile',`aria-label="Sửa tên cô dâu, chú rể và ngày cưới" title="Sửa tên và ngày cưới"${lock}`)}${btn(ico('settings')+'<span class="quick-profile-copy">Cài đặt</span>','settings','btn quick-profile','aria-label="Cài đặt: thông tin, nội dung mẫu, đồng bộ và sao lưu" title="Cài đặt: thông tin, nội dung mẫu, đồng bộ và sao lưu"'+lock)}</div></header>
 <nav class="mobile-nav" aria-label="Điều hướng điện thoại">${nav(true)}</nav>
 <section class="masthead"><div><h1>${tabTitle()}</h1><p>${tabDescription()}</p></div></section><div data-sync-status role="status" aria-atomic="true" class="mobile-sync-status ${syncError?'sync-error':''}">${e(syncStatus)}</div>
 ${eventAlerts()}${body}<footer class="footer">${syncRole==='follower'?'Đang lưu trên trình duyệt · Tab khác gửi thay đổi lên Google Sheets':sheetStore.connected?'Tự đồng bộ Google Sheets theo từng dòng · Dữ liệu máy được lưu để dự phòng':sheetStore.configured()?'Đang lưu trên trình duyệt · Chờ Google Sheets hoạt động trở lại':'Đang lưu trên trình duyệt · Cần triển khai Apps Script để đồng bộ'} · Có thể xuất bản sao lưu JSON</footer></div>`;
}
function empty(icon,title,description,action,label){return `<div class="empty">${ico(icon)}<h3>${title}</h3><p>${description}</p>${action?btn(ico('plus')+' '+label,action,'btn soft'):''}</div>`}
function metric(label,number,sub,ic,tone='info'){return `<div class="metric tone-${tone}"><div class="metric-label">${ico(ic)}${label}</div><div class="metric-value">${number}</div><div class="metric-sub">${sub}</div></div>`}
/* Tab chưa có dữ liệu trên máy: khung đang tải (hoặc lỗi kèm Thử lại), không bao giờ hiện danh sách trống như thể Sheet không có gì. */
function renderTabFrame(){
 const t=tabTitle(),err=syncRole==='leader'?tabErrors[view.tab]:'';
 if(err)return `<section class="panel tab-frame is-error" role="alert"><h2>Không tải được dữ liệu ${e(t)}</h2><p>${e(err)}</p>${btn(ico('undo')+' Thử lại','retry-tab','btn primary')}</section>`;
 return `<section class="panel tab-frame" role="status" aria-busy="true"><span class="spinner" aria-hidden="true"></span><h2>Đang tải dữ liệu ${e(t)}…</h2><p>${syncRole==='follower'?'Tab khác đang tải dữ liệu từ Google Sheets.':'Đang lấy dữ liệu từ Google Sheets. Bạn vẫn dùng được menu để chuyển tab.'}</p></section>`;
}
function render(){let html;if(tabsMissing(view.tab))html=renderTabFrame();else switch(view.tab){case 'schedule':html=renderSchedule();break;case 'todo':html=renderTodos();break;case 'budget':html=renderBudget();break;case 'guests':html=renderGuests();break;case 'restaurant':html=renderRestaurants();break;case 'services':html=renderServices();break;default:html=renderSchedule()};layout(html);try{localStorage.setItem(VIEW_KEY,TABS.includes(view.tab)?view.tab:'schedule')}catch{}}
/* ---------------- Lịch trình ---------------- */
function scheduleMetrics(){const all=state.schedule,done=all.filter(x=>x.status==='done').length,dates=new Set(all.map(x=>x.date).filter(Boolean));return {all,done,dates,upcoming:all.filter(x=>x.date>=today()&&x.status!=='done').length}}
function renderSchedule(){
 const {all,done,dates,upcoming}=scheduleMetrics();if(view.scheduleDate!=='all'&&!dates.has(view.scheduleDate))view.scheduleDate='all';const q=view.scheduleSearch.toLocaleLowerCase('vi');
 const filtered=all.filter(x=>(view.scheduleDate==='all'||x.date===view.scheduleDate)&&(!q||[x.title,x.venue,x.owner,x.notes,x.kind].some(t=>String(t||'').toLocaleLowerCase('vi').includes(q))));
 const byDate=Object.groupBy?Object.groupBy(filtered,x=>x.date||'Chưa có ngày'):filtered.reduce((m,x)=>((m[x.date||'Chưa có ngày']??=[]).push(x),m),{});
 const ordered=Object.entries(byDate).sort((a,b)=>a[0].localeCompare(b[0]));
 const labelFor=d=>DayNames.label(d,all,state.meta);
 const hasWeddingEvents=!!state.meta.weddingDate&&all.some(x=>x.date===state.meta.weddingDate);
 const dayNavigation=`<div class="day-nav" style="margin:0;padding:15px 20px 0">${[['all','Tất cả'],...[...dates].sort().map(d=>[d,`${dateShort(d)} · ${labelFor(d)}`])].map(([k,t])=>`<button type="button" class="day-chip ${view.scheduleDate===k?'active':''}" data-action="select-schedule-day" data-date="${e(k)}" aria-pressed="${view.scheduleDate===k}">${e(t)}</button>`).join('')}</div>`;
 const taskCount=all.reduce((n,x)=>n+(x.tasks||[]).length,0),taskDone=all.reduce((n,x)=>n+(x.tasks||[]).filter(y=>y.done).length,0);
 return `<div class="metrics">${metric('Tổng mốc chương trình',all.length,'trên '+dates.size+' ngày','calendar','info')}${metric('Checklist theo mốc',`${taskDone}/${taskCount}`,'việc tại từng khung giờ','listCheck','progress')}${metric('Sắp diễn ra',upcoming,'mốc chưa hoàn thành','clock','wait')}${metric('Hoàn thành',all.length?Math.round(done/all.length*100)+'%':'0%','đã xong '+done+'/'+all.length+' mốc','checkCircle','good')}</div>
 <div class="two-col"><div><section class="panel"><div class="panel-head"><div><h2>Lịch trình theo từng ngày</h2><p>Các mốc đã nhập, khung giờ, quy trình và checklist theo từng ngày.</p></div><div class="stack">${DayNames.dates(all).length?btn(ico('edit')+' Sửa tên ngày','day-names','btn small'):''}${btn(ico('plus')+' Thêm mốc','new-schedule','btn primary small')}</div></div>
 ${dayNavigation}
 <div class="panel-toolbar"><label class="search">${ico('search')}<input type="search" aria-label="Tìm sự kiện, địa điểm" placeholder="Tìm sự kiện, địa điểm..." data-filter="scheduleSearch" value="${e(view.scheduleSearch)}"/></label><select class="field xs" aria-label="Lọc theo ngày" data-filter="scheduleDate">${escOpt([...dates].sort().map(v=>[v,dateVN(v)]),view.scheduleDate,'Tất cả các ngày')}</select></div>
 ${filtered.length?`<div class="day-list">${ordered.map(([date,items])=>{const list=items.sort((a,b)=>(a.start||'').localeCompare(b.start||'')),nTasks=list.reduce((n,x)=>n+(x.tasks||[]).length,0),doneTasks=list.reduce((n,x)=>n+(x.tasks||[]).filter(t=>t.done).length,0);return `<div class="day-head"><div><div class="day-title">${e(labelFor(date))} · ${date==='Chưa có ngày'?date:dayVN(date)}</div><div class="day-sub">${list.length} mốc giờ · ${list.filter(x=>x.major).length} mốc chính · việc ${doneTasks}/${nTasks}</div></div><span class="status neutral">${list.filter(i=>i.status==='done').length}/${list.length} hoàn thành</span></div>
 <div class="timeline">${list.map(x=>`<div class="time-item"><div class="time-label">${e(x.start||'--:--')}${x.end?`<div class="fine" style="font-weight:400">đến ${e(x.end)}</div>`:''}</div><div class="time-card"><div class="time-main"><h3>${e(x.title)}${x.major?' <span class="status orange">Mốc chính</span>':''}</h3>${x.notes?`<div class="time-notes"><strong>Ghi chú · quy trình</strong><p>${e(x.notes)}</p></div>`:''}${x.tasks?.length?`<div class="time-checklist"><div class="time-checklist-title">Việc cần làm ${(x.tasks||[]).filter(y=>y.done).length}/${x.tasks.length}</div>${x.tasks.map(y=>`<label class="check-label"><input type="checkbox" data-action="toggle-schedule-task" data-event="${e(x.id)}" data-id="${e(y.id)}" ${y.done?'checked':''}/><span class="${y.done?'checklist-done':''}">${e(y.title)}</span></label>`).join('')}</div>`:''}<div class="meta"><span class="tag">${e(x.kind||'Sự kiện')}</span>${x.venue?`<span>${ico('map')} ${e(x.venue)}</span>`:''}${x.owner?`<span>${ico('users')} ${e(x.owner)}</span>`:''}<span class="status ${x.status==='done'?'green':x.status==='ready'?'blue':'neutral'}">${e(EVENT_STATES[x.status]||'Dự kiến')}</span></div></div><div class="time-actions">${btn(ico('edit'),'edit-schedule','icon-btn small',`data-id="${e(x.id)}" title="Sửa sự kiện" aria-label="Sửa sự kiện"`)}${btn(ico('check'),'complete-schedule','icon-btn small',`data-id="${e(x.id)}" title="Đổi trạng thái hoàn thành" aria-label="Đổi trạng thái hoàn thành"`)}${btn(ico('trash'),'delete-schedule','icon-btn small danger',`data-id="${e(x.id)}" title="Xóa" aria-label="Xóa sự kiện"`)}</div></div></div>`).join('')}</div>`}).join('')}</div>`:empty('calendar','Chưa có mốc lịch trình phù hợp','Thay đổi bộ lọc, thêm mốc mới, hoặc lấy lịch mẫu trong Cài đặt → Nội dung mẫu.','new-schedule','Thêm mốc')}</section></div>
 <aside><section class="panel sidebox"><h3>Tổng quan lịch trình</h3><div class="summary-bar"><span>Tiến độ chương trình</span><strong>${done}/${all.length}</strong></div><div class="progress"><span style="width:${all.length?done/all.length*100:0}%"></span></div><div class="divider"></div><div class="small-text" style="margin-bottom:10px">${hasWeddingEvents?'Các mốc mẫu là gợi ý; hãy kiểm tra lại ngày giờ theo kế hoạch thực tế.':'Ngày cưới mới chưa có sự kiện trong lịch trình. Hãy sửa ngày của những mốc cần chuyển sang ngày này.'}</div></section>
 <section class="panel sidebox"><h3>Nhắc nhanh</h3><div class="notice compact">${ico('info')}Hãy xác nhận ngày giờ, phong tục và địa điểm với hai gia đình, nhà hàng và MC trước khi dùng lịch cho lễ cưới.</div><div style="margin-top:12px">${btn(ico('arrowDown')+' Xuất Excel','export-schedule-csv','btn small')}</div></section></aside></div>`;
}
/* ---------------- To-do ---------------- */
function renderTodos(){
 const arr=state.todos,done=arr.filter(x=>x.status==='done').length,doing=arr.filter(x=>x.status==='doing').length,late=arr.filter(x=>x.due&&x.due<today()&&x.status!=='done').sort((a,b)=>(a.due||'').localeCompare(b.due||'')),q=view.todoSearch.toLocaleLowerCase('vi');
 const f=arr.filter(x=>(view.todoStatus==='all'||x.status===view.todoStatus)&&(view.todoCategory==='all'||x.category===view.todoCategory)&&(!q||[x.title,x.category,x.assignee,x.notes].some(t=>String(t||'').toLocaleLowerCase('vi').includes(q))));
 f.sort((a,b)=>todoRank(a)-todoRank(b)||(a.due||'9999').localeCompare(b.due||'9999'));
 const cats=[...new Set(arr.map(x=>x.category))].filter(Boolean).sort();
 return `<div class="metrics">${metric('Tổng công việc',arr.length,'danh sách chuẩn bị','clipboard','info')}${metric('Đã hoàn thành',done,`${arr.length?Math.round(done/arr.length*100):0}% tổng công việc`,'checkCircle','good')}${metric('Đang thực hiện',doing,'cần tiếp tục theo dõi','clock','wait')}${metric('Quá hạn',late.length,'việc chưa hoàn thành','alert',late.length?'danger':'good')}</div>
 ${late.length?`<div class="notice" style="margin-bottom:15px">${ico('alert')}<div><strong>${late.length} việc quá hạn</strong><div style="font-size:12px;margin-top:5px">${e(late.slice(0,4).map(x=>x.title+' ('+dateShort(x.due)+')').join(' · '))}${late.length>4?' · ...':''}</div></div></div>`:''}
 <div class="panel"><div class="panel-head"><div><h2>Danh sách To-do</h2><p>Đang làm → Chưa làm → Hoàn thành, trong mỗi nhóm hạn gần trước.</p></div><div class="stack">${btn(ico('plus')+' Thêm','new-todo','btn primary small')}</div></div>
 <div class="panel-body"><div class="summary-bar"><span>Tiến độ chuẩn bị</span><strong>${done}/${arr.length} việc đã xong</strong></div><div class="progress green"><span style="width:${arr.length?done/arr.length*100:0}%"></span></div></div>
 <div class="panel-toolbar"><label class="search">${ico('search')}<input type="search" aria-label="Tìm công việc hoặc người thực hiện" data-filter="todoSearch" value="${e(view.todoSearch)}" placeholder="Tìm tên việc, người thực hiện..." /></label><select class="field xs" aria-label="Lọc trạng thái công việc" data-filter="todoStatus">${escOpt([['open','Chưa làm'],['doing','Đang làm'],['done','Hoàn thành']],view.todoStatus,'Tất cả trạng thái')}</select><select class="field xs" aria-label="Lọc nhóm công việc" data-filter="todoCategory">${escOpt(cats.map(x=>[x,x]),view.todoCategory,'Tất cả nhóm')}</select><div class="toolbar-space"></div>${btn(ico('arrowDown')+' Excel','export-todo-csv','btn small')}</div>
 ${f.length?`<div class="table-wrap"><table class="data-table todo-table"><thead><tr><th style="width:44%">Tên việc</th><th>Người thực hiện</th><th>Hạn hoàn thành</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${f.map(x=>`<tr class="${x.status==='done'?'todo-completed':''}"><td><div class="todo-title-wrap"><input type="checkbox" class="todo-check" data-action="toggle-todo" data-id="${e(x.id)}" ${x.status==='done'?'checked':''} aria-label="Đánh dấu ${e(x.title)} hoàn thành"/><div><div class="todo-title ${x.status==='done'?'done':''}">${e(x.title)}</div><span class="fine">${e(x.category||'Khác')}${x.origin==='extra'?' · Bổ sung':''}</span>${x.notes?`<div class="todo-detail" title="${e(x.notes)}">${e(x.notes)}</div>`:''}</div></div></td><td>${e(x.assignee||'Chưa phân công')}</td><td><div class="nowrap"><strong>${e(x.due?dateVN(x.due):'Chưa đặt')}</strong></div>${x.due&&x.due<today()&&x.status!=='done'?'<span class="status red">Quá hạn</span>':''}</td><td><span class="status ${x.status==='done'?'green':x.status==='doing'?'orange':'neutral'}">${TASK_STATES[x.status]||'Chưa làm'}</span></td><td><div class="table-actions">${btn(ico(x.status==='doing'?'pause':'play'),'progress-todo',x.status==='doing'?'icon-btn small is-doing':'icon-btn small can-start',`data-id="${e(x.id)}" title="${x.status==='doing'?'Tạm dừng, chuyển về chưa làm':'Chuyển sang đang làm'}" aria-label="${x.status==='doing'?'Tạm dừng, chuyển về chưa làm':'Chuyển sang đang làm'}: ${e(x.title)}"`)}${btn(ico(x.status==='done'?'undo':'checkCircle'),'complete-todo',x.status==='done'?'icon-btn small is-done':'icon-btn small can-do',`data-id="${e(x.id)}" title="${x.status==='done'?'Chuyển về chưa hoàn thành':'Đánh dấu hoàn thành'}" aria-label="${x.status==='done'?'Chuyển về chưa hoàn thành':'Đánh dấu hoàn thành'}: ${e(x.title)}"`)}${btn(ico('edit'),'edit-todo','icon-btn small',`data-id="${e(x.id)}" title="Chỉnh sửa" aria-label="Sửa công việc"`)}${btn(ico('trash'),'delete-todo','icon-btn small danger',`data-id="${e(x.id)}" title="Xóa" aria-label="Xóa công việc"`)}</div></td></tr>`).join('')}</tbody></table></div>`:empty('listCheck','Không có công việc phù hợp','Thay đổi bộ lọc, thêm việc mới, hoặc lấy danh sách việc mẫu trong Cài đặt → Nội dung mẫu.','new-todo','Thêm việc')}
 </div>`;
}
/* ---------------- Ngân sách ---------------- */
function budgetInsights(bs){
 const m=n=>miniMoney(n);
 const target=bs.target?`<div class="big-figure">${e(currency(bs.projected))} <small>/ ${e(currency(bs.target))}</small></div>${Charts.progress(bs.projected,bs.target,{fmt:currency,label:'Mức dùng ngân sách mục tiêu'})}<p class="${bs.overTarget?'negative':'positive'}" style="margin:0;font-weight:700">${bs.overTarget?`Vượt mục tiêu ${e(currency(-bs.targetRemaining))} (${bs.targetUsedPct}%)`:`Đã dùng ${bs.targetUsedPct}% · còn ${e(currency(bs.targetRemaining))}`}</p>`
  :`<p class="insight-sub">Chưa đặt tổng ngân sách mục tiêu. Đặt một con số để theo dõi mức đã dùng và nhận cảnh báo khi vượt.</p><div class="big-figure">${e(currency(bs.projected))} <small>dự kiến chi</small></div>`;
 const stats=`<div class="mini-stats"><div>Bình quân mỗi khách<strong>${bs.perGuest==null?'—':e(currency(bs.perGuest))}</strong></div><div>Bình quân mỗi mâm<strong>${bs.perTable==null?'—':e(currency(bs.perTable))}</strong></div></div>`;
 const card1=`<section class="panel sidebox tone-${bs.overTarget?'danger':'info'}"><h3>Ngân sách mục tiêu</h3><p class="insight-sub">Dự kiến chi = giá thực tế nếu đã chốt, chưa chốt thì lấy dự trù.</p>${target}${stats}<div class="stack" style="margin-top:14px">${btn(ico('edit')+(bs.target?' Đổi mục tiêu':' Đặt ngân sách mục tiêu'),'budget-target','btn small')}</div></section>`;
 const donut=Charts.donut(bs.byCategory.map(c=>({label:c.cat,value:c.projected})),{fmt:m,centerValue:m(bs.projected),centerLabel:'dự kiến chi',ariaLabel:'Cơ cấu chi theo danh mục'});
 const card2=`<section class="panel sidebox"><h3>Cơ cấu chi theo danh mục</h3><p class="insight-sub">Tỷ trọng từng danh mục trong tổng chi dự kiến.</p>${donut||'<p class="small-text">Nhập dự trù hoặc chi phí thực tế để xem biểu đồ.</p>'}${bs.uncosted?`<p class="small-text" style="margin-top:10px">${bs.uncosted} khoản chưa có giá nên chưa nằm trong biểu đồ.</p>`:''}</section>`;
 const bars=Charts.bars(bs.byCategory.slice(0,8).map(c=>({label:c.cat,est:c.est,actual:c.actual})),{series:[{key:'est',label:'Dự trù'},{key:'actual',label:'Thực tế'}],fmt:m,ariaLabel:'So sánh dự trù và thực tế theo danh mục'});
 const card3=`<section class="panel sidebox"><h3>Dự trù và thực tế</h3><p class="insight-sub">So sánh từng danh mục (tối đa 8 danh mục lớn nhất).</p>${bars||'<p class="small-text">Chưa có số liệu để so sánh.</p>'}</section>`;
 const stateLabel={overdue:['red','Quá hạn'],soon:['orange','Sắp đến hạn'],later:['neutral','Sau này']};
 const pay=bs.payments.slice(0,6).map(p=>`<li><span class="status ${stateLabel[p.state][0]}">${stateLabel[p.state][1]}</span><span class="pay-main"><strong>${e(p.name)}</strong><span class="fine">${e(dateVN(p.due))}${p.vendor?' · '+e(p.vendor):''}</span></span><span class="pay-amt">${e(currency(p.owed))}</span></li>`).join('');
 const card4=`<section class="panel sidebox tone-${bs.overdueTotal?'danger':bs.soonTotal?'wait':bs.payments.length?'info':'good'}"><h3>Lịch thanh toán</h3><p class="insight-sub">${bs.overdueTotal?`<b class="negative">${e(currency(bs.overdueTotal))} đã quá hạn</b>`:'Không có khoản quá hạn'}${bs.soonTotal?` · ${e(currency(bs.soonTotal))} đến hạn trong 14 ngày`:''}.</p>${pay?`<ul class="pay-list">${pay}</ul>${bs.payments.length>6?`<p class="small-text">Và ${bs.payments.length-6} khoản khác.</p>`:''}`:'<p class="small-text">Chưa có khoản nào còn nợ kèm hạn thanh toán. Nhập “Hạn” khi thêm khoản chi để được nhắc.</p>'}</section>`;
 return `<div class="insight-grid">${card1}${card4}${card2}${card3}</div>`;
}
function renderBudget(){
 const {est,actual,paid,pending,remain}=sumBudget(),arr=state.budget,q=view.budgetSearch.toLocaleLowerCase('vi');
 const payState=x=>{const hasA=x.actual!==''&&x.actual!=null,hasE=x.estimate!==''&&x.estimate!=null;return hasA&&x.actual>0&&Math.max(0,nonneg(x.actual)-nonneg(x.paid))===0?'paid':nonneg(x.paid)>0?'partial':hasA?'unpaid':hasE?'plan':'nocost'};
 const sorters={default:null,'cost-desc':(a,b)=>Stats.cost(b)-Stats.cost(a),'cost-asc':(a,b)=>Stats.cost(a)-Stats.cost(b),due:(a,b)=>(a.due||'9999').localeCompare(b.due||'9999'),name:(a,b)=>String(a.name).localeCompare(String(b.name),'vi')};
 const filtered=arr.filter(x=>(view.budgetCategory==='all'||x.category===view.budgetCategory)&&(view.budgetStatus==='all'||payState(x)===view.budgetStatus)&&(!q||[x.name,x.category,x.vendor,x.note].some(t=>String(t||'').toLocaleLowerCase('vi').includes(q))));
 if(sorters[view.budgetSort])filtered.sort(sorters[view.budgetSort]);
 const cats=[...new Set(arr.map(x=>x.category))].filter(Boolean);
 const topCats=Object.entries(arr.reduce((a,x)=>{if(x.actual==null||String(x.actual).trim()==='')return a;const k=x.category||'Khác';a[k]=(a[k]||0)+nonneg(x.actual);return a},{})).sort((a,b)=>b[1]-a[1]);
 const hasEstimate=arr.some(x=>x.estimate!==''&&x.estimate!=null),hasActual=arr.some(x=>x.actual!==''&&x.actual!=null),hasPaid=arr.some(x=>x.paid!==''&&x.paid!=null);
 const bs=Stats.budgetStats(arr,{target:nonneg(state.meta.budgetTarget),expectedGuests:metricsGuest().expected,tableSize:state.meta.tableSize,today:today()});
 const insights=budgetInsights(bs);
 return `<div class="metrics">${metric('Tổng dự trù',hasEstimate?miniMoney(est):'—',hasEstimate?currency(est):'Chưa có số liệu','wallet','info')}${metric('Chi phí thực tế',hasActual?miniMoney(actual):'—',hasActual?currency(actual):'Chưa có số liệu','briefcase',Stats.actualTone(est,actual,hasEstimate,hasActual))}${metric('Đã thanh toán',hasPaid?miniMoney(paid):'—',hasPaid?currency(paid):'Chưa có số liệu','checkCircle',hasPaid?'good':'neutral')}${metric('Chưa thanh toán',hasActual?miniMoney(pending):'—',hasActual?currency(pending):'Chưa có số liệu','clock',Stats.owedTone(pending,hasActual))}</div>
 ${insights}
 <div class="two-col"><div><section class="panel"><div class="panel-head"><div><h2>Chi tiết ngân sách</h2><p>Quản lý chi phí dự kiến, phát sinh, số tiền đã trả và nhà cung cấp.</p></div>${btn(ico('plus')+' Thêm khoản chi','new-budget','btn primary small')}</div>
 <div class="panel-toolbar"><label class="search">${ico('search')}<input type="search" aria-label="Tìm khoản chi hoặc nhà cung cấp" data-filter="budgetSearch" value="${e(view.budgetSearch)}" placeholder="Tìm khoản chi hoặc nhà cung cấp..." /></label><select class="field xs" aria-label="Lọc danh mục ngân sách" data-filter="budgetCategory">${escOpt(cats.map(c=>[c,c]),view.budgetCategory,'Tất cả danh mục')}</select><select class="field xs" aria-label="Lọc theo thanh toán" data-filter="budgetStatus">${escOpt([['paid','Đã thanh toán'],['partial','Trả một phần'],['unpaid','Chưa thanh toán'],['plan','Mới có dự trù'],['nocost','Chưa có giá']],view.budgetStatus,'Mọi trạng thái')}</select><select class="field xs" aria-label="Sắp xếp khoản chi" data-filter="budgetSort">${escOpt([['default','Thứ tự nhập'],['cost-desc','Chi phí giảm dần'],['cost-asc','Chi phí tăng dần'],['due','Hạn gần nhất'],['name','Tên A-Z']],view.budgetSort)}</select><div class="toolbar-space"></div>${btn(ico('arrowDown')+' Excel','export-budget-csv','btn small')}</div>
 ${filtered.length?`<div class="table-wrap"><table class="data-table budget-table"><thead><tr><th>Khoản chi</th><th>Dự trù</th><th>Thực tế</th><th>Đã trả</th><th>Trạng thái</th><th></th></tr></thead><tbody>${filtered.map(x=>{const remaining=Math.max(0,nonneg(x.actual)-nonneg(x.paid));const hasEstimate=x.estimate!==''&&x.estimate!=null,hasActual=x.actual!==''&&x.actual!=null;return `<tr><td><div class="title-cell">${e(x.name)}</div><span class="fine">${e(x.category||'Khác')}${x.vendor?' · '+e(x.vendor):''}</span></td><td class="money">${budgetMoney(x.estimate)}</td><td class="money bold">${budgetMoney(x.actual)}</td><td class="money">${budgetMoney(x.paid)}</td><td><span class="status ${hasActual&&x.actual>0&&remaining===0?'green':x.paid>0?'blue':hasActual?'orange':'neutral'}">${hasActual&&x.actual>0&&remaining===0?'Đã thanh toán':x.paid>0?'Trả một phần':hasActual?'Chưa thanh toán':hasEstimate?'Dự trù':'Chưa có giá'}</span></td><td><div class="table-actions">${btn(ico('edit'),'edit-budget','icon-btn small',`data-id="${e(x.id)}" aria-label="Sửa"`)}${btn(ico('trash'),'delete-budget','icon-btn small danger',`data-id="${e(x.id)}" aria-label="Xóa"`)}</div></td></tr>`}).join('')}</tbody><tfoot><tr style="background:var(--beige-50);font-weight:800"><td style="padding:15px 17px">Tổng (${filtered.length} khoản)</td><td class="money">${filtered.some(x=>x.estimate!==''&&x.estimate!=null)?currency(filtered.reduce((s,x)=>s+nonneg(x.estimate),0)):'—'}</td><td class="money">${filtered.some(x=>x.actual!==''&&x.actual!=null)?currency(filtered.reduce((s,x)=>s+nonneg(x.actual),0)):'—'}</td><td class="money">${filtered.some(x=>x.paid!==''&&x.paid!=null)?currency(filtered.reduce((s,x)=>s+nonneg(x.paid),0)):'—'}</td><td></td><td></td></tr></tfoot></table></div>`:empty('wallet','Chưa có khoản chi nào','Bạn có thể tạo từng khoản hoặc sử dụng mẫu dự trù ngân sách cưới.','new-budget','Thêm khoản chi')}</section></div>
 <aside><section class="panel sidebox"><h3>Phân tích ngân sách</h3><div class="summary-bar"><span>Chênh lệch dự trù</span><strong class="${remain<0?'negative':'positive'}">${hasEstimate&&hasActual?(remain<0?'+':'')+currency(Math.abs(remain)):'—'}</strong></div><p class="small-text">${hasEstimate&&hasActual?(remain<0?'Chi phí thực tế đang vượt ngân sách dự trù.':'Số tiền dự trù chưa sử dụng.'):'Cần nhập dự trù và chi phí thực tế để tính chênh lệch.'}</p><div class="bar-chart"><span class="paid" style="width:${actual?Math.min(paid/Math.max(est,actual),1)*100:0}%"></span><span class="spent" style="width:${Math.max(0,Math.min(actual-paid,Math.max(est,actual)))/Math.max(est,actual,1)*100}%"></span></div><div class="stack"><span class="status green">● Đã trả</span><span class="status orange">● Chưa trả</span></div><div class="divider"></div><h3 style="margin-top:18px">Chi theo danh mục</h3>${topCats.length?topCats.slice(0,8).map(([cat,sum])=>`<div style="margin:13px 0"><div class="summary-bar"><span>${e(cat)}</span><strong>${miniMoney(sum)}</strong></div><div class="progress"><span style="width:${actual?sum/actual*100:0}%"></span></div></div>`).join(''):'<p class="small-text">Chưa có số liệu thực tế.</p>'}</section>
 <section class="panel sidebox"><h3>Lưu ý thanh toán</h3><p class="small-text">Nhập <b>thực tế</b> sau khi chốt giá với nhà cung cấp; nhập <b>đã trả</b> khi thanh toán. Hệ thống tự tính số còn nợ.</p><div class="notice compact">${ico('info')}Đơn vị mặc định: VND. Không có giao dịch tiền thật trong website này.</div></section></aside></div>`;
}
/* ---------------- Khách mời ---------------- */
function guestGroupHtml(g,ss){
 const total=g.guests.filter(p=>p.rsvp!=='no').reduce((s,p)=>s+party(p),0),q=view.guestSearch.toLocaleLowerCase('vi');
 const inviteOk=p=>view.guestInvite==='all'||(view.guestInvite==='sent'&&p.invited)||(view.guestInvite==='unsent'&&!p.invited&&p.rsvp!=='no')||(view.guestInvite==='awaiting'&&p.invited&&(p.rsvp||'pending')==='pending');
 const matches=g.guests.filter(p=>inviteOk(p)&&(view.guestStatus==='all'||p.rsvp===view.guestStatus)&&(!q||[p.name,p.phone,p.note,p.table].some(t=>String(t||'').toLocaleLowerCase('vi').includes(q))));
 if(view.guestSort==='name')matches.sort((a,b)=>String(a.name).localeCompare(String(b.name),'vi'));
 if((q||view.guestStatus!=='all'||view.guestInvite!=='all')&&matches.length===0&&!g.name.toLocaleLowerCase('vi').includes(q))return '';
 return `<div class="guest-group" data-group="${e(g.id)}"><div class="group-head"><span class="drag-handle" draggable="true" title="Kéo để đổi thứ tự; cũng có thể dùng mũi tên">⋮⋮</span><div class="group-main"><input class="field inline" data-action="rename-group" data-id="${e(g.id)}" aria-label="Tên nhóm" value="${e(g.name)}"/><div class="group-sub">${g.guests.length} khách · ${total} dự kiến</div></div><div class="group-tools">${btn(ico('up'),'move-group','icon-btn small',`data-id="${e(g.id)}" data-dir="-1" title="Dịch nhóm lên" aria-label="Đưa nhóm lên"`)}${btn(ico('down'),'move-group','icon-btn small',`data-id="${e(g.id)}" data-dir="1" title="Dịch nhóm xuống" aria-label="Đưa nhóm xuống"`)}${btn(ico('mail'),'invite-group','icon-btn small',`data-id="${e(g.id)}" title="Đánh dấu cả nhóm đã gửi thiệp" aria-label="Đánh dấu cả nhóm đã gửi thiệp"`)}${btn(ico('trash'),'delete-group','icon-btn small danger',`data-id="${e(g.id)}" title="Xóa nhóm" aria-label="Xóa nhóm"`)}</div></div>
 ${matches.length?`<div class="guest-col-label"><span>Khách mời</span><span>Xác nhận</span><span>Số người</span><span>Bàn</span><span>Thao tác</span></div><div class="guest-list">${matches.map(p=>`<div class="guest-row"><div><div class="guest-name">${e(p.name)}</div><div class="guest-second">${p.phone?phoneLinks(p.phone):'Chưa có SĐT'}${p.note?' · '+e(p.note):''}</div></div><select class="field" data-action="rsvp-change" data-id="${e(p.id)}" data-group="${e(g.id)}" aria-label="Xác nhận ${e(p.name)}">${escOpt(Object.entries(RSVP),p.rsvp||'pending')}</select><span class="nowrap">${party(p)} người</span><div class="guest-table"><select class="field" data-action="seat-change" data-group="${e(g.id)}" data-id="${e(p.id)}" data-seat-lazy aria-label="Bàn của ${e(p.name)}">${escOpt(seatOptions(ss,p.table,true),String(p.table??'').trim())}</select></div><div class="guest-acts">${btn(ico('mail'),'toggle-invited','icon-btn small',`data-id="${e(p.id)}" data-group="${e(g.id)}" aria-pressed="${p.invited?'true':'false'}" title="${p.invited?'Đã gửi thiệp (bấm để bỏ)':'Đánh dấu đã gửi thiệp'}" aria-label="Đã gửi thiệp cho ${e(p.name)}"`)}${btn(ico('checkCircle'),'checkin-guest','icon-btn small',`data-id="${e(p.id)}" data-group="${e(g.id)}" aria-pressed="${checked(p)?'true':'false'}" title="${checked(p)?'Đã đến (bấm để hủy điểm danh)':'Điểm danh'}" aria-label="Điểm danh ${e(p.name)}"`)}${btn(ico('edit'),'edit-guest','icon-btn small',`data-id="${e(p.id)}" data-group="${e(g.id)}" title="Xem / sửa" aria-label="Sửa khách"`)}${btn(ico('trash'),'delete-guest','icon-btn small danger',`data-id="${e(p.id)}" data-group="${e(g.id)}" title="Xóa khách" aria-label="Xóa khách"`)}</div></div>`).join('')}</div>`:''}
 <div class="quick-add"><input class="field" data-action="quick-guest" data-group="${e(g.id)}" placeholder="Nhập tên khách, ví dụ: Minh Anh +2, bạn đại học" aria-label="Thêm khách nhanh vào ${e(g.name)}"/>${btn('Enter ↵','quick-guest-button','btn small',`data-group="${e(g.id)}"`)}</div><div class="quick-help">Gõ tên rồi Enter để thêm, con trỏ ở lại cho khách tiếp theo. Viết “+2” để tính người đi cùng; sau dấu phẩy là ghi chú.</div></div>`;
}
function guestInsights(ss){
 const gs=Stats.guestStats(state.guestGroups,{tableSize:state.meta.tableSize}),n=v=>String(v);
 if(!gs.entries.yes&&!gs.entries.pending&&!gs.entries.maybe&&!gs.entries.no)return '';
 const rsvp=Charts.stack([{label:'Sẽ đến',value:gs.people.yes,color:'var(--chart-3)'},{label:'Đang cân nhắc',value:gs.people.maybe,color:'var(--chart-1)'},{label:'Chưa phản hồi',value:gs.people.pending,color:'var(--butter-500)'}],{fmt:n,ariaLabel:'Cơ cấu xác nhận (số người)'});
 const card1=`<section class="panel sidebox tone-info"><h3>Cơ cấu xác nhận</h3><p class="insight-sub">Tính theo số người (gồm người đi cùng). ${gs.entries.no?`${gs.entries.no} khách đã từ chối, không tính vào dự kiến.`:'Chưa có khách từ chối.'}</p>${rsvp||'<p class="small-text">Chưa có khách dự kiến tham dự.</p>'}</section>`;
 const bars=Charts.bars(gs.byGroup.filter(x=>x.expected).map(x=>({label:x.name,yes:x.yes,uncertain:x.pending+x.maybe})),{series:[{key:'yes',label:'Sẽ đến'},{key:'uncertain',label:'Chưa chắc'}],fmt:n,ariaLabel:'Số người theo nhóm khách'});
 const card2=`<section class="panel sidebox"><h3>Theo nhóm khách</h3><p class="insight-sub">So sánh số người sẽ đến và chưa chắc ở từng nhóm.</p>${bars||'<p class="small-text">Chưa có số liệu theo nhóm.</p>'}</section>`;
 const sendable=gs.invited+gs.notInvited;
 const card3=`<section class="panel sidebox tone-progress"><h3>Thiệp mời và điểm danh</h3><p class="insight-sub">Số khách (không tính người đi cùng); không tính khách từ chối.</p>
 <div class="big-figure">${gs.invited}<small> / ${sendable} khách đã gửi thiệp</small></div>${Charts.progress(gs.invited,sendable,{fmt:n,label:'Tiến độ gửi thiệp'})}
 <div class="mini-stats"><div>Chưa gửi thiệp<strong>${gs.notInvited}</strong></div><div>Đã gửi, chờ phản hồi<strong>${gs.awaitingReply}</strong></div><div>Đã đến / dự kiến<strong>${gs.arrived} / ${gs.expected}</strong></div></div></section>`;
 const warns=[];
 for(const d of gs.duplicates)warns.push(`<li>${d.type==='name'?'Trùng tên':'Trùng số điện thoại'}: ${d.names.map(e).join(', ')}</li>`);
 // Dòng về bàn lấy từ seatingStats: gộp mã theo tableKey, dùng sức chứa riêng của từng bàn.
 const red=ss.warnings.filter(w=>w.level==='red'),unseated=ss.unassigned.reduce((s,r)=>s+r.seats,0);
 for(const w of red)warns.push(`<li class="bad">${e(w.text)}</li>`);
 if(unseated&&ss.tables.length)warns.push(`<li>${unseated} người chưa được xếp bàn.</li>`);
 // Lưu ý vàng (bàn có thể vượt nếu khách chưa chắc đều đến…) chỉ đếm ở đây; chi tiết nằm trong Xếp bàn.
 const notes=ss.tables.length?ss.warnings.length-red.length:0;
 if(notes)warns.push(`<li>${notes} lưu ý về xếp bàn, xem ở mục Xếp bàn.</li>`);
 const card4=`<section class="panel sidebox tone-${red.length?'danger':warns.length?'wait':'good'}"><h3>Cần kiểm tra</h3>${warns.length?`<ul class="warn-list">${warns.join('')}</ul>`:'<p class="small-text">Không có khách trùng và không có bàn vượt sức chứa.</p>'}</section>`;
 return `<div class="insight-grid">${card1}${card2}${card3}${card4}</div>`;
}
function renderGuests(){
 const {expected,yes,arrived,tables}=metricsGuest(),ss=seatStats();
 return `<div class="metrics">${metric('Dự kiến',expected,'người (không tính từ chối)','users','info')}${metric('Sẽ đến',yes,'đã xác nhận','checkCircle','good')}${metric('Thực tế',arrived,'người đã đến','people','progress')}${metric('Số mâm',tables,`${state.meta.tableSize} người/mâm`,'table','neutral')}</div>
 ${guestInsights(ss)}
 <div class="panel${view.guestMode==='tables'?' seat-panel':''}"><div class="panel-head"><div><h2>Khách mời</h2><p>Chia nhóm khách và quản lý tình trạng tham dự.</p></div><div class="seg"><button data-action="guest-mode" data-mode="list" class="${view.guestMode==='list'?'active':''}" aria-pressed="${view.guestMode==='list'}">Danh sách khách</button><button data-action="guest-mode" data-mode="tables" class="${view.guestMode==='tables'?'active':''}" aria-pressed="${view.guestMode==='tables'}">Xếp bàn</button></div></div>
 ${view.guestMode==='list'?`<div class="panel-toolbar"><label class="search">${ico('search')}<input type="search" aria-label="Tìm khách mời, số điện thoại hoặc ghi chú" data-filter="guestSearch" value="${e(view.guestSearch)}" placeholder="Tìm khách, số điện thoại, ghi chú..."/></label><select class="field xs" aria-label="Lọc phản hồi khách mời" data-filter="guestStatus">${escOpt(Object.entries(RSVP),view.guestStatus,'Tất cả phản hồi')}</select><select class="field xs" aria-label="Lọc theo thiệp mời" data-filter="guestInvite">${escOpt([['sent','Đã gửi thiệp'],['unsent','Chưa gửi thiệp'],['awaiting','Đã gửi, chờ phản hồi']],view.guestInvite,'Mọi thiệp mời')}</select><select class="field xs" aria-label="Sắp xếp khách" data-filter="guestSort">${escOpt([['default','Thứ tự nhập'],['name','Tên A-Z']],view.guestSort)}</select><div class="toolbar-space"></div>${btn(ico('users')+' Thêm nhiều khách','bulk-guests','btn primary small')}${btn(ico('arrowUp')+' Nhập Excel','import-excel','btn small')}${btn(ico('arrowDown')+' Xuất Excel','export-guests-xlsx','btn small')}</div>
 <div class="group-wrap">${state.guestGroups.map(g=>guestGroupHtml(g,ss)).join('')||empty('search','Không tìm thấy khách mời','Hãy thử bộ lọc khác.','new-group','Tạo nhóm')}${btn('+ Thêm nhóm khách mời','new-group','add-group')}</div>`:renderTableSeating(ss)}
 </div>`;
}
/* ---------------- Xếp bàn ---------------- */
const NEED_LABELS={chay:'chay',diung:'dị ứng',treem:'trẻ em',nguoigia:'người lớn tuổi',xelan:'xe lăn',vip:'VIP',loidi:'gần lối đi',ekip:'ê-kíp'};
const seatStats=()=>Seat.seatingStats(state.guestGroups,state.tables,{tableSize:state.meta.tableSize});
const seatText=v=>`${v.sure} chắc + ${v.unsure} chưa chắc / ${v.capacity}`;
const declaredTable=key=>key?state.tables.find(t=>Seat.tableKey(t.code)===key):undefined;
/* Ô chọn bàn: Chưa xếp, bàn đã khai báo kèm số chỗ còn, và mã chưa khai báo khách đang ghi (nếu có).
 * Bàn cùng mã với khách giữ đúng cách viết của khách, để lưu mà không đổi gì thì không sinh lệnh.
 * onlyCurrent: chỉ Chưa xếp + bàn hiện tại (danh sách khách dựng nhẹ; đủ danh sách điền khi chạm vào ô, xem fillSeatSelect). */
function seatOptions(ss,current,onlyCurrent=false){
 const raw=String(current??'').trim(),cur=Seat.tableKey(raw),seen=new Set(),opts=[['','Chưa xếp']];
 for(const v of ss.tables){
  if(!v.declared||!v.key||seen.has(v.key))continue;seen.add(v.key);if(onlyCurrent&&v.key!==cur)continue;const free=v.capacity-v.sure-v.unsure;
  opts.push([v.key===cur?raw:v.code,`${Seat.tableLabel(v.code)} · ${free>0?`còn ${free} chỗ`:free===0?'vừa đủ chỗ':`vượt ${-free} chỗ`}`]);
 }
 if(cur&&!seen.has(cur))opts.push([raw,`${Seat.tableLabel(raw)} · chưa khai báo`]);
 return opts;
}
const samePick=(r,pick)=>!!pick&&pick.groupId===r.groupId&&pick.id===r.id;
const tagChips=tags=>Object.keys(tags).map(k=>`<span class="tag">${e(Seat.TAGS[k]||'#'+k)}</span>`).join('');
/* Một khách trong cột Chưa xếp hoặc trong thẻ bàn: chạm/Enter để chọn; kéo thả chỉ là cách phụ. */
function seatGuestHtml(r,pick,tableLabel){
 const on=samePick(r,pick),tags=Object.keys(r.tags).map(k=>Seat.TAGS[k]||'#'+k),info=[`${r.seats} người`,RSVP[r.rsvp]||RSVP.pending,...(tableLabel?[]:[r.groupName]),...tags].join(' · ');
 // Tên truy cập giữ đủ xác nhận và nhãn (ăn chay, xe lăn…) đang hiện trên nút.
 const label=tableLabel?`Chọn ${r.name} để chuyển khỏi ${tableLabel} (${info})`:`Chọn ${r.name} để xếp bàn (${info})`;
 const body=`<span class="seat-guest-name">${e(r.name)}</span><span class="seat-guest-sub">${r.seats} người · ${e(RSVP[r.rsvp]||RSVP.pending)}${tableLabel?'':' · '+e(r.groupName)}</span>${Object.keys(r.tags).length?`<span class="seat-guest-tags">${tagChips(r.tags)}</span>`:''}${on?`<span class="seat-picked">${ico('check')} Đang chọn</span>`:''}`;
 const clear=tableLabel?btn(ico('undo'),'seat-clear','icon-btn small',`data-group="${e(r.groupId)}" data-id="${e(r.id)}" title="Đưa về Chưa xếp" aria-label="${e(`Đưa ${r.name} khỏi ${tableLabel} về Chưa xếp`)}"`):'';
 return `<li class="seat-guest-item" draggable="true" data-seat-guest="${e(r.id)}" data-seat-group="${e(r.groupId)}">${btn(body,'seat-pick','seat-guest',`data-group="${e(r.groupId)}" data-id="${e(r.id)}" aria-pressed="${on}" aria-label="${e(label)}"`)}${clear}</li>`;
}
function seatCardHtml(v,pick){
 const label=Seat.tableLabel(v.code),L=e(label),total=v.sure+v.unsure,tone=v.sure>v.capacity?'red':total>v.capacity?'orange':'';
 const badge=tone==='red'?'<span class="status red">Vượt sức chứa</span>':tone?'<span class="status orange">Có thể vượt nếu khách chưa chắc đều đến</span>':'';
 const meta=[v.side==='trai'?'Nhà trai':v.side==='gai'?'Nhà gái':'',v.location].filter(Boolean).map(x=>`<span>${e(x)}</span>`).join('');
 const need=Object.entries(v.need).map(([k,n])=>`${n} ${NEED_LABELS[k]||k}`).join(' · ');
 const tools=v.declared?`${btn(ico('edit'),'edit-table','icon-btn small',`data-id="${e(v.id)}" title="Sửa ${L}" aria-label="Sửa ${L}"`)}${btn(ico('up'),'move-table','icon-btn small',`data-id="${e(v.id)}" data-dir="-1" title="Đưa ${L} lên" aria-label="Đưa ${L} lên"`)}${btn(ico('down'),'move-table','icon-btn small',`data-id="${e(v.id)}" data-dir="1" title="Đưa ${L} xuống" aria-label="Đưa ${L} xuống"`)}${btn(ico('trash'),'delete-table','icon-btn small danger',`data-id="${e(v.id)}" title="Xóa ${L}" aria-label="Xóa ${L}"`)}`:btn('Thêm vào danh sách bàn','declare-table','btn small',`data-key="${e(v.key)}"`);
 // Chữ hiển thị trùng tên truy cập (WCAG 2.5.3): người dùng điều khiển bằng giọng nói đọc đúng chữ trên nút.
 const placeText=`Xếp ${pick?.name} vào ${label}`,place=pick&&v.key&&!v.guests.some(r=>samePick(r,pick))?btn(ico('check')+' '+e(placeText),'seat-place','btn primary small seat-place',`data-key="${e(v.key)}" aria-label="${e(placeText)}"`):'';
 const declined=v.declined.map(r=>`<li class="seat-declined"><span><span class="seat-guest-name">${e(r.name)}</span> <span class="fine">· ${r.seats} người · đã từ chối</span></span>${btn(ico('undo'),'seat-clear','icon-btn small',`data-group="${e(r.groupId)}" data-id="${e(r.id)}" title="Bỏ khỏi bàn" aria-label="${e(`Bỏ ${r.name} (đã từ chối) khỏi ${label}`)}"`)}</li>`).join('');
 return `<article class="seat-card ${tone?'is-'+tone:''}" data-seat-table="${e(v.key)}"><div class="seat-card-head"><h3 tabindex="-1">${L}</h3><span class="status ${tone||'neutral'}">${seatText(v)}</span></div>
 ${badge||meta||v.tags&&Object.keys(v.tags).length?`<div class="seat-card-meta">${badge}${meta}${tagChips(v.tags||{})}</div>`:''}<div class="progress ${tone?'over':''}" aria-hidden="true"><span style="width:${Math.min(total/v.capacity*100,100)}%"></span></div>
 ${need?`<p class="seat-need">Cần chú ý: ${e(need)}</p>`:''}${place}
 ${v.guests.length||declined?`<ul class="seat-guests">${v.guests.map(r=>seatGuestHtml(r,pick,label)).join('')}${declined}</ul>`:'<p class="small-text">Bàn trống.</p>'}
 <div class="toolbar seat-card-tools">${tools}</div></article>`;
}
function renderTableSeating(ss){
 const used=new Set(flatGuests().map(p=>Seat.tableKey(p.table)).filter(Boolean)).size;
 if(view.seatGroup!=='all'&&!state.guestGroups.some(g=>g.id===view.seatGroup))view.seatGroup='all';
 const refs=[...ss.unassigned,...ss.tables.flatMap(v=>v.guests)],pickRef=view.seatPick&&refs.find(r=>samePick(r,view.seatPick));
 if(!pickRef)view.seatPick=null;
 const q=view.seatSearch.trim().toLocaleLowerCase('vi'),filtered=ss.unassigned.filter(r=>(view.seatGroup==='all'||r.groupId===view.seatGroup)&&(!q||String(r.name).toLocaleLowerCase('vi').includes(q)));
 const loosePeople=ss.unassigned.reduce((s,r)=>s+r.seats,0),red=ss.warnings.filter(w=>w.level==='red').length;
 const loose=`<details class="seat-loose" data-seat-loose ${view.seatLooseClosed?'':'open'}><summary><span class="seat-loose-title">Chưa xếp</span><span class="status neutral">${ss.unassigned.length} khách · ${loosePeople} người</span></summary>
 <div class="seat-loose-body">${filtered.length?`<ul class="seat-guests">${filtered.map(r=>seatGuestHtml(r,pickRef)).join('')}</ul>`:`<p class="small-text">${ss.unassigned.length?'Không có khách phù hợp bộ lọc.':'Mọi khách đã có bàn.'}</p>`}</div></details>`;
 const cards=ss.tables.length?`<div class="seat-cards">${ss.tables.map(v=>seatCardHtml(v,pickRef)).join('')}</div>`:empty('table','Chưa có bàn nào','Thêm bàn hoặc thêm nhiều bàn một lúc, rồi chọn khách ở cột Chưa xếp và chọn bàn để xếp.','new-table','Thêm bàn');
 const warns=`<section class="seat-warnings" id="seat-warnings" aria-labelledby="seat-warn-title"><h3 id="seat-warn-title">Cảnh báo xếp bàn</h3>${ss.warnings.length?`<ul class="warn-list">${ss.warnings.map(w=>`<li class="${w.level==='red'?'bad':''}"><strong>${w.level==='red'?'Cần sửa:':'Lưu ý:'}</strong> ${e(w.text)}</li>`).join('')}</ul>`:'<p class="small-text">Không có cảnh báo nào.</p>'}</section>`;
 const picking=pickRef?`<div class="seat-picking" role="status"><span>${ico('check')}<span>Đang chọn <b>${e(pickRef.name)}</b> (${pickRef.seats} người). Bấm “Xếp … vào bàn” ở bàn muốn xếp, hoặc nhấn Esc để bỏ chọn.</span></span>${btn('Bỏ chọn','seat-cancel','btn small')}</div>`:'';
 return `<div class="panel-toolbar">${btn(ico('plus')+' Thêm bàn','new-table','btn primary small')}${btn(ico('table')+' Thêm nhiều bàn','tables-bulk','btn small')}${!state.tables.length&&used?btn('Tạo danh sách bàn từ '+used+' mã đang dùng','tables-from-codes','btn small'):''}${btn(ico('settings')+' Sửa số người/mâm','settings','btn small')}${btn(ico('arrowDown')+' Xuất sơ đồ bàn CSV','export-tables-csv','btn small')}<div class="toolbar-space"></div><select class="field xs" aria-label="Lọc khách chưa xếp theo nhóm" data-filter="seatGroup">${escOpt(groupOptions(),view.seatGroup,'Tất cả nhóm')}</select><label class="search">${ico('search')}<input type="search" aria-label="Tìm khách chưa xếp theo tên" data-filter="seatSearch" value="${e(view.seatSearch)}" placeholder="Tìm khách chưa xếp..."/></label></div>
 <div class="panel-body seat-body"><p class="seat-summary">Tổng: <b>${ss.sure} chắc + ${ss.unsure} chưa chắc / ${ss.capacity} chỗ</b> · ${ss.tables.length} bàn · mặc định ${state.meta.tableSize} người/bàn.${ss.warnings.length?` <a href="#seat-warnings">${ss.warnings.length} cảnh báo${red?` (${red} cần sửa)`:''}</a>.`:''} Chọn một khách rồi chọn bàn để xếp; trên máy tính có thể kéo thả.</p>
 ${picking}<div class="seat-layout">${loose}<div class="seat-main">${cards}${warns}</div></div></div>`;
}
/* Ô Bàn ở danh sách khách chỉ có bàn hiện tại cho nhẹ; điền đủ bàn (cùng nhãn) khi ô nhận tiêu điểm hoặc bị chạm/bấm,
 * trước khi danh sách mở ra. Xóa cờ data-seat-lazy để không dựng lại cho tới lần render sau. */
function fillSeatSelect(t){
 if(t?.dataset?.action!=='seat-change'||!('seatLazy' in t.dataset))return;
 const {guest}=findGuest(t.dataset.group,t.dataset.id);if(!guest)return;
 delete t.dataset.seatLazy;t.innerHTML=escOpt(seatOptions(seatStats(),guest.table),String(guest.table??'').trim());
}
/* Đưa tiêu điểm về nút của khách; khách không có nút nhìn thấy được (đã từ chối, Chưa xếp thu gọn hay bị lọc) thì về
 * chỗ dự phòng (tiêu đề thẻ bàn vừa thao tác), cuối cùng là tiêu đề Chưa xếp, để tiêu điểm không rơi về <body>. */
const seatCardHead=key=>`[data-seat-table="${CSS.escape(key)}"] h3`;
function focusSeatGuest(groupId,guestId,...fallbacks){
 for(const s of [`[data-action="seat-pick"][data-group="${CSS.escape(groupId)}"][data-id="${CSS.escape(guestId)}"]`,...fallbacks,'[data-seat-loose] > summary']){
  // Bỏ qua phần tử nằm trong khung đang thu gọn, trừ chính tiêu đề (summary) của khung đó: nó luôn nhìn thấy được.
  const el=$(s),box=el?.closest?.('details:not([open])');
  if(el&&(!box||(el.tagName==='SUMMARY'&&el.parentElement===box))){el.focus();return}
 }
}
/* Xếp khách đang chọn (hoặc khách kéo thả) vào bàn theo tableKey; bàn đầy vẫn xếp, kèm cảnh báo. */
function seatPlace(key,pick=view.seatPick){
 const {guest}=pick?findGuest(pick.groupId,pick.id):{};
 if(!guest){view.seatPick=null;render();toast('Hãy chọn một khách trước khi chọn bàn.',true);return}
 const code=declaredTable(key)?.code??usedCodes().get(key);
 if(!key||code==null){toast('Không tìm thấy bàn này.',true);return}
 guest.table=code;view.seatPick=null;update();
 const v=seatStats().tables.find(t=>t.key===key),label=Seat.tableLabel(code);
 if(v&&v.sure>v.capacity)toast(`Đã xếp ${guest.name} vào ${label}, nhưng bàn đã vượt sức chứa: ${seatText(v)}.`,true);
 else if(v&&v.sure+v.unsure>v.capacity)toast(`Đã xếp ${guest.name} vào ${label}; bàn có thể vượt sức chứa nếu khách chưa chắc đều đến: ${seatText(v)}.`,true);
 else toast(`Đã xếp ${guest.name} vào ${label}.`);
 focusSeatGuest(pick.groupId,pick.id,seatCardHead(key));
}
function seatClear(groupId,guestId){
 const {guest}=findGuest(groupId,guestId);if(!guest||!String(guest.table??'').trim())return;
 const key=Seat.tableKey(guest.table);
 guest.table='';if(samePick({groupId,id:guestId},view.seatPick))view.seatPick=null;update();toast(`Đã đưa ${guest.name} về Chưa xếp.`);focusSeatGuest(groupId,guestId,seatCardHead(key));
}
/* ---------------- Biểu mẫu và modal ---------------- */
/* Giá trị từ Sheet sai định dạng ngày/giờ hiện thành ô chữ: ô date/time sẽ để trống và xóa mất giá trị khi lưu. */
const DATE_RE=/^\d{4}-\d{2}-\d{2}$/,TIME_RE=/^\d{2}:\d{2}$/;
const fieldType=(type,value)=>{const v=val(value);return (type==='date'&&v&&!DATE_RE.test(v))||(type==='time'&&v&&!TIME_RE.test(v))?'text':type};
const inp=(name,label,value='',type='text',options={})=>`<div class="field-wrap ${options.wide?'wide':''}"><label class="label" for="f-${e(name)}">${e(label)}${options.required?' *':''}</label><input id="f-${e(name)}" class="field" name="${e(name)}" type="${e(fieldType(type,value))}" value="${e(value)}" ${['text','tel'].includes(fieldType(type,value))?'maxlength="500"':''} ${options.required?'required':''} ${options.min!=null?`min="${options.min}"`:''} ${options.max!=null?`max="${options.max}"`:''} ${options.step?`step="${e(options.step)}"`:''} ${options.mode?`inputmode="${e(options.mode)}"`:''} ${options.placeholder?`placeholder="${e(options.placeholder)}"`:''}/>${options.help?`<div class="help">${e(options.help)}</div>`:''}</div>`;
/* Giá trị lạ hay ô trống (vd. gõ tay trên Sheet) được thêm vào danh sách: không bị đổi thành lựa chọn đầu tiên khi lưu. */
const withCurrent=(opts,value)=>{const v=val(value);return opts.some(([o])=>String(o)===v)?opts:v?[...opts,[v,v]]:[['','—'],...opts]};
const sel=(name,label,value,opts,wide=false)=>`<div class="field-wrap ${wide?'wide':''}"><label for="f-${e(name)}" class="label">${e(label)}</label><select id="f-${e(name)}" name="${e(name)}" class="field">${escOpt(withCurrent(opts,value),val(value))}</select></div>`;
/* max: chỉ ô ghi vào một ô Sheet; ô mỗi dòng thành một dòng Sheet (danh sách khách, việc cần làm) truyền 0. */
const txt=(name,label,value='',placeholder='',max=5000)=>`<div class="field-wrap wide"><label class="label" for="f-${e(name)}">${e(label)}</label><textarea id="f-${e(name)}" class="field" name="${e(name)}" rows="4" ${max?`maxlength="${max}"`:''} placeholder="${e(placeholder)}">${e(value)}</textarea></div>`;
const phoneLinks=phone=>{const d=String(phone||'').replace(/\D/g,'');if(d.length<8)return e(phone||'');return `${e(phone)}<span class="guest-links"><a href="tel:${d}" aria-label="Gọi ${e(phone)}">Gọi</a><a href="https://zalo.me/${d}" target="_blank" rel="noopener noreferrer" aria-label="Nhắn Zalo ${e(phone)}">Zalo</a></span>`};
const tagButtons=note=>`<div class="field-wrap wide"><div class="small-text" id="tag-row-label">Gắn nhãn nhanh vào ghi chú</div><div class="toolbar" role="group" aria-labelledby="tag-row-label">${Object.entries(Seat.TAGS).map(([k,l])=>btn(e(l),'note-tag','btn small',`data-tag="${k}" aria-pressed="${!!Seat.parseTags(note)[k]}"`)).join('')}</div></div>`;
const syncTagButtons=()=>{const ta=$('#editor-form [name="note"]');if(!ta)return;const tags=Seat.parseTags(ta.value);document.querySelectorAll('#editor-form [data-action="note-tag"]').forEach(b=>b.setAttribute('aria-pressed',String(!!tags[b.dataset.tag])))};
const groupOptions=()=>state.guestGroups.map(g=>[g.id,g.name]);
function showModal(title,subtitle,fields,formType,editId='',large=false,submitLabel='Lưu thay đổi'){
 modal={formType,editId};$('#modal-root').innerHTML=`<div class="modal-backdrop" data-action="backdrop"><div role="dialog" aria-modal="true" aria-label="${e(title)}" class="modal ${large?'large':''}"><div class="modal-header"><div><h2>${e(title)}</h2><p>${e(subtitle||'')}</p></div><button type="button" class="modal-close" data-action="close-modal" aria-label="Đóng">×</button></div><form id="editor-form" data-form="${e(formType)}" data-id="${e(editId)}"><div class="modal-body"><div class="form-grid">${fields}</div></div><div class="modal-footer">${btn('Hủy','close-modal','btn')}${formType==='settings'?btn(ico('arrowDown')+' Sao lưu JSON','export-json','btn') : ''}<button type="submit" class="btn primary">${ico('check')} ${e(submitLabel)}</button></div></form></div></div>`;
 setTimeout(()=>{$('.modal input:not([type=file]), .modal textarea, .modal select')?.focus()},10);
}
const closeModal=()=>{modal=null;$('#modal-root').innerHTML='';queueApply()};   // áp dữ liệu hoãn sau khi thao tác đang chạy xong (kể cả update() ngay sau đóng popup)
function openSchedule(id0){
 const x=findById(state.schedule,id0)||{date:state.meta.weddingDate,start:'08:00',end:'',title:'',kind:'Lễ gia tiên',venue:'',owner:'',status:'planned',notes:'',tasks:[],major:false};
 showModal(id0?'Chỉnh sửa lịch trình':'Thêm sự kiện','Mỗi mốc nên có thời gian, quy trình và việc cần làm cụ thể.',
 inp('title','Tên sự kiện',x.title,'text',{required:true,wide:true,placeholder:'VD: Đón khách tại nhà hàng'})+inp('date','Ngày tổ chức',x.date,'date',{required:true})+sel('kind','Loại sự kiện',x.kind,SCHEDULE_TYPES.map(t=>[t,t]))+inp('start','Bắt đầu',x.start,'time',{required:true})+inp('end','Kết thúc',x.end,'time')+inp('venue','Địa điểm',x.venue,'text',{wide:true,placeholder:'Nhà hàng, địa chỉ hoặc phòng tiệc'})+inp('owner','Người phụ trách',x.owner,'text',{placeholder:'VD: Anh A / MC / Wedding planner'})+sel('status','Trạng thái',x.status,Object.entries(EVENT_STATES))+sel('major','Mốc chính',x.major?'yes':'no',[['no','Không'],['yes','Có']])+txt('notes','Ghi chú / trình tự nghi lễ',x.notes,'VD: 1. MC khai mạc\n2. Trao nhẫn...')+txt('taskLines','Việc cần làm trong mốc (mỗi dòng một việc)',(x.tasks||[]).map(t=>t.title).join('\n'),'VD: Kiểm tra hoa cưới\nĐón ekip makeup',0),
 'schedule',id0||'',true);
}
function openDayNames(){
 const names=DayNames.dates(state.schedule).map(d=>inp('day-'+d,dayVN(d),DayNames.label(d,state.schedule,state.meta),'text',{wide:true,help:`Tên tự động: ${DayNames.auto(d,state.schedule,state.meta)}`}));
 if(names.length)showModal('Sửa tên ngày','Tên hiện ở tiêu đề từng ngày trong lịch trình. Để trống để dùng lại tên tự động.',names.join(''),'day-names','','','Lưu tên ngày');
}
function openTodo(id0){
 const x=findById(state.todos,id0)||{title:'',category:TODO_CATS[0],priority:'normal',due:'',assignee:'',status:'open',notes:''};
 showModal(id0?'Chỉnh sửa công việc':'Thêm công việc','Theo dõi tiến độ, thời hạn và người phụ trách.',
 inp('title','Tên công việc',x.title,'text',{required:true,wide:true,placeholder:'VD: Chốt thực đơn nhà hàng'})+sel('category','Danh mục',x.category,TODO_CATS.map(t=>[t,t]))+sel('priority','Mức độ ưu tiên',x.priority,Object.entries(PRIORITIES))+inp('due','Hạn hoàn thành',x.due,'date')+inp('assignee','Người phụ trách',x.assignee,'text')+sel('status','Trạng thái',x.status,Object.entries(TASK_STATES),true)+txt('notes','Ghi chú chi tiết',x.notes,'Các đầu việc cần làm, thông tin liên hệ, phương án dự phòng...'),
 'todo',id0||'');
}
function openBudget(id0){
 const x=findById(state.budget,id0)||{name:'',category:BUDGET_CATS[0],estimate:'',actual:'',paid:'',vendor:'',due:'',note:''};
 showModal(id0?'Chỉnh sửa khoản chi':'Thêm khoản chi','Giá trị nhập theo VND; số còn phải trả = thực tế − đã thanh toán.',
 inp('name','Tên khoản chi',x.name,'text',{required:true,wide:true,placeholder:'VD: Đặt cọc nhà hàng'})+sel('category','Danh mục',x.category,BUDGET_CATS.map(t=>[t,t]))+inp('vendor','Nhà cung cấp',x.vendor,'text',{placeholder:'Tên / SĐT nhà cung cấp'})+inp('estimate','Dự trù (VND)',x.estimate,'number',{min:0,step:1})+inp('actual','Thực tế (VND)',x.actual,'number',{min:0,step:1})+inp('paid','Đã thanh toán (VND)',x.paid,'number',{min:0,step:1,help:'Có thể bao gồm tiền cọc.'})+inp('due','Hạn thanh toán',x.due,'date')+txt('note','Ghi chú / hợp đồng',x.note,'VD: Đã đặt cọc, thanh toán phần còn lại sau tiệc.'),
 'budget',id0||'');
}
function findGuest(groupId,guestId){const group=state.guestGroups.find(g=>g.id===groupId);return{group,guest:group?.guests.find(p=>p.id===guestId)}}
function openGuest(groupId,guestId){
 const {guest}=findGuest(groupId,guestId);const x=guest||{name:'',phone:'',plus:0,rsvp:'pending',checkedCount:0,invited:false,table:'',note:''};
 showModal(guest?'Chỉnh sửa khách mời':'Thêm khách mời','Tổng số người = khách chính + số người đi cùng. Có thể chọn nhóm khác để chuyển khách.',
 inp('name','Họ tên khách mời',x.name,'text',{required:true,wide:true})+sel('groupId','Nhóm khách',groupId,groupOptions())+inp('phone','Số điện thoại',x.phone,'tel')+inp('plus','Số người đi cùng',x.plus,'number',{min:0,step:1})+sel('rsvp','Xác nhận tham dự',x.rsvp,Object.entries(RSVP))+inp('checkedCount','Số người đã đến thực tế',x.checkedCount,'number',{min:0,step:1,help:'Có thể nhỏ hơn số đã xác nhận.'})+sel('table','Bàn',String(x.table??'').trim(),seatOptions(seatStats(),x.table))+sel('invited','Đã gửi thiệp',x.invited?'yes':'no',[['no','Chưa gửi'],['yes','Đã gửi']])+txt('note','Ghi chú',x.note,'VD: Ăn chay, trẻ em, tên người đi cùng...')+tagButtons(x.note),
 'guest',(groupId||'')+'|'+(guestId||''));
}
function openTable(id0){
 const x=findById(state.tables,id0)||{code:'',capacity:'',side:'chung',location:'',note:''};
 showModal(id0?'Sửa bàn':'Thêm bàn','Đổi mã bàn sẽ đổi luôn mã bàn của các khách đang ngồi ở đó.',
 inp('code','Mã bàn',x.code,'text',{required:true,placeholder:'VD: 1, 2, VIP1'})+inp('capacity','Sức chứa (người)',x.capacity,'number',{min:1,step:1,help:`Để trống = theo cài đặt ${state.meta.tableSize} người/bàn.`})+sel('side','Phía',x.side,[['chung','Chung'],['trai','Nhà trai'],['gai','Nhà gái']])+inp('location','Vị trí',x.location,'text',{placeholder:'VD: Gần sân khấu'})+txt('note','Ghi chú',x.note,'VD: Bàn gia đình, ưu tiên khách lớn tuổi...')+tagButtons(x.note),
 'table',id0||'');
}
function openTablesBulk(){
 showModal('Thêm nhiều bàn','Mã bàn mới là các số tiếp theo sau số lớn nhất đang có.',inp('count','Số bàn cần thêm','5','number',{required:true,min:1,max:50,step:1})+inp('capacity','Sức chứa mỗi bàn (người)','','number',{min:1,step:1,help:`Để trống = theo cài đặt ${state.meta.tableSize} người/bàn.`}),'tables-bulk','',false,'Thêm bàn');
}
/* Mã bàn khách đang ghi, theo cách viết đầu tiên gặp (đã cắt khoảng trắng). */
function usedCodes(){const m=new Map();for(const p of flatGuests()){const raw=String(p.table||'').trim(),k=Seat.tableKey(raw);if(k&&!m.has(k))m.set(k,raw)}return m}
const tableGuests=key=>flatGuests().filter(p=>Seat.tableKey(p.table)===key);
/* Bàn khác đã khai báo cùng mã với bàn t (vd. '1' và '01'): khi có, khách mang mã đó không thuộc riêng bàn t. */
const sameKeyTable=t=>{const k=Seat.tableKey(t.code);return k?state.tables.find(x=>x.id!==t.id&&Seat.tableKey(x.code)===k):undefined};
const tableCapacity=v=>{if(String(v??'').trim()==='')return'';const n=Math.floor(Number(v));if(!Number.isFinite(n)||n<1)throw Error('Sức chứa phải từ 1 người trở lên.');return n};
function openBulkGuests(){
 showModal('Thêm nhiều khách','Dán danh sách: mỗi dòng một khách. Hỗ trợ tên +2, ghi chú.',sel('groupId','Thêm vào nhóm',state.guestGroups[0]?.id||'',groupOptions(),true)+txt('lines','Danh sách tên (mỗi dòng một khách)','','Nguyễn Văn A +2, bạn đại học\nTrần Thị B\nLê Văn C +1, ăn chay',0),'bulk','','', 'Thêm khách');
}
const backupTime=at=>new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(at));
function backupSection(){
 const list=LocalBackups.list(localStorage);
 return `<div class="wide"><h3 class="settings-heading">Bản sao trên máy</h3><p class="small-text">Tự lưu trước khi dữ liệu trên máy bị thay thế (tải từ Sheets, khôi phục, bỏ thay đổi chưa gửi). Giữ ${LocalBackups.MAX} bản gần nhất. <b>Khôi phục</b> ghi các dòng trong bản sao lên Sheet (thêm hoặc sửa); <b>Thêm dòng thiếu</b> chỉ thêm dòng Sheet chưa có. Cả hai không xóa dòng nào trên Sheet.</p>${list.length?`<ul class="backup-list">${list.map((b,i)=>{const t=backupTime(b.at);return `<li><span><b>${e(t)}</b> · ${e(b.reason)}</span><div class="backup-actions">${btn('Khôi phục','restore-backup','btn small',`data-id="${i}" data-at="${e(b.at)}" aria-label="Khôi phục bản sao lúc ${e(t)}"`)}${btn('Thêm dòng thiếu','add-missing-backup','btn small',`data-id="${i}" data-at="${e(b.at)}" aria-label="Thêm lên Sheet các dòng chỉ có trong bản sao lúc ${e(t)}"`)}</div></li>`}).join('')}</ul>`:'<p class="small-text">Chưa có bản sao nào.</p>'}</div>`;
}
const findBackup=(index,at)=>{const b=LocalBackups.list(localStorage)[Number(index)];if(!b||(at&&String(b.at)!==String(at))){toast('Không tìm thấy bản sao này. Hãy mở lại Cài đặt.',true);return null}return b};
/* Thao tác hủy bỏ tách riêng khỏi các nút đồng bộ, chỉ hiện khi còn thay đổi chờ gửi. */
function discardSection(){
 const n=syncRole==='leader'?sheetStore.pendingCount():0;
 if(!n)return '';
 return `<div class="settings-danger"><p class="small-text">Có ${n} thay đổi chưa gửi lên Google Sheets. Nếu Sheet từ chối một thay đổi nhiều lần, bạn có thể bỏ các thay đổi này và quay về dữ liệu trên Sheet; dữ liệu hiện tại được lưu thành bản sao.</p>${btn(ico('trash')+` Bỏ ${n} thay đổi chưa gửi`,'discard-pending','btn small danger')}</div>`;
}
function restoreBackup(index,at){
 const b=findBackup(index,at);if(!b)return;
 if(!window.confirm(`Khôi phục bản sao lúc ${backupTime(b.at)} (${b.reason})? Các dòng trong bản sao được ghi lên Google Sheets (thêm hoặc sửa); dòng chỉ có trên Sheet được giữ nguyên. Dữ liệu hiện tại cũng được lưu thành một bản sao.`))return;
 const before=state.meta;backup('Trước khi khôi phục bản sao');state=normalizeState(b.state);state.meta=DayNames.keep(before,state.meta);view.scheduleDate='all';update(true,{allowDelete:false});closeModal();toast('Đã khôi phục bản sao trên máy.');
}
/* Chỉ thêm các dòng có trong bản sao mà web/Sheet chưa có; không sửa, không xóa dòng nào. */
function addMissingFromBackup(index,at){
 const b=findBackup(index,at);if(!b)return;
 let rows;try{rows=SheetSchema.rowsFor(normalizeState(b.state))}catch{toast('Bản sao này không đọc được.',true);return}
 const missing=SheetSchema.diffRows(SheetSchema.rowsFor(state),rows,{addOnly:true});
 if(!missing.length){toast('Dữ liệu hiện tại đã có đủ các dòng trong bản sao này.');return}
 if(!window.confirm(`Thêm ${missing.length} dòng chỉ có trong bản sao lúc ${backupTime(b.at)} lên Google Sheets? Không dòng nào trên Sheet bị sửa hay xóa.`))return;
 state=normalizeState(SheetSchema.stateFromRows(SheetSchema.applyOps(SheetSchema.rowsFor(state),missing).rows,state));update();closeModal();toast(`Đã thêm ${missing.length} dòng từ bản sao.`);
}
function sampleSection(){
 const n=todoTemplate('').length,ext=todoTemplate('',true).length-n;
 const item=(tab,title,desc,action)=>`<li class="sample-item"><div><span class="sample-tab">${tab}</span><b>${title}</b><p class="small-text">${desc}</p></div>${btn(ico('plus')+' Thêm',action,'btn small',`aria-label="${e(title)} vào tab ${tab}"`)}</li>`;
 return `<div class="wide"><h3 class="settings-heading">Nội dung mẫu</h3><p class="small-text">Thêm nhanh gợi ý vào từng tab. Chỉ thêm mục còn thiếu; không sửa hay xóa dữ liệu bạn đã nhập.</p><ul class="sample-list">${
  item('Lịch trình','Lịch ngày cưới mẫu',state.meta.weddingDate?'Các mốc lễ và giờ gợi ý, tính theo ngày cưới.':'Cần lưu ngày cưới trước: các mốc được tính theo ngày cưới.','seed-schedule')+
  item('To-do',`${n} việc chính`,`${n} đầu việc quan trọng nhất, hạn tính lùi từ ngày cưới.`,'seed-todo')+
  item('To-do',`${ext} việc chi tiết`,`Danh sách việc nhỏ tham khảo (gồm cả ${n} việc chính nếu chưa có).`,'seed-todo-extended')+
  item('Ngân sách','Khoản chi mẫu','Các khoản chi thường gặp; giá chỉ để minh họa.','seed-budget')}</ul></div>`;
}
function openSettings(){
 showModal('Cài đặt & dữ liệu','Mỗi thay đổi được lưu trên máy và tự ghi lên Google Sheets khi Apps Script đã triển khai.',
 inp('groom','Tên chú rể',state.meta.groom,'text')+inp('bride','Tên cô dâu',state.meta.bride,'text')+inp('weddingDate','Ngày cưới (để trống nếu chưa chọn)',state.meta.weddingDate,'date')+inp('tableSize','Số người mỗi mâm',state.meta.tableSize,'number',{min:1,step:1})+inp('budgetTarget','Ngân sách mục tiêu (VND)',state.meta.budgetTarget,'number',{min:0,step:100000,placeholder:'VD: 300000000'})+inp('venue','Địa điểm chính',state.meta.venue,'text',{wide:true})+`<div class="wide"><div class="notice">${ico('info')}${syncRole==='follower'?`${FOLLOWER}. Thay đổi ở tab này được lưu trên máy và tab kia gửi lên Sheet.`:sheetStore.connected?'Đã tải Google Sheets. Mỗi thay đổi trên web được gửi lên Sheet theo từng dòng (theo ID): chỉ dòng bạn thêm, sửa hoặc xóa bị thay đổi, dữ liệu trên máy không bao giờ ghi đè cả tab.':'Chưa tải được Google Sheets. Dữ liệu hiện chỉ lưu trên trình duyệt; kiểm tra URL Apps Script trong sheet-config.js và thử lại.'}</div><div class="stack" style="margin-top:12px">${btn(ico('undo')+' Thử đồng bộ lại','retry-sheet','btn small')}${btn(ico('arrowDown')+' Tải từ Sheets','reload-sheet','btn small')}${btn(ico('arrowUp')+' Khôi phục JSON','import-json','btn small')}</div>${discardSection()}</div>${sampleSection()}${backupSection()}`,
 'settings','','', 'Lưu cài đặt');
}
function openBudgetTarget(){
 showModal('Ngân sách mục tiêu','Tổng số tiền bạn dự định chi. Để trống nếu chưa muốn đặt mục tiêu.',
 inp('budgetTarget','Tổng ngân sách mục tiêu (VND)',state.meta.budgetTarget,'number',{min:0,step:100000,wide:true,placeholder:'VD: 300000000'}),
 'budget-target','','','Lưu mục tiêu');
}
function openWeddingInfo(){
 showModal('Tên và ngày cưới','Chỉnh nhanh thông tin hiển thị trên toàn bộ website.',
 inp('groom','Tên chú rể',state.meta.groom,'text',{required:true})+inp('bride','Tên cô dâu',state.meta.bride,'text',{required:true})+inp('weddingDate','Ngày cưới (để trống nếu chưa chọn)',state.meta.weddingDate,'date')+`<div class="wide small-text">Ngày của từng sự kiện và hạn công việc giữ nguyên để bạn điều chỉnh theo kế hoạch thực tế.</div>`,
 'wedding-info','','','Lưu thông tin');
}
function applyWeddingInfo(data){
 const weddingDate=String(data.weddingDate||'').trim();
 const date=new Date(weddingDate+'T12:00:00');
 if(weddingDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(weddingDate)||Number.isNaN(date.getTime())||[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')!==weddingDate))throw Error('Ngày cưới không hợp lệ.');
 if(weddingDate!==state.meta.weddingDate)view.scheduleDate='all';
 state.meta={...state.meta,groom:String(data.groom||'').trim()||'Rể',bride:String(data.bride||'').trim()||'Dâu',weddingDate};
}
function openImportExcel(){
 showModal('Nhập danh sách Excel / CSV','Hỗ trợ .xlsx, .csv và .tsv. Nhập thêm vào danh sách hiện tại; không xóa dữ liệu cũ.',
 `<div class="wide"><div class="upload-drop"><div>Chọn một tệp Excel hoặc CSV từ máy</div><input id="import-file" type="file" name="upload" accept=".xlsx,.csv,.tsv" required /></div><p class="small-text" style="margin-top:12px">Các cột nhận diện: Nhóm, Họ tên, SĐT, Người đi cùng, Xác nhận, Số người đã đến, Bàn, Ghi chú. Các cột không có sẽ dùng giá trị mặc định.</p></div>`+sel('groupId','Nhóm mặc định (nếu tệp không có cột Nhóm)',state.guestGroups[0]?.id||'',groupOptions(),true),
 'import-excel','',false,'Nhập dữ liệu');
}
function openImportJSON(){
 showModal('Khôi phục dữ liệu JSON','Chọn tệp sao lưu tạo bởi ứng dụng. Thao tác này sẽ THAY THẾ toàn bộ dữ liệu hiện tại.',
 `<div class="wide"><input class="field" type="file" name="upload" accept=".json" required/></div>`,'import-json','',false,'Khôi phục');
}
function openNewGroup(){showModal('Thêm nhóm khách mời','Bạn có thể tạo nhóm theo mối quan hệ hoặc khu vực.',inp('name','Tên nhóm mới','','text',{required:true,wide:true,placeholder:'VD: Bạn bè gia đình'}),'new-group');}
function parseGuestLine(line){
 const raw=String(line||'').trim();if(!raw)return null;
 const i=raw.indexOf(','),left=(i<0?raw:raw.slice(0,i)).trim(),note=i<0?'':raw.slice(i+1).trim();
 const m=left.match(/^(.*?)(?:\s*\+(\d+))?$/),name=(m?.[1]||left).trim(),plus=Math.min(1000,Math.max(0,parseInt(m?.[2]||'0',10)));
 return name?{id:id(),name,plus,phone:'',rsvp:'pending',checkedCount:0,invited:false,table:'',note}:null;
}
/* Thao tác cần đủ dữ liệu (khôi phục, nhập, thêm mẫu, xuất): tải các tab cần rồi mới chạy; không tải được thì không chạy. Dữ liệu phải ĐÃ ÁP vào state
 * trước khi chạy: các nút này nằm trong popup nên dữ liệu bị hoãn, vì vậy áp chủ động (applyNow) ở đây. Popup không bị dựng lại nên chữ đang gõ còn nguyên.
 * Tab đã tải trong 30 giây thì không tải lại; Code.gs cũ (legacy) đã trả đủ tab; chưa cấu hình Sheet thì chạy luôn. */
const LOAD_REQ_KEY='wedding-planner-load-request-v1';
const requestLoad=names=>{try{localStorage.setItem(LOAD_REQ_KEY,JSON.stringify({tabs:names,at:Date.now()}))}catch{}};
const remoteLoads=new Set();
// Tab chính nhận yêu cầu tải của tab phụ: load() (xếp hàng, không thay yêu cầu của tab đang mở), gộp yêu cầu trùng; đã tải rồi thì ghi lại KEY để tab phụ nhận.
function serveLoadRequest(raw){
 let req;try{req=JSON.parse(raw)}catch{return}
 const need=TabData.withFamily(Array.isArray(req?.tabs)?req.tabs:[]);if(!need.length)return;
 if(sheetStore.isLoaded(need)&&(sheetStore.isFresh(need,FRESH_MS)||sheetStore.legacy)){if(need.some(t=>!cached.has(t)))applyNow(need);persist();return}
 const key=need.join('|');if(remoteLoads.has(key))return;remoteLoads.add(key);
 sheetStore.load(need).catch(ex=>setSyncStatus(ex?.message||'Không thể tải Google Sheets.',true)).finally(()=>remoteLoads.delete(key));
}
// Không cần tải (không GET thừa): chưa cấu hình Sheet; tab phụ đã có đủ; hoặc các tab đã tải trong 30 giây / Code.gs cũ đã trả đủ. Đồng bộ, nên thao tác chạy ngay.
function tabsReadyNow(names){
 const need=TabData.withFamily(names),missing=need.filter(t=>!cached.has(t));
 if(syncRole==='follower')return !missing.length;
 if(!sheetStore.configured())return true;
 if(!sheetStore.isLoaded(need))return false;
 if(!(sheetStore.legacy||sheetStore.isFresh(need,FRESH_MS)))return false;
 if(missing.length)applyNow(need);
 return true;
}
async function ensureTabs(names){
 const need=TabData.withFamily(names),missing=()=>need.filter(t=>!cached.has(t));
 if(tabsReadyNow(names))return {ok:true};
 if(syncRole==='follower'){requestLoad(missing());followerToast();return {ok:false,shown:true}}
 const stale=need.filter(t=>!sheetStore.isFresh([t],FRESH_MS));
 if(stale.length&&!(sheetStore.legacy&&sheetStore.isLoaded(need))){
  try{await sheetStore.load(stale)}catch(ex){return {ok:false,error:ex?.message||'Không thể tải Google Sheets.'}}
 }
 if(sheetStore.isLoaded(need))applyNow(need);
 return missing().length?{ok:false,error:`Chưa có dữ liệu của tab ${missing().join(', ')}.`}:{ok:true};
}
const tabsFailed=r=>toast(`Không tải được dữ liệu từ Google Sheets (${r.error}). Thao tác chưa được thực hiện.`,true);
/* Trả true nếu đủ dữ liệu; không thì báo lý do và trả false. */
async function requireTabs(names){const r=await ensureTabs(names);if(!r.ok&&!r.shown)tabsFailed(r);return r.ok}
const busyActions=new Set();
async function withTabs(names,action,el,key){
 if(busyActions.has(key))return;   // bấm hai lần khi đang tải: chỉ chạy một lần
 if(tabsReadyNow(names)){action();return}
 busyActions.add(key);
 if(el?.setAttribute){el.setAttribute('aria-busy','true');el.disabled=true}
 try{if(await requireTabs(names))action()}
 finally{busyActions.delete(key);if(el?.isConnected&&el.removeAttribute){el.removeAttribute('aria-busy');el.disabled=false}}   // popup có thể đã đóng
}
async function exportWithTabs(el){
 if(busyActions.has('export-json'))return;
 busyActions.add('export-json');if(el?.setAttribute){el.setAttribute('aria-busy','true');el.disabled=true}
 try{
  const r=await ensureTabs(ALL_TABS);
  if(r.ok)exportJSON();
  else if(!r.shown){
   const lack=ALL_TABS.filter(t=>!cached.has(t));
   if(lack.length)toast(`Không xuất được: chưa có dữ liệu của tab ${lack.join(', ')} (${r.error}).`,true);
   else if(window.confirm(`Không tải được dữ liệu mới từ Google Sheets (${r.error}). Xuất bản đang có trên máy?`))exportJSON();
  }
 }finally{busyActions.delete('export-json');if(el?.isConnected&&el.removeAttribute){el.removeAttribute('aria-busy');el.disabled=false}}
}
const readForm=form=>Object.fromEntries(new FormData(form).entries());
/* submitting > 0 trong cả lúc chờ đọc tệp (await): vẫn coi là đang mở popup, dữ liệu từ Sheet chưa được thay. */
async function submitForm(ev){submitting++;try{await submitFormInner(ev)}finally{submitting--;queueApply()}}
async function submitFormInner(ev){
 ev.preventDefault();const f=ev.target,kind=f.dataset.form,oldId=f.dataset.id||'',data=readForm(f);let focusAfter='';
 try{
  if(kind.startsWith('rest')){submitRestaurantForm(kind,oldId,data);closeModal();return}
  if(kind==='service-type'){
   focusAfter=submitServiceType(oldId,data);
  }else if(kind==='vendor'){
   focusAfter=submitVendor(f,oldId,data);
  }else if(kind==='schedule'){
   if(TIME_RE.test(data.start)&&TIME_RE.test(data.end)&&data.end<data.start){toast('Giờ kết thúc phải sau giờ bắt đầu.',true);return}
   const prev=findById(state.schedule,oldId),tasks=(data.taskLines||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(title=>{const old=(prev?.tasks||[]).find(t=>t.title===title);return old?{...old}:{id:id(),title,done:false}});const {taskLines,...fields}=data;const next={...(prev||{}),...fields,id:oldId||id(),tasks,major:data.major==='yes'};if(oldId){const idx=state.schedule.findIndex(x=>x.id===oldId);if(idx>=0)state.schedule[idx]=next}else state.schedule.push(next);
  }else if(kind==='todo'){
   // Giữ các cột không có trên form (vd. Nguồn).
   const next={...(findById(state.todos,oldId)||{}),...data,id:oldId||id()};if(oldId){const idx=state.todos.findIndex(x=>x.id===oldId);if(idx>=0)state.todos[idx]=next}else state.todos.push(next);
  }else if(kind==='budget'){
   const next={...(findById(state.budget,oldId)||{}),...data,id:oldId||id(),estimate:optionalMoney(data.estimate),actual:optionalMoney(data.actual),paid:optionalMoney(data.paid)};
   if(next.actual!==''&&next.paid!==''&&next.paid>next.actual){toast('Đã thanh toán lớn hơn chi phí thực tế. Vui lòng kiểm tra.',true);return}
   if(oldId){const idx=state.budget.findIndex(x=>x.id===oldId);if(idx>=0)state.budget[idx]=next}else state.budget.push(next);
  }else if(kind==='guest'){
   const [oldGroupId,guestId]=oldId.split('|');const {group,guest}=findGuest(oldGroupId,guestId);
   const target=state.guestGroups.find(g=>g.id===data.groupId);if(!target)throw Error('Không tìm thấy nhóm khách.');
   const plus=Math.min(999,Math.floor(nonneg(data.plus))),count=Math.min(1+plus,nonneg(data.checkedCount));
   const next={...(guest||{}),id:guestId||id(),name:data.name.trim(),phone:data.phone,plus,rsvp:data.rsvp,checkedCount:data.rsvp==='no'?0:count,table:data.table.trim(),invited:data.invited==='yes',note:data.note};
   if(guest){group.guests=group.guests.filter(x=>x.id!==guestId)}target.guests.push(next);
  }else if(kind==='bulk'){
   const g=state.guestGroups.find(x=>x.id===data.groupId);if(!g)throw Error('Chưa có nhóm khách.');
   const people=data.lines.split(/\r?\n/).map(parseGuestLine).filter(Boolean);if(!people.length)throw Error('Hãy nhập ít nhất một khách.');g.guests.push(...people);toast(`Đã thêm ${people.length} khách vào ${g.name}.`);
  }else if(kind==='table'){
   const code=String(data.code||'').trim();if(!code)throw Error('Hãy nhập mã bàn.');
   const key=Seat.tableKey(code),dup=state.tables.find(t=>t.id!==oldId&&Seat.tableKey(t.code)===key);
   if(dup){toast(`Mã bàn đã có: ${Seat.tableLabel(dup.code)}.`,true);return}
   const prev=findById(state.tables,oldId),capacity=tableCapacity(data.capacity);
   const next={...(prev||{}),id:oldId||id(),code,capacity,side:['trai','gai','chung'].includes(data.side)?data.side:'chung',location:String(data.location||'').trim(),note:data.note||''};
   if(prev){const oldKey=Seat.tableKey(prev.code);if(oldKey&&prev.code!==code&&!sameKeyTable(prev))for(const g of state.guestGroups)for(const p of g.guests)if(Seat.tableKey(p.table)===oldKey)p.table=code;state.tables[state.tables.indexOf(prev)]=next}else state.tables.push(next);
  }else if(kind==='tables-bulk'){
   const count=Math.floor(Number(data.count));if(!Number.isFinite(count)||count<1||count>50)throw Error('Số bàn cần thêm từ 1 đến 50.');
   const capacity=tableCapacity(data.capacity);
   state.tables.push(...Seat.nextCodes(state.tables,count).map(code=>({id:id(),code,capacity,side:'chung',location:'',note:''})));toast(`Đã thêm ${count} bàn.`);
  }else if(kind==='new-group'){
   state.guestGroups.push({id:id(),name:data.name.trim(),guests:[]});
  }else if(kind==='wedding-info'){
   applyWeddingInfo(data);
  }else if(kind==='day-names'){
   state.meta=DayNames.apply(state.meta,state.schedule,Object.fromEntries(Object.entries(data).filter(([k])=>k.startsWith('day-')).map(([k,v])=>[k.slice(4),v])));focusAfter='[data-action="day-names"]';
  }else if(kind==='budget-target'){
   const target=nonneg(data.budgetTarget);state.meta={...state.meta,budgetTarget:target?String(Math.round(target)):''};
  }else if(kind==='settings'){
   applyWeddingInfo(data);
   const target=nonneg(data.budgetTarget);state.meta={...state.meta,tableSize:Math.max(1,Math.floor(nonneg(data.tableSize)||10)),venue:data.venue,budgetTarget:target?String(Math.round(target)):''};
  }else if(kind==='import-json'){
   if(!await requireTabs(ALL_TABS))return;
   const file=data.upload;if(!file)throw Error('Chưa chọn tệp JSON.');const obj=JSON.parse(await file.text());
   if(!window.confirm('Khôi phục sẽ thay dữ liệu trên web bằng tệp JSON và ghi các dòng trong tệp lên Google Sheets (thêm hoặc sửa); dòng chỉ có trên Sheet được giữ nguyên. Tiếp tục?'))return;
   const before=state.meta;backup('Trước khi khôi phục JSON');state=normalizeState(obj);state.meta=DayNames.keep(before,state.meta);toast('Đã khôi phục dữ liệu JSON.');
  }else if(kind==='import-excel'){
   const file=data.upload;if(!file)throw Error('Chưa chọn file.');let rows;
   if(/\.xlsx$/i.test(file.name))rows=await parseXLSX(await file.arrayBuffer());
   else rows=readCSV(await file.text());
   const count=importGuestRows(rows,data.groupId);toast(`Đã nhập ${count} khách từ ${file.name}.`);
  }
  closeModal();update(true,{allowDelete:kind!=='import-json'});if(focusAfter)focusSvc(focusAfter);
 }catch(ex){toast(ex.message||'Không thể xử lý biểu mẫu.',true);if(!ex.soft&&!String(kind).startsWith('rest'))console.error(ex)}
}
/* ---------------- Nhà hàng ---------------- */
/* Mọi thao tác ở đây chỉ sửa bản nháp (editDraft); chỉ nút "Lưu dịch vụ nhà hàng" mới sinh lệnh lên Sheet. */
const UNIT_WORD={ban:'bàn',khach:'khách',goi:'gói',cai:'cái'};
function restView(){
 const d=restaurantDraft();if(!Rest.SIDES[view.restaurantSide])view.restaurantSide='trai';
 const list=Rest.bySide(d.restaurants,view.restaurantSide),cur=list.find(r=>r.id===view.restaurantId)||list[0]||null;view.restaurantId=cur?cur.id:'';
 return{d,list,cur};
}
const restEst=(r,d)=>Rest.estimate(r,d.restaurantServices,state.meta.tableSize);
function restSvcCard(s,cur){
 const q=Rest.quantity(s,cur,state.meta.tableSize),L=e(s.name||'Dịch vụ chưa đặt tên'),unit=Rest.UNITS[s.unit]||'';
 const qtyWord=s.unit==='goi'?'trọn gói':`${q.toLocaleString('vi-VN')} ${UNIT_WORD[s.unit]}`;
 const qtyBox=s.selected&&s.unit!=='goi'?`<label class="svc-qty">Số lượng <input type="number" class="field xs" min="0" step="any" data-action="svc-qty" draggable="false" data-id="${e(s.id)}" value="${e(s.qty)}" placeholder="${s.unit==='cai'?'1':s.unit==='khach'?'số bàn × người/bàn':'theo số bàn'}" aria-label="Số lượng của ${L}"/></label>`:'';
 const on=s.selected,verb=on?'Bỏ chọn':'Chọn';
 return `<article class="svc-card ${on?'is-chosen':''}" draggable="true" data-svc="${e(s.id)}"><div class="svc-head"><h4>${L}</h4>${s.group?`<span class="tag">${e(s.group)}</span>`:''}</div>
 <p class="svc-price"><b>${s.price===''?'Chưa có giá':currency(s.price)}</b> <span class="fine">${e(unit)}</span></p>
 <p class="svc-line">${e(qtyWord)} · thành tiền <b>${currency(Rest.lineTotal(s,cur,state.meta.tableSize))}</b></p>${s.note?`<p class="fine svc-note">${e(s.note)}</p>`:''}${qtyBox}
 <div class="toolbar svc-tools">${btn((on?ico('undo'):ico('check'))+' '+verb,'svc-toggle',`btn small${on?'':' primary'}`,`data-id="${e(s.id)}" aria-pressed="${on}" aria-label="Chọn dịch vụ ${L}"`)}${btn(ico('edit'),'svc-edit','icon-btn small',`data-id="${e(s.id)}" title="Sửa ${L}" aria-label="Sửa ${L}"`)}${btn(ico('trash'),'svc-delete','icon-btn small danger',`data-id="${e(s.id)}" title="Xóa ${L}" aria-label="Xóa ${L}"`)}</div></article>`;
}
const restGrouped=(items,cur)=>{const by=new Map();for(const s of items){const g=s.group||'Khác';(by.get(g)||by.set(g,[]).get(g)).push(s)}return [...by].map(([g,a])=>`<div class="svc-group"><h4 class="svc-group-title">${e(g)} <span class="fine">(${a.length})</span></h4><div class="svc-list">${a.map(s=>restSvcCard(s,cur)).join('')}</div></div>`).join('')};
function renderRestaurants(){
 const {d,list,cur}=restView(),side=view.restaurantSide,dirty=restaurantDirty(),est=cur?restEst(cur,d):null,full=!Rest.canAdd(d.restaurants,side);
 const waiting=syncRole==='leader'&&sheetStore.configured()&&sheetStore.pendingCount()>0,saved=!sheetStore.configured()?'Đã lưu trên máy':waiting?'Đã lưu trên máy, chờ gửi lên Google Sheets':'Đã lưu lên Google Sheets';
 const bar=`<div class="rest-bar ${dirty?'is-dirty':''}"><span class="status ${dirty?'orange':'green'}" role="status" aria-atomic="true">${ico(dirty?'alert':'checkCircle')} ${dirty?`Có ${Rest.changeCount(rDraft.base,rDraft.draft)} thay đổi chưa lưu`:saved}</span>${est?`<span class="rest-bar-total">Tổng dự kiến <b>${currency(est.total)}</b></span>`:''}<span class="toolbar-space"></span>${dirty?btn('Bỏ nháp','restaurant-discard','btn small'):''}${btn(ico('check')+'Lưu<span class="rest-long"> dịch vụ nhà hàng</span>','restaurant-save','btn primary',`aria-label="Lưu dịch vụ nhà hàng" ${dirty?'':'disabled'}`)}</div>`;
 const tabs=`<div class="seg rest-tabs" role="tablist" aria-label="Chọn bên">${Object.entries(Rest.SIDES).map(([k,t])=>{const on=k===side;return `<button type="button" role="tab" id="rest-tab-${k}" class="${on?'active':''}" data-action="rest-side" data-side="${k}" aria-selected="${on}" aria-controls="rest-panel" tabindex="${on?0:-1}">${t} <span class="fine">${Rest.bySide(d.restaurants,k).length}/${Rest.MAX_PER_SIDE}</span></button>`}).join('')}</div>`;
 const head=`<div class="panel-toolbar rest-toolbar">${tabs}<span class="toolbar-space"></span>${btn(ico('plus')+' Thêm nhà hàng','rest-new','btn primary small',full?'disabled aria-describedby="rest-full"':'')}</div>${full?`<p class="small-text rest-full" id="rest-full">Đã đủ ${Rest.MAX_PER_SIDE} nhà hàng tham khảo cho bên này.${list.length>Rest.MAX_PER_SIDE?` Google Sheets đang có ${list.length} nhà hàng, nhiều hơn mức này.`:''} Xóa bớt một nhà hàng nếu muốn thêm mới.</p>`:''}`;
 let body;
 if(!list.length)body=empty('restaurant',`Chưa có nhà hàng nào cho ${Rest.SIDES[side]}`,'Thêm tối đa 5 nhà hàng tham khảo để so sánh bảng giá dịch vụ, chọn dịch vụ cần dùng và xem giá dự kiến.','rest-new','Thêm nhà hàng');
 else{
  const cards=`<div class="rest-picks">${list.map(r=>{const on=r.id===cur.id,t=restEst(r,d);return `<button type="button" class="rest-pick ${on?'active':''}" data-action="rest-view" data-id="${e(r.id)}" aria-pressed="${on}"><span class="rest-pick-name">${e(r.name||'Chưa đặt tên')}</span><span class="rest-pick-sub">${e(r.hall||'Chưa ghi sảnh')}</span><span class="rest-pick-total">${currency(t.total)}</span>${r.chosen?`<span class="status green" data-chosen-badge>${ico('check')} Đã chốt</span>`:''}</button>`}).join('')}</div>`;
  const rows=list.map(r=>{const t=restEst(r,d),n=d.restaurantServices.filter(s=>s.restaurantId===r.id&&s.selected).length;return `<tr ${r.id===cur.id?'aria-current="true" class="is-current"':''}><th scope="row">${e(r.name||'Chưa đặt tên')}</th><td>${r.tables===''?'—':e(r.tables)}</td><td>${n}</td><td><b>${currency(t.total)}</b></td><td>${r.chosen?'Đã chốt':'Tham khảo'}</td></tr>`}).join('');
  const table=`<div class="table-wrap rest-compare" role="region" tabindex="0" aria-label="So sánh nhà hàng ${e(Rest.SIDES[side])}"><table class="data-table"><thead><tr><th scope="col">Nhà hàng</th><th scope="col">Số bàn</th><th scope="col">Dịch vụ đã chọn</th><th scope="col">Tổng dự kiến</th><th scope="col">Trạng thái</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  const dd=(k,v)=>`<div><dt>${k}</dt><dd>${v===''||v==null?'—':v}</dd></div>`,hint=Rest.suggestTables(state.tables,side);
  const info=`<div class="panel rest-detail"><div class="panel-head"><div><h2>${e(cur.name||'Chưa đặt tên')}</h2><p>${e(Rest.SIDES[side])}${cur.chosen?' · <span class="status green" data-chosen-note>Đã chốt</span>':''}</p></div><div class="toolbar">${btn(cur.chosen?ico('undo')+' Bỏ chốt':ico('check')+' Chốt nhà hàng này','rest-choose',`btn small${cur.chosen?'':' primary'}`,`aria-pressed="${!!cur.chosen}"`)}${btn(ico('edit')+' Sửa','rest-edit','btn small')}${btn(ico('trash')+' Xóa','rest-delete','btn small danger')}</div></div>
  <dl class="rest-info">${dd('Địa chỉ',e(cur.address))}${dd('Người liên hệ',e(cur.contact))}${dd('Số điện thoại',cur.phone?phoneLinks(cur.phone):'')}${dd('Sảnh',e(cur.hall))}${dd('Số bàn dự kiến',(cur.tables===''?'':e(cur.tables))+(hint?`<span class="fine rest-hint">Gợi ý ${hint} bàn theo tab Xếp bàn</span>`:''))}${dd('VAT',cur.vat===''?'':e(cur.vat)+'%')}${dd('Ghi chú',e(cur.note))}</dl></div>`;
  const mine=d.restaurantServices.filter(s=>s.restaurantId===cur.id),groups=[...new Set(mine.map(s=>s.group||'Khác'))];
  if(view.restGroup!=='all'&&!groups.includes(view.restGroup))view.restGroup='all';
  const pool=mine.filter(s=>!s.selected&&(view.restGroup==='all'||(s.group||'Khác')===view.restGroup)),chosen=mine.filter(s=>s.selected);
  const svc=mine.length?`<div class="rest-cols"><section class="rest-zone" data-rest-zone="pool" aria-labelledby="rest-pool-h"><div class="rest-zone-head"><h3 id="rest-pool-h">Bảng giá dịch vụ</h3><span class="status neutral">${mine.length-chosen.length} dịch vụ</span></div>
   <div class="rest-zone-tools">${btn(ico('plus')+' Thêm dịch vụ','svc-new','btn small')}${btn(ico('list')+' Thêm nhanh','svc-quick','btn small')}<select class="field xs" aria-label="Lọc dịch vụ theo nhóm" data-filter="restGroup">${escOpt(groups.map(g=>[g,g]),view.restGroup,'Tất cả nhóm')}</select></div>
   ${pool.length?restGrouped(pool,cur):`<p class="small-text rest-zone-empty">${mine.length-chosen.length?'Không có dịch vụ thuộc nhóm này.':'Mọi dịch vụ đã được chọn.'}</p>`}</section>
   <section class="rest-zone is-chosen" data-rest-zone="chosen" aria-labelledby="rest-chosen-h"><div class="rest-zone-head"><h3 id="rest-chosen-h">Dịch vụ chốt sử dụng</h3><span class="status ${chosen.length?'green':'neutral'}">${chosen.length} dịch vụ</span></div>
   ${chosen.length?restGrouped(chosen,cur):'<p class="small-text rest-zone-empty">Chưa chọn dịch vụ nào. Bấm “Chọn” ở một thẻ, hoặc kéo thẻ từ Bảng giá sang đây.</p>'}</section></div>`
   :`<div class="empty">${ico('list')}<h3>${e(cur.name||'Nhà hàng')} chưa có dịch vụ nào</h3><p>Thêm từng dịch vụ, hoặc dán cả bảng giá: mỗi dòng một dịch vụ.</p><div class="toolbar rest-empty-actions">${btn(ico('plus')+' Thêm dịch vụ','svc-new','btn primary small')}${btn(ico('list')+' Thêm nhanh nhiều dịch vụ','svc-quick','btn small')}</div></div>`;
  const money=`<aside class="panel sidebox tone-${est.needsTables?'wait':'info'} rest-estimate" aria-labelledby="rest-est-h"><h3 id="rest-est-h">Giá dự kiến</h3>
   ${est.lines.length?`<ul class="list-plain">${est.lines.map(l=>`<li><span>${e(l.name||'Dịch vụ')} — ${l.qty.toLocaleString('vi-VN')} × ${currency(l.price)}</span><b>${currency(l.total)}</b></li>`).join('')}</ul>`:'<p class="small-text">Chưa chọn dịch vụ nào.</p>'}
   <div class="rest-sum"><div><span>Tạm tính</span><b>${currency(est.subtotal)}</b></div><div><span>VAT (${cur.vat===''?0:e(cur.vat)}%)</span><b>${currency(est.vat)}</b></div><div class="rest-total"><span>Tổng dự kiến</span><b>${currency(est.total)}</b></div></div>
   ${est.needsTables?`<div class="notice compact">${ico('alert')}<div>Chưa nhập số bàn dự kiến nên dịch vụ tính theo bàn/khách đang là 0 ₫. Hãy sửa nhà hàng để nhập số bàn.</div></div>`:''}</aside>`;
  body=`${cards}${table}<div class="rest-main">${info}<div class="two-col rest-work"><div>${svc}</div>${money}</div></div>`;
 }
 return `${bar}<div class="panel rest-panel"><div class="panel-head"><div><h2>Nhà hàng tham khảo</h2><p>Mọi thay đổi ở đây là bản nháp trên máy cho tới khi bạn bấm “Lưu dịch vụ nhà hàng”.</p></div></div>${head}<div id="rest-panel" role="tabpanel" aria-labelledby="rest-tab-${side}" class="rest-body">${body}</div></div>`;
}
function openRestaurant(id0){
 const x=restaurantDraft().restaurants.find(r=>r.id===id0)||{name:'',address:'',contact:'',phone:'',hall:'',tables:'',vat:'10',note:''},hint=Rest.suggestTables(state.tables,view.restaurantSide);
 showModal(id0?'Sửa nhà hàng':`Thêm nhà hàng cho ${Rest.SIDES[view.restaurantSide]}`,'Chỉ lưu vào bản nháp; bấm “Lưu dịch vụ nhà hàng” để đưa lên Google Sheets.',
 inp('name','Tên nhà hàng',x.name,'text',{required:true,wide:true})+inp('address','Địa chỉ',x.address,'text',{wide:true})+inp('contact','Người liên hệ',x.contact)+inp('phone','Số điện thoại',x.phone,'tel')+inp('hall','Sảnh',x.hall)+inp('tables','Số bàn dự kiến',x.tables,'number',{min:0,step:1,help:hint?`Gợi ý ${hint} bàn theo tab Xếp bàn. Để trống nếu chưa biết.`:'Để trống nếu chưa biết.'})+inp('vat','VAT (%)',x.vat,'number',{min:0,max:100,step:'any',help:'Giá trong bảng thường chưa gồm VAT (VD: 10).'})+txt('note','Ghi chú',x.note,'',2000),'rest',id0||'');
}
function openService(restId,id0){
 const x=restaurantDraft().restaurantServices.find(s=>s.id===id0)||{name:'',group:'',price:'',unit:'ban',qty:'',note:''};
 const groupBox=`<div class="field-wrap"><label class="label" for="f-group">Nhóm</label><input id="f-group" class="field" name="group" list="rest-groups" maxlength="100" value="${e(x.group)}" placeholder="VD: Thực đơn"/><datalist id="rest-groups">${Rest.GROUPS.map(g=>`<option value="${e(g)}"></option>`).join('')}</datalist></div>`;
 showModal(id0?'Sửa dịch vụ':'Thêm dịch vụ','Thành tiền = đơn giá × số lượng. Để trống số lượng thì /bàn theo số bàn dự kiến, /khách theo số bàn × người mỗi bàn.',
 inp('name','Tên dịch vụ',x.name,'text',{required:true,wide:true})+groupBox+inp('price','Đơn giá (VND)',x.price,'number',{min:0,step:1})+sel('unit','Đơn vị',x.unit,Object.entries(Rest.UNITS))+inp('qty','Số lượng',x.qty,'number',{min:0,step:'any',help:'Để trống = tự tính theo đơn vị.'})+txt('note','Ghi chú',x.note,'',2000),'rest-svc',restId+'|'+(id0||''));
}
function openServiceQuick(restId){
 showModal('Thêm nhanh nhiều dịch vụ','Mỗi dòng một dịch vụ, ngăn cách bằng dấu chấm phẩy: Tên; Đơn giá; Đơn vị; Nhóm. Đơn vị: bàn, khách, gói hoặc cái (để trống = trọn gói). Có dòng sai thì không thêm dịch vụ nào.',
 txt('lines','Danh sách dịch vụ','','Thực đơn 8 món; 2.890.000; bàn; Thực đơn\nMC dẫn chương trình; 1.000.000; gói; Biểu diễn & MC\nBia Tiger; 420.000; cái; Đồ uống',0),'rest-quick',restId,false,'Thêm dịch vụ');
}
/* Biểu mẫu nhà hàng chỉ sửa nháp, không gọi update(). Lỗi nhập ném Error để submitForm báo toast. */
function submitRestaurantForm(kind,oldId,data){
 const intOrBlank=(v,label,max)=>{const t=String(v??'').trim();if(t==='')return '';const n=Number(t);if(!Number.isFinite(n)||n<0||(max!=null&&n>max))throw Error(`${label} phải là số từ 0${max!=null?` đến ${max}`:' trở lên'}.`);return n};
 if(kind==='rest'){
  const name=String(data.name||'').trim();if(!name)throw Error('Hãy nhập tên nhà hàng.');
  const tables=intOrBlank(data.tables,'Số bàn dự kiến'),vat=intOrBlank(data.vat,'VAT',100),side=view.restaurantSide;
  const prev=restaurantDraft().restaurants.find(r=>r.id===oldId);
  if(!prev&&!Rest.canAdd(restaurantDraft().restaurants,side))throw Error(`Đã đủ ${Rest.MAX_PER_SIDE} nhà hàng tham khảo cho ${Rest.SIDES[side]}.`);
  const next={...(prev||{id:id(),side,chosen:false}),name,address:String(data.address||'').trim(),contact:String(data.contact||'').trim(),phone:String(data.phone||'').trim(),hall:String(data.hall||'').trim(),tables:tables===''?'':Math.floor(tables),vat,note:String(data.note||'')};
  view.restaurantId=next.id;editDraft(d=>{const i=d.restaurants.findIndex(r=>r.id===next.id);if(i>=0)d.restaurants[i]=next;else d.restaurants.push(next);return d});
 }else if(kind==='rest-svc'){
  const [restId,svcId]=oldId.split('|'),name=String(data.name||'').trim();if(!name)throw Error('Hãy nhập tên dịch vụ.');
  const price=intOrBlank(data.price,'Đơn giá'),qty=intOrBlank(data.qty,'Số lượng'),unit=Object.hasOwn(Rest.UNITS,data.unit)?data.unit:'goi';
  editDraft(d=>{if(!d.restaurants.some(r=>r.id===restId))throw Error('Nhà hàng này không còn trong bản nháp.');const i=d.restaurantServices.findIndex(s=>s.id===svcId),prev=i>=0?d.restaurantServices[i]:{id:id(),restaurantId:restId,selected:false};const next={...prev,name,group:String(data.group||'').trim(),price,unit,qty,note:String(data.note||'')};if(i>=0)d.restaurantServices[i]=next;else d.restaurantServices.push(next);return d});
 }else{
  const {items,bad}=Rest.parseQuickLines(data.lines);
  if(bad.length)throw Error(`Dòng ${bad.join(', ')} chưa đúng định dạng "Tên; Đơn giá; Đơn vị; Nhóm". Chưa thêm dịch vụ nào.`);
  if(!items.length)throw Error('Hãy nhập ít nhất một dịch vụ.');
  editDraft(d=>{d.restaurantServices.push(...items.map(it=>({id:id(),restaurantId:oldId,qty:'',selected:false,note:'',...it})));return d});toast(`Đã thêm ${items.length} dịch vụ vào bảng giá.`);
 }
}
function setSvcSelected(svcId,want){
 const s=restaurantDraft().restaurantServices.find(x=>x.id===svcId);if(!s||!!s.selected===want)return;
 editDraft(d=>Rest.setSelected(d,svcId,want));toast(`${want?'Đã chọn':'Đã bỏ chọn'} “${s.name||'dịch vụ'}”.`);
 $(`[data-action="svc-toggle"][data-id="${CSS.escape(svcId)}"]`)?.focus();
}
/* ---------------- So sánh dịch vụ ---------------- */
/* Không có bản nháp: mỗi thao tác sửa state rồi update() (lệnh theo ID, như To-do). Logic tính tiền ở services.js;
 * chỉ dựng đơn vị và dịch vụ con của dịch vụ đang chọn. Popup: lỗi nhập ném soft() để giữ popup và chữ đang gõ. */
const SVC_SORTS=[['default','Mặc định'],['price-asc','Giá thấp đến cao'],['price-desc','Giá cao đến thấp'],['rating-desc','Đánh giá cao']];
const soft=message=>Object.assign(Error(message),{soft:true});
const nl=v=>String(v==null?'':v).replace(/\r\n?/g,'\n');
const nameOf=x=>x.name||'Chưa đặt tên';
const ratingText=r=>r===''||r==null?'':Number(r).toFixed(1).replace('.',',');
const byOrder=(a,b)=>(Number(a.order)||0)-(Number(b.order)||0);
const attrSel=(action,id0)=>`[data-action="${action}"][data-id="${CSS.escape(id0)}"]`;
const focusSvc=(...sels)=>{for(const s of sels){const el=s&&$(s);if(el){el.focus();return}}};
function svcCurrentType(){
 const types=state.serviceTypes;
 if(!types.some(t=>t.id===view.serviceTypeId)){view.serviceTypeId=types[0]?types[0].id:'';view.vendorSearch=''}
 return types.find(t=>t.id===view.serviceTypeId)||null;
}
function svcCostSection(sum){
 const {total,rows,decidedCount}=sum,unpriced=rows.reduce((n,r)=>n+r.unpriced,0),max=Math.max(0,...rows.map(r=>r.cost));
 const all=rows.length&&decidedCount===rows.length;
 const metrics=`<div class="cmp-metrics">${metric('Chi phí tổng',currency(total),'Tổng giá các đơn vị dự kiến chọn','wallet','info')}${metric('Dịch vụ đã có đơn vị',`${decidedCount}/${rows.length}`,all?'Mọi dịch vụ đã có đơn vị':rows.length?'Còn dịch vụ chưa chọn được đơn vị':'Chưa có dịch vụ nào','checkCircle',all?'good':rows.length?'wait':'neutral')}${unpriced?metric('Đơn vị chưa có giá',String(unpriced),'Đã chọn nhưng chưa có giá, đang tính là 0 đ','alert','wait'):''}</div>`;
 const donut=Charts.donut(rows.filter(r=>r.cost>0).map(r=>({label:nameOf(r),value:r.cost})),{fmt:miniMoney,ariaLabel:'Cơ cấu chi phí theo dịch vụ',centerValue:miniMoney(total),centerLabel:'Tổng'});
 const list=rows.map(r=>{const w=max?Math.round(r.cost/max*1000)/10:0,val=r.chosenCount===0?'<span class="status neutral">Chưa chọn đơn vị</span>':r.cost>0?`<b class="money">${currency(r.cost)}</b>`:'<span class="status orange">Đã chọn, chưa có giá</span>';
  return `<li class="cmp-cost-row"><span class="cmp-cost-name">${e(nameOf(r))}</span><span class="cmp-cost-val">${val}</span><span class="hbar-track" aria-hidden="true"><span class="hbar-fill s0" style="width:${w}%"></span></span></li>`}).join('');
 const body=rows.length?`<div class="cmp-cost-body"><div class="cmp-donut">${donut||'<p class="small-text cmp-note">Chưa có chi phí nào để vẽ biểu đồ. Chọn đơn vị có giá ở từng dịch vụ bên dưới.</p>'}</div><ul class="cmp-cost-list" aria-label="Chi phí theo từng dịch vụ">${list}</ul></div>`:'<p class="small-text cmp-note">Chưa có dịch vụ nào để tính chi phí. Thêm dịch vụ ở phần bên dưới.</p>';
 return `<section class="panel" aria-labelledby="cmp-cost-h"><div class="panel-head"><div><h2 id="cmp-cost-h">Chi phí</h2><p>Chi phí của mỗi dịch vụ là tổng giá các đơn vị đã chọn.</p></div></div><div class="panel-body">${metrics}${body}</div></section>`;
}
function svcTypesSection(sum,cur){
 const by=new Map(sum.rows.map(r=>[r.id,r]));
 const cards=state.serviceTypes.map(t=>{
  const r=by.get(t.id)||{vendorCount:0,chosenCount:0,cost:0},on=!!cur&&t.id===cur.id,nm=nameOf(t),
   cost=r.chosenCount===0?'<span class="cmp-type-cost muted">Chưa chọn đơn vị</span>':`<span class="cmp-type-cost">${r.cost>0?currency(r.cost):'Chưa có giá'}</span>`;
  return `<div class="cmp-type ${on?'active':''}"><button type="button" class="cmp-type-main" data-action="stype-view" data-id="${e(t.id)}" aria-pressed="${on}"><span class="cmp-type-name">${e(nm)}</span><span class="cmp-type-sub">${r.vendorCount} đơn vị · ${r.chosenCount} đã chọn</span>${cost}${on?`<span class="status blue">${ico('check')} Đang xem</span>`:''}</button><div class="cmp-type-tools">${btn(ico('edit')+' Sửa','stype-edit','btn small ghost',`data-id="${e(t.id)}" aria-label="Sửa dịch vụ ${e(nm)}"`)}${btn(ico('trash')+' Xóa','stype-delete','btn small ghost danger',`data-id="${e(t.id)}" aria-label="Xóa dịch vụ ${e(nm)}"`)}</div></div>`}).join('');
 const body=state.serviceTypes.length?`<div class="cmp-types">${cards}</div>`:empty('clipboard','Chưa có dịch vụ nào','Thêm dịch vụ (ví dụ: Chụp ảnh, Trang điểm, Hoa cưới), sau đó thêm các đơn vị cung cấp để so sánh giá.','stype-new','Thêm dịch vụ');
 return `<section class="panel" aria-labelledby="cmp-types-h"><div class="panel-head"><div><h2 id="cmp-types-h">Các dịch vụ</h2><p>Bấm vào một dịch vụ để xem các đơn vị cung cấp của dịch vụ đó.</p></div>${btn(ico('plus')+' Thêm dịch vụ','stype-new','btn primary small')}</div><div class="panel-body">${body}</div></section>`;
}
function svcVendorCard(en,chosen){
 const v=en.vendor,p=en.price,nm=nameOf(v),link=v.link?Svc.normalizeLink(v.link):null,n=en.items.length;
 const price=p.value==null?'<div class="cmp-price none"><span class="cmp-price-label">Giá tổng</span><span class="cmp-price-value">Chưa có giá</span></div>':`<div class="cmp-price"><span class="cmp-price-label">Giá tổng</span><b class="cmp-price-value money">${currency(p.value)}</b>${p.source==='items'?'<span class="fine">Cộng từ các dịch vụ con</span>':''}${p.mismatch?`<span class="status orange cmp-mismatch">${ico('alert')} Tổng chi tiết: ${currency(p.itemsTotal)}</span>`:''}</div>`;
 const dd=(k,x)=>x?`<div><dt>${k}</dt><dd>${x}</dd></div>`:'';
 const linkHtml=!v.link?'':link.safe?`<a href="${e(link.url)}" target="_blank" rel="noopener noreferrer">${e(v.link)}</a>`:`<span>${e(v.link)}</span> <span class="fine">(không phải link http/https nên không mở được)</span>`;
 const rating=v.rating?`<span class="cmp-rating">Đánh giá: ${ratingText(v.rating)}/5</span>`:'<span class="fine">Chưa đánh giá</span>';
 const li=en.items.map(i=>`<li><span class="cmp-item-name">${e(nameOf(i))}</span><span class="cmp-item-price">${i.price===''?'Chưa có giá':currency(i.price)}</span></li>`).join('');
 const items=!n?'':n>5?`<details class="cmp-items"><summary>Dịch vụ con (${n})</summary><ul>${li}</ul></details>`:`<div class="cmp-items"><h5>Dịch vụ con (${n})</h5><ul>${li}</ul></div>`;
 return `<article class="cmp-vendor ${chosen?'is-chosen':''}" data-vendor="${e(v.id)}"><div class="cmp-vendor-head"><div class="cmp-vendor-title"><h4>${e(nm)}</h4>${rating}</div>${price}</div>
  <dl class="cmp-vendor-info">${dd('Địa chỉ',e(v.address))}${dd('Số điện thoại',v.phone?phoneLinks(v.phone):'')}${dd('Link',linkHtml)}${dd('Ghi chú',e(v.note))}</dl>${items}
  <div class="cmp-vendor-tools">${btn(chosen?ico('undo')+' Bỏ chọn':ico('check')+' Chọn đơn vị này','vendor-choose',`btn small${chosen?'':' primary'}`,`data-id="${e(v.id)}" aria-label="${chosen?'Bỏ chọn':'Chọn'} đơn vị ${e(nm)}"`)}<span class="toolbar-space"></span>${btn(ico('edit')+' Sửa','vendor-edit','btn small ghost',`data-id="${e(v.id)}" aria-label="Sửa đơn vị ${e(nm)}"`)}${btn(ico('trash')+' Xóa','vendor-delete','btn small ghost danger',`data-id="${e(v.id)}" aria-label="Xóa đơn vị ${e(nm)}"`)}</div></article>`;
}
function svcVendorsSection(cur){
 const head=`<div class="panel-head"><div><h2 id="cmp-vendors-h">Đơn vị cung cấp</h2><p id="cmp-vendors-hint">${cur?`Dịch vụ đang xem: <b>${e(nameOf(cur))}</b>`:'Chọn hoặc thêm một dịch vụ trước khi thêm đơn vị.'}</p></div>${btn(ico('plus')+' Thêm đơn vị','vendor-new','btn primary small',cur?'':'disabled aria-describedby="cmp-vendors-hint"')}</div>`;
 if(!cur)return `<section class="panel" aria-labelledby="cmp-vendors-h">${head}<div class="panel-body">${empty('list','Chưa có dịch vụ nào','Thêm dịch vụ ở phần trên, sau đó thêm đơn vị cung cấp để so sánh giá.')}</div></section>`;
 const L=Svc.list(cur.id,state.vendors,state.vendorItems,{search:view.vendorSearch,sort:view.vendorSort}),nm=nameOf(cur);
 const chosenBox=`<section class="cmp-chosen" aria-labelledby="cmp-chosen-h"><div class="cmp-group-head"><h3 id="cmp-chosen-h">Đơn vị dự kiến chọn</h3><span class="status ${L.chosen.length?'green':'neutral'}">${L.chosen.length} đơn vị</span></div>${L.chosen.length?`<div class="cmp-vendor-list">${L.chosen.map(en=>svcVendorCard(en,true)).join('')}</div>`:`<p class="small-text cmp-note">Dịch vụ ${e(nm)} chưa chọn được đơn vị.</p>`}${L.chosen.length>=2?`<p class="cmp-chosen-total"><span>Tổng chi phí dịch vụ ${e(nm)}</span><b class="money">${currency(L.chosenTotal)}</b></p>`:''}${L.chosenUnpriced?`<p class="small-text cmp-warn">${ico('alert')} ${L.chosenUnpriced} đơn vị đã chọn chưa có giá, đang tính là 0 đ.</p>`:''}</section>`;
 let others;
 if(!L.otherCount)others=L.chosen.length?'<p class="small-text cmp-note">Không còn đơn vị nào khác.</p>':empty('list',`Chưa có đơn vị nào cho ${e(nm)}`,'Thêm các đơn vị cung cấp để so sánh giá, rồi chọn đơn vị phù hợp.','vendor-new','Thêm đơn vị');
 else others=`<div class="cmp-group-head"><h3>Các đơn vị khác</h3><span class="status neutral">${L.others.length===L.otherCount?L.otherCount:`${L.others.length}/${L.otherCount}`} đơn vị</span></div>
  <div class="panel-toolbar cmp-toolbar"><div class="search">${ico('search')}<input type="search" data-filter="vendorSearch" value="${e(view.vendorSearch)}" placeholder="Tìm theo tên đơn vị" aria-label="Tìm đơn vị theo tên" autocomplete="off"/></div><select class="field sm" data-filter="vendorSort" aria-label="Sắp xếp đơn vị">${escOpt(SVC_SORTS,view.vendorSort)}</select></div>
  ${L.others.length?`<div class="cmp-vendor-list">${L.others.map(en=>svcVendorCard(en,false)).join('')}</div>`:`<div class="empty cmp-nomatch"><h3>Không có đơn vị nào khớp “${e(view.vendorSearch)}”</h3>${btn('Xóa tìm kiếm','vendor-clear-search','btn small')}</div>`}`;
 return `<section class="panel" aria-labelledby="cmp-vendors-h">${head}<div class="panel-body cmp-vendors">${chosenBox}<div class="cmp-others">${others}</div></div></section>`;
}
function renderServices(){
 const sum=Svc.summary(state.serviceTypes,state.vendors,state.vendorItems),cur=svcCurrentType();
 return `<div class="cmp">${svcCostSection(sum)}${svcTypesSection(sum,cur)}${svcVendorsSection(cur)}</div>`;
}
/* Popup */
const itemRow=(it={},n=1)=>`<div class="cmp-item-row" data-item-row data-id="${e(it.id||'')}"><input class="field" data-item-name type="text" maxlength="200" value="${e(it.name||'')}" placeholder="Tên dịch vụ con" aria-label="Tên dịch vụ con ${n}"/><input class="field" data-item-price type="text" inputmode="numeric" value="${e(it.price??'')}" placeholder="Giá (VND), có thể bỏ trống" aria-label="Giá dịch vụ con ${n} (VND)"/>${btn(ico('trash'),'item-del','icon-btn small danger',`aria-label="Xóa dịch vụ con ${n}" title="Xóa dòng này"`)}</div>`;
function openServiceType(id0){
 const x=id0?state.serviceTypes.find(t=>t.id===id0):{name:'',note:''};
 if(!x){toast('Dịch vụ này không còn nữa (có thể đã bị xóa ở máy khác).',true);return}
 showModal(id0?'Sửa dịch vụ':'Thêm dịch vụ','Mỗi dịch vụ là một nhóm để so sánh các đơn vị cung cấp, ví dụ Chụp ảnh hoặc Hoa cưới.',
 inp('name','Tên dịch vụ',x.name,'text',{required:true,wide:true,placeholder:'VD: Chụp ảnh cưới'})+txt('note','Ghi chú',x.note,'',2000),'service-type',id0||'');
}
function openVendor(id0){
 const old=id0?state.vendors.find(v=>v.id===id0):null;
 if(id0&&!old){toast('Đơn vị này không còn nữa (có thể đã bị xóa ở máy khác).',true);return}
 if(!old&&!svcCurrentType()){toast('Hãy chọn một dịch vụ trước khi thêm đơn vị.',true);return}
 const x=old||{typeId:view.serviceTypeId,name:'',address:'',phone:'',link:'',total:'',rating:'',note:''};
 const its=old?state.vendorItems.filter(i=>i.vendorId===old.id).sort(byOrder):[{}];
 const itemsBox=`<div class="field-wrap wide cmp-items-edit"><div class="label" id="items-label">Dịch vụ con (không bắt buộc)</div><div id="item-list" role="group" aria-labelledby="items-label">${its.map((it,i)=>itemRow(it,i+1)).join('')}</div><div class="cmp-items-foot">${btn(ico('plus')+' Thêm dịch vụ con','item-add','btn small')}<span class="fine" id="item-sum" aria-live="polite"></span></div><div class="help">Dòng để trống cả tên và giá sẽ được bỏ qua. Giá có thể nhập hoặc để trống.</div></div>`;
 showModal(id0?'Sửa đơn vị cung cấp':'Thêm đơn vị cung cấp','Đơn vị thuộc một dịch vụ; giá tổng hiển thị nổi bật để dễ so sánh.',
 inp('name','Tên đơn vị',x.name,'text',{required:true,wide:true})+sel('typeId','Loại dịch vụ',x.typeId,state.serviceTypes.map(t=>[t.id,nameOf(t)]),true)+inp('address','Địa chỉ',x.address,'text',{wide:true})+inp('phone','Số điện thoại',x.phone,'tel')+inp('link','Link (website, Facebook...)',x.link,'text',{placeholder:'VD: https://...'})+inp('total','Giá tiền tổng (VND)',x.total,'text',{mode:'numeric',help:'Chỉ nhập số. Để trống thì lấy tổng các dịch vụ con có giá.'})+inp('rating','Đánh giá (từ 1 đến 5)',ratingText(x.rating),'text',{mode:'decimal',placeholder:'VD: 4,6',help:'Tối đa 1 chữ số thập phân. Để trống nếu chưa đánh giá.'})+itemsBox+txt('note','Ghi chú',x.note,'',2000),
 'vendor',id0||'',true);
 updateItemSum();
}
const itemRowsEl=()=>$$('#editor-form [data-item-row]');
function renumberItems(){itemRowsEl().forEach((r,i)=>{const n=i+1;r.querySelector('[data-item-name]')?.setAttribute('aria-label',`Tên dịch vụ con ${n}`);r.querySelector('[data-item-price]')?.setAttribute('aria-label',`Giá dịch vụ con ${n} (VND)`);r.querySelector('[data-action="item-del"]')?.setAttribute('aria-label',`Xóa dịch vụ con ${n}`)})}
function updateItemSum(){
 const out=$('#item-sum');if(!out)return;
 let sum=0,count=0;for(const r of itemRowsEl()){const m=Svc.parseMoney(r.querySelector('[data-item-price]')?.value);if(m.ok&&m.value!==''){sum+=m.value;count++}}
 const t=Svc.parseMoney($('#f-total')?.value);
 out.textContent=count?`Tổng các dịch vụ con: ${currency(sum)}${t.ok&&t.value!==''&&t.value!==sum?' (khác Giá tiền tổng đã nhập)':''}`:'Chưa có giá dịch vụ con nào.';
}
function addItemRow(){const list=$('#item-list');if(!list||!list.insertAdjacentHTML)return;list.insertAdjacentHTML('beforeend',itemRow({},itemRowsEl().length+1));renumberItems();list.lastElementChild?.querySelector('[data-item-name]')?.focus();updateItemSum()}
function delItemRow(el){
 const row=el.closest?.('[data-item-row]');if(!row)return;
 const near=row.nextElementSibling||row.previousElementSibling;row.remove();renumberItems();updateItemSum();
 (near?.querySelector('[data-item-name]')||$('[data-action="item-add"]'))?.focus();
}
/* Dòng dịch vụ con đọc thẳng từ DOM của form (readForm bỏ ô trùng tên): [{id, name, price}] theo thứ tự trên màn hình. */
const readItemRows=f=>Array.from(f.querySelectorAll?f.querySelectorAll('[data-item-row]'):[]).map(r=>({id:r.dataset?.id||'',name:r.querySelector('[data-item-name]')?.value??'',price:r.querySelector('[data-item-price]')?.value??''}));
function submitServiceType(oldId,data){
 const name=String(data.name||'').trim();if(!name)throw soft('Hãy nhập tên dịch vụ.');
 const note=nl(data.note);let t;
 if(oldId){
  t=state.serviceTypes.find(x=>x.id===oldId);
  if(!t)throw soft('Dịch vụ này đã bị xóa ở máy khác nên không lưu được. Nội dung bạn nhập vẫn còn ở đây; hãy đóng cửa sổ rồi thêm lại dịch vụ nếu cần.');
  t.name=name;t.note=note;
 }else{
  t={id:id(),name,note,order:Svc.nextOrder(state.serviceTypes)};state.serviceTypes.push(t);view.serviceTypeId=t.id;view.vendorSearch='';
  toast(`Đã thêm dịch vụ “${name}”.`);
 }
 return attrSel('stype-view',t.id);
}
function submitVendor(f,oldId,data){
 const name=String(data.name||'').trim();if(!name)throw soft('Hãy nhập tên đơn vị.');
 const prev=oldId?state.vendors.find(v=>v.id===oldId):null;
 if(oldId&&!prev)throw soft('Đơn vị này đã bị xóa ở máy khác nên không lưu được. Nội dung bạn nhập vẫn còn ở đây; hãy đóng cửa sổ rồi thêm lại đơn vị nếu cần.');
 const type=state.serviceTypes.find(t=>t.id===data.typeId);
 if(!type)throw soft('Dịch vụ đã chọn không còn nữa (có thể đã bị xóa ở máy khác). Hãy chọn dịch vụ khác ở ô Loại dịch vụ.');
 const total=Svc.parseMoney(data.total);if(!total.ok)throw soft('Giá tiền tổng không hợp lệ: chỉ nhập số từ 0 trở lên.');
 const rateText=String(data.rating??'').trim(),rating=SheetSchema.rating(rateText);
 if(rateText&&(rating===''||!/^\d([.,]\d)?$/.test(rateText)))throw soft('Đánh giá phải là số từ 1 đến 5, tối đa 1 chữ số thập phân (VD: 4,6).');
 const rawLink=String(data.link||'').trim();let link=rawLink;
 if(rawLink&&!(prev&&rawLink===prev.link)){const n=Svc.normalizeLink(rawLink);if(!n.safe)throw soft('Link không hợp lệ: chỉ nhận địa chỉ http:// hoặc https://.');link=n.url}
 const parsed=[];
 readItemRows(f).forEach((r,i)=>{
  const {items,errors}=Svc.parseItemRows([r]);
  if(errors.length){const field=errors[0].field==='price'?'[data-item-price]':'[data-item-name]';f.querySelectorAll?.('[data-item-row]')[i]?.querySelector(field)?.focus();throw soft(errors[0].message.replace(/^Dòng \d+/,`Dịch vụ con ${i+1}`))}
  if(items[0])parsed.push({id:r.id,...items[0]});
 });
 const fields={name,address:String(data.address||'').trim(),phone:String(data.phone||'').trim(),link,total:total.value,rating,note:nl(data.note)};
 const moved=!!prev&&prev.typeId!==type.id;let v;
 if(prev){v=prev;const order=moved?Svc.nextOrder(state.vendors,'typeId',type.id):prev.order;Object.assign(v,fields,{typeId:type.id,order});if(moved)v.chosen=false}
 else{v={id:id(),typeId:type.id,...fields,chosen:false,order:Svc.nextOrder(state.vendors,'typeId',type.id)};state.vendors.push(v)}
 // Dòng con: giữ ID cũ (sửa không đổi gì thì không sinh lệnh), dòng mới lấy order sau cùng, dòng bị bỏ khỏi popup thì xóa.
 const known=new Map(state.vendorItems.filter(i=>i.vendorId===v.id).map(i=>[i.id,i]));let ord=Svc.nextOrder(state.vendorItems,'vendorId',v.id);
 const next=parsed.map(p=>{const o=p.id&&known.get(p.id);return o?{...o,name:p.name,price:p.price}:{id:id(),vendorId:v.id,name:p.name,price:p.price,order:ord++}});
 state.vendorItems=[...state.vendorItems.filter(i=>i.vendorId!==v.id),...next];
 if(!prev||moved){if(view.serviceTypeId!==type.id)view.vendorSearch='';view.serviceTypeId=type.id}
 if(!prev)view.vendorSearch='';
 if(moved)toast(`Đã chuyển “${name}” sang dịch vụ “${nameOf(type)}”. Đơn vị này được bỏ khỏi danh sách dự kiến chọn.`);
 else toast(prev?`Đã lưu đơn vị “${name}”.`:`Đã thêm đơn vị “${name}”.`);
 return attrSel('vendor-edit',v.id);
}
function deleteServiceType(tid){
 const t=state.serviceTypes.find(x=>x.id===tid);if(!t)return;
 const nm=nameOf(t),vs=state.vendors.filter(v=>v.typeId===tid),ids=new Set(vs.map(v=>v.id));
 if(!window.confirm(`Xóa dịch vụ "${nm}"?\n\nDịch vụ này sẽ mất khỏi danh sách.`))return;
 if(!window.confirm(vs.length?`Xóa luôn ${vs.length} đơn vị cung cấp của dịch vụ "${nm}" (kể cả các dịch vụ con và giá)?\n\nDữ liệu này bị xóa khỏi Google Sheets và không khôi phục được (trừ khi đã sao lưu JSON).`:`Dịch vụ "${nm}" chưa có đơn vị cung cấp nào. Xóa khỏi Google Sheets và không khôi phục được (trừ khi đã sao lưu JSON)?`))return;
 state.vendorItems=state.vendorItems.filter(i=>!ids.has(i.vendorId));state.vendors=state.vendors.filter(v=>v.typeId!==tid);state.serviceTypes=state.serviceTypes.filter(x=>x.id!==tid);
 update();toast(`Đã xóa dịch vụ "${nm}"${vs.length?` và ${vs.length} đơn vị cung cấp`:''}.`);
 focusSvc('[data-action="stype-view"][aria-pressed="true"]','[data-action="stype-new"]');
}
function deleteVendor(vid){
 const v=state.vendors.find(x=>x.id===vid);if(!v)return;
 const nm=nameOf(v),n=state.vendorItems.filter(i=>i.vendorId===vid).length,order=$$('[data-action="vendor-choose"]').map(b=>b.dataset.id),at=order.indexOf(vid),near=order[at+1]??order[at-1];
 if(!window.confirm(`Xóa đơn vị "${nm}"${n?` cùng ${n} dịch vụ con`:''}?\n\nDữ liệu này bị xóa khỏi Google Sheets và không khôi phục được (trừ khi đã sao lưu JSON).`))return;
 state.vendorItems=state.vendorItems.filter(i=>i.vendorId!==vid);state.vendors=state.vendors.filter(x=>x.id!==vid);
 update();toast(`Đã xóa đơn vị "${nm}".`);
 focusSvc(near&&attrSel('vendor-choose',near),'[data-action="vendor-new"]:not([disabled])');
}
function chooseVendor(vid){
 const v=state.vendors.find(x=>x.id===vid);if(!v)return;
 v.chosen=!v.chosen;update();toast(v.chosen?`Đã chọn “${nameOf(v)}” làm đơn vị dự kiến.`:`Đã bỏ chọn “${nameOf(v)}”.`);
 focusSvc(attrSel('vendor-choose',vid));
}
/* ---------------- Ghi/đọc dữ liệu và Excel ---------------- */
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
const stamp=()=>today().replaceAll('-','');
function exportJSON(){download(new Blob([JSON.stringify(state,null,2)],{type:'application/json;charset=utf-8'}),`wedding-backup-${stamp()}.json`);toast('Đã xuất bản sao lưu JSON.');}
function csvCell(v){const s=String(v??'');return /[";,\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s}
function exportCSV(rows,name){const csv='\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');download(new Blob([csv],{type:'text/csv;charset=utf-8'}),name);toast('Đã xuất tệp CSV (mở được bằng Excel).')}
function guestRows(){return[['Nhóm','Họ tên','Số điện thoại','Người đi cùng','Xác nhận','Đã đến','Bàn','Đã gửi thiệp','Ghi chú'],...state.guestGroups.flatMap(g=>g.guests.map(p=>[g.name,p.name,p.phone||'',Math.max(0,num(p.plus)),RSVP[p.rsvp]||RSVP.pending,checked(p),p.table||'',p.invited?'Đã gửi':'Chưa gửi',p.note||'']))]}
function scheduleRows(){return [['Ngày','Bắt đầu','Kết thúc','Sự kiện','Loại','Địa điểm','Phụ trách','Trạng thái','Ghi chú','Việc cần làm','Việc đã xong'],...state.schedule.map(x=>[x.date,x.start,x.end,x.title,x.kind,x.venue,x.owner,EVENT_STATES[x.status],x.notes,(x.tasks||[]).map(t=>t.title).join('; '),(x.tasks||[]).filter(t=>t.done).map(t=>t.title).join('; ')])]}
function todoRows(){return [['Công việc','Nhóm','Ưu tiên','Trạng thái','Hạn','Phụ trách','Ghi chú'],...state.todos.map(x=>[x.title,x.category,PRIORITIES[x.priority],TASK_STATES[x.status],x.due,x.assignee,x.notes])]}
function budgetRows(){return [['Khoản chi','Danh mục','Dự trù (VND)','Thực tế (VND)','Đã thanh toán (VND)','Còn nợ (VND)','Nhà cung cấp','Hạn','Ghi chú'],...state.budget.map(x=>[x.name,x.category,x.estimate,x.actual,x.paid,x.actual===''?'':Math.max(0,nonneg(x.actual)-nonneg(x.paid)),x.vendor,x.due,x.note])]}
const tableName=raw=>{const k=Seat.tableKey(raw);return k?Seat.tableLabel(declaredTable(k)?.code??String(raw).trim()):'Chưa xếp'};
function tableRows(){return [['Số bàn','Nhóm','Họ tên','Số người','Xác nhận','Đã đến'],...state.guestGroups.flatMap(g=>g.guests.filter(p=>p.rsvp!=='no').map(p=>[tableName(p.table),g.name,p.name,party(p),RSVP[p.rsvp]||RSVP.pending,checked(p)]))]}
const {excelBlob,parseXLSX,readCSV}=window.WeddingXlsx;
function exportXLSX(rows,name){download(excelBlob(rows),name);toast('Đã xuất Excel XLSX.');}
/* Mã bàn cùng tableKey với bàn đã khai báo ('01' ~ '1') được ghi đúng mã bàn đó. */
const canonTable=raw=>declaredTable(Seat.tableKey(raw))?.code??raw;
function importGuestRows(rows,defaultGroupId){
 if(!Array.isArray(rows)||!rows.length)throw Error('File không có dòng dữ liệu.');
 const normalize=v=>String(v||'').toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]/g,'');
 const keys=['nhom','hoten','sodienthoai','nguo dicung','nguoidicung','xacnhan','daden','ban','daguithiep','ghichu'];
 const heads=rows[0].map(normalize);const header=heads.some(x=>['nhom','hoten','ten','hotenkhach','khachmoi','sodienthoai','sdt'].includes(x));const data=header?rows.slice(1):rows;
 const idx=(...variants)=>heads.findIndex(h=>variants.includes(h));
 const at=(r,k,defaultV='')=>k<0?defaultV:String(r[k]??defaultV).trim();
 const nameIdx=idx('hoten','hotenkhach','khachmoi','ten','tenkhach');const groupIdx=idx('nhom','nhomkhach','nhomkhachmoi');const phoneIdx=idx('sodienthoai','sdt','dienthoai','phone');const plusIdx=idx('nguoidicung','songuoidicung','dikem','plus');const rsvpIdx=idx('xacnhan','trangthai','phanhoi','rsvp');const arrivedIdx=idx('daden','sodaden','checkin');const tableIdx=idx('ban','soban','banan');const invitedIdx=idx('daguithiep','guithiep');const notesIdx=idx('ghichu','note','notes');
 let count=0;for(const r of data){const name=at(r,header?(nameIdx>=0?nameIdx:0):0);if(!name)continue;
  let group=state.guestGroups.find(g=>g.id===defaultGroupId)||state.guestGroups[0];const groupName=at(r,groupIdx);if(groupName){group=state.guestGroups.find(g=>normalize(g.name)===normalize(groupName));if(!group){group={id:id(),name:groupName,guests:[]};state.guestGroups.push(group)}}
  const raw=at(r,rsvpIdx);const s=normalize(raw);const rsvp=['yes','se den','seden','dongy','xacnhan','co','yesconfirmed'].includes(s)?'yes':['no','khongden','tuchoi','khong'].includes(s)?'no':['maybe','dangcannhac','chac'].includes(s)?'maybe':['pending','yes','no','maybe'].includes(raw)?raw:'pending';
  const p={id:id(),name,phone:at(r,phoneIdx),plus:Math.max(0,Math.floor(nonneg(at(r,plusIdx)))),rsvp,checkedCount:Math.max(0,Math.floor(nonneg(at(r,arrivedIdx)))),table:canonTable(at(r,tableIdx)),invited:/^(da|yes|true|1)/.test(normalize(at(r,invitedIdx))),note:at(r,notesIdx)};p.checkedCount=Math.min(p.checkedCount,party(p));group.guests.push(p);count++;
 }
 if(!count)throw Error('Không tìm thấy dòng tên khách hợp lệ.');return count;
}
/* ---------------- Mẫu ban đầu (chỉ nạp khi người dùng chọn) ---------------- */
function seedSchedule(){
 if(!state.meta.weddingDate){toast('Hãy lưu ngày cưới trước khi thêm lịch ngày cưới mẫu.',true);return}
 const templates=scheduleTemplate(state.meta.weddingDate);
 const existing=new Set(state.schedule.map(x=>`${x.date}|${x.title}`));
 const additions=templates.filter(x=>!existing.has(`${x.date}|${x.title}`));
 if(!additions.length){toast('Lịch trình đã có đủ mốc mẫu.');return;}
 if(state.schedule.length&&!window.confirm(`Bổ sung ${additions.length} mốc chưa có vào lịch hiện tại?`))return;
 state.schedule.push(...additions);view.scheduleDate='all';update();toast(`Đã thêm ${additions.length} mốc vào tab Lịch trình.`);
}
function seedTodo(){
 const templates=todoTemplate(state.meta.weddingDate);
 const existing=new Set(state.todos.map(x=>x.title));
 const additions=templates.filter(x=>!existing.has(x.title));
 if(!additions.length){toast('To-do đã có đủ các mục công việc mẫu.');return;}
 if(state.todos.length&&!window.confirm(`Bổ sung ${additions.length} công việc còn thiếu?`))return;
 state.todos.push(...additions);update();toast(`Đã thêm ${additions.length} việc chính vào tab To-do.`);
}
function seedTodoExtended(){
 const templates=todoTemplate(state.meta.weddingDate,true),existing=new Set(state.todos.map(x=>x.title));
 const additions=templates.filter(x=>!existing.has(x.title));
 if(!additions.length){toast('Danh sách đã có đủ công việc chi tiết.');return;}
 if(!window.confirm(`Thêm ${additions.length} đầu việc chi tiết tham khảo? Các việc gốc được giữ nguyên.`))return;
 state.todos.push(...additions);update();toast(`Đã thêm ${additions.length} việc chi tiết vào tab To-do.`);
}
function seedBudget(){
 const rows=[['Tiệc cưới (dự tính 20 mâm)','Nhà hàng & tiệc cưới',80000000],['Trang trí sân khấu & backdrop','Trang trí & hoa',12000000],['Ảnh cưới / phim cưới','Chụp ảnh & quay phim',18000000],['Váy cưới, áo dài, vest','Trang phục',16000000],['Nhẫn cưới','Nhẫn cưới & lễ vật',20000000],['Lễ vật / mâm quả','Nhẫn cưới & lễ vật',10000000],['Thiệp cưới','Thiệp & quà tặng',3000000],['Quà cảm ơn','Thiệp & quà tặng',5000000],['MC & âm thanh','MC & âm thanh',7000000],['Xe cưới và đi lại','Di chuyển',5000000],['Dự phòng phát sinh','Khác',10000000]];
 const existing=new Set(state.budget.map(x=>x.name)),additions=rows.filter(([name])=>!existing.has(name));
 if(!additions.length){toast('Ngân sách đã có đủ khoản chi mẫu.');return}
 if(state.budget.length&&!window.confirm(`Thêm ${additions.length} khoản chi mẫu chưa có vào ngân sách?`))return;
 state.budget.push(...additions.map(([name,category,estimate])=>({id:id(),name,category,estimate,actual:0,paid:0,vendor:'',due:'',note:'Giá minh họa, không phải báo giá hiện hành.'})));update();toast(`Đã thêm ${additions.length} khoản chi mẫu vào tab Ngân sách. Giá chỉ để minh họa.`);
}
/* ---------------- Event delegation ---------------- */
function getActElement(ev){return ev.target.closest('[data-action]')}
/* Chặn thêm trùng: bộ gõ tiếng Việt (EVKey, OpenKey…) có thể gửi Enter lần hai, đưa lại đúng tên vừa thêm vào ô mới.
 * Cùng nhóm, cùng tên trong khoảng này thì bỏ qua và xóa ô; gõ tay không thể thêm hai khách trùng tên nhanh như vậy. */
const QUICK_REPEAT_MS=600;let lastQuick={group:'',name:'',at:0};
function doQuick(groupId){
 const input=$(`input[data-action="quick-guest"][data-group="${CSS.escape(groupId)}"]`),person=parseGuestLine(input?.value);
 if(!person){toast('Nhập tên khách trước khi thêm.',true);input?.focus();return}
 const g=state.guestGroups.find(x=>x.id===groupId);if(!g)return;
 const now=Date.now();
 if(lastQuick.group===groupId&&lastQuick.name===person.name&&now-lastQuick.at<QUICK_REPEAT_MS){if(input)input.value='';return}
 lastQuick={group:groupId,name:person.name,at:now};
 g.guests.push(person);update();const again=$(`input[data-action="quick-guest"][data-group="${CSS.escape(groupId)}"]`);again?.focus();toast(`Đã thêm ${person.name}.`);
}
function removePrompt(thing){return window.confirm(`Bạn chắc chắn muốn xóa ${thing}? Hành động không thể hoàn tác (trừ khi đã sao lưu JSON).`)}
/* Một lần tải Sheet tại một thời điểm: gọi lại trong lúc đang tải (có mạng lại, quay lại trang, bấm Thử lại) dùng chung lần đang chạy. */
let sheetLoading=null;
function startSheet(){
 if(syncRole!=='leader'){followerToast();return Promise.resolve()}
 if(!sheetLoading)sheetLoading=loadSheet().finally(()=>{sheetLoading=null});
 return sheetLoading;
}
/* Mở tab web (hoặc khởi động): chỉ tải nhóm tab Sheet của tab đó. Có dữ liệu trên máy thì đã hiện sẵn, bản mới thay vào khi về.
 * Tab vừa tải chưa quá 30 giây thì không tải lại; Code.gs cũ (legacy) đã trả đủ 14 tab nên cũng không tải lại. */
function openTabData(tab=view.tab){
 if(syncRole!=='leader'||!sheetStore.configured())return Promise.resolve();
 const names=TabData.tabsFor(tab);
 if(sheetStore.isFresh(names,FRESH_MS)||(sheetStore.legacy&&sheetStore.isLoaded(names))){loadAlerts();return Promise.resolve()}
 const hadError=!!tabErrors[tab];delete tabErrors[tab];
 if(hadError&&view.tab===tab&&tabsMissing(tab))render();
 pendingTabs.set(tab,(pendingTabs.get(tab)||0)+1);
 const done=()=>{const n=(pendingTabs.get(tab)||1)-1;if(n)pendingTabs.set(tab,n);else pendingTabs.delete(tab)};
 // request() bị yêu cầu mới hơn thay thì resolve(null): bỏ qua. Lỗi: báo ở dòng trạng thái; chưa có dữ liệu thì khung lỗi kèm Thử lại.
 return sheetStore.request(names).then(done,ex=>{
  done();const message=ex?.message||'Không thể tải Google Sheets.';
  tabErrors[tab]=message;setSyncStatus(message,true);
  if(view.tab===tab&&tabsMissing(tab))render();
 }).then(()=>{if(view.tab!==tab&&!pendingTabs.has(view.tab))return openTabData(view.tab);loadAlerts()});   // người dùng đã sang tab khác trong lúc chờ
}
/* Cảnh báo sự kiện hiện ở mọi tab nên cần dữ liệu Lịch trình: tab đang mở tải xong rồi mới tải ngầm, một lần mỗi lần mở web (lỗi thì thử lại ở lần
 * mở tab sau). Chờ một nhịp để người dùng chuyển tab liên tiếp thì tab họ mở được tải trước. */
function loadAlerts(){
 const missing=()=>TabData.withFamily(['Lịch trình']).filter(t=>!sheetStore.isLoaded([t]));
 if(alertsLoad||syncRole!=='leader'||!sheetStore.connected||!missing().length)return;
 alertsLoad='waiting';
 setTimeout(()=>{
  if(pendingTabs.size||syncRole!=='leader'||!missing().length){alertsLoad='';return}   // đang tải tab khác: tải xong sẽ gọi lại
  alertsLoad='loading';
  sheetStore.load(missing()).catch(ex=>setSyncStatus(`Chưa cập nhật được Lịch trình cho cảnh báo sự kiện. ${ex?.message||''}`.trim(),true)).finally(()=>{alertsLoad=''});
 },ALERTS_DELAY_MS);
}
async function loadSheet(){
 if(!sheetStore.configured()){setSyncStatus('Chỉ lưu trên máy · Chưa triển khai Apps Script',true);return}
 try{
  // Sheet là nguồn chuẩn: dữ liệu web = Sheet + thay đổi chờ gửi. Dữ liệu cũ trên máy khác Sheet được lưu thành bản sao (applyRemote).
  await openTabData(view.tab);
  if(sheetStore.connected){
   const notice=SheetStore.migrationNotice;SheetStore.migrationNotice=null;
   if(notice)toast(notice,true);
   await sheetStore.flush();
  }
 }finally{if(restoreScroll!=null&&Math.abs((window.scrollY||0)-scrolledTo)<2)applyScroll();restoreScroll=null}
}
async function reloadSheet(){
 if(syncRole!=='leader'){followerToast();return}
 try{
  if(!sheetStore.connected){await startSheet();return}
  if(sheetStore.busy){toast('Đang đồng bộ. Vui lòng thử lại sau.',true);return}
  const n=sheetStore.pendingCount();
  if(!window.confirm(`Tải dữ liệu mới nhất từ Google Sheets?${n?` ${n} thay đổi chưa gửi vẫn được giữ và gửi tiếp.`:''} Dữ liệu trên máy được lưu thành bản sao trong Cài đặt.`))return;
  // Đang tải: khóa nút và báo bận (aria-busy) để không bấm lặp và trình đọc màn hình biết đang chờ.
  const trigger=$('#modal-root [data-action="reload-sheet"]'),label=trigger?.innerHTML;
  if(trigger){trigger.disabled=true;trigger.setAttribute('aria-busy','true');trigger.innerHTML=ico('arrowDown')+' Đang tải…'}
  try{
   const remote=await sheetStore.connect();
   if(rowsDiffer(remote))backup('Trước khi tải từ Sheets');
   state=normalizeState(remote);cached=new Set(ALL_TABS);for(const k of Object.keys(tabErrors))delete tabErrors[k];view.scheduleDate='all';update(false);closeModal();toast('Đã tải dữ liệu mới nhất.');
   sheetStore.flush();
  }finally{if(trigger?.isConnected){trigger.disabled=false;trigger.removeAttribute('aria-busy');trigger.innerHTML=label}}
 }catch(ex){setSyncStatus(ex.message||'Không thể tải dữ liệu.',true);toast(ex.message||'Không thể tải dữ liệu.',true)}
}
function discardPending(){
 if(syncRole!=='leader'){followerToast();return}
 const n=sheetStore.pendingCount();
 if(!n){toast('Không có thay đổi nào chờ gửi.');return}
 if(sheetStore.busy){toast('Đang đồng bộ. Vui lòng thử lại sau.',true);return}
 if(!window.confirm(`Bỏ ${n} thay đổi chưa gửi lên Google Sheets? Dữ liệu trên web trở về bản trên Sheet; dữ liệu hiện tại được lưu thành bản sao trong Cài đặt.`))return;
 backup('Trước khi bỏ thay đổi chưa gửi');
 // Lệnh bị bỏ thuộc tab chưa tải trong phiên: dữ liệu máy của tab đó đã chứa thay đổi vừa bỏ nên phải tải lại từ Sheet, không được hiện lại nó.
 const dropped=TabData.withFamily(sheetStore.ops().map(op=>op.tab));
 sheetStore.discardPending();
 if(sheetStore.connected){state=normalizeState(sheetStore.view());update(false)}
 const reload=sheetStore.configured()?dropped.filter(t=>!sheetStore.isLoaded([t])):[];
 if(reload.length){
  reload.forEach(t=>cached.delete(t));persist();render();
  sheetStore.load(reload).catch(ex=>{   // không tải được: tab đó giữ trạng thái chưa tải, hiện khung lỗi kèm Thử lại
   const message=ex?.message||'Không thể tải Google Sheets.';setSyncStatus(message,true);
   for(const v of TABS)if(TabData.tabsFor(v).some(t=>reload.includes(t)))tabErrors[v]=message;
   render();
  });
 }
 closeModal();toast('Đã bỏ các thay đổi chưa gửi.');
}
function handleAction(act,el){
 const targetId=el.dataset.id,groupId=el.dataset.group;
 switch(act){
  case 'tab':view.tab=el.dataset.key;view.menu=false;render();window.scrollTo({top:0,behavior:'smooth'});openTabData(view.tab);if(syncRole==='follower'&&tabsMissing(view.tab))requestLoad(TabData.tabsFor(view.tab));break;
  case 'retry-tab':if(syncRole!=='leader'){requestLoad(TabData.tabsFor(view.tab));followerToast()}else openTabData(view.tab);break;
  case 'wedding-info':openWeddingInfo();break;
  case 'retry-sheet':if(syncRole!=='leader')followerToast();else if(sheetStore.connected)sheetStore.retryNow();else startSheet();break;
  case 'restore-backup':{const at=el.dataset.at;withTabs(ALL_TABS,()=>restoreBackup(targetId,at),el,'restore-backup:'+targetId);break}
  case 'reload-sheet':reloadSheet();break;
  case 'add-missing-backup':{const at=el.dataset.at;withTabs(ALL_TABS,()=>addMissingFromBackup(targetId,at),el,'add-missing-backup:'+targetId);break}
  case 'discard-pending':discardPending();break;
  case 'settings':openSettings();break;
  case 'restaurant-save':saveRestaurantDraft();break;
  case 'rest-side':{if(!Rest.SIDES[el.dataset.side])break;view.restaurantSide=el.dataset.side;view.restaurantId='';view.restGroup='all';render();$('[data-action="rest-side"][aria-selected="true"]')?.focus();break}
  case 'rest-view':view.restaurantId=targetId;view.restGroup='all';render();$(`[data-action="rest-view"][data-id="${CSS.escape(targetId)}"]`)?.focus();break;
  case 'rest-new':if(Rest.canAdd(restaurantDraft().restaurants,view.restaurantSide))openRestaurant();else toast(`Đã đủ ${Rest.MAX_PER_SIDE} nhà hàng tham khảo cho ${Rest.SIDES[view.restaurantSide]}.`,true);break;
  case 'rest-edit':openRestaurant(view.restaurantId);break;
  case 'rest-choose':{const r=restaurantDraft().restaurants.find(x=>x.id===view.restaurantId);if(!r)break;editDraft(d=>Rest.choose(d,r.id));toast(r.chosen?'Đã bỏ chốt nhà hàng.':`Đã chốt “${r.name}” cho ${Rest.SIDES[r.side]}.`);$('[data-action="rest-choose"]')?.focus();break}
  case 'rest-delete':{const r=restaurantDraft().restaurants.find(x=>x.id===view.restaurantId);if(!r)break;const n=restaurantDraft().restaurantServices.filter(s=>s.restaurantId===r.id).length;
   if(removePrompt(`nhà hàng "${r.name}"${n?` cùng cả ${n} dịch vụ của nó`:''} khỏi bản nháp`)){view.restaurantId='';editDraft(d=>({restaurants:d.restaurants.filter(x=>x.id!==r.id),restaurantServices:d.restaurantServices.filter(s=>s.restaurantId!==r.id)}))}break}
  case 'svc-new':if(view.restaurantId)openService(view.restaurantId);break;
  case 'svc-edit':openService(view.restaurantId,targetId);break;
  case 'svc-quick':if(view.restaurantId)openServiceQuick(view.restaurantId);break;
  case 'svc-toggle':{const s=restaurantDraft().restaurantServices.find(x=>x.id===targetId);if(s)setSvcSelected(targetId,!s.selected);break}
  case 'svc-delete':{const s=restaurantDraft().restaurantServices.find(x=>x.id===targetId);
   // Hỏi lại và nói rõ: dữ liệu của dịch vụ mất luôn khi Lưu; trước khi Lưu chỉ lấy lại được bằng Bỏ nháp (bỏ mọi thay đổi chưa lưu).
   if(s&&window.confirm(`Xóa dịch vụ "${s.name||'Chưa đặt tên'}"${s.selected?' (đang nằm trong Dịch vụ chốt sử dụng)':''}?\n\nToàn bộ dữ liệu của dịch vụ này (đơn giá, đơn vị, số lượng, ghi chú) sẽ mất luôn. Khi bấm "Lưu dịch vụ nhà hàng", dịch vụ cũng bị xóa khỏi Google Sheets và không lấy lại được.\n\nTrước khi Lưu, bấm "Bỏ nháp" sẽ lấy lại dịch vụ này nhưng cũng bỏ mọi thay đổi chưa lưu khác.`)){const ids=$$('[data-svc]').map(c=>c.dataset.svc),i=ids.indexOf(targetId),near=ids[i+1]??ids[i-1];
   editDraft(d=>({...d,restaurantServices:d.restaurantServices.filter(x=>x.id!==targetId)}));
   toast(`Đã xóa dịch vụ "${s.name||'Chưa đặt tên'}" khỏi bản nháp. Bấm "Lưu dịch vụ nhà hàng" để xóa hẳn trên Google Sheets.`);
   ($(near?`[data-action="svc-toggle"][data-id="${CSS.escape(near)}"]`:'[data-action="svc-new"]')||$('[data-action="svc-new"]'))?.focus()}break}
  case 'restaurant-discard':discardRestaurantDraft();break;
  case 'stype-view':if(state.serviceTypes.some(t=>t.id===targetId)){if(view.serviceTypeId!==targetId)view.vendorSearch='';view.serviceTypeId=targetId;render();focusSvc(attrSel('stype-view',targetId))}break;
  case 'stype-new':openServiceType();break;
  case 'stype-edit':openServiceType(targetId);break;
  case 'stype-delete':deleteServiceType(targetId);break;
  case 'vendor-new':openVendor();break;
  case 'vendor-edit':openVendor(targetId);break;
  case 'vendor-delete':deleteVendor(targetId);break;
  case 'vendor-choose':chooseVendor(targetId);break;
  case 'vendor-clear-search':view.vendorSearch='';render();focusSvc('[data-filter="vendorSearch"]','[data-action="vendor-new"]');break;
  case 'item-add':addItemRow();break;
  case 'item-del':delItemRow(el);break;
  case 'budget-target':openBudgetTarget();break;
  case 'close-modal':closeModal();break;
  case 'new-schedule':openSchedule();break;
  case 'day-names':openDayNames();break;
  case 'edit-schedule':openSchedule(targetId);break;
  case 'delete-schedule':if(removePrompt('mốc lịch trình này')){state.schedule=state.schedule.filter(x=>x.id!==targetId);update()}break;
  case 'select-schedule-day':view.scheduleDate=el.dataset.date;render();break;
  case 'complete-schedule':{const x=findById(state.schedule,targetId);if(x){x.status=x.status==='done'?'planned':'done';update()}break;}
  case 'new-todo':openTodo();break;
  case 'edit-todo':openTodo(targetId);break;
  case 'toggle-todo':{const x=findById(state.todos,targetId);if(x){x.status=el.checked?'done':'open';update()}break;}
  case 'delete-todo':if(removePrompt('công việc này')){state.todos=state.todos.filter(x=>x.id!==targetId);update()}break;
  case 'progress-todo':{const x=findById(state.todos,targetId);if(x){x.status=x.status==='doing'?'open':'doing';update();toast(x.status==='doing'?'Đã chuyển sang đang làm.':'Đã chuyển về chưa làm.');$(`[data-action="progress-todo"][data-id="${CSS.escape(targetId)}"]`)?.focus()}break;}
  case 'complete-todo':{const x=findById(state.todos,targetId);if(x){x.status=x.status==='done'?'open':'done';update();toast(x.status==='done'?'Đã đánh dấu hoàn thành.':'Đã chuyển về chưa hoàn thành.');$(`[data-action="complete-todo"][data-id="${CSS.escape(targetId)}"]`)?.focus()}break;}
  case 'new-budget':openBudget();break;
  case 'edit-budget':openBudget(targetId);break;
  case 'delete-budget':if(removePrompt('khoản chi này')){state.budget=state.budget.filter(x=>x.id!==targetId);update()}break;
  case 'new-group':openNewGroup();break;
  case 'delete-group':{const g=findById(state.guestGroups,targetId);if(g&&removePrompt(`nhóm "${g.name}" cùng ${g.guests.length} khách`)){state.guestGroups=state.guestGroups.filter(x=>x.id!==targetId);update()}break;}
  case 'move-group':{const idx=state.guestGroups.findIndex(g=>g.id===targetId),next=idx+Number(el.dataset.dir);if(idx>=0&&next>=0&&next<state.guestGroups.length){[state.guestGroups[idx],state.guestGroups[next]]=[state.guestGroups[next],state.guestGroups[idx]];update()}break;}
  case 'quick-guest-button':doQuick(groupId);break;
  case 'edit-guest':openGuest(groupId,targetId);break;
  case 'delete-guest':if(removePrompt('khách mời này')){const g=findById(state.guestGroups,groupId);if(g){g.guests=g.guests.filter(p=>p.id!==targetId);update()}}break;
  case 'checkin-guest':{const {guest}=findGuest(groupId,targetId);if(guest){if(guest.rsvp==='no'){toast('Hãy đổi xác nhận tham dự trước khi điểm danh.',true);break}guest.checkedCount=checked(guest)?0:party(guest);update();toast(guest.checkedCount?'Đã ghi nhận khách đến.':'Đã hủy điểm danh.')}break;}
  case 'bulk-guests':if(!state.guestGroups.length){openNewGroup()}else openBulkGuests();break;
  case 'toggle-invited':{const {guest}=findGuest(groupId,targetId);if(guest){guest.invited=!guest.invited;update()}break}
  case 'invite-group':{const g=findById(state.guestGroups,targetId);if(g){const todo=g.guests.filter(p=>!p.invited&&p.rsvp!=='no');if(!todo.length){toast('Cả nhóm đã được đánh dấu gửi thiệp.');break}if(!window.confirm(`Đánh dấu ${todo.length} khách trong “${g.name}” là đã gửi thiệp?`))break;todo.forEach(p=>p.invited=true);update();toast(`Đã đánh dấu ${todo.length} khách đã gửi thiệp.`)}break}
  case 'new-table':openTable();break;
  case 'edit-table':openTable(targetId);break;
  case 'tables-bulk':openTablesBulk();break;
  case 'delete-table':{const t=findById(state.tables,targetId);if(!t)break;const key=Seat.tableKey(t.code),twin=sameKeyTable(t),seated=key&&!twin?tableGuests(key):[],people=seated.reduce((s,p)=>s+party(p),0);
   // Còn bàn khác cùng mã ('1' và '01'): khách mang mã này thuộc bàn đó, không đưa về Chưa xếp.
   if(!window.confirm(twin?`Xóa ${Seat.tableLabel(t.code)}? ${Seat.tableLabel(twin.code)} cùng mã nên khách đang ghi mã này vẫn ngồi ${Seat.tableLabel(twin.code)}. Khách không bị xóa.`:`Xóa ${Seat.tableLabel(t.code)}? ${seated.length} khách (${people} người) đang ngồi bàn này sẽ về “Chưa xếp”. Khách không bị xóa.`))break;
   if(key&&!twin)for(const g of state.guestGroups)for(const p of g.guests)if(Seat.tableKey(p.table)===key)p.table='';
   state.tables=state.tables.filter(x=>x.id!==targetId);update();break;}
  case 'move-table':{const idx=state.tables.findIndex(t=>t.id===targetId),next=idx+Number(el.dataset.dir);if(idx>=0&&next>=0&&next<state.tables.length){[state.tables[idx],state.tables[next]]=[state.tables[next],state.tables[idx]];update()}break;}
  case 'tables-from-codes':{if(state.tables.length)break;const codes=[...usedCodes()].map(([key,code])=>({key,code})),isNum=c=>/^\d+$/.test(c.key);
   const sorted=[...codes.filter(isNum).sort((a,b)=>Number(a.key)-Number(b.key)),...codes.filter(c=>!isNum(c)).sort((a,b)=>a.key.localeCompare(b.key))];
   if(!sorted.length)break;state.tables.push(...sorted.map(c=>({id:id(),code:c.code,capacity:'',side:'chung',location:'',note:''})));update();toast(`Đã tạo ${sorted.length} bàn từ mã đang dùng.`);break;}
  case 'declare-table':{const key=el.dataset.key,code=usedCodes().get(key);if(!code||state.tables.some(t=>Seat.tableKey(t.code)===key))break;state.tables.push({id:id(),code,capacity:'',side:'chung',location:'',note:''});update();break;}
  case 'note-tag':{const ta=$('#editor-form [name="note"]');if(!ta)break;ta.value=Seat.toggleTag(ta.value,el.dataset.tag);syncTagButtons();break;}
  case 'guest-mode':view.guestMode=el.dataset.mode;view.seatPick=null;render();break;
  case 'seat-pick':{const r={groupId,id:targetId};view.seatPick=samePick(r,view.seatPick)?null:r;render();focusSeatGuest(groupId,targetId);break;}
  case 'seat-place':seatPlace(el.dataset.key);break;
  case 'seat-clear':seatClear(groupId,targetId);break;
  case 'seat-cancel':{const p=view.seatPick;view.seatPick=null;render();if(p)focusSeatGuest(p.groupId,p.id);break;}
  case 'seed-schedule':withTabs(TabData.tabsFor('schedule'),seedSchedule,el,act);break;
  case 'seed-todo':withTabs(TabData.tabsFor('todo'),seedTodo,el,act);break;
  case 'seed-todo-extended':withTabs(TabData.tabsFor('todo'),seedTodoExtended,el,act);break;
  case 'seed-budget':withTabs(TabData.tabsFor('budget'),seedBudget,el,act);break;
  case 'export-json':exportWithTabs(el);break;
  case 'import-json':openImportJSON();break;
  case 'export-guests-xlsx':exportXLSX(guestRows(),`danh-sach-khach-moi-${stamp()}.xlsx`);break;
  case 'import-excel':if(!state.guestGroups.length){openNewGroup()}else openImportExcel();break;
  case 'export-schedule-csv':exportXLSX(scheduleRows(),`lich-trinh-${stamp()}.xlsx`);break;
  case 'export-todo-csv':exportXLSX(todoRows(),`cong-viec-${stamp()}.xlsx`);break;
  case 'export-budget-csv':exportXLSX(budgetRows(),`ngan-sach-${stamp()}.xlsx`);break;
  case 'export-tables-csv':exportCSV(tableRows(),`so-do-ban-${stamp()}.csv`);break;
 }
}
function restoreFocus(el,filterName,pos){const next=$(`[data-filter="${filterName}"]`);if(!next)return;next.focus();if(next.setSelectionRange&&typeof pos==='number'){next.setSelectionRange(pos,pos)}}
document.addEventListener('click',ev=>{
 const el=getActElement(ev);
 if(el){if(el.type==='checkbox')return;handleAction(el.dataset.action,el);return}
 if(ev.target.matches('.modal-backdrop'))closeModal();
});
document.addEventListener('change',ev=>{
 const t=ev.target;
 if(t.matches('[data-filter]')){if(t.type==='search'&&view[t.dataset.filter]===t.value)return;view[t.dataset.filter]=t.value;render();if(t.dataset.filter==='vendorSort')restoreFocus(t,'vendorSort');return}
 if(t.dataset.action==='seat-change'){const {guest}=findGuest(t.dataset.group,t.dataset.id);if(guest){guest.table=t.value;update();$(`[data-action="seat-change"][data-group="${CSS.escape(t.dataset.group)}"][data-id="${CSS.escape(t.dataset.id)}"]`)?.focus()}return}
 if(t.dataset.action==='rsvp-change'){const {guest}=findGuest(t.dataset.group,t.dataset.id);if(guest){guest.rsvp=t.value;if(t.value==='no')guest.checkedCount=0;update()}return}
 if(t.dataset.action==='svc-qty'){const raw=String(t.value).trim(),n=Number(raw);if(raw!==''&&(!Number.isFinite(n)||n<0)){toast('Số lượng phải là số từ 0 trở lên.',true);render();return}
  const act=document.activeElement,keep=act&&act.dataset&&act.dataset.action&&act.dataset.id?`[data-action="${act.dataset.action}"][data-id="${CSS.escape(act.dataset.id)}"]`:'';   // giữ tiêu điểm đúng nơi người dùng đang ở (Tab sang ô khác thì không kéo lại)
  editDraft(d=>{const s=d.restaurantServices.find(x=>x.id===t.dataset.id);if(s)s.qty=raw===''?'':n;return d});if(keep)$(keep)?.focus();return}
 if(t.dataset.action==='toggle-todo'){handleAction('toggle-todo',t);return}
 if(t.dataset.action==='toggle-schedule-task'){const event=findById(state.schedule,t.dataset.event),task=event?.tasks?.find(x=>x.id===t.dataset.id);if(task){task.done=t.checked;update()}return}
 if(t.dataset.action==='rename-group'){const g=findById(state.guestGroups,t.dataset.id);if(g&&t.value.trim()){g.name=t.value.trim();update()}return}
});
document.addEventListener('input',ev=>{
 const t=ev.target;if(t.name==='note'&&modal)syncTagButtons();if(modal?.formType==='vendor'&&(t.name==='total'||t.matches?.('[data-item-price]')))updateItemSum();if(t.dataset.filter&&t.type==='search'){const pos=t.selectionStart;view[t.dataset.filter]=t.value;render();restoreFocus(t,t.dataset.filter,pos)}
});
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&modal){closeModal();return}
 if(ev.key==='Escape'&&view.seatPick){handleAction('seat-cancel',{dataset:{}});return}
 if(ev.target?.dataset?.action==='rest-side'&&['ArrowLeft','ArrowRight','Home','End'].includes(ev.key)){ev.preventDefault();const keys=Object.keys(Rest.SIDES),i=keys.indexOf(ev.target.dataset.side),next=ev.key==='Home'?0:ev.key==='End'?keys.length-1:(i+(ev.key==='ArrowRight'?1:-1)+keys.length)%keys.length;handleAction('rest-side',{dataset:{side:keys[next]}});return}
 // Enter lúc bộ gõ đang ghép chữ (isComposing, hoặc mã 229 trên Safari) chỉ để chốt chữ, chưa thêm khách.
 if(ev.key==='Enter'&&ev.target.dataset.action==='quick-guest'){if(ev.isComposing||ev.keyCode===229)return;ev.preventDefault();doQuick(ev.target.dataset.group)}
 if(ev.key==='Enter'&&ev.target.dataset.action==='rename-group'){ev.preventDefault();ev.target.blur()}
});
document.addEventListener('submit',ev=>{if(ev.target.id==='editor-form')submitForm(ev)});
document.addEventListener('focusin',ev=>fillSeatSelect(ev.target));
document.addEventListener('pointerdown',ev=>fillSeatSelect(ev.target),true);
/* Drag-and-drop nhóm khách, bên cạnh nút lên / xuống có sẵn */
let dragging=null;
document.addEventListener('dragstart',ev=>{const h=ev.target.closest('.drag-handle');if(!h)return;dragging=h.closest('.guest-group')?.dataset.group;ev.dataTransfer?.setData('text/plain',dragging||'');ev.dataTransfer&&(ev.dataTransfer.effectAllowed='move')});
document.addEventListener('dragover',ev=>{if(dragging&&ev.target.closest('.guest-group'))ev.preventDefault()});
document.addEventListener('drop',ev=>{const target=ev.target.closest('.guest-group')?.dataset.group;if(!target||!dragging||target===dragging)return;ev.preventDefault();const old=state.guestGroups.findIndex(g=>g.id===dragging),to=state.guestGroups.findIndex(g=>g.id===target);if(old<0||to<0)return;state.guestGroups.splice(to,0,...state.guestGroups.splice(old,1));dragging=null;update()});
document.addEventListener('dragend',()=>dragging=null);
/* Kéo thả khách vào thẻ bàn (hoặc về cột Chưa xếp): cách phụ, cùng hàm với seat-place / seat-clear. */
let seatDrag=null;
const seatDropTarget=ev=>seatDrag&&ev.target.closest?.('[data-seat-table],[data-seat-loose]');
const clearDropMarks=()=>$$('.drop-ok').forEach(x=>x.classList.remove('drop-ok'));
document.addEventListener('dragstart',ev=>{const g=ev.target.closest?.('[data-seat-guest]');if(!g)return;seatDrag={groupId:g.dataset.seatGroup,id:g.dataset.seatGuest};ev.dataTransfer?.setData('text/plain',g.dataset.seatGuest);ev.dataTransfer&&(ev.dataTransfer.effectAllowed='move')});
document.addEventListener('dragover',ev=>{const t=seatDropTarget(ev);if(!t)return;ev.preventDefault();if(!t.classList.contains('drop-ok')){clearDropMarks();t.classList.add('drop-ok')}});
document.addEventListener('drop',ev=>{const t=seatDropTarget(ev);if(!t)return;ev.preventDefault();const pick=seatDrag;seatDrag=null;clearDropMarks();if(t.hasAttribute('data-seat-loose'))seatClear(pick.groupId,pick.id);else if(t.dataset.seatTable)seatPlace(t.dataset.seatTable,pick)});
document.addEventListener('dragend',()=>{seatDrag=null;clearDropMarks()});
/* Kéo thẻ dịch vụ nhà hàng giữa Bảng giá và Dịch vụ chốt sử dụng: cách phụ, cùng hàm với nút Chọn / Bỏ chọn. */
let svcDrag=null;
const svcZone=ev=>svcDrag&&ev.target.closest?.('[data-rest-zone]');
document.addEventListener('dragstart',ev=>{const c=ev.target.closest?.('[data-svc]');if(!c)return;if(ev.target.matches?.('input,select,textarea')){ev.preventDefault();return}svcDrag=c.dataset.svc;ev.dataTransfer?.setData('text/plain',svcDrag);ev.dataTransfer&&(ev.dataTransfer.effectAllowed='move')});
document.addEventListener('dragover',ev=>{const z=svcZone(ev);if(!z)return;ev.preventDefault();if(!z.classList.contains('drop-ok')){clearDropMarks();z.classList.add('drop-ok')}});
document.addEventListener('drop',ev=>{const z=svcZone(ev);if(!z)return;ev.preventDefault();const dragged=svcDrag;svcDrag=null;clearDropMarks();setSvcSelected(dragged,z.dataset.restZone==='chosen')});
document.addEventListener('dragend',()=>{svcDrag=null});
document.addEventListener('drop',queueApply);document.addEventListener('dragend',queueApply);   // kéo thả xong thì áp dữ liệu hoãn
/* Ghép chữ (IME) và tiêu điểm ở ô đổi tên nhóm / select: hoãn thay dữ liệu; áp sau compositionend, sau change và sau focusout (change xử lý trước). */
document.addEventListener('compositionstart',()=>{composing=true},true);
document.addEventListener('compositionend',()=>{composing=false;setTimeout(queueApply,0)},true);
document.addEventListener('focusin',ev=>{const t=ev.target;holdUi=t?.dataset?.action==='rename-group'?{until:Infinity}:(t?.tagName==='SELECT'&&t.closest?.('#app'))?{until:Date.now()+10000}:null},true);
document.addEventListener('focusout',()=>{holdUi=null;composing=false;setTimeout(queueApply,0)},true);
document.addEventListener('change',()=>{if(holdUi){holdUi=null;queueApply()}});   // đổi tên nhóm: update() vừa gỡ ô nhập nên không có focusout để bỏ giữ
/* Nhớ cột Chưa xếp đang mở hay thu gọn (sự kiện toggle không nổi bọt nên bắt ở pha capture). */
document.addEventListener('toggle',ev=>{if(ev.target?.matches?.('[data-seat-loose]'))view.seatLooseClosed=!ev.target.open},true);
/* Nhiều tab: nhận dữ liệu tab khác ghi vào localStorage (không ghi lại, không sinh lệnh: lệnh đã nằm trong hàng đợi chung). */
window.addEventListener('storage',ev=>{
 if(ev.key===STATUS_KEY){if(syncRole==='follower')showFollowerStatus();return}
 if(ev.key===SheetStore.OPS_KEY||SheetStore.isInboxKey(ev.key)){if(syncRole==='leader')sheetStore.kick();return}
 if(ev.key===LOAD_REQ_KEY){if(syncRole==='leader'&&sheetStore.configured()&&ev.newValue!=null)serveLoadRequest(ev.newValue);return}
 if(ev.key!==KEY||ev.newValue==null)return;
 if(uiBusy()){deferRemote({storage:true,raw:ev.newValue});return}   // bản mới nhất của tab khác; lệnh của tab này được áp lại lúc áp
 if(applyStorage(ev.newValue))persist();   // bản tab phụ thiếu tab mà tab chính đã tải: ghi lại cho đủ (tab phụ không ghi lại nên không vòng lặp)
});
window.addEventListener('beforeunload',ev=>{if(restaurantDirty()||syncRole==='leader'&&sheetStore.configured()&&sheetStore.sendableCount()){ev.preventDefault();ev.returnValue=''}});
window.addEventListener('pagehide',()=>{if(syncRole==='leader')sheetStore.flushOnExit()});
/* Có mạng lại hoặc quay lại trang: đã tải Sheet thì gửi ngay hàng đợi; lần tải đầu thất bại thì tải lại. */
const resumeSync=()=>{if(syncRole!=='leader')return;if(sheetStore.connected){sheetStore.retryNow();if(sheetStore.configured()&&!sheetStore.isLoaded(TabData.tabsFor(view.tab)))openTabData(view.tab)}else if(sheetStore.configured())startSheet()};   // tab đang mở chưa tải được trong phiên thì tải lại
/* Trang mở qua nửa đêm: sang ngày mới thì dựng lại để số ngày còn lại và cảnh báo sự kiện đúng. Đang mở popup hay gõ dở thì đợi lượt sau. */
let shownDay=today();
const refreshDay=()=>{if(shownDay!==today()&&!uiBusy()){shownDay=today();renderKeepUi()}};
const watchDay=()=>{refreshDay();setTimeout(watchDay,60000)};
setTimeout(watchDay,60000);
window.addEventListener('online',resumeSync);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){refreshDay();resumeSync()}});
const becomeLeader=()=>{
 // Hàng đợi lệnh nằm trong localStorage, dùng chung: tab mới nhận việc đồng bộ gửi tiếp cả lệnh của tab trước và tab phụ.
 const wasFollower=syncRole==='follower';syncRole='leader';sheetStore=makeStore();
 if(wasFollower){localStatus();render()}
 startSheet();
};
const claimSync=()=>{
 if(syncRole==='leader'){startSheet();return}
 const hold=()=>new Promise(()=>{});   // giữ khóa đến khi đóng tab
 const fallback=()=>{if(syncRole!=='leader')becomeLeader()};   // khóa lỗi: đồng bộ như khi chỉ có một tab
 try{navigator.locks.request(SYNC_LOCK,{ifAvailable:true},lock=>{
  if(lock){becomeLeader();return hold()}
  // Lệnh tạo lúc chờ đã nằm trong hàng đợi chung: tab đang đồng bộ gửi.
  syncRole='follower';showFollowerStatus();render();if(tabsMissing(view.tab))requestLoad(TabData.tabsFor(view.tab));   // tab chính tải giúp
  navigator.locks.request(SYNC_LOCK,()=>{becomeLeader();return hold()}).catch(fallback);
 }).catch(fallback)}catch{fallback()}
};
/* Khởi động, ghi v2 để không nạp lại dữ liệu mẫu đã xóa khi tải lại. */
render();applyScroll();const scrolledTo=window.scrollY||0;persist();claimSync();
})();
