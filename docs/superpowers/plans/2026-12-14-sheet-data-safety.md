# An toàn dữ liệu Google Sheets: mục 1, 3, 4, 5, 6 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một thay đổi lỗi không còn làm kẹt hàng đợi; Code.gs không ghi/xóa nhầm dòng, không ghi đè dòng gõ tay, không ghi đè cả dòng khi lệnh `add` bị gửi lại; form sửa không âm thầm đổi dữ liệu.

**Architecture:** Giữ định dạng lệnh `{ops}` và phản hồi `{ok, results, matrices}`; thêm hai trạng thái lệnh `rejected` (kèm `error`) và `exists`. Code.gs kiểm tra từng lệnh, đọc lại ô ID trước khi ghi. `applyOps` trong `sheet-schema.js` mô phỏng đúng quy tắc mới. Web bỏ lệnh `rejected` sau khi lưu bản sao.

**Tech Stack:** JavaScript thuần (không build), Google Apps Script, `node --test tests/*.cjs` với `vm`.

**Spec:** `docs/superpowers/specs/2026-12-14-sheet-data-safety-design.md`

## Global Constraints

- Không thêm thư viện, không bước build. Đổi `?v=` ở mọi file trong `index.html` thành `20261214a`.
- Lỗi cấp yêu cầu giữ nguyên `ok:false`: body không phải JSON/quá 600000, có `changes`, `ops` rỗng/không phải mảng, > 500 lệnh, mã lệnh sai định dạng hoặc trùng, > 50 lệnh xóa hợp lệ.
- Thông điệp tiếng Việt theo giọng hiện có. Chỉ commit trên `dev`, không push.
- `npm test` xanh sau mỗi task.

## Review Focus

1. Lô gồm lệnh hợp lệ + lệnh `rejected`: lệnh hợp lệ được ghi, `matrices` trả về đúng → test Task 1.
2. Chuỗi `=…` ghi rồi đọc lại phải giống hệt chuỗi gốc, kể cả khi Sheets giữ dấu `'` → test Task 1 (mock giữ nguyên `'`).
3. Dòng bị chèn/xóa tay giữa lúc đọc tab và lúc ghi: xóa/sửa/ghi đè vẫn trúng đúng ID → test Task 2.
4. Web cũ trong cache gặp `exists`/`rejected`: không lỗi → `sheet-sync.js` chỉ xử lý status đã biết, status khác coi như xong (đã là hành vi hiện tại; test Task 3 xác nhận `exists` không sinh thông báo).
5. Form sửa một dòng có cột/giá trị lạ từ Sheet: bấm Lưu không đổi gì thì không sinh lệnh nào → test Task 4.

---

### Task 1: Code.gs kiểm tra từng lệnh, lưu `=` thành chữ (mục 1, phía Sheet)

**Files:**
- Modify: `apps-script/Code.gs` (`cell_`, `value_`, `validateOp_`, `doPost`)
- Test: `tests/apps-script-test.cjs`

**Interfaces:**
- Produces: phần tử `results` có thể là `{opId, status:'rejected', error:string}`.

- [ ] **Step 1: Viết test lỗi**
  - `lệnh sai chỉ loại lệnh đó, lệnh khác vẫn ghi`: lô `[update t1 Trạng thái=done, update t2 Ghi chú='x'.repeat(10001), add 'Tab lạ', update t1 'Cột lạ']` → `ok:true`, statuses `['ok','rejected','rejected','rejected']`, mỗi `rejected` có `error` khác rỗng; `rows('Công việc')[0][6]==='done'`; Ghi chú t2 không đổi.
  - `chuỗi bắt đầu bằng = được lưu thành chữ và đọc lại nguyên vẹn`: add t5 với tiêu đề `'=)) vui'` và update t1 Ghi chú `'=IMPORTXML("x","y")'` → cả hai `ok`; ô trong mock chứa `"'=)) vui"`; `rows()` trả `'=)) vui'` và `'=IMPORTXML("x","y")'`.
  - Sửa test `từ chối cả lượt…`: chỉ giữ các body lỗi cấp yêu cầu (changes, ops rỗng, 51 delete, 501 lệnh, opId trùng, thêm `opId:'có dấu cách'`); bỏ assert `/dấu =/`.
- [ ] **Step 2: Chạy `node --test tests/apps-script-test.cjs`** → FAIL ở hai test mới.
- [ ] **Step 3: Sửa Code.gs**
  - `cell_`: chuỗi bắt đầu `=` trả `"'" + value` (độ dài kiểm tra trên chuỗi gốc).
  - `value_`: chuỗi bắt đầu `"'="` trả `value.slice(1)`.
  - Tách kiểm tra `opId` ra cấp yêu cầu; `validateOp_` còn lại ném lỗi như cũ, `doPost` bắt lỗi từng lệnh thành `{opId, rejected:message}`; đếm `MAX_DELETES` trên lệnh xóa hợp lệ; lệnh `rejected` không gọi `apply_`, vẫn được ghi vào cache.
- [ ] **Step 4: Chạy lại** → PASS; `npm test` xanh.
- [ ] **Step 5: Commit** `Đồng bộ: Code.gs loại riêng lệnh sai, lưu nội dung bắt đầu bằng = thành chữ`

### Task 2: Code.gs đọc lại ID trước khi ghi, không ghi đè dòng gõ tay, `add` trùng ID thành `exists` (mục 3, 4, 6)

**Files:**
- Modify: `apps-script/Code.gs` (`tab_`, `append_`, `deleteRows_`, `apply_`), `sheet-schema.js` (`applyOps`)
- Test: `tests/apps-script-test.cjs`, `tests/ops-test.cjs`

**Interfaces:**
- Produces: status `'exists'` từ Code.gs và `applyOps`; hàm `locate_(book, tabs, name, id, column)` trả danh sách chỉ số dòng đã xác nhận ID.

- [ ] **Step 1: Viết test lỗi**
  - Mock: thêm `getValue()` cho range; thêm tùy chọn `sheet.afterRead` (gọi một lần ngay sau lần `getValues` đọc cả tab).
  - `dòng bị chèn tay sau khi đọc tab: xóa vẫn trúng đúng ID`: `afterRead` chèn dòng `t0` lên đầu; delete t2 → còn `['t0','t1']`.
  - `…: sửa vẫn trúng đúng ID`: tương tự, update t2 Trạng thái=done → t2 `done`, t0/t1 không đổi.
  - `dòng cuối có ID trống nhưng có dữ liệu không bị ghi đè`: (kịch bản D) → tên khách `['An','Bình','Khách gõ tay trên Sheet','Từ web']`.
  - `dòng cuối chỉ có hộp kiểm chưa đánh dấu vẫn được dùng lại`: thêm dòng `['', '', ..., false, '']` → add p9 → `data['Khách mời'].length` không tăng thêm.
  - Đổi test `add với ID đã có` thành: status `exists`, tiêu đề vẫn `'Việc 1'`.
  - `ops-test` `applyOps theo đúng quy tắc`: lệnh 1 → `exists`, `out['Công việc'][0][1]==='Việc 1'`.
- [ ] **Step 2: Chạy hai tệp test** → FAIL đúng các test trên.
- [ ] **Step 3: Sửa**
  - `locate_`: tìm theo `t.rows`; với mỗi chỉ số, `String(sheet.getRange(i+2, t.first+column).getValue())===id`; có chỉ số sai thì `delete tabs[name]`, đọc lại tab, tìm lại (một lần).
  - `apply_` dùng `locate_` cho dòng chính và dòng con; `add` có ID → `'exists'`.
  - `append_`: chỉ lùi qua dòng mà mọi ô là `''` hoặc `false`.
  - `applyOps`: `add` có ID → `{status:'exists'}`, giữ dòng cũ.
- [ ] **Step 4: Chạy lại** → PASS; `npm test` xanh.
- [ ] **Step 5: Commit** `Đồng bộ: đọc lại ID trước khi ghi/xóa, không ghi đè dòng gõ tay, add trùng ID không ghi đè`

### Task 3: Web bỏ lệnh `rejected` sau khi lưu bản sao; cột chữ không còn `undefined` (mục 1, phía web)

**Files:**
- Modify: `sheet-sync.js` (`flush`), `sheet-schema.js` (`rowsFor`), `app.js` (`onRemote`)
- Test: `tests/store-test.cjs`, `tests/ops-test.cjs`, `tests/render-test.cjs`

**Interfaces:**
- Consumes: status `rejected`/`exists` (Task 1–2).
- Produces: `onRemote(view, notices, {rejected:number})`.

- [ ] **Step 1: Viết test lỗi**
  - store-test `15. lệnh bị từ chối: bỏ khỏi hàng đợi, báo, lệnh khác vẫn xong`: `srv.reply` trả `rejected` cho một lệnh → hàng đợi rỗng; `remotes.at(-1)` có thông báo khớp `/từ chối/`; tham số thứ ba `{rejected:1}`.
  - store-test `16. exists không sinh thông báo`.
  - ops-test `rowsFor đổi undefined thành chuỗi rỗng; diff không sinh lệnh sửa rỗng`: todo thiếu `notes` so với todo `notes:''` → `diffRows` trả `[]`.
  - render-test: boot với URL giả + fetch trả `rejected` cho lệnh đầu → sau khi sửa một việc, `LocalBackups` có bản lý do khớp `/từ chối/`.
- [ ] **Step 2: Chạy** → FAIL.
- [ ] **Step 3: Sửa**: `flush` thêm thông báo cho `rejected` (`Một thay đổi ở tab X bị Google Sheets từ chối: <error>. Dữ liệu trên máy đã được lưu thành bản sao trong Cài đặt.`), đếm và truyền `{rejected}`; `onRemote` gọi `backup('Trước khi bỏ thay đổi bị Google Sheets từ chối')` trước khi thay `state` khi `rejected>0`; `rowsFor` dùng `cell = v => v == null ? '' : v` cho mọi cột chữ.
- [ ] **Step 4: Chạy lại** → PASS; `npm test` xanh.
- [ ] **Step 5: Commit** `Đồng bộ: web bỏ lệnh bị Sheets từ chối sau khi lưu bản sao; không còn lệnh sửa rỗng`

### Task 4: Form sửa giữ dữ liệu không có trên form (mục 5) và giới hạn độ dài

**Files:**
- Modify: `app.js` (`inp`, `sel`, `txt`, `submitForm`)
- Test: `tests/render-test.cjs` (thêm `opts.FormData` vào `boot` và hàm `submit(form, id, data)`)

- [ ] **Step 1: Viết test lỗi** (todo `t1` có `origin:'reference'`, `category:'Tài chính'`, `priority:'gấp'`, `due:'20/03/2027'`):
  - Mở `edit-todo` → modal có `<option value="Tài chính" selected` và `<option value="gấp" selected`; ô `due` có `type="text"` và `value="20/03/2027"`.
  - Gửi form với đúng các giá trị đang hiển thị → không có lệnh mới trong `wedding-planner-sheet-ops-v1`; `origin` vẫn `'reference'`.
  - Sự kiện có `end:'14h'` → ô `end` là `type="text"`.
  - Modal có `maxlength="500"` ở ô chữ, `maxlength="5000"` ở ô nhiều dòng.
- [ ] **Step 2: Chạy `node tests/render-test.cjs`** → FAIL.
- [ ] **Step 3: Sửa**: `sel` thêm `[value,value]` khi giá trị khác rỗng không có trong danh sách; `inp` đổi `date`/`time` sang `text` khi giá trị khác rỗng sai định dạng (`YYYY-MM-DD` / `HH:MM`), thêm `maxlength="500"` cho `text`/`tel`; `txt` thêm `maxlength="5000"`; `submitForm` lấy `{...cũ, ...form}` cho schedule, todo, budget, guest.
- [ ] **Step 4: Chạy lại** → PASS; `npm test` xanh.
- [ ] **Step 5: Commit** `Form sửa giữ cột và giá trị không có trên form; giới hạn độ dài ô`

### Task 5: Tài liệu, `?v=`, kiểm tra trên trình duyệt

**Files:** `README.md` (mục Cách đồng bộ: `add` trùng ID, `=`, lệnh bị từ chối, nhắc triển khai lại), `index.html` (`?v=20261214a`), `docs/project-graph.html` (nếu mô tả trạng thái lệnh).

- [ ] **Step 1:** Cập nhật tài liệu; `npm test` xanh.
- [ ] **Step 2:** Mở website bằng Live Server trong trình duyệt tích hợp: không lỗi console; mở form sửa công việc, kiểm tra ô chọn/ô ngày.
- [ ] **Step 3:** Review toàn nhánh (requesting-code-review), sửa vấn đề quan trọng.
- [ ] **Step 4: Commit** `README, ?v=: an toàn dữ liệu Sheets`
- [ ] **Step 5:** Nhắc người dùng dán lại Code.gs và triển khai Phiên bản mới; sau đó thử thật: ghi chú `=))` lên Sheet và đọc lại.
