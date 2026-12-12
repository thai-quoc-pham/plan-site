# Đồng bộ Google Sheets không mất dữ liệu — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nhập liên tục trên web mà không mất dữ liệu: đồng bộ nhanh hơn, tự thử lại, tự gộp khi Sheet bị sửa nơi khác, không bao giờ tự xóa dữ liệu trên máy.

**Architecture:** Dữ liệu trên máy là nguồn chuẩn, Sheet là bản sao. `SheetStore` gọi Apps Script bằng `fetch` CORS (đọc được phản hồi), ghi thẳng với phiên bản đã biết, gộp ba chiều theo ID dòng khi xung đột. Chỉ một tab trình duyệt được đồng bộ (Web Locks), các tab khác nhận dữ liệu qua sự kiện `storage`. Trước mọi thao tác thay dữ liệu máy, lưu một bản sao vào `localStorage`.

**Tech Stack:** JavaScript thuần (không build), Google Apps Script, kiểm thử `node --test tests/*.cjs` với `vm`.

**Spec (đã được người dùng duyệt ở hội thoại 2026-12-12):**
- Đo thực tế: mỗi lần đọc Apps Script 3,0–4,6 s; mỗi đợt hiện tại gồm GET → POST → GET (≈10–15 s).
- Apps Script trả `access-control-allow-origin: *` cho GET lẫn redirect của POST → web đọc được phản hồi.
- Giai đoạn 1 (web): bản sao trước khi thay dữ liệu máy; bỏ GET trước khi ghi; đọc phản hồi POST; timeout 45 s; thử lại 2/5/15/30/60 s, thử lại khi `online` và khi quay lại tab; gửi `keepalive` khi rời trang (≤ 64 KB); cảnh báo `beforeunload` khi còn thay đổi chưa gửi; chỉ một tab ghi; trạng thái hiện tab chưa đồng bộ, giờ đồng bộ cuối, nút "Thử lại".
- Giai đoạn 2 (Code.gs + web): POST trả phiên bản + dữ liệu đã ghi (1 lượt/đợt); gộp lệnh định dạng cột; gộp ba chiều theo ID dòng thay vì bắt người dùng chọn.

## Global Constraints

- Không thêm thư viện, không bước build; tệp mới phải thêm `<script>` vào `index.html` trước `app.js`.
- Web phải chạy được với **cả Code.gs cũ** (POST trả `{ok:true}`, xung đột trả `{ok:false,error:'Tab X đã thay đổi.'}`) cho tới khi người dùng triển khai lại.
- Không bao giờ xóa thay đổi chưa đồng bộ mà không có bản sao (`LocalBackups`).
- Thông điệp giao diện bằng tiếng Việt, theo giọng hiện có.
- Không đẩy lên GitHub (chỉ commit trên `dev`).
- `npm test` phải xanh sau mỗi task.

## Review Focus

1. Phản hồi POST bị mất nhưng Sheet đã ghi (mạng chập chờn) → lần sau nhận ra là dữ liệu của chính mình, không gộp, không hồi sinh dòng đã xóa. (Task 3 test "ghi được nhưng mất phản hồi")
2. Người dùng bấm tiếp trong lúc POST đang chạy → không báo xung đột giả, thay đổi mới được gửi đợt sau. (Task 3)
3. Thiết bị khác thêm nhóm khách + khách, máy này sửa khách → gộp không làm mất khách mồ côi. (Task 2 `mergeState` sửa cha)
4. Đóng tab khi đang có thay đổi → `keepalive` gửi đi, lần mở sau nhận ra bản đã gửi. (Task 3 `flushOnExit`)
5. Mở hai tab → tab sau không ghi đè dữ liệu của tab trước. (Task 5 render-test sự kiện `storage`)

---

### Task 1: Code.gs trả phiên bản sau khi ghi, gộp định dạng cột

**Files:**
- Modify: `apps-script/Code.gs` (`snapshot_`, `doPost`)
- Test: `tests/apps-script-test.cjs`

**Interfaces:**
- Produces: POST thành công → `{ok:true, revisions:{[tab]:sha}, matrices:{[tab]:matrix}}` chỉ cho tab đã ghi, đọc lại sau `SpreadsheetApp.flush()`. POST xung đột → `{ok:false, conflict:[tab...], error:'Tab X đã thay đổi.', matrices:{7 tab}, revisions:{7 tab}}`. Lỗi khác giữ dạng `{ok:false,error}`.
- `read_(book)` → `{matrices, revisions}` không khóa; `snapshot_()` = khóa + `read_`.

- [ ] **Step 1: Viết test hỏng** trong `tests/apps-script-test.cjs`:
  - sau POST ghi 2 tab: `result.revisions['Công việc'] === get().revisions['Công việc']`, `result.matrices['Công việc'][1][2]==='Đặt thiệp'`, `Object.keys(result.matrices).length===2`.
  - POST với `expected` cũ: `result.conflict` deep-equal `['Công việc']`, `Object.keys(result.matrices).length===7`, `result.revisions['Công việc']===get().revisions['Công việc']`.
  - mock sheet thêm `getRangeList(a1s)` → `{setNumberFormat}` ghi `formats` và đếm `rangeListCalls`; `getRange().setNumberFormat` đếm `singleFormatCalls`. Sau mỗi POST có dòng: `singleFormatCalls===0`, mỗi tab ghi đúng 1 `rangeListCalls`; các assert giữ số 0 đầu hiện có vẫn đúng.
- [ ] **Step 2:** `node tests/apps-script-test.cjs` → FAIL ở `result.revisions` undefined.
- [ ] **Step 3: Sửa Code.gs.** Tách `read_`; `doPost` gom tab lệch phiên bản rồi trả xung đột kèm `read_(book)`; định dạng văn bản dùng `sheet.getRangeList(a1List).setNumberFormat('@')` với A1 của từng cột chữ (`col(n)` → chữ cái, cột ≤ 26).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Code.gs: POST trả phiên bản và dữ liệu đã ghi, gộp lệnh định dạng`.

### Task 2: Gộp ba chiều theo ID dòng

**Files:**
- Modify: `sheet-schema.js` (thêm và export `mergeRows`, `mergeState`)
- Test: `tests/merge-test.cjs` (mới)

**Interfaces:**
- Produces: `mergeRows(base: Row[], local: Row[], remote: Row[]) → Row[]` — Row là mảng, ID ở cột 0.
- Produces: `mergeState(local: State, remote: State, baseRows: {[tab]: Row[]}, names: string[]) → State` — gộp các tab `names`, các tab khác lấy từ `local`; dựng lại state bằng `matrixFor`-style + `parse(matrices, local)`.

Quy tắc `mergeRows` (b/l/r là dòng cùng ID ở base/local/remote, so bằng `JSON.stringify`):

| có ở | điều kiện | kết quả |
|---|---|---|
| l, r | l==r hoặc r==b | l |
| l, r | l==b | r |
| l, r | cả hai đổi | từng ô: ô l==b lấy r, ngược lại lấy l (máy này thắng khi cùng ô) |
| chỉ l | không có b | l (thêm mới trên máy) |
| chỉ l | l==b | bỏ (nơi khác đã xóa) |
| chỉ l | l≠b | l (giữ sửa trên máy) |
| chỉ r | không có b | r (nơi khác thêm) |
| chỉ r | r==b | bỏ (máy này đã xóa) |
| chỉ r | r≠b | r (nơi khác sửa sau khi máy này xóa: giữ) |

Thứ tự: theo `local`, dòng chỉ có ở `remote` nối cuối theo thứ tự `remote`.
`mergeState` sửa cha mồ côi: với `Checklist→Lịch trình` và `Khách mời→Nhóm khách` (cột tham chiếu 1), nếu dòng con trỏ tới ID cha không có thì thêm dòng cha từ `remote`, rồi `base`; không tìm thấy thì bỏ dòng con.

- [ ] **Step 1: Viết test hỏng** `tests/merge-test.cjs`: một `assert.deepEqual` cho mỗi hàng của bảng trên (9 ca), thêm ca thứ tự (dòng remote mới nằm cuối), và ca `mergeState`: remote thêm nhóm `g2` + khách `p2` trong `g2`, local sửa tên khách `p1`, chỉ gộp `['Khách mời']` → state có nhóm `g2`, khách `p2`, tên `p1` theo local.
- [ ] **Step 2:** `node tests/merge-test.cjs` → FAIL `mergeRows is not a function`.
- [ ] **Step 3:** Cài `mergeRows`, `mergeState` trong `sheet-schema.js`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Gộp ba chiều theo ID dòng khi Sheet bị sửa nơi khác`.

### Task 3: SheetStore — fetch CORS, ghi thẳng, gộp khi xung đột, thử lại, keepalive

**Files:**
- Modify: `sheet-sync.js` (viết lại phần truyền tải và `flush`)
- Test: `tests/store-test.cjs` (viết lại theo giao diện mới, giữ mọi ca cũ)

**Interfaces:**
- Consumes: `SheetSchema.mergeState` (Task 2); phản hồi Code.gs mới và cũ (Task 1).
- Produces: `new SheetStore(onStatus, getState, {onMerge?(state, tabs)})`.
  - `call(method:'GET'|'POST', body?) → Promise<object>`: `fetch` `mode:'cors'`, `redirect:'follow'`, `Content-Type: text/plain;charset=utf-8`, hủy sau `TIMEOUT_MS = 45000`. Test thay `store.call`.
  - `snapshot(fallback) → {state, revisions}` (GET qua `call`, bỏ JSONP).
  - `connect(fallback)`, `queue(names)`, `flush()`, `overwrite(state)` giữ tên cũ.
  - `flushOnExit()`: đồng bộ, gửi `fetch(endpoint, {method:'POST', keepalive:true, mode:'no-cors', body})` cho các tab dirty khác `baseline`, ghi `sent` trước; bỏ qua khi body > 60000 ký tự hoặc chưa connect.
  - `retryIn: number|null` — mili-giây tới lần thử lại kế; `RETRY_DELAYS = [2000,5000,15000,30000,60000]` (hết mảng thì giữ 60000).
  - `lastSyncedAt: number|null`; `retryNow()` đặt lại số lần lỗi rồi `flush()`.
- Lưu bền trong `QUEUE_KEY`: `pending`, `revisions`, `baseline` (chuỗi rows đã xác nhận trên Sheet, cặp với `revisions`), `sent: {[tab]: string[]}` (tối đa 5 bản đã gửi chưa xác nhận).

Thuật toán `flush` (tối đa 4 lượt trong một lần gọi):
1. Không chạy nếu chưa connect / đang bận / không có pending / `navigator.onLine === false` (trạng thái "Đang ngoại tuyến · chờ gửi: …").
2. Chụp rows hiện tại; `toWrite` = tab có rows ≠ `baseline`. Rỗng → xong.
3. Nhớ rows vào `sent[tab]`, lưu queue, POST `{changes, expected: revisions}` (không GET trước).
4. `ok` → nếu có `revisions` dùng `matrices` trả về để xác nhận (ghép vào `matrixFor(local)` rồi `parse`); không có (Code.gs cũ) → GET một lần để xác nhận. Cập nhật `revisions`, `baseline`, xóa `sent`.
5. Xung đột (`conflict` hoặc `error` khớp `/đã thay đổi/`) → lấy remote từ phản hồi, không có thì GET. Với tab lệch phiên bản: rows remote nằm trong `sent[tab]` → coi là bản của mình (`baseline` = remote); ngược lại `mergeState` với base = `baseline` (thiếu thì dùng remote) và state **hiện tại**, gọi `onMerge`. Cập nhật `revisions`/`baseline` theo remote, quay lại bước 2.
6. Lỗi mạng/timeout/`Sheet đang được cập nhật` → tạm thời: hẹn thử lại theo `RETRY_DELAYS`, trạng thái "Mất kết nối · thử lại sau N giây · chờ gửi: …". Lỗi khác từ server → dừng tự thử lại, hiện lỗi.
7. Thành công: trạng thái `✓ Đã đồng bộ lúc HH:MM`, hoặc "Chưa đồng bộ: <tab>, …" nếu còn pending.

- [ ] **Step 1: Viết lại test hỏng** `tests/store-test.cjs` với `store.call` giả lập server mới (đếm GET/POST) và cờ `legacy` giả lập server cũ. Các ca (mỗi ca assert cụ thể):
  1. Ghi 2 tab: đúng 1 POST, 0 GET; `pending.size===0`; trạng thái khớp `/Đã đồng bộ lúc \d\d:\d\d/`.
  2. `legacy`: 1 POST + 1 GET xác nhận.
  3. Bấm tiếp khi POST đang chạy: trạng thái không lỗi, Sheet có giá trị mới nhất sau lần flush kế.
  4. Ghi được nhưng `call` ném lỗi sau khi server đã áp dụng: lần sau không gọi `onMerge`, Sheet đúng giá trị mới nhất.
  5. Như 4 nhưng tạo `SheetStore` mới (tải lại trang) → tự phục hồi.
  6. Thiết bị khác sửa dòng khác cùng tab: `onMerge` được gọi với `['Công việc']`, cả hai thay đổi có trên Sheet.
  7. Cùng ô: giá trị máy này thắng.
  8. `legacy` + xung đột: GET rồi gộp, không báo lỗi.
  9. Lỗi mạng: `retryIn===2000`, lần 2 `5000`; thành công thì `retryIn===null`.
  10. Server trả lỗi kiểm tra (`ok:false, error:'Nội dung bắt đầu bằng dấu = …'`): `retryIn===null`, trạng thái lỗi.
  11. `navigator.onLine=false`: `call` không được gọi, trạng thái khớp `/ngoại tuyến/`.
  12. `flushOnExit`: `fetch` giả nhận `keepalive:true`, body chứa tab dirty; `sent` lưu trong `localStorage`.
  13. `overwrite` vẫn ghi đè cả 7 tab.
- [ ] **Step 2:** `node tests/store-test.cjs` → FAIL (chưa có `call`).
- [ ] **Step 3:** Viết lại `sheet-sync.js` theo thuật toán trên.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Đồng bộ: ghi thẳng, đọc phản hồi, tự gộp, tự thử lại, gửi khi rời trang`.

### Task 4: Bản sao dữ liệu trên máy

**Files:**
- Create: `backups.js`
- Modify: `index.html` (thêm `<script src="backups.js">` trước `app.js`)
- Test: `tests/backups-test.cjs` (mới)

**Interfaces:**
- Produces: `window.LocalBackups = { add(storage, state, reason) , list(storage) → [{at:number, reason:string, state}] }` (mới nhất trước), khóa `wedding-planner-backups-v1`, tối đa `MAX = 10`. Khi `setItem` ném lỗi đầy bộ nhớ: bỏ bản cũ nhất rồi thử lại, hết thì bỏ qua im lặng. Export cho Node như `sheet-schema.js`.

- [ ] **Step 1: Test hỏng:** thêm 12 bản → `list().length===10`, `list()[0].reason==='r11'`; storage ném `QuotaExceededError` khi > 3 bản → `add` không ném, `list().length===3`.
- [ ] **Step 2:** `node tests/backups-test.cjs` → FAIL.
- [ ] **Step 3:** Cài `backups.js`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Lưu bản sao dữ liệu máy trước khi thay thế`.

### Task 5: app.js — nối mọi thứ: một tab ghi, bản sao, cảnh báo, trạng thái

**Files:**
- Modify: `app.js` (khởi tạo `sheetStore`, `startSheet`, `reloadSheet`, `openSettings`, `handleAction`, cuối tệp đăng ký sự kiện)
- Modify: `styles.css` (danh sách bản sao, nếu cần)
- Modify: `README.md` (mục "Cách đồng bộ": tự gộp, bản sao, triển khai lại Code.gs)
- Test: `tests/render-test.cjs`

**Interfaces:**
- Consumes: `SheetStore` (Task 3), `LocalBackups` (Task 4).
- Hành vi:
  - `onMerge(newState, tabs)`: `LocalBackups.add(..., state, 'Trước khi gộp với thay đổi trên Sheet')`, thay `state`, `previousRows`, `persist`, `render`, toast "Đã gộp thay đổi từ nơi khác ở tab …".
  - Leader: `navigator.locks.request('wedding-planner-sync', {ifAvailable:true}, lock => …)`; có khóa → giữ đến khi đóng tab và chạy `startSheet`. Không có → chế độ phụ: trạng thái "Tab khác đang đồng bộ Google Sheets", `update()` chỉ lưu máy, xếp hàng chờ khóa (không `ifAvailable`) rồi `startSheet` khi được. Không có `navigator.locks` → coi là leader.
  - `storage` với `KEY`: nhận state mới, tính tab đổi so với `previousRows`, `render`; leader thì `sheetStore.queue(changed)`. Leader ghi trạng thái vào `wedding-planner-sync-status`; tab phụ hiển thị khi nhận `storage`.
  - `beforeunload`: còn `sheetStore.dirty.size` → `preventDefault()` + `returnValue=''`. `pagehide` → `sheetStore.flushOnExit()`. `online` và `visibilitychange` (visible) → `sheetStore.retryNow()`.
  - `reloadSheet` và nhánh thay dữ liệu máy bằng Sheet trong `startSheet`: khi dữ liệu máy khác Sheet → `LocalBackups.add(..., 'Trước khi tải từ Sheets')`. Xác nhận của `reloadSheet` nói rõ số tab chưa đồng bộ nếu có.
  - Cài đặt: mục "Bản sao trên máy" liệt kê ngày giờ + lý do, nút `data-action="restore-backup" data-id="<index>"`; khôi phục → confirm → `state=normalizeState(...)`, `update()` (đồng bộ lên Sheet). Nút "Thử đồng bộ lại" gọi `retryNow()`.

- [ ] **Step 1: Test hỏng** trong `tests/render-test.cjs` (mở rộng `boot` để ghi `win.addEventListener` handlers và cho `navigator.locks` tùy chọn):
  - `storage` với state mới chứa todo `t9` → `app.html()` có `t9`, và `store['wedding-planner-local-v1']` không bị ghi lại bằng state cũ.
  - Có `wedding-planner-backups-v1` một bản → mở Cài đặt, `app.modal()` khớp `/Bản sao trên máy/` và `data-action="restore-backup"`; bấm khôi phục → state lưu trùng bản sao.
  - Handler `beforeunload` tồn tại; với `navigator.locks` giả trả `null` (không có khóa) → html khớp `/Tab khác đang đồng bộ/`.
- [ ] **Step 2:** `node tests/render-test.cjs` → FAIL.
- [ ] **Step 3:** Sửa `app.js`, `styles.css`, `README.md`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Website: một tab đồng bộ, bản sao trên máy, cảnh báo khi rời trang`.

### Task 6: Kiểm tra trên trình duyệt thật

- [ ] Chạy preview `plan-site`; tải trang; xác nhận trạng thái "✓ Đã đồng bộ lúc …" sau khi tải.
- [ ] Đo bằng network: một thay đổi tạo đúng 1 POST (+1 GET khi Code.gs chưa triển khai lại), không có GET trước POST.
- [ ] Nhập 5 thay đổi liên tiếp nhanh → Sheet (đọc bằng GET) có đủ 5.
- [ ] Mở tab thứ hai → hiện "Tab khác đang đồng bộ"; sửa ở tab hai → tab một gửi lên.
- [ ] `npm test` toàn bộ xanh; ghi kết quả vào báo cáo.
