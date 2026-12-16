# Thiết kế tab "So sánh dịch vụ"

Ngày: 2026-12-16. Người dùng đã duyệt: 3 tab Sheet mới, chỉ dựng chi tiết khi bấm (không đổi cách tải), thêm cột Số điện thoại và Link.

## 1. Phạm vi

Tab mới đứng sau **Nhà hàng**, khóa `services`, tên "So sánh dịch vụ". Trang có 3 phần, từ trên xuống: Chi phí, Các dịch vụ, Đơn vị cung cấp. Tab này độc lập với Nhà hàng và Ngân sách: không đọc, không ghi dữ liệu của hai tab đó.

Khác tab Nhà hàng: **không có bản nháp**. Mỗi thao tác lưu ngay và tự đồng bộ, như tab To-do.

## 2. Dữ liệu

Ba tab Sheet mới, đều là tab tùy chọn (`optionalTabs`), xếp cuối `dataColumns` theo đúng thứ tự cha trước con:

| Tab | Cột |
|---|---|
| `Loại dịch vụ` | ID, Tên dịch vụ, Ghi chú, Thứ tự |
| `Đơn vị cung cấp` | ID, ID dịch vụ, Tên đơn vị, Địa chỉ, Số điện thoại, Link, Tổng tiền (VND), Dự kiến chọn, Đánh giá, Ghi chú, Thứ tự |
| `Chi tiết đơn vị` | ID, ID đơn vị, Dịch vụ con, Giá tiền (VND), Thứ tự |

`parents`: `Đơn vị cung cấp` → `Loại dịch vụ`; `Chi tiết đơn vị` → `Đơn vị cung cấp`.

State trên web:

- `serviceTypes: [{id, name, note, order}]`
- `vendors: [{id, typeId, name, address, phone, link, total, chosen, rating, note, order}]`
- `vendorItems: [{id, vendorId, name, price, order}]`

Quy tắc đọc (giống nhau ở `sheet-schema.js` và `normalizeState`): `total`, `price` trống hoặc số ≥ 0; `rating` trống hoặc số 1–5 có một chữ số thập phân; `chosen` là boolean; dòng mồ côi bị bỏ khi hiển thị; sắp theo `order`.

`order` **được lưu trong state**, không đánh lại theo vị trí như các tab cũ. Dòng mới lấy `order` lớn nhất trong cùng cha + 1. Nhờ vậy xóa một dòng chỉ sinh một lệnh, không kéo theo lệnh sửa Thứ tự của các dòng khác.

## 3. Tính tiền

- **Giá của đơn vị** = Tổng tiền nếu đã nhập; để trống thì lấy tổng giá các dịch vụ con có giá; không có cả hai thì "Chưa có giá".
- Tổng tiền đã nhập mà khác tổng dịch vụ con: hiện ghi chú nhỏ "Tổng chi tiết: …", không tự sửa số người dùng nhập.
- **Chi phí của dịch vụ** = tổng giá các đơn vị dự kiến chọn của dịch vụ đó.
- **Chi phí tổng** = tổng chi phí của mọi dịch vụ.
- Đơn vị dự kiến chọn chưa có giá tính là 0, và giao diện báo số đơn vị chưa có giá.

## 4. Giao diện

**Phần 1: Chi phí.** Số tổng nổi bật, số dịch vụ đã chọn được đơn vị (vd. "3/5 dịch vụ đã có đơn vị"), và chart (`WeddingCharts`: donut cơ cấu và/hoặc bars theo dịch vụ). Dịch vụ chưa chọn đơn vị vẫn có tên trong danh sách kèm chữ "Chưa chọn đơn vị". Chưa có chi phí nào: hiện thông báo thay cho chart.

**Phần 2: Các dịch vụ.** Mỗi dịch vụ là một card: tên, số đơn vị, chi phí dự kiến hoặc "Chưa chọn đơn vị". Có nút Thêm dịch vụ; mỗi card có nút Sửa, Xóa. Bấm card thì phần 3 đổi nội dung. Card đang chọn có chữ hoặc biểu tượng, không chỉ đổi màu. Mặc định chọn dịch vụ đầu tiên; không có dịch vụ nào thì hiện "Chưa có dịch vụ nào".

**Phần 3: Đơn vị cung cấp** của dịch vụ đang chọn.

- Khối **Đơn vị dự kiến chọn** luôn ở trên cùng, không bị bộ lọc ẩn đi. Trống thì báo "Dịch vụ … chưa chọn được đơn vị". Chọn từ 2 đơn vị trở lên thì hiện tổng chi phí của dịch vụ.
- Danh sách **các đơn vị khác**: ô tìm theo tên (không phân biệt dấu và hoa thường), sắp xếp Mặc định / Giá thấp đến cao / Giá cao đến thấp / Đánh giá cao. Đơn vị chưa có giá luôn xếp cuối khi sắp theo giá. Lọc không ra kết quả thì có thông báo riêng.
- Mỗi đơn vị: tên, giá tổng **nổi bật nhất**, địa chỉ, SĐT (Gọi/Zalo), link, đánh giá dạng số (vd. 4,6/5), ghi chú, danh sách dịch vụ con kèm giá (không có giá thì "Chưa có giá").
- Nút **Chọn đơn vị này** / **Bỏ chọn**. Chọn được nhiều đơn vị. Bỏ chọn thì đơn vị về lại danh sách ở vị trí cũ theo cách sắp xếp.
- Nút Thêm đơn vị chỉ dùng được khi đã chọn dịch vụ.
- Link chỉ mở được khi là `http://` hoặc `https://`; các dạng khác (vd. `javascript:`) chỉ hiện chữ. Người dùng gõ thiếu giao thức thì thêm `https://` lúc lưu.

**Popup đơn vị:** Tên*, Loại dịch vụ (mặc định là dịch vụ đang chọn, đổi được), Địa chỉ, SĐT, Link, Tổng tiền, danh sách dịch vụ con (thêm/xóa từng dòng gồm tên và giá), Đánh giá, Ghi chú. Dòng con trống cả tên lẫn giá thì bỏ; có giá mà không có tên thì báo lỗi và không đóng popup. Sửa đơn vị giữ nguyên ID các dòng con cũ. Chuyển đơn vị sang dịch vụ khác thì bỏ dự kiến chọn.

**Xóa:**

- Dịch vụ: hỏi 2 lần. Lần 1: dịch vụ sẽ mất. Lần 2: nêu số đơn vị cung cấp sẽ bị xóa theo khỏi Google Sheets, không khôi phục được. Hủy ở lần nào cũng không xóa gì. Đồng ý cả hai thì xóa dịch vụ, đơn vị và chi tiết.
- Đơn vị: hỏi 1 lần, đồng ý thì xóa cả chi tiết.

## 5. Hiệu năng

GET và POST vẫn trả toàn bộ Sheet như hiện nay: hàng đợi, gộp lệnh và chế độ mất mạng đều cần đủ dòng, tải từng phần dễ khiến dòng chưa tải bị hiểu nhầm là đã xóa. Phần giảm tải nằm ở hiển thị: chỉ dựng đơn vị và dịch vụ con của dịch vụ đang chọn. Chart và tổng tiền tính một lượt cho mọi dịch vụ.

## 6. An toàn dữ liệu khi đồng bộ

Hàng đợi hiện chỉ đúng với 2 cấp. Các điểm phải xử lý và có test:

1. **Xóa dây chuyền 3 cấp.** `applyOps` và `Code.gs` phải xóa cả cháu. Xóa dịch vụ chỉ gửi một lệnh.
2. **Gộp lệnh khi xóa.** Thêm dịch vụ, đơn vị, chi tiết rồi xóa dịch vụ khi chưa gửi: không lệnh nào còn lại.
3. **Đổi dịch vụ của đơn vị vừa thêm, chưa gửi.** `compactOps` dời lệnh thêm đơn vị xuống cuối; lệnh thêm chi tiết phải dời theo, nếu không chi tiết tới Sheet trước đơn vị và bị mất.
4. **Đổi dòng cha của dòng đã có trên Sheet.** Hiện lệnh sửa được gộp vào lệnh sửa cũ, đứng trước lệnh thêm dòng cha mới nên bị từ chối `missing-parent`. Lỗi này đang có sẵn với Khách mời (chuyển sang nhóm vừa tạo khi mất mạng). Cách sửa: lệnh sửa có cột cha thì không gộp, xếp riêng ở cuối.
5. **Sửa đơn vị làm xóa hơn 3 dịch vụ con.** Lưới an toàn `MAX_DELETES_PER_ACTION` sẽ chặn nhầm; `Chi tiết đơn vị` được miễn đếm như `Checklist`.
6. **Dòng cha bị xóa trên máy khác** (`missing-parent`): lệnh bị bỏ, dữ liệu vừa nhập biến mất khỏi web. Phải tạo bản sao trên máy trước khi bỏ, như với lệnh `rejected`.
7. **`Code.gs` cũ + web mới:** lệnh của 3 tab mới bị giữ trong hàng đợi, không mất, có thông báo. **`Code.gs` mới + web cũ:** web cũ bỏ qua 3 tab lạ.
8. Bản sao trên máy, xuất/nhập JSON và nhiều tab trình duyệt phải mang đủ 3 mảng mới. JSON cũ không có 3 mảng này vẫn nhập được.
