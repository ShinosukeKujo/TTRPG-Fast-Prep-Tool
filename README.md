# 5 Room Dungeon: công cụ chuẩn bị nhanh session TTRPG

Công cụ chạy trên máy giúp DM dựng trong 5 đến 15 phút một bộ khung chơi được theo công thức **5 Room Dungeon**, ở ba chế độ:

| Chế độ | Kết quả |
|---|---|
| **Oneshot** | 1 dungeon 5 phòng: hook, phản diện, 3 NPC, phần thưởng |
| **Short campaign** | 1 arc gồm 3–5 dungeon nối nhau (twist phòng 5 thành hook dungeon sau), tay sai, 3 manh mối, đồng hồ mối đe dọa 4–6 nấc |
| **Long campaign** | Fractal 5 arc (Lối vào, Câu đố, Thất bại, Cao trào, Thưởng), 2–3 phe phái, BBEG có lịch trình, sự kiện thế giới, sổ NPC và manh mối; dungeon sinh dần khi cần |

Lõi trung lập hệ luật: thẻ chỉ mô tả bằng lời và mức độ (dễ, vừa, khó, chết người). Adapter dịch mức độ ra chỉ số:
**D&D 5e** (ngân sách XP theo SRD 5.2, chọn quái SRD theo môi trường) và **Daggerheart** (Battle Points = 3 × số PC + 2, gợi ý thành phần adversary). Không dùng AI: mọi nội dung sinh bằng bảng, mẫu câu và luật cố định, cùng seed luôn ra cùng kết quả.

## Chạy

Cần Node.js 20 trở lên.

```bash
npm install
npm start        # mở http://localhost:5173 trên trình duyệt
```

Không cần Internet, không cần tài khoản. Các lệnh khác:

```bash
npm test             # kiểm thử lõi (sinh dungeon, kéo thả, adapter, campaign, xuất file)
npm run check-data   # kiểm tra thư mục data/, báo file và dòng bị lỗi
npm run build        # kiểm tra kiểu + đóng gói; chạy lại bằng npm run preview
npm run build:preview  # bản xem thử tĩnh không cần server (dữ liệu đóng gói sẵn, lưu trong trình duyệt)
```

## Dùng

1. **Thiết lập**: chọn chế độ, hệ luật, cấp độ, số người chơi, tông, môi trường, chủ đề chính và tối đa 2 chủ đề phụ (mặc định 70% thẻ chủ đề lấy từ chủ đề chính), seed. Bấm **Tạo nhanh** để bỏ qua tham số.
2. **Bảng prep**: mỗi ô là một khe chứa thẻ, có 🎲 quay lại, 🃏 rút 3 chọn 1, 🔓 khóa, ✏️ sửa tay, ⤴ chuyển tới…, ☆ yêu thích (roll ra thường hơn), 🚫 ẩn (không bao giờ roll ra).
   - **Ngăn kéo thẻ** bên phải: lọc theo nguồn, phòng, loại khe, kéo thẻ thả vào khe (thả lên khe đã có thẻ thì thẻ cũ xuống bàn tạm). Kéo thẻ giữa các khe thì hai thẻ đổi chỗ.
   - **Bàn tạm** lưu thẻ chưa dùng; **Gen thêm thẻ** ghép mẫu câu với danh sách từ của chủ đề, đặt 10 thẻ mới lên bàn tạm để duyệt.
   - Kéo tiêu đề phòng 2 và 3 để đổi chỗ (công cụ chặn mọi thứ tự phá công thức).
   - Mỗi phòng có mô tả ghép từ mẫu, mức độ và đội hình đối thủ theo adapter.
   - **Hoàn tác / Làm lại** (Ctrl+Z / Ctrl+Y) cho mọi thao tác.
   - **Chế độ chơi**: đánh dấu phòng đã qua, kết quả, ghi chú. Trong campaign, thất bại ở phòng 3 làm đồng hồ mối đe dọa tự tiến.
3. **Campaign**: bấm **Sinh dungeon kế tiếp** để lấy twist phòng 5 làm hook mới, giữ phản diện, NPC còn sống và manh mối chưa giải. Gắn manh mối vào phòng, kéo dungeon giữa các arc, roll sự kiện thế giới.
4. **Xuất**: PDF / In (A4, trang 1 là khung và 5 phòng, trang 2 là đối thủ và ghi chú), Markdown, JSON (nhập lại được ở Thư viện), thẻ phòng PNG 1080×1350.
5. **Lưu** vào `data/saves/`. **Sinh hàng loạt** tạo 5–20 oneshot vào một thư mục con trong `data/saves/`.
6. **Bộ thẻ**: xem 8 chủ đề, chỉnh trọng số từng thẻ, tạo chủ đề mới, xuất/nhập chủ đề JSON, thêm dòng vào bảng random, quản lý Thẻ của tôi và thẻ đã ẩn.

## Tùy biến dữ liệu

Mọi nội dung là file JSON thuần trong `data/`, sửa bằng bất kỳ trình soạn thảo nào. Khi app đang chạy, sửa file là app tự tải lại; file lỗi được báo kèm số dòng.

```
data/
  tables/vi/*.json        bảng random (mỗi bảng một loại khe, 20 dòng cho bảng phòng)
  themes/*.json           chủ đề: thẻ theo phòng + danh sách từ cho "Gen thêm thẻ"
  templates/vi/           mẫu câu gen thẻ, mô tả phòng, tên dungeon, tóm tắt arc, câu nối hook
  systems/dnd5e/          ngân sách XP và danh sách quái SRD
  systems/daggerheart/    Battle Points, giá adversary, cách phối
  my-cards.json           Thẻ của tôi (tạo khi dùng)
  prefs.json              yêu thích, thẻ ẩn, trọng số, tỉ lệ chủ đề (tạo khi dùng)
  saves/                  bản đã lưu (không đưa lên git)
```

Một dòng trong bảng random:

```json
{ "text": "Golem đá chỉ cho người mang ấn ký đi qua", "tags": ["env:crypt"], "weight": 2 }
```

Tag `env:<môi trường>` (crypt, forest, city, sea, underdark, planar) và `tone:<tông>` (heroic, dark, comedy, horror) giới hạn nơi thẻ được roll; dòng không có tag dùng ở mọi nơi. `lvl:1-4` giới hạn theo cấp độ. Bảng phòng có sẵn thẻ riêng cho hầm mộ, rừng và thành phố; các môi trường khác dùng thẻ chung và thẻ chủ đề.

Thêm ngôn ngữ: chữ giao diện nằm trong `locales/vi.json`; thêm file ngôn ngữ mới cùng khóa và thư mục `data/tables/<lang>/`, `data/templates/<lang>/`.

Thêm hệ luật: viết adapter trong `src/core/systems/` (hàm `encounter` nhận mức độ, trả về ngân sách và đội hình) và thư mục `data/systems/<id>/`.

## Cấu trúc mã

```
src/core/      lõi thuần TypeScript, không phụ thuộc giao diện
  rng.ts         PRNG có seed
  cards.ts       gom thẻ, lọc tag, roll có trọng số, rút 3 chọn 1
  generate.ts    sinh 5 phòng, re-roll, khóa, đổi phòng, mô tả phòng
  ops.ts         kéo thả giữa ngăn kéo, khe, bàn tạm
  gen.ts         gen thẻ từ mẫu câu
  campaign.ts    short/long campaign, nối dungeon, manh mối, threat clock
  export.ts      Markdown, JSON, nhập lại
  systems/       adapter D&D 5e và Daggerheart
src/ui/        giao diện React
server/        plugin Vite: API /api/* đọc-ghi data/ và báo tải lại
```

## Giấy phép nội dung

- Tên quái và bảng ngân sách XP của D&D 5e lấy từ System Reference Document 5.1/5.2 của Wizards of the Coast, theo giấy phép [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/). Mức "Chết người" = High × 1,5 là luật nhà của công cụ.
- Quy tắc Battle Points của Daggerheart theo Daggerheart SRD (phần Using Adversaries), dùng theo Darrington Press Community Gaming License. Công cụ không phải sản phẩm chính thức của Darrington Press.
- Công thức 5 Room Dungeon do Johnn Four (Roleplaying Tips) đưa ra.
