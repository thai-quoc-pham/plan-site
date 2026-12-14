# Tab Nhà hàng — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm tab **Nhà hàng** để so sánh tối đa 5 nhà hàng tham khảo cho mỗi bên (Nhà trai / Nhà gái): thông tin cơ bản, bảng giá dịch vụ dạng thẻ, kéo hoặc bấm thẻ sang "Dịch vụ chốt sử dụng", tự tính giá dự kiến, chốt 1 nhà hàng mỗi bên, và nút **Lưu dịch vụ nhà hàng** để đưa nháp lên Google Sheets.

**Quyết định của người dùng (14/12/2026):**
1. **Nháp, bấm Lưu mới gửi.** Mọi thao tác trong tab Nhà hàng chỉ sửa bản nháp trên máy (giữ qua lần tải lại). Chỉ nút "Lưu dịch vụ nhà hàng" mới sinh lệnh lên Sheet.
2. **Giá = đơn giá × số lượng theo đơn vị** (`/bàn`, `/khách`, `trọn gói`, `/cái`), mỗi nhà hàng có "Số bàn dự kiến" và "VAT (%)".
3. **Chốt 1 nhà hàng mỗi bên, không đụng tab Ngân sách.**

**Architecture:** Hai tab Sheet mới, tùy chọn (giống `Bàn tiệc`): `Nhà hàng` (cha) và `Dịch vụ nhà hàng` (con, cột 1 = ID nhà hàng). Logic thuần (tính giá, giới hạn 5, chốt, nháp, gộp nháp) ở module mới `restaurant.js` có test, giống `seating.js`. `app.js` chỉ dựng giao diện và gọi module. Lưu nháp = gộp 3 chiều: `diffRows(gốc lúc mở nháp, nháp)` → `applyOps(dữ liệu hiện tại)` → `update()`; nhờ vậy thay đổi từ Sheet trong lúc soạn nháp không bị ghi đè.

**Tech Stack:** JavaScript thuần không build, Google Apps Script, `node --test tests/*.cjs` (vm + DOM giả).

**Tham khảo dữ liệu thật:** `Thucdon/CTKM TIỆC CƯỚI 2026.pdf`, `Thucdon/MENU TỰ CHỌN 2025.pdf` (giá theo bàn 10 khách, dịch vụ trọn gói, đồ uống theo thùng, giá chưa gồm VAT 10%). Không commit thư mục `Thucdon/`.

## Global Constraints

- Không thêm thư viện, không bước build. Đổi `?v=` ở **mọi** file trong `index.html` (thêm `restaurant.js` trước `app.js`). Không đụng thay đổi `<title>` đang chưa commit trong `index.html` ngoài việc giữ nguyên nó.
- Không đổi cột các tab cũ. Hai tab mới đúng cột (không kể cột `STT` ở A, giống các tab khác):
  - `Nhà hàng`: `ID | Phía | Tên nhà hàng | Địa chỉ | Người liên hệ | Số điện thoại | Sảnh | Số bàn dự kiến | VAT (%) | Đã chốt | Ghi chú | Thứ tự`
  - `Dịch vụ nhà hàng`: `ID | ID nhà hàng | Tên dịch vụ | Nhóm | Đơn giá (VND) | Đơn vị | Số lượng | Đã chọn | Ghi chú | Thứ tự`
- Giá trị: `Phía` ∈ `trai | gai`; `Đơn vị` ∈ `ban | khach | goi | cai` (lạ → `goi`); `Số bàn dự kiến`, `Số lượng`, `Đơn giá` trống hoặc số ≥ 0; `VAT (%)` trống hoặc 0–100; `Đã chốt`, `Đã chọn` boolean.
- Tối đa **5 nhà hàng mỗi bên** (chặn ở giao diện và trong `restaurant.js`). Sheet có nhiều hơn thì vẫn hiển thị hết, chỉ khóa nút thêm và báo bằng chữ.
- Mỗi bên tối đa **1 nhà hàng Đã chốt**. Sheet có nhiều dòng chốt cùng bên thì chỉ dòng đầu theo `Thứ tự` được coi là chốt.
- Tab Nhà hàng **không** sửa `state.budget` hay tab nào khác.
- Kéo thả chỉ là cách phụ; mọi thao tác (chọn/bỏ chọn thẻ, đổi bên, chốt) làm được bằng bấm và bàn phím (WCAG 2.5.7). Trạng thái luôn có chữ, không chỉ màu. Vùng chạm ≥ 44px trên điện thoại. Hai tab con dùng `role="tablist"`/`role="tab"` + `aria-selected`.
- Giao diện theo ui-ux-pro-max (`python3 /Users/thais/Documents/Workspace/Engineering/.claude/skills/ui-ux-pro-max/scripts/search.py`) và lớp CSS sẵn có (`panel`, `sidebox`, `metric`, `status`, `tag`, `icon-btn`, `btn`, `empty`, `notice`). Theo quy ước màu trong README (xanh mint = đã chốt/tốt, vàng bơ = chưa lưu/cần theo dõi, đỏ nhạt = lỗi/vượt).
- Chữ tiếng Việt theo giọng hiện có. Chỉ commit trên `dev`, **không push**. `npm test` xanh sau mỗi task.

## Review Focus

1. **Code.gs cũ + web mới:** tải trang không lỗi "Thiếu tab"; lệnh của 2 tab mới nằm chờ (held), không chặn lệnh tab khác, không bật "Rời trang?" mãi. (Task 1, 2)
2. **Nháp không rò rỉ:** mọi thao tác trong tab Nhà hàng trước khi bấm Lưu **không** sinh lệnh nào vào hàng đợi; bấm Lưu sinh đúng các lệnh thay đổi; Bỏ nháp không sinh lệnh. (Task 4)
3. **Gộp 3 chiều khi Lưu:** dòng bị sửa/xóa trên Sheet trong lúc soạn nháp không bị nháp ghi đè ở ô nháp không đổi; dòng bị xóa trên Sheet mà nháp sửa → báo bằng toast, không tạo lại. (Task 4)
4. **Lưới chặn xóa:** Lưu một nháp xóa > 3 dòng phải hỏi xác nhận rồi mới gửi (không âm thầm bị `MAX_DELETES_PER_ACTION` bỏ lệnh xóa). Xóa nhà hàng chỉ sinh 1 lệnh xóa (dịch vụ con do Sheet tự xóa). (Task 4)
5. **Tính giá:** `/bàn` trống số lượng → dùng Số bàn dự kiến; `/khách` trống → Số bàn × `meta.tableSize`; `trọn gói` luôn 1; `/cái` trống → 1; thiếu số bàn thì báo bằng chữ; VAT cộng đúng; tiền làm tròn đồng. (Task 3)

---

### Task 1: `sheet-schema.js` — hai tab mới, tùy chọn, quan hệ cha–con

**Files:**
- Modify: `sheet-schema.js` (`dataColumns`, `optionalTabs`, `parents`, `rowsFor`, `parse`)
- Test: `tests/schema-test.cjs`, `tests/ops-test.cjs`

**Interfaces:**
- Produces: `state.restaurants: [{id, side:'trai'|'gai', name, address, contact, phone, hall, tables:''|int≥0, vat:''|number 0–100, chosen:boolean, note}]` (thứ tự mảng = `Thứ tự`); `state.restaurantServices: [{id, restaurantId, name, group, price:''|number≥0, unit:'ban'|'khach'|'goi'|'cai', qty:''|number≥0, selected:boolean, note}]` (thứ tự mảng = `Thứ tự`). `SheetSchema.names` có 11 tab (2 tab mới ở cuối); `optionalTabs` = 4 tab; `parents['Dịch vụ nhà hàng'] === 'Nhà hàng'`.

- [ ] **Step 1: Viết test trước**
  - Round-trip: state có 2 nhà hàng (1 `trai` chốt, 1 `gai`) và 3 dịch vụ (đơn vị khác nhau, `price` `''` và số, `qty` `''`) → `parse(matrixFor(state))` deepEqual (sửa các deepEqual cũ: state không có 2 trường này thì `parse` trả `restaurants: []`, `restaurantServices: []`).
  - Ma trận **thiếu** 2 tab mới → không ném lỗi, trả mảng rỗng. Tiêu đề sai → coi như rỗng (giống `Bàn tiệc`).
  - Dòng bẩn: `Phía` lạ → dòng bị bỏ; `Số bàn dự kiến` `-2`/`'abc'` → `''`, `7.6` → `7`; `VAT` `150` → `''`; `Đơn vị` lạ → `'goi'`; `Đơn giá` âm → `''`; hai dòng chốt cùng bên → chỉ dòng có `Thứ tự` nhỏ hơn giữ `chosen: true`.
  - Dịch vụ có `ID nhà hàng` không tồn tại → bị bỏ, **không** ném lỗi (khác Checklist).
  - `ops-test`: xóa một nhà hàng có 3 dịch vụ → `diffRows` chỉ sinh 1 lệnh `delete` tab `Nhà hàng`; `compactOps` thêm-rồi-xóa nhà hàng chưa gửi bỏ luôn lệnh thêm dịch vụ con; `applyOps` thêm dịch vụ vào nhà hàng không tồn tại → `missing-parent`.
  - Sửa assert `names.length` 9 → 11, `optionalTabs`.
- [ ] **Step 2:** `node --test tests/schema-test.cjs tests/ops-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt. Lưu ý `children` hiện dựng từ `parents` (1 con / 1 cha) — vẫn đúng vì `Nhà hàng` là cha mới. `rowsFor`: `(state.restaurants||[])` → `[id, side, name, address, contact, phone, hall, tables, vat, !!chosen, note, i+1]`; `(state.restaurantServices||[])` → `[id, restaurantId, name, group, price, unit, qty, !!selected, note, i+1]`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Nhà hàng: thêm tab Nhà hàng và Dịch vụ nhà hàng vào sơ đồ dữ liệu`.

### Task 2: `Code.gs` — đọc/ghi, tự tạo 2 tab, xóa dây chuyền

**Files:**
- Modify: `apps-script/Code.gs` (`COLUMNS`, `OPTIONAL`, `BOOLEAN_COLS`, `NUMBER_COLS`, `PARENTS`, `CHILDREN`, chú thích "chín tab" → "mười một tab"), `README.md` (mục mới "Bắt buộc sau bản cập nhật nhà hàng", bảng cấu trúc mã thêm `restaurant.js`, "chín tab" → "mười một tab", mô tả tính năng tab Nhà hàng, danh sách file đưa lên GitHub ở bước 5)
- Test: `tests/apps-script-test.cjs`

**Interfaces:**
- Consumes: `SheetSchema.dataColumns` (Task 1) — test so `COLUMNS` của Code.gs với schema.
- Produces: GET/POST trả `matrices` đủ 11 tab.

- [ ] **Step 1: Viết test trước**
  - Sheet giả không có 2 tab mới → `doGet` tạo đúng 2 tab với dòng tiêu đề đúng, trả 11 tab; tab cũ không bị ghi.
  - `add` nhà hàng (số bàn `30`, VAT `10`, chốt `true`) rồi `add` dịch vụ (giá `2890000`, số lượng `''`, đã chọn `true`) → ô số là số, ô boolean là boolean, ô điện thoại `'0965157789'` giữ số 0 đầu.
  - `add` dịch vụ với ID nhà hàng không có → `missing-parent`.
  - `delete` nhà hàng → xóa luôn mọi dịch vụ có cột 1 = ID đó, dịch vụ nhà hàng khác giữ nguyên.
  - `COLUMNS['Nhà hàng']`, `COLUMNS['Dịch vụ nhà hàng']` deepEqual `SheetSchema.dataColumns`.
  - Sửa các assert `length,9` → `11`.
- [ ] **Step 2:** `node --test tests/apps-script-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt. Cột đánh số từ 1 (không kể STT) như hiện tại: `BOOLEAN_COLS['Nhà hàng']=10`, `BOOLEAN_COLS['Dịch vụ nhà hàng']=8`; `NUMBER_COLS['Nhà hàng']=[8,9,12]`, `NUMBER_COLS['Dịch vụ nhà hàng']=[5,7,10]`. Kiểm tra `tab_`/`indexes_` dùng được khi tab cha là tab tùy chọn vừa tạo hoặc "foreign".
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Nhà hàng: Code.gs đọc ghi và tự tạo hai tab mới`.

### Task 3: `restaurant.js` — module thuần: tính giá, giới hạn, chốt, nháp

**Files:**
- Create: `restaurant.js` (UMD như `seating.js`: `module.exports` / `window.WeddingRestaurant`), `tests/restaurant-test.cjs`
- Modify: `index.html` (thêm `<script defer src="./restaurant.js?v=…">` trước `app.js`, đổi `?v=` mọi file), `tests/render-test.cjs` (thêm `restaurant.js` vào danh sách file nạp trước `app.js`)

**Interfaces (Produces):**
```
MAX_PER_SIDE = 5
SIDES = {trai:'Nhà trai', gai:'Nhà gái'}
UNITS = {ban:'/bàn', khach:'/khách', goi:'trọn gói', cai:'/cái'}
GROUPS = ['Thực đơn','Đồ uống','Trang trí','Âm thanh & ánh sáng','Biểu diễn & MC','Phí phục vụ','Khác']   // gợi ý, Nhóm vẫn là chữ tự do
quantity(service, restaurant, tableSize) -> number          // ban: qty||tables||0 ; khach: qty||tables*tableSize||0 ; goi: 1 ; cai: qty===''?1:qty
lineTotal(service, restaurant, tableSize) -> number         // Math.round(price||0 × quantity)
estimate(restaurant, services, tableSize) -> {lines:[{id,name,unit,qty,price,total}], subtotal, vat, total, needsTables:boolean}
                                             // chỉ dịch vụ selected của restaurant đó; needsTables = có dòng ban/khach tính ra 0 vì thiếu số bàn
bySide(restaurants, side) -> restaurant[]
canAdd(restaurants, side) -> boolean                        // < MAX_PER_SIDE
choose(draft, restaurantId) -> draft                        // chốt nhà hàng đó, bỏ chốt nhà hàng khác CÙNG bên; gọi lại trên nhà hàng đang chốt = bỏ chốt
setSelected(draft, serviceId, selected) -> draft
suggestTables(tables, side) -> number|null                  // số dòng Bàn tiệc có side === side; 0 → null
draftFrom(state) -> {restaurants, restaurantServices}       // deep clone
isDirty(draft, state) -> boolean                            // so JSON 2 mảng
changeCount(base, draft) -> number                          // số dòng thêm/sửa/xóa giữa base và draft (theo ID, cả 2 mảng)
```
Mọi hàm đổi nháp trả **bản mới**, không sửa tham số.

- [ ] **Step 1: Viết test trước** (`tests/restaurant-test.cjs`)
  - `quantity`/`lineTotal` cho cả 4 đơn vị, có và không có `qty`, `tables` trống; giá `''` → 0; số lẻ làm tròn.
  - Ví dụ thật: nhà hàng 30 bàn, VAT 10: thực đơn 2.890.000 `/bàn` + MC 1.000.000 `trọn gói` + bia 420.000 `/cái` qty 10 (chưa chọn) → subtotal 87.700.000, vat 8.770.000, total 96.470.000 (bia không tính vì chưa chọn).
  - `needsTables` true khi có dịch vụ `/bàn` đã chọn và `tables` trống.
  - `canAdd` false khi bên đó đã 5; bên kia vẫn true.
  - `choose`: chốt A (trai) rồi chốt B (trai) → chỉ B chốt; nhà hàng bên gái không đổi; chốt lại B → bỏ chốt.
  - `changeCount`: thêm 1 nhà hàng + sửa 1 dịch vụ + xóa 1 dịch vụ → 3. `isDirty` false ngay sau `draftFrom`.
  - Không hàm nào làm đổi đối tượng đầu vào (`deepEqual` với bản sao trước khi gọi).
- [ ] **Step 2:** `node --test tests/restaurant-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt; cập nhật `index.html` và danh sách nạp file trong `render-test.cjs`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Nhà hàng: module tính giá và nháp restaurant.js`.

### Task 4: `app.js` — state, nháp trên máy, Lưu / Bỏ nháp

**Files:**
- Modify: `app.js` (`defaultState`, `normalizeState`, `update`, `beforeunload`, thêm khối "Nhà hàng: nháp")
- Test: `tests/render-test.cjs`

**Interfaces:**
- Consumes: `WeddingRestaurant` (Task 3), `SheetSchema.diffRows/applyOps/rowsFor` (Task 1).
- Produces (dùng ở Task 5): `restaurantDraft()` → nháp hiện tại (tạo từ `state` nếu chưa có); `editDraft(fn)` → `fn(nháp)` trả nháp mới, lưu localStorage, `render()`, **không** gọi `update()`; `saveRestaurantDraft()`; `discardRestaurantDraft()`; `restaurantDirty()`.

**Hành vi:**
- `state.restaurants`, `state.restaurantServices` luôn là mảng sau `normalizeState` (chuẩn hóa như Task 1, thiếu `id` thì cấp `id()`).
- Nháp lưu ở `localStorage['wedding-planner-restaurant-draft-v1'] = {base:{restaurants,restaurantServices}, draft:{…}}`; `base` = bản `state` lúc bắt đầu nháp. Không có thay đổi (`isDirty` false) thì xóa khóa này.
- **Lưu:** `ops = SheetSchema.diffRows(rowsFor(base), rowsFor(draft))` chỉ cho 2 tab mới → `applyOps(rowsFor(state hiện tại), ops)` → lấy `restaurants`/`restaurantServices` từ kết quả (`stateFromRows` hoặc parse riêng 2 tab) gán vào `state` → `update()`. Lệnh trả `missing`/`missing-parent` → toast "N thay đổi bỏ qua vì dòng đã bị xóa trên Google Sheets". Nếu số lệnh `delete` > `MAX_DELETES_PER_ACTION` → `confirm("Lưu sẽ xóa N dòng trên Google Sheets. Tiếp tục?")`; đồng ý thì `update` được phép gửi các lệnh xóa đó (thêm tùy chọn `update(true,{maxDeletes})`, mặc định giữ nguyên lưới chặn cũ cho mọi chỗ khác). Thành công: xóa nháp, toast "Đã lưu dịch vụ nhà hàng".
- **Bỏ nháp:** `confirm` rồi xóa khóa nháp, `render()`; không sinh lệnh.
- `onRemote` (dữ liệu Sheet mới về) **không** đụng nháp.
- `beforeunload`: thêm điều kiện nháp nhà hàng đang có thay đổi.
- Tab phụ (follower): Lưu vẫn chạy được (lệnh vào hàng đợi chung qua `queueOps`).

- [ ] **Step 1: Viết test trước** (`render-test.cjs`, boot với `webAppUrl` để có hàng đợi, như các test đồng bộ sẵn có)
  - Thêm nhà hàng + dịch vụ + chọn thẻ qua các action của Task 5 **hoặc** trực tiếp `editDraft` nếu test gọi được → hàng đợi lệnh (`SheetStore` key trong `store`) **không đổi**; khóa nháp có trong localStorage; boot lại → nháp còn.
  - `click('restaurant-save')` → hàng đợi có lệnh `add` `Nhà hàng` và `Dịch vụ nhà hàng`; khóa nháp bị xóa.
  - Gộp 3 chiều: base có nhà hàng R (tên "A", sảnh "Ruby"); nháp đổi tên "B"; state hiện tại (giả lập Sheet) đổi sảnh "Diamond" → sau Lưu: tên "B", sảnh "Diamond", lệnh `update` chỉ có cột `Tên nhà hàng`.
  - Nháp xóa 4 dịch vụ → `confirm` được gọi; trả `false` → không có lệnh nào, nháp còn nguyên.
  - `restaurant-discard` → không lệnh, nháp mất.
  - `beforeunload` gọi `preventDefault` khi nháp dirty.
- [ ] **Step 2:** `node --test tests/render-test.cjs` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Nhà hàng: nháp trên máy, Lưu gộp ba chiều và Bỏ nháp`.

### Task 5: Giao diện tab Nhà hàng

**Files:**
- Modify: `app.js` (`TABS`, `tabTitle`, `tabDescription`, `nav`, `render`, `iconPaths` thêm icon nhà hàng nếu chưa có, `renderRestaurants()`, modal thêm/sửa nhà hàng, thêm/sửa dịch vụ, thêm nhanh nhiều dịch vụ, `submitForm` các form mới, case trong bộ xử lý `click`, kéo thả thẻ), `styles.css`
- Test: `tests/render-test.cjs`

**Bố cục** (key tab `restaurant`, nhãn "Nhà hàng", mô tả "So sánh nhà hàng tham khảo cho từng bên, chọn dịch vụ và ước tính chi phí tiệc."; `view.restaurantSide` mặc định `'trai'`, `view.restaurantId` = nhà hàng đang xem):
1. **Thanh lưu** (dính trên cùng của khung tab): chữ trạng thái "Đã lưu lên Google Sheets" / "Có N thay đổi chưa lưu" (tone vàng bơ, `role="status"`), nút "Bỏ nháp" (khi dirty) và nút chính **"Lưu dịch vụ nhà hàng"** (`disabled` khi không dirty).
2. **Tab con** `Nhà trai | Nhà gái` (`role="tablist"`, mũi tên trái/phải đổi tab), mỗi tab ghi số "3/5".
3. **Danh sách nhà hàng của bên đó** dạng thẻ chọn nhanh (tên, sảnh, tổng dự kiến, nhãn "Đã chốt" màu mint có chữ) + bảng so sánh gọn (Tên · Số bàn · Số dịch vụ đã chọn · Tổng dự kiến). Nút "Thêm nhà hàng"; đủ 5 thì `disabled` kèm chữ "Đã đủ 5 nhà hàng tham khảo cho bên này".
4. **Chi tiết nhà hàng đang xem:**
   - **Thông tin cơ bản:** tên, địa chỉ, người liên hệ, số điện thoại (dùng `phoneLinks` sẵn có), sảnh, số bàn dự kiến (kèm "Gợi ý N bàn theo tab Xếp bàn" từ `suggestTables` nếu có), VAT, ghi chú. Nút Sửa, "Chốt nhà hàng này"/"Bỏ chốt" (`aria-pressed`), Xóa (confirm, nói rõ xóa cả N dịch vụ).
   - **Bảng giá dịch vụ** (cột trái, thẻ chưa chọn, nhóm theo `Nhóm`, ô lọc theo nhóm) và **Dịch vụ chốt sử dụng** (cột phải, thẻ đã chọn). Thẻ: tên, nhóm (`tag`), "2.890.000 ₫ /bàn", số lượng tính được, thành tiền; nút "Chọn" / "Bỏ chọn" (`aria-pressed`, nhãn đọc màn hình có tên dịch vụ), Sửa, Xóa. Thẻ đã chọn có ô số lượng sửa tại chỗ (để trống = theo số bàn). Kéo thẻ (`draggable`) thả vào cột kia = bấm Chọn/Bỏ chọn; vùng thả có viền gợi ý (`drop-ok` sẵn có). Hai cột xếp dọc trên điện thoại.
   - Nút "Thêm dịch vụ" (modal: tên, nhóm với `datalist` từ `GROUPS`, đơn giá, đơn vị `select`, số lượng, ghi chú) và "Thêm nhanh nhiều dịch vụ" (textarea, mỗi dòng `Tên; Đơn giá; Đơn vị; Nhóm`, đơn vị nhận `bàn|khách|gói|cái`, dòng sai báo số dòng và không thêm gì).
   - **Giá dự kiến** (`sidebox`): từng dòng `tên — SL × đơn giá = thành tiền`, Tạm tính, VAT (x%), **Tổng dự kiến**; `needsTables` → `notice` "Chưa nhập số bàn dự kiến nên dịch vụ tính theo bàn/khách đang là 0 ₫." Trên điện thoại tổng nằm trong thanh lưu.
5. Trống: bên chưa có nhà hàng → `empty(...)` với nút "Thêm nhà hàng"; nhà hàng chưa có dịch vụ → `empty` với 2 nút thêm.

Mọi action ở đây gọi `editDraft`, không gọi `update`. Đổi `view` (tab con, nhà hàng đang xem, lọc nhóm) chỉ `render()`.

- [ ] **Step 0:** Chạy `search.py` của ui-ux-pro-max cho "card selection drag drop pricing comparison" và "sticky save bar unsaved changes"; ghi 3–5 quyết định áp dụng vào báo cáo task.
- [ ] **Step 1: Viết test trước** (`render-test.cjs`)
  - `click('tab',{key:'restaurant'})` → có "Nhà hàng", tablist "Nhà trai"/"Nhà gái", empty state; `localStorage` nhớ tab `restaurant`.
  - Submit form thêm nhà hàng 5 lần ở bên trai → nút thêm `disabled` + chữ "Đã đủ 5"; đổi sang bên gái → nút thêm bật.
  - Thêm dịch vụ (2.890.000 /bàn), số bàn 30 → thẻ nằm ở cột Bảng giá; `click('restaurant-service-toggle',{id})` → thẻ sang cột Dịch vụ chốt, tổng hiện "86.700.000"; bỏ chọn → tổng 0.
  - Thả kéo: `fireDoc('dragstart'…)`/`drop` lên vùng chọn cho kết quả giống bấm (theo cách test kéo thả xếp bàn hiện có).
  - Chốt nhà hàng A rồi B cùng bên → chỉ B có "Đã chốt".
  - Thêm nhanh: 2 dòng hợp lệ → thêm 2 thẻ; có 1 dòng sai → không thêm, toast nêu số dòng.
  - Tên có `<script>` được escape.
  - Không có lệnh nào trong hàng đợi trước khi bấm Lưu (lặp lại kiểm tra Task 4 trên luồng giao diện).
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt → **Step 4:** `npm test` PASS.
- [ ] **Step 5:** Mở `preview_start {name:"plan-site"}`, xem tab Nhà hàng ở desktop và `resize_window` mobile: không tràn ngang, thanh điều hướng 5 mục vẫn vừa, không lỗi console. Chụp màn hình đính vào báo cáo.
- [ ] **Step 6:** Commit `Nhà hàng: giao diện tab, thẻ dịch vụ kéo/bấm chọn và giá dự kiến`.

### Task 6: Hoàn thiện tài liệu và phiên bản

**Files:** `README.md` (kiểm lại phần Task 2 đã thêm, mô tả cách dùng tab Nhà hàng và nút Lưu), `docs/project-graph.html` (thêm `restaurant.js`, 2 tab dữ liệu, các thao tác UI chính — giữ cấu trúc sẵn có), `index.html` (`?v=` lần cuối).

- [ ] `npm test` → PASS.
- [ ] Commit `Nhà hàng: cập nhật README, graph dự án và ?v=`.
