# Tải dữ liệu theo từng tab (thiết kế)

Ngày: 2026-12-16 · Trạng thái: đã duyệt ngày 2026-12-16

## 1. Mục đích

Người dùng muốn web nhanh hơn: đang ở tab nào thì chỉ tải dữ liệu của tab đó.

- Trên máy có sẵn dữ liệu của tab: hiện ngay, rồi tải bản mới từ Sheet một lần.
- Trên máy chưa có: tải thẳng từ Sheet.
- Áp dụng cho cả 6 tab. Được sửa web và Apps Script. **Không đụng dữ liệu trên Sheet**; dữ liệu cũ dùng tiếp bình thường.

## 2. Hiện trạng

| Chỗ | Hiện nay | Hệ quả |
|---|---|---|
| Mở trang (`loadSheet`, `app.js`) | Một `GET` đọc cả 14 tab Sheet | Chờ đủ 14 tab dù chỉ xem một |
| Trong lúc tải | `app.inert = true` khóa cả trang | Dữ liệu cũ đã hiện nhưng không bấm được |
| Mỗi lần lưu (`doPost`) | Ghi xong đọc lại cả 14 tab rồi trả về | Sửa một ô cũng phải chờ đọc hết |
| Đóng trang (`flushOnExit`) | Web không đọc phản hồi, Apps Script vẫn đọc 14 tab và giữ khóa | Mở lại trang ngay sau đó phải chờ khóa |

Chuyển tab hiện không gọi mạng. Apps Script có thời gian khởi động riêng mà ta không giảm được, nên số tab đọc giảm từ 14 xuống 2–4 **không** có nghĩa là nhanh hơn từng ấy lần. Chưa đo trên Sheet thật.

## 3. Tab web cần tab Sheet nào

`Cài đặt` luôn đi kèm (tên cô dâu chú rể, ngày cưới ở đầu trang, số người mỗi mâm).

| Tab web | Tab Sheet cần tải | Số tab | Lý do có tab chéo |
|---|---|---|---|
| Lịch trình | Cài đặt, Lịch trình, Checklist | 3 | |
| To-do | Cài đặt, Công việc | 2 | |
| Khách mời (gồm Xếp bàn) | Cài đặt, Nhóm khách, Khách mời, Bàn tiệc | 4 | |
| Ngân sách | Cài đặt, Ngân sách, Nhóm khách, Khách mời | 4 | Bình quân mỗi khách, mỗi mâm |
| Nhà hàng | Cài đặt, Nhà hàng, Dịch vụ nhà hàng, Bàn tiệc | 4 | Gợi ý số bàn |
| So sánh dịch vụ | Cài đặt, Loại dịch vụ, Đơn vị cung cấp, Chi tiết đơn vị | 4 | |

`Ràng buộc chỗ ngồi` chưa có giao diện nào dùng, nên chỉ đọc khi tải đủ 14 tab (mục 6).

Tab cha và tab con luôn tải cùng nhau. Nếu tải lẻ, `parse` báo lỗi "ID không tồn tại" hoặc bỏ mất dòng con.

## 4. Các cách đã cân nhắc

| Cách | Ưu | Nhược |
|---|---|---|
| **A. Tải đúng nhóm tab của tab đang mở (chọn)** | Đúng yêu cầu, ít dữ liệu nhất | Web phải phân biệt "chưa tải" với "trống" |
| B. Tải tab đang mở trước, rồi tải ngầm phần còn lại | Chuyển tab sau đó tức thì | Vẫn đọc đủ 14 tab, giữ khóa lâu hơn, trái yêu cầu |
| C. Cache 14 tab trong Apps Script | Web ít phải sửa | Sửa tay trên Sheet không hiện ngay; cache có giới hạn kích thước |

## 5. Hành vi

### Mở trang hoặc chuyển tab

| Dữ liệu tab trên máy | Người dùng thấy |
|---|---|
| Có | Nội dung cũ hiện ngay, bấm và sửa được. Dòng trạng thái ghi "Đang tải …". Có bản mới thì thay vào, giữ nguyên bộ lọc, ô đang gõ và vị trí cuộn |
| Chưa có | Khung "Đang tải dữ liệu …" ở thân trang (`aria-busy`), menu vẫn dùng được, chưa có nút thêm/sửa |
| Có, tải lỗi | Giữ nội dung cũ, dòng trạng thái báo lỗi |
| Chưa có, tải lỗi | Báo lỗi kèm nút **Thử lại**. Không hiện danh sách trống như thể Sheet không có gì |

- "Dữ liệu có sẵn" là bản lưu trong `localStorage` (khóa hiện tại), nên còn cả khi đóng trình duyệt.
- Mỗi lần người dùng mở một tab là tải mới một lần. Tab vừa tải chưa quá **30 giây** thì không tải lại, để bấm qua lại không gọi Apps Script liên tục.
- Chuyển tab nhanh: mỗi lúc chỉ có một yêu cầu; xong thì tải tab đang đứng, bỏ qua các tab lướt qua.
- Không còn toast "Đã tải dữ liệu từ Google Sheets" ở mỗi lần tải; dòng trạng thái là đủ.

### Thao tác cần đủ dữ liệu

| Thao tác | Cần |
|---|---|
| Xuất JSON, Khôi phục bản sao, Thêm dòng thiếu, Khôi phục JSON, Tải từ Sheets | Tải đủ 14 tab trước khi làm |
| Thêm nội dung mẫu (Lịch trình, To-do, Ngân sách) | Tải tab đích trước, nếu không sẽ thêm trùng việc đã có |

Tải không được thì không chạy thao tác và báo lý do. Riêng Xuất JSON: nếu máy đã có đủ 14 tab thì hỏi "xuất bản trên máy?".

### Thay đổi so với hiện nay cần biết

- Máy mới chưa có dữ liệu mà không tải được Sheet: hiện báo lỗi và nút Thử lại, **không** còn hiện lịch mẫu để sửa tạm. Lý do: dữ liệu mẫu nằm trong phần chưa tải có thể lọt lên Sheet qua Khôi phục bản sao. Khi `webAppUrl` trống, web chạy với dữ liệu mẫu như cũ.
- Sau khi lưu, web chỉ nhận lại nhóm tab vừa ghi. Người khác sửa ở tab khác sẽ hiện khi mở tab đó.

## 6. Hợp đồng web và Apps Script

Chỉ thêm trường tùy chọn; không đổi tab, cột, tiêu đề hay định dạng lệnh. `sheet-schema.js` không đổi.

| Yêu cầu | Trả về |
|---|---|
| `GET` không có `tabs` | Như cũ: cả 14 tab, không có trường `tabs` |
| `GET ?tabs=Cài đặt,Công việc` (URL-encode) | `{ok, tabs:["Cài đặt","Công việc"], matrices:{…}}`, chỉ đọc các tab đó |
| `POST {ops}` | Như cũ: cả 14 tab |
| `POST {ops, tabs:[…]}` | `{ok, results, tabs, matrices}`, chỉ đọc lại các tab nêu tên |
| `POST {ops, tabs:[]}` | Ghi xong trả `matrices:{}` (dùng khi đóng trang) |

- `tabs` trong phản hồi là các tên đã hỏi mà Apps Script biết. Tên lạ bị bỏ qua, không báo lỗi.
- Tab tùy chọn có tiêu đề lạ: có trong `tabs`, không có trong `matrices` (giữ nghĩa "coi như chưa có").
- Tab bắt buộc bị thiếu hoặc sai tiêu đề chỉ làm hỏng lần tải có hỏi tab đó.
- Khóa `LockService` khi đọc được giữ nguyên, để không đọc giữa lúc đang ghi.

### Tương thích

| Web | Code.gs | Kết quả |
|---|---|---|
| Mới | Cũ | Phản hồi không có `tabs`, web hiểu là đã tải đủ 14 tab. Chạy đúng, chưa nhanh hơn. Chuyển tab không tải lại, để không chậm hơn hiện nay |
| Cũ (cache trình duyệt) | Mới | Web cũ không gửi `tabs`, nhận đủ 14 tab như trước |

Nhờ vậy triển khai bên nào trước cũng được. Nên dán `Code.gs` trước.

## 7. Quy tắc an toàn dữ liệu

1. **Chưa tải khác trống.** Web lưu kèm dữ liệu danh sách `cachedTabs`, **trong cùng một khóa `localStorage`**, để hai phần không bao giờ lệch nhau. Dữ liệu lưu từ bản web cũ không có trường này thì coi như có đủ 14 tab.
2. **Tab chưa tải không sinh lệnh.** Thay state bằng bản từ Sheet luôn cập nhật `previousRows` cùng lúc, như hiện nay.
3. **Ghép dữ liệu:** tab đã tải = bản Sheet + lệnh chờ gửi; tab chưa tải = dữ liệu đang có trên máy.
4. **Không gửi lệnh của tab chưa tải trong phiên.** Lệnh còn chờ từ lần trước: tải nhóm tab của lệnh đó rồi mới gửi. Lý do: phải biết Sheet có tab đó hay không, nếu không Code.gs cũ từ chối và lệnh bị bỏ.
5. **GET và POST không chạy cùng lúc**, để bản đọc cũ không đè lên thay đổi vừa lưu.
6. **Phản hồi sau khi ghi phải gồm cả nhóm cha con** của các tab bị ghi, vì xóa dòng cha kéo theo dòng con.
7. **Đang mở popup hoặc đang kéo thả thì hoãn thay dữ liệu** tới khi xong. Nếu thay ngay, form đang mở giữ giá trị cũ và khi lưu sẽ ghi đè ô người khác vừa sửa.
8. **Bản sao trên máy:** tối đa một bản "Trước khi tải từ Sheets" cho mỗi lần mở trang. Nếu lưu ở mỗi lần chuyển tab, 10 chỗ sẽ đầy nhanh và đẩy mất bản cũ có ích. Bản sao thiếu tab nào thì ghi rõ trong tên.
9. **Nhiều tab trình duyệt:** vẫn chỉ một tab nói chuyện với Sheet. Tab phụ cần dữ liệu thì ghi yêu cầu vào `localStorage`, tab chính tải rồi chia sẻ qua khóa dữ liệu chung.

Kiểm thử chỉ dùng Sheet giả. Nâng cấp không có bước chuyển đổi dữ liệu nào trên Sheet. Apps Script vẫn tự tạo tab tùy chọn khi thiếu, như hiện nay.

## 8. Không làm

- Đổi cột, thêm tab, cache trong Apps Script, tải ngầm tab khác, tự tải lại theo chu kỳ.
- Tách `app.js` thành nhiều file tải riêng.
- Tối ưu từng lệnh gọi trong `matrix_`: chỉ xem lại nếu đo sau khi triển khai vẫn chậm.

## 9. Xong khi

- Mở mỗi tab chỉ đọc đúng số tab Sheet ở mục 3 (đếm bằng Sheet giả).
- Có dữ liệu trên máy thì tab hiện và bấm được trước khi có phản hồi.
- Mở lần lượt 6 tab cho ra cùng dữ liệu với một lần tải đủ 14 tab (trừ `Ràng buộc chỗ ngồi`).
- Cả 108 test cũ xanh; không nới lỏng kiểm tra về an toàn dữ liệu.
- Số đo trước và sau trên Sheet thật do người dùng xem ở tab Network.

## 10. Điểm người dùng đã xác nhận

1. Mở lại một tab vừa tải chưa quá 30 giây thì không tải lại.
2. Máy mới mà không tải được Sheet thì báo lỗi, không hiện dữ liệu mẫu.

## Bổ sung 26/12/2026: tải ngầm Lịch trình cho cảnh báo sự kiện

Cảnh báo đếm ngược hiện ở mọi tab. Người dùng chọn cách tải ngầm: tab đang mở tải xong, chờ 1 giây, rồi tải `Lịch trình` và `Checklist` một lần mỗi lần mở web (`loadAlerts()`). Tải lỗi thì báo ở dòng trạng thái và thử lại ở lần mở tab sau. Đã có dữ liệu trên máy thì cảnh báo hiện ngay từ bản đó.
