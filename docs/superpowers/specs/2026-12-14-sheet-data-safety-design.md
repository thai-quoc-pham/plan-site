# An toàn dữ liệu Google Sheets: sửa các lỗi mức Cao và Trung bình (thiết kế ngắn)

Ngày: 2026-12-14 · Nguồn: kết quả rà soát ngày 2026-12-13 (6 tình huống chạy trên Code.gs thật).

## Mục đích

Không thao tác nào trên web làm mất hay ghi sai dữ liệu trên Sheet, và một thay đổi lỗi không được làm kẹt các thay đổi khác.
Người dùng chọn sửa mục 1, 3, 4, 5, 6. **Mục 2 (mật khẩu) chưa làm**: endpoint vẫn công khai như README đã ghi.

## Mục tiêu / Không làm / Điều không được xảy ra

- Mục tiêu: sửa đúng 5 lỗi dưới đây, có test tái hiện từng lỗi.
- Không làm: mật khẩu (mục 2), các mục mức Thấp, đổi cấu trúc tab hay định dạng lệnh `{ops}`.
- Không được xảy ra: Code.gs mới làm hỏng web đang chạy bản cũ (và ngược lại); bất kỳ đường nào ghi đè hay xóa dòng không được nêu ID.

## Cách làm (mỗi mục một cách hợp lý, người dùng đã xem trước khi chọn bỏ mục 2)

1. **Một ô "xấu" làm kẹt cả hàng đợi.**
   - Code.gs: chuỗi bắt đầu bằng `=` được ghi thành `'` + chuỗi (Sheets lưu thành chữ); khi đọc, chuỗi bắt đầu bằng `'=` bỏ dấu `'` (đúng cả khi Sheets giữ hay ẩn dấu này).
   - Code.gs: kiểm tra từng lệnh riêng. Lệnh sai (ô > 10.000 ký tự, cột sai, kiểu sai…) có `status:'rejected'` kèm `error`; các lệnh khác vẫn được ghi. Lỗi cấp yêu cầu (body hỏng/quá lớn, quá nhiều lệnh, mã lệnh sai/trùng, quá 50 lệnh xóa hợp lệ, `{changes}` bản cũ) giữ nguyên như cũ.
   - Web: lệnh `rejected` bị bỏ khỏi hàng đợi; trước khi thay dữ liệu, web lưu bản sao trên máy và báo “bị Google Sheets từ chối”.
   - Web: `rowsFor` đổi `undefined/null` ở cột chữ thành `''` (hết lệnh sửa rỗng). Form có `maxlength` (ô chữ 500, ô nhiều dòng 5000).
3. **Ghi/xóa nhầm dòng khi đang sửa tay trên Sheet.** Trước mỗi lần ghi đè/sửa/xóa một dòng, Code.gs đọc lại ô ID ở dòng đó; không khớp thì đọc lại cả tab và tìm lại dòng. Giới hạn đã biết: vẫn còn khoảng hở vài mili giây, Apps Script không khóa được người sửa tay.
4. **Dòng gõ tay ở cuối tab bị ghi đè.** Chỉ dùng lại dòng cuối khi mọi ô của nó trống hoặc là hộp kiểm chưa đánh dấu.
5. **Form sửa âm thầm ghi đè.** Lưu form = dữ liệu cũ của dòng + các ô trên form (giữ `Nguồn` và mọi cột không có trên form). Ô chọn có giá trị lạ thì thêm giá trị đó vào danh sách. Ô ngày/giờ có giá trị sai định dạng thì hiện thành ô chữ.
6. **Gửi lại sau hơn 6 giờ ghi đè cả dòng.** Lệnh `add` gặp ID đã có: không ghi gì, trả `status:'exists'` (web không báo). Khôi phục bản sao/JSON vẫn sửa dòng đã có bằng lệnh `update` như trước; chỉ dòng mà web không thấy nhưng Sheet có mới được giữ bản Sheet.

## Tương thích khi triển khai

- Web mới + Code.gs cũ: `rejected`/`exists` không xuất hiện; web chạy như hiện nay.
- Web cũ (trong cache) + Code.gs mới: định dạng lệnh không đổi nên vẫn ghi được; web cũ không biết `rejected`/`exists` thì coi như xong lệnh, giống `duplicate`.
- Đổi `?v=` trong `index.html`. Người dùng phải dán lại Code.gs và triển khai **Phiên bản mới**.

## Phần để người làm tự quyết

Tên hàm phụ, nội dung thông báo theo giọng hiện có, chia commit theo task.
