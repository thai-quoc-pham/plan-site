# Xếp bàn — Giai đoạn 1 (nền) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Có danh sách bàn thật (mã, sức chứa riêng, phía, vị trí, ghi chú), chuyển khách giữa các bàn không cần mở form, đếm chỗ tách chắc/chưa chắc, nhãn `#...` trong ghi chú, và các cảnh báo về sức chứa / mã bàn / khách từ chối / trùng khách / nhãn.

**Architecture:** Thêm 2 tab Sheet `Bàn tiệc` và `Ràng buộc chỗ ngồi` (tab ràng buộc chỉ có cấu trúc, dùng ở giai đoạn 2, để người dùng chỉ phải dán lại Code.gs một lần). Cột `Bàn` của khách vẫn là mã bàn dạng chữ; mọi so khớp đi qua `tableKey()`. Phần tính toán nằm trong module thuần mới `seating.js` (giống `stats.js`); `app.js` chỉ dựng giao diện và gọi nó. Web chạy được với Code.gs cũ: thiếu tab mới thì coi như rỗng và **giữ lệnh của tab đó trong hàng đợi, không gửi**.

**Tech Stack:** JavaScript thuần không build, Google Apps Script, `node --test tests/*.cjs` (vm + DOM giả).

**Spec:** `docs/superpowers/specs/2026-12-14-seating-design.md` (giai đoạn 1). Giai đoạn 2–4 có kế hoạch riêng.

## Global Constraints

- Không thêm thư viện, không bước build. Đổi `?v=` ở **mọi** file trong `index.html` (thêm `seating.js` trước `app.js`).
- Không đổi cột tab `Khách mời`, `Nhóm khách`. Hai tab mới đúng cột:
  - `Bàn tiệc`: `ID | Mã bàn | Sức chứa | Phía | Vị trí | Ghi chú | Thứ tự`
  - `Ràng buộc chỗ ngồi`: `ID | Khách A | Khách B | Loại`
- `Phía` ∈ `trai | gai | chung` (khác → `chung`). `Loại` ∈ `cung | khac`. `Sức chứa` trống hoặc số nguyên ≥ 1; trống = theo `meta.tableSize`.
- Không đường nào xóa khách khi thao tác với bàn. Xóa bàn = khách về "Chưa xếp".
- Không tự tạo dòng `Bàn tiệc` khi tải trang; chỉ khi người dùng bấm.
- Kéo thả chỉ là cách phụ; mọi thao tác xếp chỗ làm được bằng chạm/bấm và bàn phím (WCAG 2.5.7). Cảnh báo luôn có chữ, không chỉ màu. Vùng chạm ≥ 44px trên điện thoại.
- Giao diện theo ui-ux-pro-max (`scripts/search.py`) và lớp CSS sẵn có (`panel`, `sidebox`, `status`, `icon-btn`).
- Chữ tiếng Việt theo giọng hiện có. Chỉ commit trên `dev`, không push. `npm test` xanh sau mỗi task.

## Review Focus

1. **Code.gs cũ + web mới**: tải trang không lỗi "Thiếu tab"; xếp khách (cột Bàn) vẫn gửi; lệnh tab `Bàn tiệc` nằm chờ, không bị gửi để rồi bị từ chối; không bật hộp "Rời trang?" mãi chỉ vì lệnh đang chờ. (Task 1, Task 3)
2. **Mã bàn gõ khác nhau** trên Sheet hoặc từ web cũ ("1", "01", "Bàn 1", " bàn 1 ") → một bàn, không đếm đôi; chọn từ giao diện thì ghi đúng mã đã lưu. (Task 4, Task 6)
3. **Đổi mã / xóa bàn đang có khách** → khách đi theo mã mới / về "Chưa xếp", không mất khách, không chạm lưới chặn `MAX_DELETES_PER_ACTION`. (Task 5)
4. **Khách "Không đến" còn giữ mã bàn, khách chưa chắc** → không tính là vượt chỗ thật; báo đúng mức. (Task 4)
5. **Sức chứa lạ trên Sheet** (trống, 0, chữ, số lẻ) và đổi "Số người mỗi mâm" → bàn để trống đi theo cài đặt; giá trị sai coi như trống. (Task 1, Task 4)

---

### Task 1: `sheet-schema.js` — hai tab mới, chịu được thiếu tab

**Files:**
- Modify: `sheet-schema.js` (`dataColumns`, `rowsFor`, `parse`; thêm `optionalTabs`)
- Test: `tests/schema-test.cjs`, `tests/ops-test.cjs`

**Interfaces:**
- Produces: `state.tables: [{id, code, capacity: ''|number, side: 'trai'|'gai'|'chung', location, note}]` (thứ tự mảng = Thứ tự); `state.seatRules: [{id, a, b, kind: 'cung'|'khac'}]`; `SheetSchema.optionalTabs = ['Bàn tiệc','Ràng buộc chỗ ngồi']`; `names` có 9 tab (2 tab mới ở cuối).

- [ ] **Step 1: Viết test trước**
  - `schema-test`: state có `tables` (gồm mã `'01'`, sức chứa `''` và `12`) và `seatRules` → `parse(matrixFor(state))` giữ nguyên (deepEqual). Sửa các deepEqual cũ: state không có 2 trường này thì `parse` trả `tables: []`, `seatRules: []`.
  - Ma trận **thiếu** 2 tab mới → `parse` không ném lỗi, trả `tables: []`, `seatRules: []`. Thiếu tab cũ (vd. `Khách mời`) vẫn ném "Thiếu tab".
  - Dòng `Bàn tiệc` sai: sức chứa `0`, `'abc'`, `-3` → `''`; `7.8` → `7`; phía `'xyz'` → `'chung'`; sắp theo `Thứ tự`.
  - Dòng ràng buộc `Loại` lạ, `Khách A` trống, hoặc A = B → bị bỏ (không ném lỗi).
  - `ops-test`: `diffRows` với 2 tab mới sinh add/update/delete theo ID như các tab khác; đổi thứ tự bàn chỉ sinh `update` cột `Thứ tự`.
- [ ] **Step 2:** `node --test tests/schema-test.cjs tests/ops-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt. `rowsFor`: `(state.tables||[])` → `[id, code, capacity, side, location, note, i+1]`; `(state.seatRules||[])` → `[id, a, b, kind]`. `parse`: tab trong `optionalTabs` mà không có ma trận → `[]` (không gọi `body`). Không đặt 2 tab mới vào `parents`.
- [ ] **Step 4:** `npm test` → PASS (sửa assert "bảy tab" nếu có trong test thuần schema).
- [ ] **Step 5:** Commit `Xếp bàn: thêm tab Bàn tiệc và Ràng buộc chỗ ngồi vào sơ đồ dữ liệu`.

### Task 2: `Code.gs` — đọc/ghi 2 tab mới, tự tạo khi thiếu

**Files:**
- Modify: `apps-script/Code.gs` (`COLUMNS`, `NUMBER_COLS`, `sheet_`/`read_`), `README.md` (mục "Bắt buộc sau bản cập nhật xếp bàn", bảng file, "bảy tab" → "chín tab")
- Test: `tests/apps-script-test.cjs` (Sheet giả thêm `insertSheet(name)`)

**Interfaces:**
- Consumes: `SheetSchema.names`, `SheetSchema.optionalTabs` (Task 1) — chỉ trong test.
- Produces: GET/POST trả `matrices` đủ 9 tab.

- [ ] **Step 1: Viết test trước**
  - Sheet giả **không có** 2 tab mới → `doGet` tạo đúng 2 tab, dòng 1 = `COLUMNS[name]` (không cột STT), trả 9 tab; 7 tab cũ không bị ghi gì (không `setValues` vào chúng).
  - Gọi `doGet` lần hai không tạo thêm tab.
  - `add` `Bàn tiệc` với mã `'01'`, sức chứa `10` → ô mã giữ chuỗi `'01'` (định dạng `@`), ô sức chứa và Thứ tự là số.
  - `add` rồi `delete` một dòng `Ràng buộc chỗ ngồi` → đúng dòng đó mất; xóa khách **không** xóa dòng ràng buộc (web lo việc này ở giai đoạn 2).
  - Sửa các assert `length,7` thành `9`.
- [ ] **Step 2:** `node --test tests/apps-script-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt. Chỉ 2 tab mới được tự tạo (`book.insertSheet(name)` + ghi dòng tiêu đề); tab cũ thiếu vẫn ném "Thiếu tab". `NUMBER_COLS['Bàn tiệc'] = [3, 7]`. Cập nhật chú thích đầu tệp ("chín tab").
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Xếp bàn: Code.gs đọc ghi và tự tạo hai tab mới`.

### Task 3: `sheet-sync.js` — giữ lệnh của tab Sheet chưa có

**Files:**
- Modify: `sheet-sync.js` (`setRemote`, `batch`, `connect`, `kick`, `flush`; thêm `heldCount`, `sendableCount`), `app.js` (`beforeunload` dùng `sendableCount`)
- Test: `tests/store-test.cjs`

**Interfaces:**
- Produces: `SheetStore#remoteTabs: Set<string>|null`; `heldCount(): number` (lệnh có `tab` không nằm trong `remoteTabs`); `sendableCount(): number`; hằng `HOLD = 'Danh sách bàn chưa lưu được lên Google Sheets: cần dán Code.gs mới và triển khai Phiên bản mới.'`

- [ ] **Step 1: Viết test trước**
  - Máy chủ giả trả `matrices` **không có** `Bàn tiệc`; hàng đợi có 1 lệnh `Bàn tiệc` + 1 lệnh `Khách mời` → POST chỉ chứa lệnh `Khách mời`; lệnh `Bàn tiệc` còn trong hàng đợi; trạng thái cuối là lỗi và chứa `HOLD`.
  - Lệnh bị giữ đứng **trước** lệnh khác trong hàng đợi không chặn lệnh khác.
  - Chỉ còn lệnh bị giữ → `flush()` không gọi POST.
  - Sau đó GET trả đủ 9 tab → lệnh được gửi, hàng đợi rỗng.
  - `view()` vẫn hiện bàn từ lệnh bị giữ (bàn có trong `state.tables`).
  - `flushOnExit` không gửi lệnh bị giữ.
- [ ] **Step 2:** `node --test tests/store-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt. `setRemote(matrices)` ghi `remoteTabs = new Set(Object.keys(matrices))`. `batch` bỏ qua (không `break`) lệnh bị giữ. Các chỗ đếm "Chưa đồng bộ: N" dùng `sendableCount()`; khi `heldCount() > 0` sau khi gửi xong, trạng thái = `HOLD` (lỗi). `app.js`: `beforeunload` chỉ hỏi khi `sendableCount() > 0`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Đồng bộ: giữ lệnh của tab mà Sheet chưa có cho tới khi dán Code.gs mới`.

### Task 4: `seating.js` — mã bàn, nhãn, đếm chỗ, cảnh báo (thuần)

**Files:**
- Create: `seating.js` (UMD như `stats.js`: `module.exports` / `root.WeddingSeating`)
- Create: `tests/seating-test.cjs`

**Interfaces:**
- Produces:
  - `tableKey(code: string) -> string` — NFD bỏ dấu, `đ→d`, chữ thường, gộp khoảng trắng, bỏ tiền tố `ban` khi ngay sau là khoảng trắng hoặc chữ số (`'Banh'` giữ nguyên), bỏ số 0 đầu nếu phần còn lại toàn số; `''` cho mã rỗng.
  - `TAGS = {chay:'Ăn chay', diung:'Dị ứng', treem:'Trẻ em', nguoigia:'Người lớn tuổi', xelan:'Xe lăn', vip:'VIP', loidi:'Gần lối đi', ekip:'Ê-kíp'}`
  - `parseTags(note: string) -> {[tag]: number}` — `#chay`=1, `#chay2`/`#chay:2`=2; không dấu, không phân biệt hoa thường; nhãn lạ cũng trả về.
  - `toggleTag(note: string, tag: string) -> string` — có thì bỏ (mọi dạng `#tag`, `#tagN`), chưa có thì thêm ` #tag` cuối.
  - `nextCodes(tables, count: number) -> string[]` — các số tiếp sau mã số lớn nhất (theo `tableKey`), bỏ qua mã đã có.
  - `seatingStats(groups, tables, {tableSize}) -> {tables: TableView[], unassigned: GuestRef[], warnings: Warning[], sure: number, unsure: number, capacity: number, neededTables: number}`
    - `GuestRef = {id, groupId, groupName, name, rsvp, seats, tags}` (`seats = 1 + plus`)
    - `TableView = {id|null, code, key, capacity, side, location, note, tags, declared: boolean, guests: GuestRef[], declined: GuestRef[], sure, unsure, need: {[tag]: number}}` — bàn khai báo theo thứ tự `tables`, rồi bàn chưa khai báo sắp theo số; `code` của bàn chưa khai báo = mã gặp đầu tiên.
    - `Warning = {level: 'red'|'yellow', type, text, key?, guestIds?}`

- [ ] **Step 1: Viết test trước** (giá trị đúng như dưới)
  - `tableKey`: `'1'`, `'01'`, `'Bàn 1'`, `' bàn  1 '` → `'1'`; `'VIP1'` → `'vip1'`; `'Bàn dài'` → `'dai'`; `'Bàn2'` → `'2'`; `'Banh'` → `'banh'`; `''` → `''`.
  - `parseTags('Ăn #Chay2, #xelan #lạ')` → `{chay:2, xelan:1, la:1}`; `toggleTag('Bạn #chay', 'chay')` → `'Bạn'`; `toggleTag('', 'vip')` → `'#vip'`.
  - `nextCodes([{code:'1'},{code:'02'},{code:'VIP'}], 3)` → `['3','4','5']`.
  - Bàn sức chứa `''`, `tableSize:10`: khách yes +2 (3), pending +1 (2), maybe (1), no +3 → `sure 3`, `unsure 3`, `declined` có 1 khách; đổi `tableSize:4` → `capacity 4`.
  - Khách gõ `'01'` và `'Bàn 1'` vào bàn khai báo `'1'` → cùng một `TableView`, không có bàn chưa khai báo.
  - Cảnh báo (đúng `type`, `level`):
    - `over-sure` đỏ khi `sure > capacity`; chữ `Bàn 1 có 11 người chắc chắn, vượt sức chứa 10.`
    - `over-unsure` vàng khi chỉ `sure + unsure > capacity`.
    - `declined-holding` vàng; chữ `Bàn 5 trống 2 chỗ do khách từ chối.` (2 = số ghế của khách từ chối).
    - `undeclared` vàng cho mỗi mã chưa khai báo; `duplicate-code` vàng khi 2 bàn khai báo cùng `key`.
    - `duplicate-guest` vàng khi 2 khách trùng tên (chuẩn hóa) hoặc SĐT (≥ 8 số) và **cả hai** đã xếp bàn, không tính khách từ chối.
    - `need-tables` vàng khi `sure + unsure > tổng sức chứa`; `neededTables = ceil(phần thiếu / tableSize)`.
    - `access` vàng: khách `#xelan`/`#nguoigia` ở bàn không `#loidi`, chỉ khi có ít nhất một bàn `#loidi`. `veg` vàng: tương tự với `#chay`.
  - `need` của bàn cộng nhãn khách (không tính khách từ chối): 2 khách `#chay` + 1 `#chay2` → `{chay: 4}`.
- [ ] **Step 2:** `node --test tests/seating-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt các hàm trên. Không đụng DOM.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Xếp bàn: module seating.js tính chỗ, nhãn và cảnh báo`.

### Task 5: `app.js` — quản lý danh sách bàn

**Files:**
- Modify: `app.js` (`normalizeState`, `defaultState`, form `table` / `tables-bulk`, `submitForm`, `handleAction`), `index.html` (thêm `seating.js`)
- Test: `tests/render-test.cjs` (`boot` nạp thêm `seating.js`)

**Interfaces:**
- Consumes: `WeddingSeating.tableKey`, `nextCodes`, `toggleTag`, `TAGS`, `seatingStats` (Task 4).
- Produces (dùng ở Task 6): action `new-table`, `edit-table` (data-id), `delete-table` (data-id), `move-table` (data-id, data-dir ±1), `tables-bulk`, `tables-from-codes`, `declare-table` (data-key), `note-tag` (data-tag; bật/tắt nhãn trong ô `note` của form đang mở).

- [ ] **Step 1: Viết test trước** (đọc kết quả từ `JSON.parse(app.store['wedding-planner-local-v1'])`)
  - State cũ không có `tables`/`seatRules` → `normalizeState` thêm `[]`, mở tab khách không lỗi.
  - Submit `table` mã `'Bàn 1'` khi đã có `'1'` → không thêm, báo lỗi "Mã bàn đã có"; mã `'VIP1'`, sức chứa trống → thêm với `capacity: ''`, `side: 'chung'`.
  - Sửa mã `'1'` → `'A1'`: mọi khách có `tableKey(table) === '1'` (kể cả gõ `'01'`) đổi thành `'A1'`; không khách nào bị xóa.
  - `delete-table` bàn có 3 khách (confirm = true) → bàn mất, 3 khách `table: ''`, tổng số khách không đổi. Confirm nêu số khách.
  - `tables-bulk` count 3 khi có `'1'`, `'2'` → thêm `'3'`, `'4'`, `'5'`.
  - `tables-from-codes` khi `tables` rỗng và khách đang dùng `'2'`, `'01'`, `'VIP'` → tạo đúng 3 bàn, thứ tự `'01'`, `'2'`, `'VIP'` (số trước, theo số); không chạy khi `tables` đã có.
  - `declare-table` với key `'vip'` → thêm bàn mã như khách đang ghi.
  - `move-table` đổi chỗ 2 bàn.
- [ ] **Step 2:** `node --test tests/render-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt. Form bàn: Mã bàn (bắt buộc), Sức chứa (`number`, `min 1`, trống = "theo cài đặt N người"), Phía (select), Vị trí, Ghi chú + hàng nút nhãn `TAGS` (`note-tag`). Đổi mã cập nhật khách trong cùng một `update()`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Xếp bàn: thêm, sửa, xóa, sắp xếp danh sách bàn`.

### Task 6: `app.js` + `styles.css` — màn hình Xếp bàn, chuyển khách, cảnh báo

**Files:**
- Modify: `app.js` (`renderTableSeating`, `guestGroupHtml` cột Bàn, `openGuest`, nhập Excel, `guestInsights`, `handleAction`, sự kiện `change`/drag), `styles.css`, `index.html` (`?v=`), `README.md` (bảng file + bước đưa lên Pages có `seating.js`), `docs/project-graph.html` (nút `seating.js`, `seating-test.cjs`)
- Test: `tests/render-test.cjs`

**Interfaces:**
- Consumes: Task 4, Task 5. Tạo mới: `view.seatPick: {groupId, id}|null`, `view.seatGroup: 'all'|groupId`, `view.seatSearch`; action `seat-pick` (data-group, data-id), `seat-place` (data-key), `seat-clear` (data-group, data-id), `seat-cancel`; change action `seat-change` (data-group, data-id).

- [ ] **Step 1: Tra ui-ux-pro-max** cho 3 chỗ: trạng thái "đang chọn" (`"selected state toggle" --domain ux`), thay thế kéo thả (`"dragging movements" --domain ux`), danh sách dài trên điện thoại (`"long list mobile" --domain ux`). Ghi kết luận áp dụng vào mô tả commit.
- [ ] **Step 2: Viết test trước**
  - Xếp bàn: có cột "Chưa xếp" liệt kê khách chưa có bàn; thẻ `Bàn 1` có chữ `3 chắc + 2 chưa chắc / 10`; bàn có `#chay` khách hiện `2 chay`.
  - Bàn chưa khai báo có nút "Thêm vào danh sách bàn"; `tables` rỗng mà khách có mã → có nút "Tạo danh sách bàn từ 3 mã đang dùng".
  - `seat-pick` rồi `seat-place` key `'1'` → khách có `table: '1'` (đúng mã đã lưu); `seatPick` về `null`. Bàn đầy vẫn xếp được, có toast cảnh báo.
  - `seat-clear` → `table: ''`. `seat-cancel` bỏ chọn.
  - Khi đang chọn khách, mỗi thẻ bàn có nút `Xếp <tên> vào Bàn <mã>` (chữ đầy đủ trong `aria-label`), nút khách có `aria-pressed="true"`.
  - Khung cảnh báo liệt kê đỏ trước vàng, có chữ của Task 4; khách "Không đến" hiện mờ trong thẻ bàn với chữ "đã từ chối".
  - Lọc `seatGroup` và `seatSearch` chỉ lọc cột "Chưa xếp".
  - Danh sách khách: cột Bàn là `select` (`seat-change`) có "Chưa xếp", các bàn dạng `Bàn 1 · còn 3 chỗ`, và mã chưa khai báo hiện tại của khách nếu có; đổi chọn → cập nhật `table`.
  - Form khách: ô Bàn là `select` cùng danh sách; có hàng nút nhãn.
  - Nhập Excel cột Bàn `'01'` khi đã có bàn `'1'` → khách lưu `'1'`.
  - `guestInsights` "Cần kiểm tra": dòng vượt sức chứa lấy từ `seatingStats` (theo `tableKey` và sức chứa riêng), không còn dùng `overfullTables`.
- [ ] **Step 3:** `node --test tests/render-test.cjs` → FAIL.
- [ ] **Step 4:** Cài đặt. Bố cục: thanh công cụ (Thêm bàn · Thêm nhiều bàn · Sửa số người/mâm · Xuất CSV · lọc nhóm · tìm tên), cột "Chưa xếp" (trên điện thoại nằm trên, thu gọn được), lưới thẻ bàn, khung cảnh báo. Kéo thả: khách có `draggable` + `data-seat-guest`, thẻ bàn `data-seat-table`; thả = cùng hàm với `seat-place`. Bỏ dòng thông báo "Bản local mở đầy đủ tính năng…". Đổi `?v=` mọi file.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6: Kiểm tra trên trình duyệt** (preview tĩnh của thư mục): điện thoại 375px và máy tính; chạm khách → chạm bàn; bàn phím Tab/Enter làm được cả luồng; kéo thả trên máy tính; không cuộn ngang; độ tương phản chữ cảnh báo. Chụp màn hình.
- [ ] **Step 7:** Commit `Xếp bàn: màn hình xếp chỗ, chuyển khách nhanh và cảnh báo`.

---

## Sau khi xong

Chạy `requesting-code-review` + `/ponytail-review`, rồi `verification-before-completion`. Nhắc người dùng dán Code.gs mới và triển khai **Phiên bản mới** (README). Giai đoạn 2 (ràng buộc) lập kế hoạch riêng.
