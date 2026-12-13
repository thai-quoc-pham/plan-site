# Xếp bàn tiệc (thiết kế)

Ngày: 2026-12-14 · Hướng đã chọn: **B** (danh sách bàn riêng + ràng buộc chỗ ngồi), có gợi ý xếp tự động ở giai đoạn sau.

## Mục đích

Hai gia đình xếp được khách vào bàn nhanh, thấy ngay bàn nào quá chỗ hay có người không nên ngồi cùng nhau,
và có danh sách in cho lễ tân. Máy chỉ **gợi ý** và **cảnh báo**; người dùng luôn là người quyết định.

## Mục tiêu / Không làm / Điều không được xảy ra

- Mục tiêu: danh sách bàn có sức chứa riêng; chuyển khách giữa các bàn không cần mở form; ràng buộc "phải cùng bàn" /
  "không cùng bàn"; cảnh báo cho các trường hợp ở mục "Các trường hợp đặc biệt"; gợi ý xếp; bản in cho lễ tân.
- Không làm: sơ đồ mặt bằng kéo thả vị trí bàn theo tọa độ; xếp theo từng ghế trong bàn; cột trẻ em riêng
  (trẻ em tính 1 ghế, muốn bớt thì giảm "Người đi cùng"); thêm cột cho tab **Khách mời** hay **Nhóm khách**.
- Không được xảy ra:
  - Web mới chạy với Code.gs cũ (hoặc ngược lại) làm hỏng việc tải hay ghi dữ liệu đang có.
  - Gợi ý tự động đổi bàn của khách đã được xếp tay.
  - Xóa một bàn làm mất khách.
  - Ràng buộc hiện trên bản in, bản xuất cho lễ tân, hay trên màn hình xem nhanh của khách.

## Dữ liệu

### Tab mới "Bàn tiệc"

`STT | ID | Mã bàn | Sức chứa | Phía | Vị trí | Ghi chú | Thứ tự`

- **Mã bàn**: chữ người dùng đặt ("1", "VIP1", "Bàn dài"). Không trùng sau khi chuẩn hóa (xem dưới).
- **Sức chứa**: số ≥ 1; để trống = dùng "Số người mỗi mâm" trong Cài đặt (đổi Cài đặt thì các bàn này đổi theo).
- **Phía**: `trai` | `gai` | `chung` (mặc định `chung`).
- **Vị trí**: chữ tự do ("Gần sân khấu", "Dãy trái").
- **Ghi chú**: chữ tự do, có nhãn dạng `#...` (xem "Nhãn").
- **Thứ tự**: số; hai bàn có thứ tự kề nhau được coi là **bàn liền nhau** (dùng khi tách nhóm đông).

### Tab mới "Ràng buộc chỗ ngồi"

`STT | ID | Khách A | Khách B | Loại`

- **Khách A / Khách B**: ID khách (tab Khách mời). A ≠ B; một cặp chỉ có một ràng buộc (không phân biệt thứ tự A/B).
- **Loại**: `cung` (phải cùng bàn) | `khac` (không cùng bàn).
- **Không có ô lý do** (người dùng đã chọn): Sheet chưa có mật khẩu, không lưu chuyện riêng lên đó.

### Tab Khách mời: không đổi cột

- Cột **Bàn** vẫn chứa **mã bàn dạng chữ** (không phải ID), để Sheet dễ đọc khi sửa tay và web bản cũ vẫn hiểu.
- Đổi mã một bàn = sửa dòng ở "Bàn tiệc" + lệnh sửa cột Bàn của từng khách trong bàn đó.
- Khách và người đi cùng là **một khối**, chiếm `1 + Người đi cùng` ghế. Muốn cho người đi cùng ngồi bàn khác:
  thao tác **"Tách thành khách riêng"** (tạo dòng khách mới cùng nhóm, giảm "Người đi cùng" của khách gốc, tự thêm ràng buộc `cung`
  nếu người dùng chọn "vẫn ngồi gần").

### Chuẩn hóa mã bàn

So khớp mã bàn qua `key(mã)`: chuẩn hóa Unicode, bỏ dấu, chữ thường, gộp khoảng trắng, bỏ tiền tố `bàn`/`ban`,
bỏ số 0 đứng đầu nếu phần còn lại là số. Vậy "1", "01", "Bàn 1", " bàn  1 " là cùng một bàn. Mã hiển thị là mã đã lưu ở "Bàn tiệc".
Khi chọn bàn từ giao diện, cột Bàn của khách được ghi đúng mã đã lưu (không ghi biến thể).

### Nhãn (trong Ghi chú, người dùng đã chọn)

Nhãn là từ có `#` trong Ghi chú của khách hoặc bàn, so khớp không dấu, không phân biệt hoa thường.
Có số đi kèm = số người: `#chay2` hoặc `#chay:2` là 2 suất chay; không có số = 1.

| Nhãn | Ý nghĩa | Dùng ở |
|---|---|---|
| `#chay` | Ăn chay | khách, bàn (mâm chay) |
| `#diung` | Dị ứng (chi tiết viết thường trong ghi chú) | khách |
| `#treem` | Có trẻ em đi cùng | khách, bàn (bàn trẻ em) |
| `#nguoigia` | Người lớn tuổi | khách |
| `#xelan` | Đi xe lăn / đi lại khó | khách |
| `#vip` | Khách cần ưu tiên | khách, bàn (bàn danh dự) |
| `#loidi` | Bàn gần lối đi, dễ ra vào | bàn |
| `#ekip` | Thợ ảnh, ban nhạc, tài xế… | khách, bàn |

Form khách và form bàn có **hàng nút nhãn**: bấm để chèn/bỏ nhãn vào Ghi chú (giảm gõ sai). Nhãn lạ vẫn giữ nguyên, chỉ không có ý nghĩa đặc biệt.

### Phía của khách

Nhóm khách không có cột Phía (không đổi tab Nhóm khách). Phía được **đoán theo tên nhóm**: có "trai", "chú rể", "rể" → `trai`;
có "gái", "cô dâu", "dâu" → `gai`; còn lại → `chung`. Chỉ dùng cho cảnh báo nhẹ và thứ tự gợi ý. Đoán sai thì đổi tên nhóm.

### Đếm chỗ

Mỗi bàn tính hai số: **chắc chắn** (khách "Sẽ đến") và **chưa chắc** ("Chưa phản hồi" + "Đang cân nhắc"). Khách "Không đến" không tính.
Thanh sức chứa hiện hai đoạn; chữ ghi rõ "8 chắc + 3 chưa chắc / 10" (không chỉ dựa vào màu).

## Tương thích Code.gs và web

- **Code.gs mới**: thêm 2 tab vào `COLUMNS`. Khi đọc, tab mới chưa có trên Sheet thì **tự tạo** với dòng tiêu đề (chỉ tạo, không sửa tab khác).
  Xóa khách: Code.gs **không** tự xóa ràng buộc; web gửi lệnh xóa từng ràng buộc (xem dưới). Số lệnh xóa vẫn dưới giới hạn 50/lần
  vì lệnh được chia lượt như hiện nay.
- **Web mới + Code.gs cũ**: dữ liệu tải về không có 2 tab mới → web coi như rỗng (không báo lỗi "Thiếu tab"), **không gửi** lệnh cho 2 tab này
  (giữ trên máy), và hiện thông báo "Cần dán lại Code.gs để lưu danh sách bàn lên Sheet". Phần xếp khách (cột Bàn) vẫn đồng bộ bình thường.
- **Web cũ + Code.gs mới**: web cũ chỉ đọc các tab nó biết, bỏ qua 2 tab mới; vẫn sửa được cột Bàn dạng chữ.
- Mã bàn trong cột Bàn chưa có ở "Bàn tiệc" (do web cũ, nhập Excel, sửa tay) → hiện thành **"bàn chưa khai báo"**: vẫn đếm chỗ với sức chứa mặc định,
  có nút "Thêm vào danh sách bàn". Không tự tạo dòng ở "Bàn tiệc" khi tải trang.
- **Lần đầu** mở Xếp bàn khi "Bàn tiệc" rỗng mà khách đã có mã bàn: hiện nút "Tạo danh sách bàn từ N mã đang dùng" (người dùng bấm mới tạo).
- Ràng buộc trỏ tới khách không còn tồn tại (sửa tay trên Sheet) → bỏ qua khi tính, hiện cảnh báo với nút "Dọn ràng buộc thừa".
- `parse` không ném lỗi vì dữ liệu 2 tab mới sai (mã trùng, sức chứa không phải số, loại lạ): bỏ dòng sai khỏi phần tính toán và cảnh báo.
- Đổi `?v=` trong `index.html`; README hướng dẫn dán lại Code.gs và triển khai **Phiên bản mới**.

## Thao tác

- **Bàn**: thêm (một bàn hoặc "Thêm N bàn" đánh số tiếp), sửa, đổi thứ tự (nút lên/xuống), xóa.
  Xóa bàn còn khách → hộp xác nhận nêu số khách; khách về "Chưa xếp" (lệnh sửa cột Bàn = rỗng), không xóa khách.
- **Chuyển khách**:
  - Trên dòng khách (Danh sách khách): ô chọn bàn ngay tại cột Bàn, kèm số chỗ còn trống mỗi bàn.
  - Trên màn hình Xếp bàn: **chạm khách → chạm bàn** (điện thoại và máy tính đều được); kéo thả trên máy tính là cách phụ,
    không phải cách duy nhất (WCAG 2.5.7). Có nút "Bỏ khỏi bàn". Dùng được bằng bàn phím.
  - Bàn đích vượt chỗ: vẫn cho chuyển (người dùng có thể kê thêm ghế), hiện cảnh báo, không chặn.
- **Ràng buộc**: trong form khách, mục "Ngồi cùng / không ngồi cùng" chọn khách khác bằng ô tìm tên. Danh sách ràng buộc xem được trong
  màn hình Xếp bàn (khung riêng, có thể thu gọn), không hiện trên thẻ bàn.
- **Gợi ý xếp** (giai đoạn 3): nút "Gợi ý xếp khách chưa có bàn" → bản xem trước danh sách "khách → bàn" có ô chọn từng dòng
  → "Áp dụng các dòng đã chọn". Không áp dụng thì không có gì thay đổi.

## Cảnh báo

Mức **đỏ** (cần sửa) và **vàng** (nên xem). Mỗi cảnh báo có biểu tượng + chữ, bấm vào thì tới đúng bàn/khách.

| Trường hợp | Mức |
|---|---|
| Bàn vượt sức chứa tính riêng khách chắc chắn | Đỏ |
| Hai khách có ràng buộc `khac` cùng bàn | Đỏ |
| Hai khách có ràng buộc `cung` ở hai bàn khác nhau (hoặc một người chưa xếp) | Đỏ |
| Ràng buộc mâu thuẫn: hai khách nối với nhau bằng chuỗi `cung` nhưng lại có `khac` | Đỏ (báo ngay khi tạo ràng buộc, nêu chuỗi gây mâu thuẫn) |
| Một cụm `cung` đông hơn sức chứa bàn lớn nhất | Đỏ (báo ngay khi tạo) |
| Vượt sức chứa khi tính cả khách chưa chắc | Vàng |
| Khách đã "Không đến" vẫn giữ mã bàn ("Bàn 5 trống 2 chỗ do khách từ chối") | Vàng; giữ mã để khách đổi ý thì quay lại chỗ cũ |
| Khách lẻ: khách (cả khối) là người duy nhất của nhóm mình trong bàn và bàn có ≥ 2 nhóm khác | Vàng |
| Khách phía nhà trai ở bàn Phía = gái (hoặc ngược lại) | Vàng |
| Một nhóm nằm ở các bàn không liền nhau | Vàng |
| Khách `#xelan` / `#nguoigia` ở bàn không có `#loidi` (khi có ít nhất một bàn `#loidi`) | Vàng |
| Khách `#chay` không ở bàn `#chay` (khi có bàn `#chay`) | Vàng |
| Khách bị nhập trùng (tên hoặc SĐT) và cả hai dòng đều đã xếp bàn | Vàng |
| Mã bàn chưa khai báo; mã bàn trùng sau chuẩn hóa ở "Bàn tiệc" | Vàng |
| Ràng buộc trỏ tới khách đã xóa | Vàng |
| Tổng chỗ các bàn < số người dự kiến ("Cần thêm khoảng N bàn") | Vàng |

## Các trường hợp đặc biệt khi ngồi chung (cách thiết kế trên xử lý)

- **Mâu thuẫn** (vợ/chồng cũ, họ hàng bất hòa, người yêu cũ): ràng buộc `khac`; gợi ý không bao giờ vi phạm.
- **Bố mẹ ly hôn đều ở bàn danh dự**: hai bàn `#vip`, ràng buộc `khac`.
- **Người đi cùng không quen ai**: là một khối với người mời, luôn cùng bàn.
- **Người đi cùng cần ngồi chỗ khác** (tài xế, bảo mẫu): "Tách thành khách riêng".
- **Khách đi một mình không quen ai**: cảnh báo khách lẻ; gợi ý ưu tiên bàn có người cùng nhóm, rồi cùng phía.
- **Bạn chung hai bên**: nhóm có tên không mang "trai/gái" → phía `chung`, không bị cảnh báo trộn phía.
- **Nhóm đông hơn một bàn**: gợi ý chia vào bàn liền nhau, không cắt ngang khối gia đình; phần dư ghép với nhóm cùng phía.
- **Nhóm quá nhỏ**: ghép bàn; tránh tạo khách lẻ.
- **Khách nước ngoài cần người phiên dịch**: ràng buộc `cung`.
- **Nhóm hay uống**: ghi chú bàn tự do; thứ tự bàn do người dùng quyết định (không có luật riêng).
- **Trẻ em**: tính 1 ghế; `#treem` hiện nhãn, có thể làm bàn trẻ em `#treem`.
- **Người lớn tuổi / xe lăn**: `#nguoigia`, `#xelan` + bàn `#loidi`.
- **Ăn chay / dị ứng**: thẻ bàn hiện "2 chay", "1 dị ứng"; bản in cho nhà hàng có cột suất chay mỗi bàn.
- **Ê-kíp**: nhóm/nhãn `#ekip`, bàn riêng.
- **Khách chưa chắc đã được xếp**: giữ chỗ, đếm riêng.
- **Khách đổi sang "Không đến"**: giữ mã, không đếm, cảnh báo chỗ trống.
- **Khách đến không báo / thêm người ngày cưới**: bàn dự phòng (bàn bình thường, ghi chú "dự phòng"). Cho số "Đã đến" vượt số đăng ký là
  **việc riêng ở giai đoạn 4**, sẽ hỏi lại (đang bị chặn trong `checked()`, đổi thì đổi cả số liệu thống kê).

## Gợi ý xếp (giai đoạn 3): thuật toán

Module thuần `seating.js` (không đụng DOM, test bằng Node như `stats.js`). Kết quả xác định (cùng dữ liệu → cùng gợi ý).

1. **Khối** = khách + người đi cùng; các khối nối bằng ràng buộc `cung` gộp thành **cụm**. Chỉ xét khách không "Không đến".
2. Cụm có khách đã xếp tay → chỉ được đặt vào bàn đó (khách khác trong cụm được gợi ý vào cùng bàn nếu đủ chỗ, không thì báo).
3. Cụm chưa có bàn sắp theo: phía, thứ tự nhóm, số ghế giảm dần.
4. Với mỗi cụm, xét các bàn còn đủ chỗ (theo tổng chắc + chưa chắc) và không có ai bị ràng buộc `khac`. Điểm:
   + cùng nhóm với người đã ngồi; + cùng phía với bàn; + nhãn khớp (`#xelan`/`#nguoigia` → `#loidi`, `#chay` → `#chay`, `#ekip` → `#ekip`);
   + bàn liền với bàn đang có cùng nhóm; − tạo ra khách lẻ; − thêm một nhóm mới vào bàn. Bằng điểm thì bàn có thứ tự nhỏ hơn.
5. Không bàn nào hợp lệ → cụm vào danh sách "Chưa xếp được" kèm lý do; cuối cùng báo "Cần thêm N bàn".

## Giao diện

Theo ui-ux-pro-max và kiểu dáng hiện có (panel, sidebox, status, nút icon có `aria-label`).

- Thanh công cụ: Thêm bàn · Gợi ý xếp · In / Xuất · lọc theo nhóm · ô tìm tên.
- Cột trái (trên điện thoại: phần trên, thu gọn được): **Chưa xếp**, nhóm theo nhóm khách, mỗi khách hiện số ghế và nhãn.
- Lưới thẻ bàn: mã bàn, phía, vị trí, thanh sức chứa hai đoạn, nhãn tổng (2 chay · 1 xe lăn), danh sách khách, biểu tượng cảnh báo có chữ.
- Khung "Cần kiểm tra" liệt kê cảnh báo (mở rộng khung có sẵn ở `guestInsights`).
- Vùng chạm ≥ 44px trên điện thoại; khoảng cách ≥ 8px; trạng thái "đang chọn khách" rõ ràng, có nút hủy; tôn trọng giảm chuyển động.

## In và xuất (giai đoạn 4)

- **Sơ đồ bàn**: mỗi bàn một khối, tên khách, số người; không có ràng buộc.
- **Tra tên cho lễ tân**: tên A-Z → bàn (gồm cả người đi cùng dạng "+2").
- **Cho nhà hàng**: mỗi bàn số khách, số suất chay, ghi chú dị ứng.
- Xuất Excel/CSV các bảng trên (giữ nút CSV hiện có).

## Giai đoạn

1. **Nền**: 2 tab mới (Code.gs + schema + parse chịu được thiếu tab), chuẩn hóa mã bàn, quản lý bàn, chuyển khách nhanh,
   đếm chắc/chưa chắc, cảnh báo về sức chứa / mã bàn / khách từ chối / trùng khách, tạo danh sách bàn từ mã cũ, nhãn trong ghi chú.
2. **Ràng buộc**: tab ràng buộc, form, phát hiện mâu thuẫn, các cảnh báo quan hệ (khách lẻ, trộn phía, nhóm không liền),
   tách người đi cùng, xóa khách thì xóa ràng buộc.
3. **Gợi ý xếp**: `seating.js` + bản xem trước + áp dụng có chọn.
4. **In và ngày cưới**: ba bản in/xuất, tra tên nhanh kèm điểm danh; hỏi lại việc cho "Đã đến" vượt đăng ký.

Mỗi giai đoạn một kế hoạch riêng (writing-plans), có test trước (TDD) cho phần thuần: chuẩn hóa mã, đếm chỗ, nhãn, cảnh báo, ràng buộc, gợi ý,
schema/parse/diff với 2 tab mới, Code.gs tự tạo tab.

## Phần để người làm tự quyết

Tên hàm, chữ thông báo theo giọng hiện có, bố cục chi tiết trong giới hạn trên, chia commit theo task.
