# Ghi Google Sheets theo ID từng dòng — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dữ liệu trên máy bị trống (hay sai) không bao giờ làm trống Google Sheet. Mỗi thao tác thêm/sửa/xóa trên web chỉ đụng đúng dòng có ID đó; không còn đường nào ghi lại cả tab.

**Nguyên nhân hiện tại:** `flush()` / `flushOnExit()` / `overwrite()` trong `sheet-sync.js` gửi toàn bộ dòng của tab; `doPost` trong `Code.gs` `clearContent()` cả tab rồi `setValues()`. Phiên bản (`revisions`) chỉ chặn khi Sheet bị sửa nơi khác, nên bản trống trên máy vẫn được ghi. Các đường làm máy trống/sai: lỗi đọc `localStorage` → `defaultState()` (`app.js:174`) cộng hàng đợi cũ còn tab chờ gửi (`app.js:558`); sự kiện `storage` từ tab khác; nút "Xóa tất cả dữ liệu"; nút "Ghi dữ liệu máy lên Sheets".

**Architecture:** Sheet là nguồn chuẩn, máy là bản tạm. `state` trên web = ảnh chụp Sheet + các lệnh chưa gửi. Mỗi lần `update()` (thao tác người dùng), web so dòng trước/sau **theo ID** và sinh lệnh `add | update | delete`; lệnh vào hàng đợi trong `localStorage` rồi gửi lần lượt. `Code.gs` tìm dòng theo cột ID để thêm/sửa ô/xóa dòng, không có thao tác xóa cả tab. Phản hồi POST kèm ảnh chụp Sheet mới; web dựng lại `state` = ảnh chụp + lệnh còn trong hàng đợi.

**Tech Stack:** JavaScript thuần (không build), Google Apps Script, `node --test tests/*.cjs` với `vm`.

**Quyết định đã chốt với người dùng (2026-12-13):**
- Lệnh sửa một ID không còn trên Sheet: **bỏ qua và báo**, không tạo lại.
- Nút "Xóa tất cả dữ liệu": **bỏ**.
- Nút "Ghi dữ liệu máy lên Sheets": đổi thành **"Thêm dòng còn thiếu lên Sheets"**, chỉ gửi lệnh `add` cho ID có trên máy mà Sheet chưa có; không sửa, không xóa dòng nào.

## Định dạng lệnh

```js
// opId duy nhất (id() hiện có), tab là tên tab, id là giá trị cột ID (tab Cài đặt: cột Khóa)
{opId, type:'add',    tab, id, row:[...đủ cột dữ liệu]}      // chưa có ID → thêm cuối; đã có → ghi đè dòng đó (upsert)
{opId, type:'update', tab, id, fields:{'Họ tên':'…', …}}     // chỉ các ô đổi; không có ID → status 'missing'
{opId, type:'delete', tab, id}                               // không có ID → 'ok'; Lịch trình/Nhóm khách xóa kèm dòng con
```

POST body: `{ops:[…]}`. Phản hồi: `{ok:true, results:[{opId,status:'ok'|'missing'|'missing-parent'|'duplicate'}], matrices}` (đủ 7 tab).

## Global Constraints

- Không thêm thư viện, không bước build. Đổi `?v=` ở mọi file trong `index.html`.
- **`Code.gs` mới từ chối body kiểu cũ `{changes}`** với lỗi "Trang web đã cũ, hãy tải lại trang": trang cũ còn trong cache không thể ghi đè cả tab nữa.
- Web mới gặp Code.gs cũ: Code.gs cũ báo lỗi "Tên tab không hợp lệ." vì body không có `changes` → không ghi gì. Web hiện "Cần triển khai lại Apps Script (Code.gs mới)". Thứ tự triển khai nào cũng không mất dữ liệu.
- Không đường nào trên web hay Code.gs xóa nhiều dòng ngoài các ID được nêu tên (trừ dòng con khi xóa dòng cha).
- Trước khi thay `state` trên máy bằng dữ liệu khác hẳn (tải lại, khôi phục), vẫn lưu `LocalBackups`.
- Thông điệp tiếng Việt theo giọng hiện có. Chỉ commit trên `dev`, không push.
- `npm test` xanh sau mỗi task.

## Review Focus

1. Máy có `state` rỗng/mẫu (lỗi `localStorage`, tab khác ghi rỗng, mở lần đầu) → **không có lệnh nào được gửi**, Sheet giữ nguyên. (Task 4, Task 5)
2. Gửi lại cùng lô lệnh (mất phản hồi, `keepalive` lúc rời trang rồi gửi lại khi mở) → không nhân đôi dòng, không hồi sinh dòng đã xóa. (Task 2 opId cache, Task 3)
3. Hai nơi sửa hai ô khác nhau của cùng một dòng → giữ cả hai. (Task 2)
4. Xóa nhóm khách/sự kiện → Sheet không còn khách/checklist mồ côi; thêm khách vào nhóm vừa bị xóa nơi khác → `missing-parent`, Sheet vẫn đọc được. (Task 2)
5. Người dùng sửa tiếp trong lúc POST đang chạy → thay đổi mới không mất, hiện đúng sau khi dựng lại `state`. (Task 3)

---

### Task 1: `sheet-schema.js` — sinh, gộp, áp dụng lệnh theo ID

**Files:**
- Modify: `sheet-schema.js` (thêm `idIndex`, `diffRows`, `compactOps`, `applyOps`, `stateFromRows`; bỏ `mergeLocal`, `mergeRows`, `mergeState`)
- Create: `tests/ops-test.cjs`; Delete: `tests/merge-test.cjs`

- [ ] **Step 1: Viết test trước** (`tests/ops-test.cjs`):
  - `diffRows(before, after)` theo ID: dòng mới → `add` (đủ hàng); dòng đổi → `update` chỉ các cột khác (theo tên cột `dataColumns`); dòng mất → `delete`. Thứ tự dòng đổi mà nội dung không đổi → không sinh lệnh.
  - Dòng con bị xóa cùng dòng cha (Checklist khi xóa sự kiện, Khách mời khi xóa nhóm) → chỉ sinh `delete` cho dòng cha.
  - Tab `Cài đặt` dùng cột `Khóa` làm ID.
  - `diffRows(…, {allowDelete:false})` không sinh `delete` (dùng cho khôi phục/nhập JSON).
  - `compactOps`: add+update → một add với giá trị cuối; add+delete → bỏ cả hai; update+update → gộp fields; update+delete → delete.
  - `applyOps(rows, ops)` cho kết quả giống quy tắc của Code.gs (upsert, update thiếu ID bỏ qua, delete xóa kèm dòng con, add dòng con thiếu cha bỏ qua).
  - `stateFromRows(rows, fallback)` = `parse(matrices…)`; vòng `rowsFor → applyOps([]) → stateFromRows` giữ nguyên state.
- [ ] **Step 2:** `node --test tests/ops-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt các hàm. `linked`, `parents`, `rowsFor`, `matrixFor`, `parse` giữ nguyên.
- [ ] **Step 4:** Test PASS; xóa `tests/merge-test.cjs`; `npm test` (store/render-test có thể đỏ vì còn dùng merge, sửa ở Task 3–4; ghi chú lại trong commit nếu tạm đỏ thì gộp Task 1 với Task 3 trong một commit).
- [ ] **Step 5:** Commit.

### Task 2: `Code.gs` — `doPost` nhận lệnh theo ID

**Files:**
- Modify: `apps-script/Code.gs` (`doPost`, thêm `applyOp_`, `findRow_`, `appendRow_`; bỏ `revision_` khỏi luồng ghi, GET vẫn trả `matrices`)
- Modify: `tests/apps-script-test.cjs` (sheet giả thêm `deleteRow`, `CacheService` giả)

- [ ] **Step 1: Viết test trước:**
  - `add` ID mới → thêm đúng 1 dòng cuối, STT có công thức, cột hộp kiểm có checkbox, cột chữ định dạng `@` (số 0 đầu giữ nguyên). `add` ID đã có → ghi đè dòng đó, không thêm dòng.
  - `update` → chỉ ô trong `fields` đổi, ô khác giữ nguyên (kể cả ô vừa bị sửa trên Sheet). ID không có → `missing`, Sheet không đổi.
  - `delete` → xóa đúng dòng; xóa sự kiện xóa luôn Checklist của nó; xóa nhóm xóa luôn khách. ID không có → `ok`.
  - `add` khách/checklist với ID cha không có trên Sheet → `missing-parent`, không ghi.
  - Gửi lại cùng `opId` → `duplicate`, không áp dụng lần hai (CacheService 6 giờ).
  - Body `{changes:…}` → `ok:false`, lỗi "tải lại trang"; Sheet không đổi.
  - Trên 500 lệnh hoặc trên 50 lệnh `delete` một lượt → từ chối cả lượt.
  - Giá trị bắt đầu bằng `=`, tên tab/tên cột lạ, độ dài sai → từ chối cả lượt **trước khi ghi** (kiểm tra hết rồi mới ghi).
  - Không test nào gọi `clearContent` trên vùng dữ liệu (sheet giả ném lỗi nếu gọi).
  - Phản hồi có đủ 7 `matrices` sau khi ghi.
- [ ] **Step 2:** Test FAIL.
- [ ] **Step 3:** Cài đặt: giữ khóa `LockService`; đọc mỗi tab một lần (`matrix_`), dựng `Map id → số dòng`, áp từng lệnh, cập nhật map sau khi thêm/xóa; xóa nhiều dòng thì xóa từ dưới lên; `SpreadsheetApp.flush()`; trả `read_(book).matrices`.
- [ ] **Step 4:** Test PASS, commit.

### Task 3: `sheet-sync.js` — hàng đợi lệnh thay cho ghi cả tab

**Files:**
- Modify: `sheet-sync.js` (viết lại `SheetStore`)
- Modify: `tests/store-test.cjs` (server giả áp `applyOps` theo đúng quy tắc Task 2)

API mới: `connect()`, `enqueue(ops)`, `flush()`, `flushOnExit()`, `retryNow()`, `discardPending()`, `pendingCount()`; callback `onRemote(state, notices)` để app thay `state`.

- [ ] **Step 1: Viết test trước:**
  - `connect()` = 1 GET; trả `stateFromRows(applyOps(rowsSheet, outbox))`.
  - `enqueue` lưu hàng đợi vào `localStorage` (`wedding-planner-sheet-ops-v1`) đã `compactOps`, hẹn gửi 450 ms; một lượt gửi ≤ 200 lệnh và body ≤ 500 KB.
  - POST thành công → bỏ đúng các `opId` đã gửi (lệnh thêm trong lúc gửi vẫn còn) → gọi `onRemote` với ảnh chụp mới + lệnh còn lại.
  - `missing`/`missing-parent` → thông báo "Dòng … đã bị xóa trên Sheet, bỏ qua thay đổi." và bỏ lệnh khỏi hàng đợi.
  - Lỗi mạng/khóa → thử lại 2/5/15/30/60 s như cũ; ngoại tuyến → chờ `online`. Lỗi kiểm tra dữ liệu → dừng, giữ hàng đợi, báo lỗi; `discardPending()` bỏ hàng đợi.
  - Phản hồi không có `results` (Code.gs cũ) → lỗi không tạm thời "Cần triển khai lại Apps Script", hàng đợi giữ nguyên.
  - `flushOnExit` gửi `keepalive` ≤ 60 KB, không xóa hàng đợi; lần mở sau gửi lại → server trả `duplicate`, không nhân đôi.
  - **Hàng đợi rỗng thì không bao giờ POST**, dù `getState()` trả state rỗng.
  - Chuyển từ hàng đợi cũ (`wedding-planner-sheet-pending-v1`): tab chờ gửi có baseline → `diffRows(baseline, local, {allowDelete:false})`, **không bao giờ sinh lệnh xóa** (thử trên trình duyệt cho thấy ngưỡng "> 3 dòng mỗi tab" vẫn để lọt các tab nhỏ và làm trống Sheet); báo người dùng nếu có dòng xóa bị bỏ qua; không có baseline → bỏ, chỉ lưu bản sao. Sau đó xóa khóa cũ.
- [ ] **Step 2:** Test FAIL. **Step 3:** Cài đặt (bỏ `revisions`, `baseline`, `sent`, `overwrite`, `confirm`, gộp ba chiều). **Step 4:** PASS, commit.

### Task 4: `app.js` — sinh lệnh trong `update()`, bỏ các đường ghi đè

**Files:**
- Modify: `app.js`; Modify: `tests/render-test.cjs`

- [ ] **Step 1: Viết test trước** (render-test với `fetch` giả đếm POST):
  - `localStorage` hỏng/trống + Sheet có dữ liệu → mở trang: 0 POST, `state` = dữ liệu Sheet, có bản sao nếu máy có dữ liệu khác.
  - Tab khác ghi `state` rỗng vào `localStorage` (sự kiện `storage`) → 0 POST.
  - Thêm 1 công việc → đúng 1 lệnh `add`; sửa trạng thái → 1 `update` chỉ cột `Trạng thái`; xóa nhóm có 5 khách → 1 `delete`.
  - Một thao tác sinh > 3 lệnh `delete` dòng cha → không gửi các `delete` đó, báo lỗi, tải lại Sheet (lưới an toàn; giao diện hiện không có thao tác như vậy).
  - Khôi phục bản sao / nhập JSON → chỉ `add`/`update`, không `delete`; hộp xác nhận nói rõ.
  - Nút "Xóa tất cả dữ liệu" không còn trong Cài đặt; nút "Thêm dòng còn thiếu lên Sheets" chỉ sinh `add` cho ID Sheet chưa có, hiện số dòng trong hộp xác nhận.
  - Tab phụ (follower) thao tác → lệnh vào hàng đợi chung, tab chính gửi.
- [ ] **Step 2:** FAIL. **Step 3:** Cài đặt:
  - `update(sync, {allowDelete=true})`: `ops = diffRows(previousRows, rowsFor(state), {allowDelete})` → `sheetStore.enqueue(ops)` (tab chính) hoặc ghi vào hàng đợi chung (tab phụ).
  - Sự kiện `storage` chỉ dựng lại giao diện, cập nhật `previousRows`, **không** sinh lệnh; tab chính nghe thêm khóa hàng đợi để `flush()`.
  - `loadSheet()`: bỏ câu hỏi "ghi dữ liệu máy lên Sheet" và nhánh `mergeLocal`; luôn lấy Sheet (+ hàng đợi), lưu bản sao nếu máy khác.
  - `reloadSheet()`: tải lại, giữ hàng đợi (nói rõ trong hộp xác nhận); thêm nút "Bỏ thay đổi chưa gửi" (lưu bản sao trước).
  - `onRemote`: thay `state`, `previousRows`, `persist()`, `render()` (không đóng modal đang mở).
  - Bỏ `reset-data`, `onMerge`, `remoteBaseline`, `rowsDiffer` nếu không còn dùng.
- [ ] **Step 4:** PASS, commit.

### Task 5: Tài liệu, phiên bản cache, kiểm tra trên trình duyệt

**Files:** `README.md`, `index.html` (`?v=20261213a`), `docs/project-graph.html` nếu mô tả luồng đồng bộ.

- [ ] README: mô tả ghi theo ID, bỏ đoạn "gộp ba chiều" và "xóa tất cả", nút mới, **bắt buộc triển khai lại Code.gs** (dán mã → Quản lý triển khai → Phiên bản mới, giữ URL).
- [ ] `npm test` xanh.
- [ ] Kiểm tra trên trình duyệt (Live Server, `SHEET_CONFIG` trỏ vào server giả hoặc sau khi người dùng triển khai Code.gs): thêm/sửa/xóa một dòng mỗi tab; xóa `wedding-planner-local-v1` rồi tải lại trang → Sheet giữ nguyên, web hiện đủ dữ liệu.
- [ ] Code review (`requesting-code-review` + `/ponytail-review`), commit trên `dev`. Không push.

## Ngoài phạm vi

- Ghi trực tiếp trên Sheet trong lúc web đang mở vẫn chỉ hiện trên web khi tải lại hoặc sau lần gửi kế tiếp (giữ như hiện nay).
- Không thêm xác thực cho URL Apps Script.
