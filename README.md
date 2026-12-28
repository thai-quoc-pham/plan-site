# Kế hoạch đám cưới · Tự đồng bộ Google Sheets

Website tĩnh HTML/CSS/JavaScript chạy trên GitHub Pages. Dữ liệu lịch trình, checklist, công việc, nhóm khách, khách mời, ngân sách, bàn tiệc, ràng buộc chỗ ngồi, nhà hàng, dịch vụ nhà hàng, so sánh dịch vụ và cài đặt nằm ở mười bốn tab riêng trong một file Google Sheets do bạn sở hữu (ID khai báo trong `apps-script/Code.gs` và `sheet-config.js`).

**Sau lần cập nhật cột STT:** Bảy tab hiện có cột `STT` ở A và ID/khóa chuyển sang B. Bản Apps Script đã triển khai trước đó sẽ báo `Sai tiêu đề tab Cài đặt` cho đến khi bạn dán lại [apps-script/Code.gs](./apps-script/Code.gs) và chọn **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai**. Giữ nguyên URL `/exec` và tải lại website sau khi triển khai.

## Tính năng chính

- **Ngày cưới** có thể để trống. Xem và sửa bằng nút bút chì ở góc trên; đầu trang không hiện ngày cưới, việc đếm ngược do cảnh báo sự kiện đảm nhiệm.
- **Tên ngày:** trong tab Lịch trình, nút **Sửa tên ngày** đổi tên từng ngày (Dạm ngõ, Sự kiện khác, Ngày cưới…). Ngày chưa đặt tên dùng tên tự động; để trống ô tên để trở về tên tự động. Tên gắn với ngày, không đi theo mốc khi bạn dời mốc sang ngày khác.
- **Cảnh báo sự kiện:** dưới tiêu đề của mọi tab, đếm ngược tới từng ngày có mốc, hiện từ khi còn 7 ngày đến hết ngày đó; đúng ngày thì báo “Hôm nay là ngày …” theo tên đã đặt. Mỗi ngày một cảnh báo, không giới hạn số lượng.
- **Ngân sách:** đặt tổng ngân sách mục tiêu (Cài đặt hoặc nút trong tab Ngân sách), thanh mức đã dùng và cảnh báo khi vượt; biểu đồ cơ cấu chi theo danh mục; so sánh dự trù và thực tế; lịch thanh toán (quá hạn, sắp đến hạn trong 14 ngày); bình quân mỗi khách và mỗi mâm; lọc theo trạng thái thanh toán và sắp xếp. "Dự kiến chi" của một khoản là giá thực tế nếu đã chốt, chưa có thì lấy dự trù.
- **Nhà hàng:** so sánh tối đa 5 nhà hàng tham khảo cho mỗi bên (Nhà trai/Nhà gái), bảng giá dịch vụ dạng thẻ, bấm hoặc kéo thẻ sang "Dịch vụ chốt sử dụng", tự tính giá dự kiến (đơn giá × số lượng theo `/bàn`, `/khách`, `trọn gói`, `/cái`, cộng VAT), chốt 1 nhà hàng mỗi bên (không đổi tab Ngân sách). Mọi thao tác chỉ sửa bản nháp trên máy; bấm **Lưu dịch vụ nhà hàng** mới đưa lên Google Sheets.
- **So sánh dịch vụ:** so sánh giá các đơn vị cung cấp theo từng dịch vụ (chụp ảnh, trang điểm, hoa cưới…), độc lập với tab Nhà hàng và Ngân sách. Không có bản nháp: mỗi thao tác lưu ngay và tự đồng bộ.
  - Trang gồm ba phần: **Chi phí** (tổng và biểu đồ theo dịch vụ), **Các dịch vụ** (dạng thẻ), **Đơn vị cung cấp** của dịch vụ đang chọn (tìm theo tên, sắp xếp theo giá hoặc đánh giá).
  - Giá của đơn vị là Tổng tiền đã nhập; để trống thì lấy tổng giá các dịch vụ con. Nếu hai số khác nhau, website chỉ ghi chú, không tự sửa.
  - **Chọn đơn vị này** đưa đơn vị vào nhóm dự kiến chọn ở đầu danh sách, chọn được nhiều đơn vị. Chi phí của dịch vụ là tổng giá các đơn vị đã chọn; đơn vị chưa có giá tính là 0 và được báo riêng.
  - Xóa dịch vụ hỏi hai lần rồi xóa cả đơn vị và chi tiết của nó trên Sheet. Xóa đơn vị hỏi một lần và xóa cả chi tiết.
  - Mở tab này, website chỉ tải `Cài đặt` và ba tab Sheet của So sánh dịch vụ (xem [Cách đồng bộ](#cách-đồng-bộ)); trang chỉ dựng đơn vị và dịch vụ con của dịch vụ đang chọn. Chi phí và biểu đồ luôn tính đủ mọi dịch vụ.
- **Khách mời:** thống kê cơ cấu xác nhận và theo nhóm, theo dõi thiệp đã gửi (bấm biểu tượng gửi, hoặc đánh dấu cả nhóm), bộ lọc thiệp mời, sắp xếp A-Z, cảnh báo khách trùng tên/số điện thoại và bàn vượt sức chứa, liên kết Gọi/Zalo từ số điện thoại.

## Quy ước màu

Màu của thẻ số liệu, thẻ thống kê và nhãn trạng thái đi theo ý nghĩa, không theo vị trí: **xanh dương** = tổng/thông tin, **xanh mint** = hoàn thành/tốt, **vàng bơ** = đang chờ/cần theo dõi, **đỏ nhạt** = quá hạn/vượt/rủi ro, **lavender** = tiến độ và số thực tế, **be** = trung tính. Hồng chỉ dùng làm màu nhấn của thương hiệu (ngày cưới, nhóm khách). Thẻ "Quá hạn" tự chuyển xanh mint khi không còn việc quá hạn.

## Cấu trúc mã

| Tệp | Vai trò |
|---|---|
| `index.html`, `styles.css` | Trang và giao diện |
| `app.js` | Giao diện, trạng thái, xử lý thao tác |
| `stats.js` | Thống kê ngân sách và khách mời (thuần, có test) |
| `seating.js` | Xếp bàn: mã bàn, nhãn, đếm chỗ và cảnh báo (thuần, có test) |
| `restaurant.js` | Tab Nhà hàng: tính giá dự kiến, giới hạn 5 nhà hàng mỗi bên, chốt, nháp (thuần, có test) |
| `services.js` | Tab So sánh dịch vụ: giá đơn vị, chi phí theo dịch vụ, tìm và sắp xếp, kiểm tra link (thuần, có test) |
| `day-names.js` | Tên ngày ở tab Lịch trình: tên tự động, tên người dùng đặt, cảnh báo đếm ngược (thuần, có test) |
| `charts.js` | Biểu đồ SVG/HTML, không thư viện (thuần, có test) |
| `xlsx.js` | Xuất/nhập Excel XLSX và CSV (có test) |
| `sheet-schema.js`, `sheet-sync.js`, `sheet-config.js` | Sơ đồ dữ liệu và đồng bộ Google Sheets |
| `tab-data.js` | Mỗi tab web cần tải những tab Sheet nào, kèm tab cha và tab con (thuần, có test) |
| `backups.js` | Bản sao dữ liệu trên máy trước khi thay thế (có test) |
| `apps-script/Code.gs` | Mã dán vào Apps Script |
| `tests/` | Kiểm thử Node.js, chạy bằng `npm test` (không cần cài gói) |
| `docs/project-graph.html` | Graph tra cứu: phụ thuộc giữa tệp, hàm kèm số dòng, luồng đồng bộ, 14 tab dữ liệu, thao tác UI → hàm (mở trực tiếp bằng trình duyệt) |

Mục tiêu ngân sách được lưu trong tab `Cài đặt` của Sheet (khóa `budgetTarget`), không đổi cấu trúc các tab; không cần cập nhật Apps Script cho tính năng này. Tên ngày cũng nằm ở tab `Cài đặt`, mỗi ngày một dòng với khóa `dayName:YYYY-MM-DD`. `.github/workflows/test.yml` tự chạy `npm test` mỗi khi đẩy mã lên GitHub (token đẩy mã cần quyền **Workflows: Read and write** để cập nhật tệp này).

## Thiết lập một lần bằng tài khoản sở hữu Sheet

1. Mở file Google Sheets của bạn bằng tài khoản có quyền chỉnh sửa. Vào **Tiện ích mở rộng → Apps Script**. Xóa mã mẫu trong `Code.gs`, rồi dán toàn bộ nội dung tệp [apps-script/Code.gs](./apps-script/Code.gs). Lưu dự án.
2. Trong Apps Script, chọn **Triển khai → Triển khai mới → Ứng dụng web**. Chọn **Thực thi với tư cách: Tôi** và **Ai có quyền truy cập: Bất kỳ ai** (không chọn mục bắt buộc có Tài khoản Google). Nhấn **Triển khai**, cấp quyền cho chính tài khoản sở hữu Sheet nếu Google yêu cầu.
3. Sao chép **URL ứng dụng web** kết thúc bằng `/exec`. Dán vào `webAppUrl` trong [sheet-config.js](./sheet-config.js). Không dùng URL thử nghiệm kết thúc bằng `/dev`.
4. Chạy `http://127.0.0.1:5500/` bằng Live Server rồi mở tab ẩn danh. Trang sẽ tự tải dữ liệu của tab đang mở từ Sheet. Thử thêm một công việc và kiểm tra tab `Công việc` trong Sheet. Khi dòng trạng thái báo **Đã đồng bộ Google Sheets**, bản ghi đã được đọc lại và xác nhận. Không cần đăng nhập Google trên website.
5. Đưa `index.html`, `styles.css`, `app.js`, `stats.js`, `seating.js`, `restaurant.js`, `services.js`, `day-names.js`, `charts.js`, `xlsx.js`, `backups.js`, `sheet-config.js`, `sheet-schema.js`, `tab-data.js`, `sheet-sync.js` lên cùng một nhánh GitHub. Vào **Settings → Pages → Deploy from a branch**, chọn nhánh chính và thư mục `/ (root)`. Mở URL Pages để thử tiếp. Apps Script không cần thêm GitHub Pages vào OAuth origins.

Nếu sửa mã Apps Script sau khi triển khai, vào **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai** để URL `/exec` dùng mã mới.

## Cách đồng bộ

**Nên làm với bản cập nhật tải theo từng tab (16/12/2026), trước khi phát hành web:** dán lại toàn bộ [apps-script/Code.gs](./apps-script/Code.gs), rồi **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai** (giữ nguyên URL `/exec`). Các tab, cột và dữ liệu trên Sheet không đổi, không có bước chuyển đổi nào. Web cũ vẫn chạy đúng với `Code.gs` mới. Nếu phát hành web trước, web mới vẫn chạy đúng với `Code.gs` cũ nhưng không nhanh hơn, vì `Code.gs` cũ luôn trả cả mười bốn tab.

**Bắt buộc với bản cập nhật So sánh dịch vụ (16/12/2026), làm trước khi phát hành web:** dán lại toàn bộ [apps-script/Code.gs](./apps-script/Code.gs), rồi **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai** (giữ nguyên URL `/exec`). Bản này thêm ba tab (tổng cộng mười bốn tab); Apps Script tự tạo khi chưa có:

| Tab | Cột |
|---|---|
| `Loại dịch vụ` | ID, Tên dịch vụ, Ghi chú, Thứ tự |
| `Đơn vị cung cấp` | ID, ID dịch vụ, Tên đơn vị, Địa chỉ, Số điện thoại, Link, Tổng tiền (VND), Dự kiến chọn, Đánh giá, Ghi chú, Thứ tự |
| `Chi tiết đơn vị` | ID, ID đơn vị, Dịch vụ con, Giá tiền (VND), Thứ tự |

Nếu chưa dán mã mới, các tab khác vẫn đồng bộ bình thường. Thay đổi ở So sánh dịch vụ nằm chờ trong hàng đợi trên máy và website báo “Thay đổi về bàn tiệc, nhà hàng hoặc so sánh dịch vụ chưa lưu được lên Google Sheets”. Sau khi triển khai, tải lại trang để website gửi tiếp. Trong lúc chờ, đừng xóa dữ liệu trình duyệt: các thay đổi này chưa có trên Sheet.

**Bắt buộc sau bản cập nhật xếp bàn (14/12/2026):** dán lại toàn bộ [apps-script/Code.gs](./apps-script/Code.gs), rồi **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai** (giữ nguyên URL `/exec`). Bản này thêm hai tab **Bàn tiệc** và **Ràng buộc chỗ ngồi** (tổng cộng chín tab); Apps Script tự tạo hai tab đó trong Sheet khi chưa có, bạn không cần tạo tay. Trước khi triển khai lại, website vẫn dùng bình thường nhưng các thay đổi danh sách bàn chỉ được giữ trên thiết bị này, chưa lên Sheet.

Đừng giữ tab riêng nào tên **Bàn tiệc**, **Ràng buộc chỗ ngồi**, **Nhà hàng**, **Dịch vụ nhà hàng**, **Loại dịch vụ**, **Đơn vị cung cấp** hay **Chi tiết đơn vị** trong Sheet: tab trùng tên mà khác dòng tiêu đề sẽ bị website bỏ qua (không đọc, không ghi vào), các thay đổi của tab đó chỉ nằm trên máy và website báo “Thay đổi về bàn tiệc, nhà hàng hoặc so sánh dịch vụ chưa lưu được lên Google Sheets” cho đến khi bạn đổi tên tab đó rồi bấm “Thử đồng bộ lại”. Tab trùng tên mà để trống thì Apps Script tự ghi dòng tiêu đề.

**Bắt buộc sau bản cập nhật nhà hàng (14/12/2026):** dán lại toàn bộ [apps-script/Code.gs](./apps-script/Code.gs), rồi **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai** (giữ nguyên URL `/exec`). Bản này thêm hai tab **Nhà hàng** và **Dịch vụ nhà hàng** (tổng cộng mười một tab); Apps Script tự tạo hai tab đó khi chưa có. Xóa một nhà hàng trên web cũng xóa các dịch vụ của nó. Trước khi triển khai lại, website vẫn dùng bình thường nhưng nháp nhà hàng khi Lưu chỉ được giữ trên thiết bị này, chưa lên Sheet. Cũng đừng giữ tab riêng trùng tên hai tab này.

**Bắt buộc sau bản cập nhật an toàn dữ liệu (14/12/2026):** dán lại toàn bộ [apps-script/Code.gs](./apps-script/Code.gs), rồi **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai** (giữ nguyên URL `/exec`). Trước khi triển khai lại, website vẫn ghi được như cũ nhưng chưa có các bảo vệ dưới đây (ô bắt đầu bằng `=` vẫn bị từ chối, lệnh thêm gửi lại vẫn ghi đè dòng). Sau khi triển khai, thử ghi một ghi chú `=))` trên web rồi xem lại trên Sheet.

**Bắt buộc sau lần cập nhật ghi theo từng dòng (13/12/2026):** dán lại toàn bộ [apps-script/Code.gs](./apps-script/Code.gs) vào trình soạn Apps Script, rồi **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới → Triển khai** (giữ nguyên URL `/exec`). Khi Apps Script còn là bản cũ, website báo “Cần triển khai lại Apps Script” và **không ghi gì lên Sheet** (thay đổi vẫn nằm trong hàng đợi trên máy, gửi tiếp sau khi triển khai). Ngược lại, Code.gs mới từ chối trang web cũ còn trong bộ nhớ trình duyệt (“Trang web đang là bản cũ”), nên trang cũ không thể ghi đè cả tab.

- **Đang ở tab nào thì chỉ tải dữ liệu của tab đó.** `Cài đặt` luôn được tải kèm:

  | Tab web | Tab Sheet được tải cùng `Cài đặt` |
  |---|---|
  | Lịch trình | Lịch trình, Checklist |
  | To-do | Công việc |
  | Khách mời (gồm Xếp bàn) | Nhóm khách, Khách mời, Bàn tiệc |
  | Ngân sách | Ngân sách, Nhóm khách, Khách mời |
  | Nhà hàng | Nhà hàng, Dịch vụ nhà hàng, Bàn tiệc |
  | So sánh dịch vụ | Loại dịch vụ, Đơn vị cung cấp, Chi tiết đơn vị |

  - Máy đã có dữ liệu của tab: hiện ngay, xem và sửa được, rồi tải bản mới một lần. Tải lỗi thì giữ dữ liệu đang có và báo ở dòng trạng thái.
  - Máy chưa có: hiện khung “Đang tải dữ liệu…”, menu vẫn dùng được. Tải lỗi thì báo lý do kèm nút **Thử lại**; website không hiện danh sách trống hay dữ liệu mẫu thay cho Sheet.
  - Quay lại tab vừa tải chưa quá 30 giây thì không tải lại. Với `Code.gs` cũ, đã tải một lần là đủ mười bốn tab nên chuyển tab không tải lại.
  - Đang mở popup, kéo thả hoặc ghép chữ tiếng Việt thì dữ liệu mới được thay vào sau khi xong. Ô tìm kiếm và ô thêm nhanh giữ nguyên chữ đang gõ.

  Ngoại lệ: cảnh báo sự kiện hiện ở mọi tab nên cần `Lịch trình` (kèm `Checklist`). Tab đang mở tải xong, website mới tải ngầm hai tab này, một lần mỗi lần mở web; trước đó dùng dữ liệu đã có trên máy.
- **Thao tác cần đủ dữ liệu** tải các tab cần trước khi chạy (tab vừa tải chưa quá 30 giây thì dùng luôn): xuất JSON, khôi phục bản sao, **Thêm dòng thiếu** và khôi phục JSON cần đủ mười bốn tab; thêm nội dung mẫu cần nhóm tab của mục đó. Không tải được (vd. mất mạng) thì khôi phục và thêm mẫu không chạy, website báo lý do. Riêng xuất JSON: nếu máy đã có đủ mười bốn tab thì website hỏi có xuất bản đang có trên máy không.
- **Google Sheet là dữ liệu gốc.** Website hiển thị đúng dữ liệu vừa tải từ Sheet (cộng các thay đổi còn chờ gửi). Dữ liệu cũ trên máy khác Sheet được lưu thành bản sao trong Cài đặt, **không bao giờ được ghi lên Sheet một cách tự động**. Vì vậy dữ liệu trên máy bị trống hay hỏng cũng không làm trống Sheet.
- **Mỗi thao tác chỉ đụng đúng dòng đó.** Thêm, sửa, xóa hoặc đánh dấu trên web tạo một lệnh theo ID (`add`, `update`, `delete`), xếp vào hàng đợi trên máy rồi gửi. Apps Script tìm dòng theo cột ID (tab Cài đặt: cột `Khóa`):
  - thêm: chưa có ID thì thêm dòng cuối; đã có thì **không ghi gì** (lệnh gửi lại, kể cả sau nhiều giờ, không ghi đè dữ liệu mới hơn). Dòng cuối tab chỉ được dùng lại khi thật sự trống; dòng gõ tay chưa có ID được giữ nguyên (nhưng website sẽ báo lỗi “thiếu ID/khóa” cho đến khi bạn điền ID hoặc xóa dòng đó trên Sheet);
  - sửa: chỉ ghi các ô đã đổi, các ô khác giữ bản trên Sheet, nên hai nơi sửa hai ô khác nhau của cùng một dòng đều được giữ; cùng một ô thì lần ghi sau thắng;
  - xóa: xóa đúng dòng đó; xóa sự kiện thì xóa luôn checklist của nó, xóa nhóm khách thì xóa luôn khách trong nhóm, xóa loại dịch vụ thì xóa luôn đơn vị cung cấp và chi tiết của chúng;
  - dòng đã bị xóa trên Sheet thì lệnh sửa được bỏ qua và website báo; thêm dòng vào mục cha đã bị xóa trên Sheet (vd. khách vào nhóm, đơn vị vào dịch vụ) cũng được bỏ qua, nhưng website lưu bản sao trên máy trước;
  - trước khi ghi hay xóa, Apps Script đọc lại ô ID ở dòng đó; nếu ai vừa chèn, xóa hay sắp xếp dòng trực tiếp trên Sheet thì đọc lại cả tab và tìm lại dòng. Vẫn nên tránh sắp xếp tab đúng lúc web đang đồng bộ;
  - nội dung bắt đầu bằng `=` (vd. `=))`) được lưu thành chữ, không thành công thức (Apps Script ghi thêm dấu `'` phía trước và bỏ dấu đó khi đọc; vì vậy nội dung tự gõ bắt đầu bằng `'=` sẽ mất dấu `'`);
  - một lệnh sai (vd. ô dài hơn 10.000 ký tự) chỉ bị loại riêng, các lệnh khác vẫn được ghi; website lưu bản sao trên máy trong Cài đặt rồi báo lý do, nên hàng đợi không bị kẹt.
  Apps Script nhớ mã lệnh đã làm trong 6 giờ: lệnh gửi lại (mất phản hồi, gửi khi đóng trang) không được làm lần hai. Không có lệnh nào xóa hay ghi lại cả tab; một lần gửi có tối đa 50 lệnh xóa, và một thao tác trên web xóa hơn 3 dòng cùng lúc thì website không gửi các lệnh xóa đó (không tính checklist, dịch vụ con và các dòng bị xóa theo dòng cha).
- Mất mạng hoặc Apps Script tạm lỗi khi gửi: lệnh vẫn nằm trong hàng đợi trên máy, website tự thử lại (2, 5, 15, 30, 60 giây) và thử ngay khi có mạng lại hoặc khi quay lại trang. Nếu tab đang mở chưa tải được từ Sheet, website tự tải lại khi có mạng lại hoặc khi quay lại trang, rồi gửi các thay đổi đã làm trong lúc chờ. Dòng trạng thái cho biết số thay đổi chờ gửi; nút **Cài đặt → Thử đồng bộ lại** thử ngay.
- **Cài đặt → Bỏ thay đổi chưa gửi:** dùng khi một thay đổi bị Apps Script từ chối mãi. Website lưu bản sao rồi trở về dữ liệu trên Sheet.
- Đóng trang khi còn thay đổi chưa gửi: trình duyệt hỏi xác nhận trước khi rời trang, và website cố gửi lần cuối khi trang đóng.
- Mở website ở nhiều tab cùng trình duyệt: chỉ một tab gửi lên Google Sheets; các tab khác hiện “Tab khác đang đồng bộ Google Sheets”, vẫn sửa được, và lệnh của chúng được lưu trên máy để tab kia gửi. Khi đóng tab đó, một tab còn lại tự nhận việc đồng bộ. Tab khác cần dữ liệu chưa có trên máy thì nhờ tab đang đồng bộ tải giúp.
- Sửa ở nhiều tab cùng lúc không làm mất thay đổi: chỉ tab đang đồng bộ ghi hàng đợi, mỗi lần sửa ở tab khác được lưu thành một “thư” riêng trên máy rồi tab đồng bộ gộp vào hàng đợi và gửi. Sau khi phát hành bản web mới, hãy đóng hoặc tải lại mọi tab đang mở: tab còn chạy bản cũ vẫn có thể làm mất thay đổi, hoặc làm thay đổi của tab mới phải chờ tới khi nó đóng. Trình duyệt không có Web Locks (vd. Safari trước 15.4) chưa được bảo vệ, nên chỉ sửa ở một tab.
- Bản sao trên máy: trước khi dữ liệu trên máy bị thay thế (tải từ Sheets, khôi phục, bỏ thay đổi chưa gửi), website lưu một bản sao trong trình duyệt (giữ 10 bản gần nhất). Khi tự tải theo tab, mỗi lần mở trang chỉ lưu tối đa một bản “Trước khi tải từ Sheets”. Tab nào chưa tải thì tên bản sao ghi “chưa gồm: …”. Ở **Cài đặt → Bản sao trên máy**: **Khôi phục** ghi các dòng trong bản sao lên Sheet (thêm hoặc sửa); **Thêm dòng thiếu** chỉ thêm những dòng Sheet chưa có. Cả hai không xóa dòng nào trên Sheet. Khôi phục JSON cũng vậy. Khi bộ nhớ trình duyệt đầy, website bỏ dần bản sao cũ nhất để lưu dữ liệu đang dùng.
- Không còn nút “Xóa tất cả dữ liệu” và “Ghi dữ liệu máy lên Sheets”: muốn xóa hàng loạt, hãy xóa trực tiếp trên Google Sheets rồi bấm **Tải từ Sheets**.
- Cột `STT` ở A được tự đánh số theo các dòng có ID/khóa ở B, kể cả khi thêm dòng trực tiếp trong Sheet. Đây chỉ là số để xem; không dùng STT thay cho ID và không sửa công thức trong cột A. ID cũ và các liên kết `ID sự kiện`, `ID nhóm` được giữ nguyên.
- Form sửa giữ nguyên các cột không có trên form (vd. `Nguồn`) và giá trị gõ tay trên Sheet không nằm trong danh sách chọn; ô ngày/giờ có giá trị sai định dạng hiện thành ô chữ để không bị xóa trống khi lưu.
- Nút **Sửa tên và ngày cưới** ở góc phải trên cập nhật tên, ngày, số ngày đếm ngược và phần cài đặt. Ngày của từng sự kiện và hạn công việc giữ nguyên.
- Khi URL Apps Script còn trống, dịch vụ không hoạt động, hoặc Apps Script vẫn là bản triển khai từ trước lần cập nhật cột `STT` (xem đầu trang), website vẫn lưu thay đổi trên trình duyệt nhưng **chưa ghi lên Sheet** (đã điền URL mà máy chưa có dữ liệu của tab thì phải tải được mới sửa được). Khi dịch vụ chỉ tạm lỗi, website tự tải lại Sheet lúc có mạng lại hoặc lúc quay lại trang; hoặc bấm **Cài đặt → Thử đồng bộ lại**. Không coi dòng trạng thái này là đã đồng bộ.
- Thay đổi làm trực tiếp trên Sheet hiện trên web khi mở tab web có dữ liệu đó (tab vừa tải chưa quá 30 giây thì chưa tải lại), khi mở lại trang, hoặc khi bấm **Tải từ Sheets** (tải đủ mười bốn tab; dữ liệu trên máy được lưu thành bản sao trước khi thay). Sau mỗi lần gửi, website chỉ nhận lại nhóm tab Sheet vừa ghi, gồm cả tab cha và tab con. Với `Code.gs` cũ, mỗi lần gửi vẫn nhận lại cả mười bốn tab, nhưng chuyển tab không tải lại.

## Quyền truy cập và dữ liệu cá nhân

Chế độ **Bất kỳ ai**, chạy bằng quyền chủ Sheet, nghĩa là **ai biết URL Apps Script đều đọc/sửa được dữ liệu của mười bốn tab** (website không có mật khẩu). URL nằm trong mã GitHub công khai, nên coi như ai mở được website cũng sửa được dữ liệu. Không nhập thông tin riêng tư của khách nếu bạn không chấp nhận mức công khai này. Sao lưu Sheet hoặc xuất JSON định kỳ. Muốn hạn chế người sửa, cần thêm xác thực và máy chủ có kiểm soát quyền; GitHub Pages thuần tĩnh không thể giấu khóa ghi một cách an toàn.

Mã Apps Script cố định ID Sheet, chỉ cho phép mười bốn tab, kiểm tra cấu trúc và giới hạn kích thước yêu cầu; những giới hạn này không ngăn người khác cố ý sửa hoặc xóa dữ liệu trong phạm vi đã mở công khai. Không đăng khóa dịch vụ, client secret hay access token vào GitHub.

## Kiểm thử và sao lưu

Chạy `npm test` (hoặc từng tệp trong `tests/` bằng `node`) để kiểm tra mã không cần tài khoản Google. `tests/render-test.cjs` dựng giao diện với DOM giả để bắt lỗi hiển thị, nhưng không thay thế việc thử trên trình duyệt thật. `tests/tab-data-test.cjs` kiểm tra nhóm tab Sheet của từng tab web; `tests/queue-race-test.cjs` kiểm tra hai tab trình duyệt cùng sửa không mất lệnh; `tests/lazy-load-e2e-test.cjs` chạy phần đồng bộ của web với `Code.gs` trên Sheet giả để kiểm tra tải theo từng tab không làm mất, trùng hay ghi đè dòng. Kiểm thử thật với Google Sheets chỉ thực hiện được sau khi bạn triển khai Apps Script và điền URL `/exec`.

Trong **Cài đặt**, bạn có thể xuất/khôi phục JSON. Các mục vẫn hỗ trợ xuất Excel/CSV; khách mời hỗ trợ nhập Excel/CSV. Khi sửa trực tiếp trong Sheet, giữ nguyên hàng tiêu đề và cột ID; ngày dùng `YYYY-MM-DD`, giờ `HH:MM`. Apps Script ghi các cột chữ ở định dạng văn bản để giữ số 0 đầu của số điện thoại; nếu một số đã mất số 0 từ trước, hãy sửa lại một lần trên web.
