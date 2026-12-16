# Không mất lệnh khi hai tab trình duyệt cùng sửa (thiết kế)

Ngày: 2026-12-16 · Trạng thái: đã duyệt ngày 2026-12-16

## 1. Lỗi

Cả hàng đợi nằm trong một khóa `wedding-planner-sheet-ops-v1`. Mọi tab đều đọc cả danh sách, sửa, rồi ghi lại cả danh sách. Tab này ghi đè thì lệnh tab kia vừa thêm biến mất và không lên Sheet. Đã tái hiện bằng `tests/queue-race-test.cjs` (5/5 ca đỏ): lúc thêm, lúc đánh dấu đã gửi, lúc bỏ lệnh đã gửi xong, và khi hai tab phụ cùng thêm.

## 2. Các hướng

| Hướng | Được | Không được |
|---|---|---|
| A. Mỗi tab một khóa hàng đợi | Chỉ tab đó thêm | Tab chính không được sửa khóa của tab khác nên cần thêm sổ "đã gửi tới đâu" và dọn khóa của tab đã đóng. Web cũ không thấy lệnh trong các khóa này |
| B. Web Locks quanh mọi lần ghi | Giữ một khóa dữ liệu | Khóa là bất đồng bộ: lệnh chưa được lưu ngay khi bấm, đóng trang lúc chờ khóa là mất. `append` và lúc `pagehide` đang đồng bộ |
| **C. Hộp thư + một người ghi (chọn)** | Thêm lệnh là một lần ghi khóa mới, không đọc gì trước, nên không có khe để ghi đè. Khóa cũ giữ nguyên định dạng | Thêm một loại khóa tạm |

## 3. Cách làm (hướng C)

- **Tab phụ, và tab chưa rõ vai:** mỗi lần thêm ghi một khóa riêng `wedding-planner-sheet-inbox-v1:<thời điểm>:<mã tab>:<số thứ tự>`. Không đụng `ops-v1`.
- **Tab chính** (đang giữ Web Lock, luôn chỉ có một) là nơi duy nhất ghi `ops-v1`. Khi có thư mới (sự kiện `storage`), trước khi gửi và lúc rời trang, nó:
  1. đọc các thư theo thứ tự thời điểm;
  2. gộp vào `ops-v1` bằng `compactOps`, bỏ qua `opId` đã có;
  3. ghi `ops-v1`, rồi mới xóa đúng các thư đã đọc.
- Tab vừa lên làm chính không gộp ngay lúc nhận vai mà gộp trước lần gửi đầu (sau khi tải Sheet): lần ghi cuối của tab vừa đóng có thể chưa kịp hiện ra ở tab này.
- Chỉ gửi lệnh đã nằm trong `ops-v1`. Đánh dấu đã gửi, gửi lại và bỏ lệnh sau khi xong giữ như hiện nay.

## 4. Các điều phải giữ

| Điều kiện | Cách bảo đảm |
|---|---|
| Thứ tự lệnh | Thư xếp theo thời điểm, mã tab, số thứ tự; trong một thư giữ nguyên thứ tự |
| Gộp lệnh cùng dòng | Vẫn dùng `compactOps`, không sửa |
| Gửi lại không làm hai lần | `opId` và dấu đã gửi không đổi; tắt máy giữa bước ghi và bước xóa thì lần sau bỏ qua `opId` đã có |
| Lệnh đang chờ khi nâng cấp | `ops-v1` vẫn là hàng đợi chính, không cần chuyển đổi |
| Quay lui web cũ | Lệnh đã gộp nằm trong `ops-v1`, đúng định dạng web cũ đọc được |
| Tab phụ lên làm chính | Gộp mọi thư còn lại, kể cả thư của tab đã đóng, rồi gửi |
| Bộ nhớ đầy | Không ghi được `ops-v1` thì giữ nguyên thư và báo lỗi như hiện nay |

## 5. Giới hạn còn lại

- **Lúc nâng cấp mà còn một tab đang chạy bản cũ:** nếu tab cũ là tab chính, lệnh từ tab mới phải chờ tới khi tab cũ đóng hoặc tải lại. Nếu tab cũ là tab phụ, lỗi cũ vẫn có thể xảy ra tới khi tab đó được tải lại. Nên đóng hoặc tải lại mọi tab sau khi phát hành.
- **Quay lui đúng lúc còn thư chưa gộp:** web cũ không thấy thư đó; nó vẫn ở trên máy và được gửi khi dùng lại web mới. Bình thường thư được gộp ngay khi tab chính nhận sự kiện.
- **Trình duyệt không có Web Locks** (Safari trước 15.4): mỗi tab tự coi là tab chính, như hiện nay, nên lỗi cũ vẫn còn ở đó.

## 6. Phạm vi và kiểm tra

- Sửa `sheet-sync.js` và phần nhận sự kiện `storage` trong `app.js`. Không đổi `Code.gs`, `sheet-schema.js`, cột hay dữ liệu Sheet; không phải triển khai lại Apps Script.
- Test: 5 ca đã có, cộng thêm thứ tự giữa hai tab, tắt máy giữa bước 3, lệnh chờ từ bản cũ, đổi tab chính, bộ nhớ đầy, bỏ thay đổi chưa gửi. Toàn bộ `npm test` xanh.
- Chrome với Sheet giả: 40 lần thêm dồn dập từ hai tab, không mất lệnh nào.
- Cập nhật README (bỏ "Hạn chế đã biết" ở dòng tương ứng, ghi giới hạn mục 5), `docs/project-graph.html`, `?v=` ở mọi dòng.
