# Kế hoạch: tab "So sánh dịch vụ"

Spec: `docs/superpowers/specs/2026-12-16-service-compare-design.md`. Nhánh `dev`, không push. Làm theo TDD, `npm test` xanh sau mỗi việc.

Chạy tuần tự vì các việc cùng đụng `app.js` và `sheet-schema.js`.

## T-01 Dữ liệu và đồng bộ (coder)
File: `sheet-schema.js`, `sheet-sync.js`, `apps-script/Code.gs`, `app.js` (chỉ `defaultState`, `normalizeState`, `update`, `onRemote`), test tương ứng.

- [ ] 3 tab mới trong schema và `Code.gs` (`COLUMNS`, `OPTIONAL`, `BOOLEAN_COLS`, `NUMBER_COLS`, `PARENTS`, `CHILDREN`), comment "mười một tab" đổi thành "mười bốn".
- [ ] `rowsFor`, `parse`, `normalizeState`, `defaultState` cho 3 mảng mới, `order` lưu trong state.
- [ ] Spec mục 6, điểm 1–7, mỗi điểm ít nhất một test thất bại trước khi sửa.
- [ ] Test hai bên khớp: cùng một chuỗi lệnh 3 cấp cho kết quả giống nhau ở `applyOps` và `Code.gs`.

Xong khi: `npm test` xanh, không test cũ nào bị nới lỏng.

## T-02 Logic so sánh (coder)
File mới: `services.js` (`window.WeddingServices`), `tests/services-test.cjs`.

- [ ] Giá đơn vị, tổng theo dịch vụ, tổng chung, số đơn vị chưa có giá.
- [ ] Tìm theo tên không dấu, sắp xếp, tách nhóm dự kiến chọn và nhóm còn lại.
- [ ] Đọc dòng con từ popup, chuẩn hóa link, `order` kế tiếp.

## T-03 Giao diện (coder)
File: `app.js`, `styles.css`, `index.html`, `tests/render-test.cjs`.

- [ ] Nav, tiêu đề, mô tả, `TABS`, 3 phần trang, 2 popup, các hộp hỏi xóa theo spec mục 4.
- [ ] Nav 6 mục không vỡ ở 375px, 768px, 1280px.
- [ ] Đổi `?v=` ở mọi dòng; thêm `services.js` vào `index.html`.

## T-04 Kiểm thử (qc)
- [ ] Chạy bản chép ở thư mục tạm với `webAppUrl: ''`. Không gọi `/exec` thật.
- [ ] Case chính ở spec mục 4, và mất dữ liệu ở mục 6 với Apps Script giả.

## T-05 Tài liệu (ba)
- [ ] README, `docs/project-graph.html`, bảng thư mục trong `.claude/CLAUDE.md` nếu có số tab.

## Sau khi xong (người dùng)
Dán `apps-script/Code.gs` mới, tạo Phiên bản mới, giữ URL `/exec`. Nên làm trước khi phát hành web lên `main`.
