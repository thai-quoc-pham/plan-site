# Kế hoạch: tải dữ liệu theo từng tab

> **Cho agent thực hiện:** làm từng việc theo `superpowers:subagent-driven-development` hoặc `superpowers:executing-plans`. Đánh dấu `- [x]` khi xong bước.

**Mục tiêu:** mở tab nào chỉ tải dữ liệu tab đó; có sẵn trên máy thì hiện ngay rồi tải mới một lần.

**Cách làm:** Apps Script nhận danh sách tab cần đọc (`tabs`, tùy chọn). `SheetStore` tải và ghép từng phần, phân biệt "chưa tải" với "trống". `app.js` gọi tải khi mở tab và không khóa trang nữa.

**Công nghệ:** HTML/CSS/JavaScript thuần, Apps Script, Node 22 chỉ để chạy test.

**Spec:** `docs/superpowers/specs/2026-12-16-lazy-tab-load-design.md` (đọc trước khi làm)

## Ràng buộc chung

- Không đổi `sheet-schema.js`, tên tab, cột, tiêu đề, định dạng lệnh.
- Không gọi URL `/exec` thật. Thử giao diện trên bản chép ở thư mục tạm có `webAppUrl: ''` hoặc Sheet giả.
- Không thư viện, không bước build. Giao diện và comment tiếng Việt, tên biến tiếng Anh.
- TDD: test đỏ trước, `npm test` xanh sau mỗi việc. Mốc hiện tại: 108 pass.
- Nhánh `dev`, không push. Chỉ commit khi người dùng cho phép. Không commit `Thucdon/`.

## Cần soi kỹ khi review

1. Form mở trên dữ liệu cũ, Sheet về giữa chừng, bấm Lưu: chỉ ô người dùng sửa được ghi (T-03).
2. Khôi phục bản sao hoặc thêm mẫu khi tab đích chưa tải: không tạo dòng trùng, không ghi dữ liệu mẫu (T-04).
3. Lệnh chờ từ lần mở trước thuộc tab chưa mở lần này: vẫn được gửi, không bị loại (T-02).
4. Chuyển tab liên tục khi mạng chậm: dừng đúng ở tab cuối, không xếp hàng nhiều lần tải (T-02).
5. Tab phụ mở một tab mà tab chính chưa tải: có dữ liệu, không hiện danh sách trống (T-04).

## Thứ tự

```
T-01 (Apps Script) ─┐
                    ├─► T-03 (giao diện) ─► T-04 (đủ dữ liệu, nhiều tab) ─► T-05 (QC) ─► T-06 (tài liệu) ─► T-07 (triển khai)
T-02 (đồng bộ) ─────┘
```

T-01 và T-02 không chung file nên làm song song được. T-03 và T-04 cùng sửa `app.js` nên làm lần lượt.

---

## T-01 Apps Script đọc theo danh sách tab (coder)

**File:** `apps-script/Code.gs`, `tests/apps-script-test.cjs`

**Cung cấp:** hợp đồng ở spec mục 6.

- `read_(book, names)`: không truyền `names` thì đọc `NAMES`.
- `requestedTabs_(value)`: nhận chuỗi phân cách bằng dấu phẩy hoặc mảng, trả mảng tên hợp lệ không trùng theo thứ tự `NAMES`; trả `null` nghĩa là đọc tất cả. Chuỗi rỗng hoặc không truyền là `null`; mảng rỗng là `[]`.
- `doGet` truyền `e.parameter.tabs` vào `snapshot_`; `doPost` dùng `request.tabs`. Chỉ thêm trường `tabs` vào phản hồi khi yêu cầu có nêu tab.

**Test (đỏ trước):**
- [ ] `GET` không có `tabs`: đủ 14 tab, không có trường `tabs`.
- [ ] `GET ?tabs=Cài đặt,Công việc`: đúng 2 tab, và Sheet giả xác nhận 12 tab kia **không bị gọi** `getSheetByName`.
- [ ] Tên lạ, tên trùng, khoảng trắng quanh tên: bỏ qua hoặc gộp, không lỗi.
- [ ] Tab tùy chọn có tiêu đề lạ: có trong `tabs`, không có trong `matrices`, không bị ghi.
- [ ] Thiếu tab `Ngân sách`: hỏi `Công việc` vẫn được; hỏi `Ngân sách` trả `Thiếu tab`.
- [ ] `POST {ops}` trả 14 tab; `POST {ops, tabs}` ghi đúng và chỉ trả tab nêu tên; `tabs: []` ghi đúng, trả `matrices: {}`.
- [ ] Gửi lại cùng `opId` kèm `tabs` khác: vẫn là `duplicate`.
- [ ] `GET` trên Sheet đủ tab không gọi `setValues`, `insertSheet`, `deleteRow` lần nào.

**Xong khi:** test trên và test cũ của `Code.gs` xanh.

## T-02 Đồng bộ từng phần (coder)

**File:** tạo `tab-data.js`, `tests/tab-data-test.cjs`; sửa `sheet-sync.js`, `tests/store-test.cjs`, `tests/services-sync-test.cjs`

**Cung cấp cho T-03, T-04:**

`tab-data.js` (`window.WeddingTabData`, xuất được cho Node như `stats.js`):
- `tabsFor(viewTab)`: mảng tab Sheet theo bảng ở spec mục 3; tab lạ dùng `schedule`.
- `withFamily(names)`: thêm mọi tab cha, con, cháu theo `SheetSchema.parents`.

`SheetStore`:
- `load(names)`: Promise, xong khi các tab đó đã tải; lỗi thì reject. Đang bận thì chờ lượt.
- `request(names)`: như `load` nhưng chỉ giữ yêu cầu mới nhất đang chờ, dùng khi chuyển tab.
- `connect()`: giữ lại, bằng `load(tất cả)`.
- `isLoaded(names)`, `isFresh(names, ms)`; `legacy` là `true` khi phản hồi không có `tabs`.
- `onRemote(view, notices, {rejected, tabs})`: thêm `tabs` là các tab vừa nhận.

**Các thay đổi bên trong:**
- `remoteRows` chỉ giữ tab đã tải. `view()` lấy tab chưa tải từ `getState()` tại lúc gọi.
- `remoteTabs` tách thành hai khái niệm: **đã tải** và **vắng trên Sheet**. `held()` và thông báo `HOLD` chỉ dựa vào "vắng".
- `flush()`: trước khi gửi, nếu có lệnh của tab chưa tải thì `GET` nhóm tab đó.
- `POST` gửi kèm `tabs: withFamily(tab của các lệnh trong lượt)`. `flushOnExit` gửi `tabs: []`.
- GET và POST dùng chung cờ `busy`.
- Một lần tải lỗi không xóa trạng thái của tab đã tải trước đó.

**Test (đỏ trước):**
- [ ] `tabsFor` khớp bảng spec; với cả 6 tab, kết quả chứa đủ tab cha và tab con của mọi tab trong đó.
- [ ] Tải `Công việc` không làm đổi dữ liệu máy ở tab khác và không báo `HOLD`.
- [ ] Mở lần lượt 6 tab cho ra cùng `rowsFor` với `connect()` (trừ `Ràng buộc chỗ ngồi`).
- [ ] Lệnh chờ ở `Ngân sách` từ lần trước, mở trang ở To-do: có `GET` nhóm Ngân sách rồi mới `POST`, hàng đợi về 0.
- [ ] Lệnh chờ ở tab chưa tải mà Code.gs cũ không có: lệnh được giữ, không gửi, báo `HOLD`.
- [ ] Sửa trong lúc `GET` đang chạy: thay đổi còn trong `view()`, `POST` chỉ đi sau khi `GET` xong.
- [ ] `request` 5 tab liên tiếp khi đang bận: chỉ thêm đúng một `GET`, cho tab cuối.
- [ ] Xóa loại dịch vụ 3 cấp: phản hồi có cả 3 tab, không còn dòng con nào trong `view()`.
- [ ] Code.gs cũ (không có `tabs`): `legacy` đúng, mọi tab coi là đã tải.
- [ ] Áp lại hàng đợi lên dữ liệu máy đã có sẵn thay đổi (thêm, sửa, xóa, đổi dòng cha) cho ra kết quả y như cũ.

**Xong khi:** `npm test` xanh; không xóa test cũ, chỉ chỉnh server giả để hiểu `tabs`.

## T-03 Giao diện tải theo tab (coder)

**File:** `app.js`, `index.html`, `styles.css`, `tests/render-test.cjs`. Dùng skill `ui-ux-pro-max` cho khung tải và báo lỗi.

**Dùng:** `WeddingTabData`, `SheetStore.request/load/isFresh/legacy` từ T-02.

**Các thay đổi:**
- Biến `cached` (Set tên tab Sheet). `persist()` ghi `{...state, cachedTabs:[…]}` vào khóa `KEY` hiện có. Khóa cũ không có `cachedTabs` thì coi như đủ 14 tab.
- Chưa có dữ liệu máy và đã cấu hình Sheet: state khởi đầu là các mảng rỗng, `cached` rỗng. `webAppUrl` trống thì giữ `defaultState()`.
- `openTabData(tab)`: gọi lúc khởi động và ở `case 'tab'`. Bỏ qua khi `isFresh(…, 30000)`, hoặc khi `legacy` và đã tải.
- `render()`: thiếu tab trong `cached` thì dựng khung đang tải, hoặc khung lỗi kèm nút Thử lại (cao ≥ 44px).
- `Cài đặt` chưa tải: ẩn tên mặc định ở đầu trang, khóa nút "Sửa tên và ngày cưới" và "Cài đặt".
- Bỏ `app.inert`. Bỏ việc đưa `view.scheduleDate` về `all` và toast ở lần tải nền.
- `applyRemote()`: đang mở popup hoặc kéo thả thì hoãn, làm sau khi `update()` của form đã chạy. Dữ liệu không đổi thì không dựng lại trang. Khi dựng lại thì giữ tiêu điểm, vị trí con trỏ, chữ đang gõ ở ô tìm và ô thêm nhanh khách, vị trí cuộn.
- Bản sao "Trước khi tải từ Sheets": tối đa một lần mỗi lần mở trang; `cached` rỗng thì không lưu.
- Thêm `tab-data.js` vào `index.html` trước `sheet-sync.js`, đổi `?v=` ở mọi dòng.

**Test (đỏ trước):**
- [ ] Với mỗi tab trong 6 tab: mở trang, URL `GET` đầu tiên hỏi đúng danh sách ở spec mục 3.
- [ ] Có dữ liệu máy: nội dung và nút thao tác có mặt trước khi `GET` trả lời.
- [ ] Chưa có dữ liệu máy: có `aria-busy`, không có nút thêm, không có dữ liệu mẫu; `GET` lỗi thì có nút Thử lại và bấm được.
- [ ] Dữ liệu `localStorage` của bản cũ: hiện đủ cả 6 tab, không sinh lệnh nào.
- [ ] Chuyển sang tab khác: thêm một `GET`; quay lại trong 30 giây: không thêm.
- [ ] Mở form việc A, Sheet về với `Hạn` mới, người dùng chỉ đổi `Ghi chú` rồi lưu: lệnh chỉ có `Ghi chú`, và `Hạn` mới hiện ra sau đó.
- [ ] Đang gõ ở ô tìm và ô thêm nhanh khách thì Sheet về: chữ và tiêu điểm còn nguyên.
- [ ] Chuyển qua 6 tab có dữ liệu khác Sheet: chỉ thêm một bản sao trên máy.
- [ ] Code.gs cũ: mở trang một `GET`, chuyển tab không thêm `GET`.

**Xong khi:** `npm test` xanh; thử bằng Sheet giả ở 375px và 1280px.

## T-04 Thao tác cần đủ dữ liệu và nhiều tab trình duyệt (coder)

**File:** `app.js`, `tests/render-test.cjs`

**Các thay đổi:**
- `withTabs(names, action)`: tải các tab rồi chạy `action`; lỗi thì toast và không chạy. Khi đang tải, nút bị khóa và có `aria-busy`.
- Đủ 14 tab cho: `export-json`, `restore-backup`, `add-missing-backup`, `import-json`, `reload-sheet`. Nội dung mẫu: `tabsFor` của tab đích.
- Xuất JSON khi không tải được: đủ 14 tab trong `cached` thì hỏi xác nhận, thiếu thì báo tab nào thiếu.
- Tên bản sao ghi tab còn thiếu, ví dụ "Trước khi tải từ Sheets (chưa gồm: Ngân sách)".
- Tab phụ cần tab chưa có: ghi `{tabs, at}` vào `wedding-planner-load-request-v1`; tab chính nghe sự kiện `storage` rồi gọi `request`. Thao tác cần đủ 14 tab ở tab phụ: có đủ trong `cached` thì chạy như cũ, thiếu thì `followerToast()`.
- Nhận state qua sự kiện `storage` thì lấy luôn `cachedTabs` trong đó. Đang mở popup thì hoãn như T-03.
- `resumeSync`: tab đang mở chưa tải được thì tải lại tab đó.

**Test (đỏ trước):**
- [ ] Mở trang ở Lịch trình rồi thêm việc mẫu To-do khi Sheet đã có đủ: không sinh lệnh `add` nào.
- [ ] Xuất JSON khi mới mở một tab: tệp có dữ liệu cả 14 tab.
- [ ] Khôi phục bản sao thiếu Ngân sách: không có lệnh nào ở tab `Ngân sách`.
- [ ] Tải đủ 14 tab bị lỗi: khôi phục, nhập JSON và thêm mẫu không chạy, không sinh lệnh.
- [ ] Tab phụ mở Nhà hàng khi tab chính chưa tải: tab chính gửi một `GET`, tab phụ hiện dữ liệu.
- [ ] Tab phụ ghi state cũ thiếu `Ngân sách`: tab chính coi là chưa tải, không hiện danh sách trống.

**Xong khi:** `npm test` xanh.

## T-05 Kiểm thử (qc)

Chạy bản chép ở thư mục tạm với Sheet giả trả lời chậm 2–3 giây. Không gọi `/exec` thật.

- [ ] Cả 6 tab: có dữ liệu máy, chưa có, tải lỗi, mất mạng giữa chừng rồi có lại.
- [ ] Thêm, sửa, xóa ở cả 6 tab trong lúc đang tải; so Sheet giả với giao diện.
- [ ] Ma trận web mới/cũ với Code.gs mới/cũ (bản cũ lấy từ commit `840d4d0`): không mất dòng, không trùng dòng.
- [ ] Nâng cấp với `localStorage` thật của bản cũ, gồm hàng đợi còn lệnh và nháp nhà hàng.
- [ ] Hai tab trình duyệt: đóng tab chính khi tab phụ đang chờ dữ liệu.
- [ ] Bàn phím, trình đọc màn hình, 375px và 1280px.
- [ ] Đếm số tab Sheet đọc và số byte phản hồi cho từng tab, so với tải cả 14 tab.

**Xong khi:** không còn lỗi Critical hoặc Important; báo cáo có bảng số đo.

## T-06 Tài liệu (ba)

**File:** `README.md`, `docs/project-graph.html`, bảng Stack trong `.claude/CLAUDE.md`

- [ ] README: mục "Cách đồng bộ" theo hành vi mới, thêm `tab-data.js` vào bảng mã và danh sách file đưa lên Pages, sửa câu "Website vẫn tải cả Sheet một lần khi mở trang" và câu về phản hồi kèm dữ liệu mới nhất.
- [ ] README: bước dán `Code.gs`; nói rõ dữ liệu trên Sheet không đổi.
- [ ] Graph: thêm `tab-data.js`, cập nhật luồng GET/POST và số dòng.

## T-07 Triển khai (người dùng làm, team lead hướng dẫn)

1. Trước khi đổi gì: mở web, tab Network, ghi thời gian yêu cầu `exec`.
2. Dán `Code.gs` mới → **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới**, giữ URL `/exec`. Web đang chạy vẫn dùng bình thường.
3. Cho phép merge `dev` vào `main` và push để phát hành web.
4. Đo lại ở từng tab, so với bước 1.

Quay lui: đưa `main` về commit trước, hoặc chọn lại phiên bản Apps Script cũ. Hai việc độc lập, không cần sửa gì trên Sheet.
