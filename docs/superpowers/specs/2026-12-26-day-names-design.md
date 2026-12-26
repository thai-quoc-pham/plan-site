# Sửa tên ngày ở tab Lịch trình

Ngày duyệt: 26/12/2026. Người duyệt: chủ dự án.

## Yêu cầu
- Một nút **Sửa tên ngày** để đổi tên các ngày ("Dạm ngõ", "Sự kiện khác", "Ngày cưới"...).
- Ngày chưa đặt tên giữ cách đặt tên cũ; ngày mới thêm vẫn là "Sự kiện khác".

## Thiết kế
- Popup liệt kê mọi ngày đang có trong lịch, mỗi ngày một ô tên. Để trống, hoặc gõ đúng tên tự động, thì ngày trở về tên tự động. Tối đa 60 ký tự.
- Tên hiện ở tiêu đề ngày và nút chọn ngày.
- Mỗi tên là một dòng riêng trong tab `Cài đặt`: khóa `dayName:YYYY-MM-DD`. Hai người đổi tên hai ngày khác nhau không ghi đè nhau.
- Khóa chỉ có trong `state.meta` khi dòng đó có thật. Không tạo sẵn khóa rỗng: lệnh `update` vào dòng chưa có trên Sheet sẽ bị trả `missing` và mất thay đổi. Vì vậy `parse()` bỏ các khóa này của dữ liệu máy trước khi đọc tab `Cài đặt`.
- Bỏ tên riêng là sửa giá trị thành trống, không xóa dòng.
- Khôi phục bản sao hoặc JSON giữ lại các khóa đang có mà bản khôi phục không có (dòng đó vẫn còn trên Sheet).
- Không đổi `Code.gs`, cột hay danh sách tab. Web cũ bỏ qua các khóa này.
- Tên gắn với ngày: dời mốc sang ngày khác thì tên không đi theo.
