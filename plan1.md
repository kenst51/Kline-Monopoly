# Kế Hoạch Triển Khai: Kline Monopoly (Hệ Sinh Thái Kline Space)

![Kline Space Logo](/C:/Users/Admin/.gemini/antigravity/brain/616fcb7c-81db-481d-90cc-183e25195a16/.user_uploaded/media_1798642504829_4674dcc3.jpg)

## Mục Tiêu

Xây dựng hoàn chỉnh trò chơi **Kline Monopoly** thuộc hệ sinh thái **Kline Space** bằng **100% C# / .NET 9 Blazor WebAssembly (WASM)** — biên dịch ra file tĩnh để **deploy thẳng lên Vercel miễn phí**, hỗ trợ cả **chơi Offline (Pass & Play + Bot AI)** và **chơi Online nhiều người qua mã phòng (Room Code — WebRTC Peer-to-Peer với PeerJS, không cần thuê server backend)**.

### Nguyên Tắc Triển Khai (Code Gọn — Phối Hợp Skill `AGENTS.md`, `/ponytail` & `/graphify`)
- **Code gọn theo `/ponytail` (mức Full):** Dừng ở giải pháp đúng nhỏ gọn nhất; ưu tiên thư viện chuẩn `.NET 9` (`System.Text.Json`), CSS Grid/3D gốc, Web Audio API và `localStorage`; không tạo tầng trừu tượng, interface hay dependency thừa thãi; mỗi nhánh logic quan trọng có đúng một bài test xUnit rõ ràng.
- **Phối hợp skill theo `AGENTS.md` (`router`):** Áp dụng đúng hướng dẫn của `game-loop`, `game-ui-ux`, `game-feel`, `audio-design`, `save-systems`, `threejs-scene-setup` và `web-game-playtest` ở từng bước tương ứng.
- **Quản lý cấu trúc bằng `/graphify`:** Chạy `graphify update .` sau các mốc viết code chính (Core Engine và Web/3D) để giữ đồ thị kiến trúc `graphify-out/` luôn cập nhật và dùng đồ thị tra cứu nhanh khi chỉnh sửa.

### Nhận Diện Thương Hiệu Kline Space (Pure Branding)
- **Tên sản phẩm:** `Kline Monopoly` (badge `Kline Space Ecosystem`).
- **Tài nguyên Logo:** Sao chép file logo thương hiệu Kline Space vào `src/MonopolyVN.Web/wwwroot/images/kline-space-logo.jpg` (kèm favicon và biểu tượng trung tâm bàn cờ).
- **Bảng màu đồng bộ thương hiệu + Chế độ Sáng / Tối (Dark / Light Toggle):**
  - **Mặc định — Dark Mode (Kline Obsidian Space):** Nền tối `#0A0B0E` / `#13161F`, bề mặt ô `#181C26`, điểm nhấn **Kline Gold Amber** `#F5A623` / `#FFB800` phát sáng nhẹ, chữ trắng sắc nét.
  - **Light Mode (Kline Ivory & Gold):** Nền sáng ấm `#F6F4EE` / `#FFFFFF`, bề mặt ô `#FFFDF8` viền mảnh `#DDD6C7`, điểm nhấn vàng đậm `#D97706`, chữ than đậm `#181C26`; logo Kline Space đặt trong huy hiệu tròn viền vàng sang trọng để nổi bật trên nền sáng.
  - **Nút chuyển đổi tức thì (Tối / Sáng):** Đặt ngay trên thanh Header (ở cả Sảnh chờ & trong ván chơi) với icon SVG mặt trời/mặt trăng tối giản, dùng CSS Variables (`data-theme="dark" | "light"`) và tự lưu tùy chọn của người dùng vào `localStorage`.
  - 8 nhóm màu bất động sản Sài Gòn giữ độ tương phản cao trên cả 2 chế độ Sáng & Tối.
- **Tiêu chuẩn giao diện & Ngôn ngữ (Không emoji, không văn phong AI):**
  - Toàn bộ nút bấm, tiêu đề, thông báo, bộ luật và nội dung thẻ bài viết bằng tiếng Việt tự nhiên, súc tích, không dùng emoji và không dùng văn phong khuôn mẫu AI.
  - Mọi biểu tượng điều khiển trên giao diện (xúc xắc, sáng/tối, góc nhìn, âm thanh, bộ luật, chat) đều vẽ bằng **icon vector SVG nét mảnh tối giản** đồng bộ với đường nét logo Kline Space.
- **Vị trí gắn thương hiệu:** Favicon trình duyệt, Header/Navbar (`Kline Space`), Hero Sảnh chờ (Lobby), Biểu tượng phát sáng tại trung tâm bàn cờ, mặt sau thẻ Cơ Hội / Khí Vận, và Footer (`A product of Kline Space Ecosystem`).
- **Nội dung trò chơi (Pure Branding):** Giữ nguyên 100% 40 ô địa danh TP. Hồ Chí Minh truyền thống, đơn vị tiền VNĐ (`K` / `Triệu`) và bộ thẻ Cơ Hội / Khí Vận cổ điển đậm chất Sài Gòn.

Kiến trúc dự án được thiết kế mới sạch sẽ theo chuẩn **Clean Architecture** (tham khảo các ý tưởng tốt từ `Game-as-a-Service/Monopoly`, `gabrielSoudry/Monopoly` và `SushiFou/Monopoly-Game-in-CSharp` trên GitHub):
- Tách biệt hoàn toàn **Core Game Engine** (`MonopolyVN.Core`) khỏi giao diện web (`MonopolyVN.Web`), giúp kiểm thử tự động toàn bộ luật chơi bằng xUnit (`MonopolyVN.Tests`).
- Dữ liệu bàn cờ 40 ô và bộ thẻ **Cơ Hội / Khí Vận** lưu trong file **JSON**, dễ dàng mở rộng hoặc thêm bản đồ khác (Hà Nội, Xuyên Việt) trong tương lai.

---

## Cần Bạn Xác Nhận Trước Khi Thực Hiện

> [!IMPORTANT]
> **Cài đặt .NET 9 SDK:** Máy hiện chỉ có `.NET 9 Desktop Runtime` (chưa có `.NET SDK` để build/chạy code C#). Khi bạn duyệt kế hoạch này, tôi sẽ chạy lệnh:
> ```powershell
> winget install Microsoft.DotNet.SDK.9 --accept-package-agreements --accept-source-agreements
> ```
> Nếu bạn muốn tự cài đặt trước hoặc dùng phiên bản SDK khác, hãy báo mình biết nhé.

> [!NOTE]
> **Tỉ giá tiền tệ trong game:** Để giữ nguyên độ cân bằng kinh tế kinh điển của Monopoly nhưng thân thuộc với tiền Việt, game dùng đơn vị **nghìn VNĐ (`K`)** theo tỉ lệ `10K = $1` (hiển thị dạng `15.000K` hoặc `15 Tr`).
> - Tiền khởi đầu mỗi người: **15.000K (15 Triệu)**
> - Qua ô Bắt Đầu (Xuất Phát): **+2.000K (2 Triệu)**
> - Giá đất dao động từ **600K** (nhóm Nâu) đến **4.000K** (Landmark 81 / Phố Đi Bộ Nguyễn Huệ).

---

## Kiến Trúc Tổng Thể

```mermaid
flowchart TD
    subgraph Web["MonopolyVN.Web (Blazor WebAssembly .NET 9 — Deploy thẳng Vercel)"]
        Lobby["Lobby & Tạo/Vào Phòng (Room Code)"]
        BoardUI["Bàn Cờ Động (11+E)x(11+E) + Zoom/Pan"]
        Modals["Modals: Hướng Dẫn / Bộ Luật / Mua Đất / Đấu Giá / Giao Dịch / Bảo Lãnh / Thẻ"]
        AudioJS["Web Audio SFX & LocalStorage Save/Load (JS Interop)"]
        ThreeJS["Three.js 3D First-Person Open-World Street View (JS Interop)"]
        PeerJS["WebRTC P2P Room Service (PeerJS Host/Guest Sync)"]
    end

    subgraph Core["MonopolyVN.Core (Pure C# Class Library + Embedded JSON)"]
        Engine["MonopolyEngine (State Machine, Rules, Debt Recovery, Jail Amnesty)"]
        Builder["DynamicBoardBuilder & ProceduralCardComposer"]
        Bot["BotAiPlayer (Heuristic AI)"]
        Models["Models: GameState, Player, Tile, TradeOffer, AuctionState"]
        Loader["JsonBoardLoader (hcm-board / hcm-expansion / hcm-cards JSON)"]
    end

    subgraph Tests["MonopolyVN.Tests (xUnit)"]
        UnitTests["Test Luật Chơi, Đấu Giá, Gỡ Nợ, Ân Xá, Bàn Cờ Mở Rộng, Bot"]
    end

    Lobby --> PeerJS
    BoardUI --> PeerJS
    Modals --> PeerJS
    BoardUI --> AudioJS
    BoardUI --> ThreeJS
    PeerJS --> Engine
    PeerJS --> Bot
    Engine --> Builder
    Engine --> Models
    Builder --> Loader
    UnitTests --> Engine
    UnitTests --> Builder
    UnitTests --> Bot
```

### Máy Trạng Thái Lượt Chơi (Turn State Machine)

```mermaid
stateDiagram-v2
    [*] --> WaitingForRoll
    WaitingForRoll --> RollingDice : Tung 2 viên / Đóng tiền ra tù / Dùng thẻ Ra Tù
    WaitingForRoll --> WaitingForSecondDie : Tung viên 1 (sáng 6 ô đích tiềm năng)
    WaitingForSecondDie --> RollingDice : Tung viên 2 -> Cộng tổng 2 viên
    RollingDice --> ResolvingTile : Di chuyển quân cờ (hoặc vào tù nếu đổ đôi 3 lần)
    ResolvingTile --> AwaitingBuyDecision : Ô đất trống đủ tiền mua
    ResolvingTile --> InAuction : Ô đất trống nhưng từ chối mua / không đủ tiền
    ResolvingTile --> ResolvingDebt : Phải trả tiền thuê/thuế > tiền mặt hiện có
    ResolvingTile --> TurnEndReady : Ô đã xử lý xong (trả tiền, rút thẻ, ô đặc biệt)
    AwaitingBuyDecision --> TurnEndReady : Mua đất thành công
    AwaitingBuyDecision --> InAuction : Từ chối mua -> Mở đấu giá
    InAuction --> TurnEndReady : Kết thúc đấu giá
    ResolvingDebt --> TurnEndReady : Thế chấp/bán nhà đủ trả nợ
    ResolvingDebt --> GameOver : Phá sản & chỉ còn 1 người
    ResolvingDebt --> TurnEndReady : Phá sản & chuyển sang người tiếp theo
    TurnEndReady --> WaitingForRoll : Kết thúc lượt (hoặc đi tiếp nếu đổ đôi)
    TurnEndReady --> GameOver : Hết giới hạn lượt (House Rule)
```

---

## Thiết Kế Bàn Cờ 40 Ô — Phiên Bản TP. Hồ Chí Minh (`Data/hcm-board.json`)

| STT | Ô Bàn Cờ | Loại / Nhóm Màu | Giá (K VNĐ) | Ghi Chú |
|---:|---|---|---:|---|
| 0 | **XUẤT PHÁT (Chợ Bến Thành Gate)** | Góc — GO | — | Qua ô nhận +2.000K |
| 1 | **Bến Bình Đông** | Nâu (Nhóm 1) | 600K | Quận 8 |
| 2 | **KHÍ VẬN** | Rút thẻ Khí Vận | — | 16 thẻ sự kiện Sài Gòn |
| 3 | **Chợ Lớn (Bình Tây)** | Nâu (Nhóm 1) | 600K | Quận 5/6 |
| 4 | **Thuế Thu Nhập Cá Nhân** | Thuế | -2.000K | Nộp ngân hàng (hoặc quỹ Bãi Đậu Xe) |
| 5 | **Bến Xe Miền Tây** | Giao Thông (1/4) | 2.000K | Giá thuê tăng theo số trạm sở hữu |
| 6 | **Công Viên Đầm Sen** | Xanh Nhạt (Nhóm 2) | 1.000K | Quận 11 |
| 7 | **CƠ HỘI** | Rút thẻ Cơ Hội | — | 16 thẻ cơ hội Sài Gòn |
| 8 | **Khu Du Lịch Suối Tiên** | Xanh Nhạt (Nhóm 2) | 1.000K | TP. Thủ Đức |
| 9 | **Phố Ẩm Thực Vĩnh Khánh** | Xanh Nhạt (Nhóm 2) | 1.200K | Quận 4 |
| 10 | **TRẠI GIAM / THĂM TÙ** | Góc — Jail | — | Đứng thăm miễn phí / Ở tù 3 lượt |
| 11 | **Hồ Con Rùa** | Hồng (Nhóm 3) | 1.400K | Quận 3 |
| 12 | **Điện Lực TP.HCM (EVNHCMC)** | Tiện Ích (1/2) | 1.500K | Tiền thuê = 4x (hoặc 10x) xúc xắc |
| 13 | **Phố Tây Bùi Viện** | Hồng (Nhóm 3) | 1.400K | Quận 1 |
| 14 | **Chợ Hoa Hồ Thị Kỷ** | Hồng (Nhóm 3) | 1.600K | Quận 10 |
| 15 | **Bến Xe Miền Đông Mới** | Giao Thông (2/4) | 2.000K | TP. Thủ Đức |
| 16 | **Thảo Cầm Viên Sài Gòn** | Cam (Nhóm 4) | 1.800K | Quận 1 |
| 17 | **KHÍ VẬN** | Rút thẻ Khí Vận | — | |
| 18 | **Dinh Độc Lập** | Cam (Nhóm 4) | 1.800K | Quận 1 |
| 19 | **Nhà Thờ Đức Bà** | Cam (Nhóm 4) | 2.000K | Quận 1 |
| 20 | **BÃI ĐẬU XE MIỄN PHÍ** | Góc — Free Parking | — | Nhận quỹ thuế nếu bật House Rule |
| 21 | **Khu Đô Thị Phú Mỹ Hưng** | Đỏ (Nhóm 5) | 2.200K | Quận 7 |
| 22 | **CƠ HỘI** | Rút thẻ Cơ Hội | — | |
| 23 | **Cầu Ánh Sao** | Đỏ (Nhóm 5) | 2.200K | Quận 7 |
| 24 | **Khu Thảo Điền** | Đỏ (Nhóm 5) | 2.400K | TP. Thủ Đức |
| 25 | **Ga Metro Bến Thành** | Giao Thông (3/4) | 2.000K | Tuyến Metro số 1 |
| 26 | **Bến Bạch Đằng** | Vàng (Nhóm 6) | 2.600K | Quận 1 |
| 27 | **Khu Đô Thị Thủ Thiêm** | Vàng (Nhóm 6) | 2.600K | TP. Thủ Đức |
| 28 | **Cấp Nước Sài Gòn (SAWACO)** | Tiện Ích (2/2) | 1.500K | Tiện ích nước |
| 29 | **Chợ Bến Thành** | Vàng (Nhóm 6) | 2.800K | Biểu tượng Sài Gòn |
| 30 | **VÀO TÙ!** | Góc — Go To Jail | — | Di chuyển thẳng tới ô 10 |
| 31 | **Đường Lê Lợi** | Xanh Lá (Nhóm 7) | 3.000K | Trung tâm Quận 1 |
| 32 | **Đường Đồng Khởi** | Xanh Lá (Nhóm 7) | 3.000K | Khu phố sang trọng |
| 33 | **KHÍ VẬN** | Rút thẻ Khí Vận | — | |
| 34 | **Tòa Nhà Bitexco** | Xanh Lá (Nhóm 7) | 3.200K | Biểu tượng tài chính |
| 35 | **Sân Bay Tân Sơn Nhất** | Giao Thông (4/4) | 2.000K | Cảng hàng không quốc tế |
| 36 | **CƠ HỘI** | Rút thẻ Cơ Hội | — | |
| 37 | **Phố Đi Bộ Nguyễn Huệ** | Xanh Đậm (Nhóm 8) | 3.500K | Đắt giá bậc nhất |
| 38 | **Thuế Tài Sản Cao Cấp** | Thuế | -1.000K | Nộp ngân hàng |
| 39 | **Landmark 81 (Vinhomes)** | Xanh Đậm (Nhóm 8) | 4.000K | Ô đắt nhất bàn cờ |

---

## Cấu Trúc Project & Các Thành Phần Đề Xuất

Toàn bộ solution `MonopolyVN.sln` sẽ được tạo tại `d:\Cookgame\monopoly\`:

### 1. Core Game Engine (`src/MonopolyVN.Core/`)
#### [NEW] `MonopolyVN.Core.csproj`
Thư viện C# `.NET 9` thuần (không phụ thuộc UI), chứa toàn bộ luật chơi, dữ liệu và AI:
- `Models/BoardTile.cs`, `Models/ColorGroup.cs`, `Models/CardDefinition.cs`: Định nghĩa 40 ô (kèm trường `LandmarkKey` & `SceneryType` để gắn đúng tranh phong cảnh SVG và mô hình kiến trúc 3D), nhóm màu, bảng giá thuê (0 nhà, 1–4 nhà, khách sạn), giá xây nhà, giá thế chấp, hiệu ứng thẻ.
- `Models/PlayerState.cs`: Tiền mặt, vị trí, trạng thái tù, số lượt ở tù, trạng thái nợ (`DebtTurnsRemaining`), thẻ Ra Tù, cờ `IsBot`, `IsBankrupt`, **Tên hiển thị**, **`SkinId`** (trong bộ 12 Skin nhân vật độc quyền) & **Màu hào quang (`ColorHex`)**.
- `Models/CharacterSkin.cs`: Danh mục **12 Skin Nhân Vật Vector SVG** phong cách Sài Gòn & Kline Space (*Tỷ Phú Sài Gòn, Phi Hành Gia Kline, Cô Gái Áo Dài, Shipper Công Nghệ, Doanh Nhân Bitexco, Trader Nến Xanh, Barista Cà Phê Bệt, Chú Ba Xích Lô, Hacker Thủ Đức, Đại Gia Phú Mỹ Hưng, Nghệ Sĩ Bùi Viện, Robot AI*).
- `Models/GameConfig.cs`: Số người chơi (mặc định **4 người**, cho phép thêm **không giới hạn** người chơi / Bot), bật/tắt tùy chọn **Bàn cờ mở rộng theo số người chơi (`EnableDynamicBoardScaling`)**, bật/tắt **Ngân hàng vô hạn tiền (`UnlimitedBankMoney`, mặc định BẬT; khi TẮT dùng quỹ 205.800K cho 4 người và tự tăng +50.000K cho mỗi người thêm)**, bật/tắt **Cơ chế Gỡ Nợ 3 Lượt (`EnableDebtRecovery`, mặc định bật, trần nợ `-5.000K`)**, bật/tắt **Quỹ Bãi Đậu Xe (Free Parking Jackpot)**, bật/tắt **Giới hạn số vòng (ví dụ 30/50 vòng)**, **Đồng hồ giới hạn lượt (`TurnTimerSeconds`: Tắt / 30s / 60s — tự tung hoặc kết thúc lượt khi AFK)**, tốc độ Bot.
- `Engine/DynamicBoardBuilder.cs`: Bộ dựng bàn cờ linh hoạt theo số người chơi (khi bật `EnableDynamicBoardScaling` và số người $N > 4$, đặt $E = N - 4$):
  - **Kích thước bàn cờ vuông:** $(11 + E) \times (11 + E)$ với tổng số ô $= 40 + 4E$ (mỗi cạnh thêm đúng 1 ô để bàn cờ luôn vuông cân đối).
  - **4 góc động (không hardcode `10/20/30`):** Xuất Phát `0`, Trại Giam `10 + E`, Bãi Đậu Xe `20 + 2E`, Vào Tù `30 + 3E`.
  - **4 ô mới cho mỗi người chơi thêm (phân đều 4 cạnh):** **2 ô đất Sài Gòn mới + 1 ô Cơ Hội + 1 ô Khí Vận**.
  - **Kho địa danh mở rộng & Sinh tự động không giới hạn:** Nạp trước từ kho mở rộng TP.HCM (`Data/hcm-expansion.json` gồm 40+ địa danh thực tế như Cầu Ba Son, Sala Thủ Thiêm, Bình Thạnh, Phú Nhuận, Gò Vấp, Cần Giờ, Củ Chi, Chợ An Đông...); nếu số người chơi vượt quá kho có sẵn sẽ tự sinh tiếp cụm khu đô thị mở rộng & nhóm màu mới bằng công thức HSL góc vàng (không bao giờ cạn ô hay trùng màu).
  - **Mở rộng bộ thẻ Cơ Hội & Khí Vận + Ngân hàng nhà & tiền:** Tự động bổ sung thẻ từ kho mở rộng (và nhân bản/trộn theo tỉ lệ khi rất đông người), mở rộng quỹ nhà/khách sạn ngân hàng (`32 + 8E` nhà, `12 + 3E` khách sạn), **tăng ngân quỹ Ngân hàng thêm `+50.000K` cho mỗi người chơi tăng thêm** (`205.800K + 50.000K × E`), và tự sinh màu/biểu tượng quân cờ cho người chơi không giới hạn.
- `Models/AuctionState.cs` & `Models/TradeOffer.cs`: Trạng thái đấu giá theo vòng và đề nghị giao dịch đất/tiền/thẻ Ra Tù (kèm tùy chọn **Bảo Lãnh Ra Tù 500K** miễn phí hoặc có điều kiện) giữa 2 người chơi.
- `Models/GameState.cs` & `Models/GameEvent.cs`: Toàn bộ trạng thái ván chơi (serializable sang JSON để Save/Load) + danh sách sự kiện gần nhất phục vụ animation (`DiceRolled`, `PlayerMoved`, `MoneyChanged`, `CardDrawn`, `PropertyBought`, `HouseBuilt`...).
- `Engine/MonopolyEngine.cs`: Triển khai đầy đủ luật Monopoly:
  - **Đổ 2 xúc xắc linh hoạt** (hỗ trợ seed ngẫu nhiên cho unit test): cho phép **Tung 2 viên cùng lúc (`RollBothDice`)** hoặc **Tung từng viên (`RollFirstDie` → `WaitingForSecondDie` → `RollSecondDie`)**; đổ đôi được đi tiếp, đổ đôi 3 lần liên tiếp vào tù.
  - Mua đất, **Đấu giá** khi bỏ qua mua, tính tiền thuê tự động (gấp đôi khi sở hữu trọn bộ màu chưa xây nhà, nhân theo số trạm giao thông hoặc xúc xắc cho tiện ích).
  - Xây/bán nhà & khách sạn theo đúng **luật xây đều (even building rule)** trong cùng nhóm màu; kiểm tra giới hạn 32 nhà & 12 khách sạn của ngân hàng.
  - Thế chấp (+50% giá đất) & Chuộc lại (trả 55% giá đất); đất đang thế chấp không thu tiền thuê.
  - Giao dịch (Trade) hai chiều giữa các người chơi (tiền + bất động sản chưa có nhà + thẻ Ra Tù + **Bảo Lãnh Ra Tù 500K** có sự đồng ý của người ở tù) và **bán nhanh Thẻ Ra Tù Miễn Phí lại cho Ngân hàng (+500K)** bất cứ lúc nào trong lượt hoặc khi xử lý nợ.
  - **Luật Trại Giam & Ân Xá Lượt 5:** Ra tù bằng đóng 500K / Thẻ Ra Tù / Đổ đôi / Người khác bảo lãnh; nếu qua lượt 3 không đủ 500K sẽ ở tiếp tới **lượt 5 được Ân Xá miễn phí (0K)** và đi ngay theo xúc xắc lượt 5.
  - Xử lý nợ, **Cơ chế Gỡ Nợ 3 Lượt** (cho phép âm tiền tối đa `-5.000K` trong 3 lượt để gỡ về $\ge 0\text{K}$; chặn mua đất/đấu giá/xây nhà khi đang âm; quá hạn 3 lượt hoặc vượt `-5.000K` mới phá sản) & Phá sản (chuyển tài sản cho chủ nợ hoặc trả về ngân hàng để đấu giá).
- `AI/BotAiPlayer.cs`: Bot AI thông minh theo luật heuristic:
  - Quyết định mua đất / tham gia đấu giá dựa trên ngân sách an toàn và khả năng hoàn thành bộ màu.
  - Tự động xây nhà khi giữ đủ bộ màu và còn tiền dự phòng.
  - Tự động thế chấp/bán nhà khi bị âm tiền để tránh phá sản, và quyết định đóng tiền ra tù hợp lý theo giai đoạn ván đấu.
- `Data/hcm-board.json`: Dữ liệu 40 ô chuẩn TP.HCM.
- `Data/hcm-expansion.json`: Kho 40+ địa danh TP.HCM mở rộng cho chế độ bàn cờ tăng theo số người chơi.
- `Data/hcm-cards.json` *(file riêng)*: Toàn bộ bộ **48 lá Cơ Hội (24 lá) & Khí Vận (24 lá)** gốc + kho **thành phần sáng tạo tổ hợp (`CardIdeaAtoms`)** (bối cảnh, sự kiện Sài Gòn, mẫu hiệu ứng biến thể) tách biệt hoàn toàn để dễ chỉnh sửa, thêm ý tưởng không cần sửa code C#.
- `Engine/ProceduralCardComposer.cs`: **Bộ Sinh Thẻ Tổ Hợp Động (100% cục bộ)** khi mở rộng số người chơi ($N > 4$): tự động phối hợp ngẫu nhiên có kiểm soát cân bằng giữa `CardIdeaAtoms`, **tên các ô đất mở rộng thực tế vừa sinh ra trên bàn cờ** và các hiệu ứng biến thể (thu theo số sổ đỏ, người giàu nhất tài trợ, tiến/lùi ngẫu nhiên 2–5 ô, bảo trì, bổ sung Thẻ Ra Tù theo tỉ lệ người chơi...) — đảm bảo mỗi ván đông người đều có hàng trăm ý tưởng thẻ mới lạ, không lặp khuôn.
- `Data/JsonBoardLoader.cs`: Nạp và xác thực đồng thời 3 file JSON trên.

---

### 2. Automated Unit Tests (`tests/MonopolyVN.Tests/`)
#### [NEW] `MonopolyVN.Tests.csproj`
Project test **xUnit** kiểm tra kỹ toàn bộ luật chơi cốt lõi trong `MonopolyVN.Core`:
- `BoardDataTests.cs`: Kiểm tra load JSON đủ 40 ô, đúng 8 nhóm màu, 4 giao thông, 2 tiện ích, đủ thẻ Cơ Hội & Khí Vận.
- `MovementAndJailTests.cs`: Qua ô Xuất Phát +2.000K, đổ đôi đi tiếp, đổ đôi 3 lần vào tù, ra tù bằng tiền / thẻ / đổ đôi / hết 3 lượt.
- `PropertyAndBuildingTests.cs`: Mua đất, thuê trọn bộ x2, luật xây đều 1–4 nhà + khách sạn, thế chấp & chuộc lại.
- `AuctionTradeBankruptcyTests.cs`: Đấu giá nhiều người, giao dịch trao đổi đất & tiền, xử lý nợ và phá sản.
- `BotAndSerializationTests.cs`: Mô phỏng 1 ván Bot vs Bot chạy đến kết thúc không lỗi/kẹt vòng lặp + Save/Load JSON giữ nguyên trạng thái.
- `DynamicBoardScalingTests.cs`: Kiểm tra bàn cờ mở rộng cho 4, 5, 8, 12 và 20 người chơi (đúng công thức $40 + 4E$ ô, đúng 4 góc động, tăng số ô & số thẻ Cơ Hội/Khí Vận, sinh tự động không lỗi khi vượt kho JSON, và mô phỏng ván 8 Bot chạy mượt).

---

### 3. Blazor WebAssembly App, Server Local (`run.bat`) & Cấu Hình Vercel (`src/MonopolyVN.Web/`)
#### [NEW] `MonopolyVN.Web.csproj`, `vercel.json`, `build-vercel.sh`, `run.bat`
Ứng dụng **Blazor WebAssembly (.NET 9)** chạy 100% C# ngay trên trình duyệt, vừa đóng gói thành static files để đẩy thẳng lên **Vercel**, vừa chạy ngay trên máy cục bộ qua **server local**:
- `run.bat` *(thư mục gốc `d:\Cookgame\monopoly\run.bat`)*: Khởi chạy server local Kestrel trên `http://localhost:5173` (lắng nghe cả `0.0.0.0:5173` và in ra địa chỉ IP Wi-Fi LAN để điện thoại/máy tính cùng mạng mở chơi ngay), tự động mở trình duyệt chỉ bằng một cú đúp chuột.
- `vercel.json` & `build-vercel.sh`: Cấu hình build tự động `.NET 9 WASM` (`dotnet publish -c Release -o dist`) trên Vercel với `outputDirectory: "dist/wwwroot"` và SPA rewrite về `/index.html`.
- `Services/GameSessionService.cs` & `wwwroot/js/peerRoom.js`:
  - Quản lý cả 2 chế độ: **Chơi Local (100% offline trên trình duyệt)** và **Phòng Online qua Room Code (WebRTC Peer-to-Peer dùng PeerJS, không cần server backend)**.
  - **Cơ chế Host/Guest P2P:** Trình duyệt của Chủ phòng (Host) giữ `MonopolyEngine` C# chính thức và mở phòng mã 6 ký tự (ví dụ `SG-8429`); bạn bè nhập mã phòng để kết nối P2P trực tiếp, gửi lệnh hành động sang Host và nhận đồng bộ `GameState` thời gian thực.
  - **Quản lý Bot trong Phòng Online:** Chủ phòng (Host) có thể thêm số lượng Bot tùy ý hoặc xóa Bot ngay trong Phòng Chờ Online trước khi bấm Bắt Đầu; tổng số Người + Bot sẽ tự động tính vào quy tắc **Bàn cờ mở rộng**. Khi đang chơi, nếu một người chơi thật thoát/mất kết nối, PeerJS báo ngắt kết nối và Host có nút **Cho Bot chơi thay** để ván đấu tiếp tục mượt mà không bị kẹt lượt.
  - **Chat & Thả biểu cảm thời gian thực:** Đồng bộ tin nhắn văn bản và lệnh thả biểu cảm giữa mọi người chơi trong phòng qua PeerJS (và hỗ trợ sử dụng trong chế độ Local).
  - Vòng lặp điều khiển lượt Bot tự động chạy trên máy Host với độ trễ tự nhiên (800ms–1200ms) và đồng bộ từng bước đến mọi người chơi trong phòng.
- `Components/Shared/CharacterAvatar.razor`: Component render **12 Skin Nhân Vật Vector SVG** sắc nét ở mọi mức Zoom, hỗ trợ khung huy hiệu phát sáng theo màu người chơi (dùng đồng bộ cho Sảnh chờ, Quân cờ trên bàn cờ, Sidebar, Đấu giá, Giao dịch và Bảng vinh danh).
- `Components/Shared/TileSceneryArt.razor`: **Đồ họa phong cảnh & tiến hóa xây dựng Vector SVG** cho từng ô địa danh trên bàn cờ (cân bằng độ tương phản cho cả Dark & Light Mode):
  - **Ô Bất Động Sản tiến hóa trực quan theo cấp độ:**
    - **0 nhà (Chưa xây):** Hiển thị **lô đất nền / khu đất quy hoạch** gắn với cảnh quan đặc trưng của khu vực (bờ sông, công viên, mặt tiền phố, biển tên địa danh; khi có chủ sẽ cắm cờ/biển hiệu màu chủ sở hữu; khi thế chấp hiện dải niêm phong).
    - **1 đến 4 nhà:** Hiển thị trực tiếp đúng **1, 2, 3 hoặc 4 ngôi nhà** mọc lên trên nền đất đó kèm hiệu ứng xây dựng.
    - **Khách sạn (Cấp 5):** Lột xác thành **tòa khách sạn cao tầng / công trình biểu tượng đặc trưng của địa danh** (tháp Landmark 81, Bitexco sân đỗ trực thăng, Chợ Bến Thành tháp đồng hồ, Nhà thờ Đức Bà, Dinh Độc Lập...) phát sáng nổi bật.
  - **Ô Đặc Biệt (Xuất Phát, Trạm Metro/Sân bay/Bến xe, Điện lực EVN, Cấp nước SAWACO, Trại Giam, Bãi Đậu Xe, Thuế, Cơ Hội, Khí Vận):** Luôn hiển thị đồ họa kiến trúc/biểu tượng riêng tương ứng. Các ô mở rộng tự ghép cảnh quan theo `SceneryType`.
- `Components/Pages/Home.razor` (Sảnh Chờ / Lobby — Phong cách Kline Space):
  - Hiển thị **Logo Kline Space** nổi bật cùng tiêu đề **Kline Monopoly** và badge hệ sinh thái `Kline Space`.
  - **Hồ Sơ Người Chơi ngay khi vào game:** Khu vực **Nhập Tên + Chọn Skin Nhân Vật (12 mẫu SVG xem trước trực quan) + Chọn Màu Hào Quang** (tự động lưu vào `localStorage` để lần sau vào nhớ sẵn; dùng chung cho cả chơi Local lẫn Tạo/Vào Phòng Online).
  - Chọn chế độ (Chơi Local / Tạo Phòng Online / Vào Phòng bằng mã), thiết lập người chơi mặc định **4 người** với nút **+ Thêm Người / + Thêm Bot không giới hạn** (tùy chỉnh tên & skin cho từng người/Bot), bật/tắt **Bàn cờ mở rộng theo số người chơi** (hiển thị preview ngay số ô bàn cờ & số thẻ Cơ Hội/Khí Vận tương ứng), bật/tắt House Rules (Quỹ Bãi Đậu Xe, Giới hạn lượt, Gỡ nợ 3 lượt, Ngân hàng vô hạn tiền), nút **Tiếp tục ván đã lưu (Load Save)**.
- `Components/Pages/GameBoard.razor` (Màn Hình Bàn Cờ Chính):
  - **Bàn cờ động $(11+E)\times(11+E)$ Kline Space Obsidian & Gold:** nền tối sang trọng `#0A0B0E` (hoặc Light Mode Kem Sáng `#F6F4EE`), đường viền vàng kim `#F5A623` & trắng tinh gọn, các dải màu quận TP.HCM nổi bật, hiển thị giá đất, chủ sở hữu (viền màu), biểu tượng nhà xanh / khách sạn vàng-đỏ.
  - **Quân cờ hiển thị Skin Nhân Vật trên bàn cờ:** Mỗi người chơi xuất hiện trực tiếp bằng **Skin nhân vật SVG** trong huy hiệu tròn viền màu hào quang (tự phát sáng nhịp thở khi đến lượt, hiện tên khi rê chuột, nhảy từng ô mượt mà; tự xếp gọn khi nhiều quân đứng chung 1 ô).
  - **Hệ thống 5 Góc Nhìn (Multi-Camera Views) & Thế Giới Mở 3D:** Thanh công cụ ngay trên bàn cờ (dùng icon SVG tối giản) cho phép chuyển mượt bất cứ lúc nào:
    1. **2D Toàn Cảnh (Top-Down):** Nhìn thẳng từ trên xuống, rõ nét nhất để đọc địa danh và quản lý chiến thuật.
    2. **2.5D Nghiêng Bàn Cờ (Tabletop 3D):** Góc nghiêng `rotateX(36deg)` như ngồi trước bàn cờ thật, **quân cờ Skin nhân vật dựng đứng nổi khối 3D** (billboard effect).
    3. **3D Isometric (Chéo 45°):** Góc nhìn chéo `rotateX(48deg) rotateZ(-45deg)` sang trọng kiểu game board hiện đại.
    4. **Theo Dõi Quân Cờ (Follow Cam):** Tự động phóng to và lia camera bám sát theo quân cờ của người đang đi lượt.
    5. **Góc Nhìn Thứ Nhất 3D — Thế Giới Mở Sài Gòn (`wwwroot/js/firstPersonWorld.js` dùng Three.js WebGL):**
       - Tự động dựng thành phố Sài Gòn 3D đồng bộ 100% với `GameState` C# (tự mở rộng đường phố theo số ô $40 + 4E$): mặt đường, vỉa hè màu quận, bảng hiệu địa danh phát sáng, **cảnh quan tiến hóa theo đúng trạng thái xây dựng** (**0 nhà** là lô đất nền trống có hàng rào/cọc đất & cảnh quan tự nhiên ven sông/công viên; **1–4 nhà** mọc lên đúng 1–4 ngôi nhà 3D; **Khách sạn** nâng cấp thành tòa cao ốc 3D / công trình biểu tượng như tháp bậc thang Landmark 81, Bitexco, Chợ Bến Thành, Nhà thờ Đức Bà...), các ô giao thông & đặc biệt có mô hình 3D riêng (nhà ga Metro, đài không lưu sân bay, cầu vòm LED...), đèn đường, quảng trường trung tâm **Kline Space** phát sáng, bầu trời đêm sao (Dark Mode) hoặc trời xanh nắng ấm (Light Mode) và huy hiệu 3D của các người chơi khác trên phố.
       - Camera đặt ở tầm mắt nhân vật của bạn, **lướt mượt dọc con đường 3D qua từng tòa nhà** mỗi khi tung xúc xắc, hỗ trợ **kéo chuột xoay nhìn 360°** và chế độ **Dạo phố tự do (`WASD` / Phím mũi tên)** để tự do đi tham quan khắp thành phố bất cứ lúc nào (bấm **Về vị trí lượt chơi** để quay lại ngay).
    - Kèm nút **Xoay bàn cờ 90°**, thanh **Zoom (`+` / `-` / `Vừa khung`)**, kéo thả (Pan) bàn cờ và tự co vừa khung khi $\le 6$ người.
  - **Khung Chat & Thả Biểu Cảm (`Components/Shared/ChatPanel.razor`):**
    - Đặt gọn ở góc phải, có nút thu gọn/ẩn khi cần tập trung vào bàn cờ và hiện chấm báo khi có tin nhắn mới.
    - Cho phép nhập tin nhắn trò chuyện giữa các người chơi và thanh **Thả Biểu Cảm** (bộ sticker vector SVG thiết kế riêng: cười, vỗ tay, ngạc nhiên, bất lực, ăn mừng, bắt tay, GG...) — khi thả sẽ hiện bong bóng biểu cảm nổi trực tiếp phía trên quân cờ của người chơi trên bàn cờ (và trong không gian 3D) đồng thời ghi nhẹ vào luồng chat.
  - **Trung tâm bàn cờ:** Biểu tượng **Logo Kline Space** phát sáng làm tâm điểm, khu vực đổ xúc xắc có hiệu ứng lăn 3D CSS hỗ trợ cả **Tung 2 Viên** lẫn **Tung Từng Viên** (khi tung viên 1 xong sẽ phát sáng nhẹ 6 ô đích tiềm năng trên bàn cờ trước khi bấm Tung Viên 2), nút hành động theo ngữ cảnh (Mua Đất, Xây Nhà, Giao Dịch, Kết Thúc Lượt), lịch sử sự kiện trực tiếp và hiệu ứng chữ tiền bay (`+2.000K` xanh / `-1.500K` đỏ).
  - **Sidebar Trái/Phải:** Thẻ thông tin người chơi (tiền mặt, tổng tài sản, danh sách sổ đỏ), nút bật/tắt âm thanh, lưu ván chơi (Save), và xem chi tiết từng ô đất khi bấm vào.
- `wwwroot/images/kline-space-logo.jpg`: Logo chính thức của thương hiệu **Kline Space** dùng cho Sảnh chờ, Trung tâm bàn cờ, Mặt sau thẻ Cơ Hội/Khí Vận và Favicon.
- `Components/Modals/`:
  - `WelcomeGuideModal.razor`: **Popup Hướng Dẫn Nhanh (3 bước) & Tóm Tắt Luật** hiện tự động ngay lần đầu người chơi mở game (có ô tick *"Không hiện lại lần sau"* lưu qua `localStorage`, kèm nút xem Bộ Luật đầy đủ).
  - `RulesModal.razor`: **Bộ Luật Chính Thức (Tra cứu mọi lúc)** mở từ nút **Bộ Luật** luôn sẵn trên thanh Header ở cả Sảnh chờ & trong ván chơi, chia mục rõ ràng đồng bộ 100% với file `docs/LUAT_CHOI.md`.
  - `PropertyDetailModal.razor`: Xem sổ đỏ, xây/bán nhà, thế chấp/chuộc lại.
  - `AuctionModal.razor`: Giao diện đấu giá thời gian thực (đặt giá +100K / +500K / Bỏ lượt).
  - `TradeModal.razor`: Giao diện đề nghị và chấp nhận/từ chối giao dịch đất & tiền giữa các người chơi.
  - `CardModal.razor`: Hiệu ứng lật thẻ Cơ Hội / Khí Vận.
  - `GameOverModal.razor`: Bảng xếp hạng tổng tài sản, người chiến thắng, **thống kê cuối ván** (người thu nhiều tiền thuê nhất, địa danh sinh lời cao nhất, số lần vào tù, tổng số lượt) và nút chơi lại.
  - **Hỗ trợ Điện Thoại (Mobile Responsive):** Bố cục tự chuyển sang thanh điều khiển dưới đáy và ngăn kéo gọn cho danh sách người chơi / Chat khi mở link Vercel trên màn hình dọc điện thoại, hỗ trợ chạm kéo/zoom bàn cờ.
- `docs/LUAT_CHOI.md`: File tài liệu Bộ Luật đầy đủ lưu ngay trong kho mã nguồn dự án để người chơi và team dễ dàng đọc hoặc chỉnh sửa.
- `wwwroot/js/gameEffects.js` & `wwwroot/css/monopoly.css`:
  - **Hệ thống Animation & Chuyển động (kèm công tắc tốc độ `1x` / `2x` trên Header):**
    - **Xúc xắc 3D:** Lăn xoay đa trục có độ nảy vật lý trước khi khóa mặt số (hỗ trợ cả tung 2 viên cùng lúc và tung từng viên với hiệu ứng sáng nhịp 6 ô đích tiềm năng).
    - **Quân cờ di chuyển:** Nhảy từng ô theo đường cong parabol có vệt sáng màu chủ sở hữu và hiệu ứng sóng lan (ripple) khi đáp xuống ô đích; trên không gian 3D camera lướt mượt dọc đường phố theo từng bước.
    - **Dòng tiền trực quan:** Số dư trên thẻ người chơi chạy đếm mượt (odometer count-up/down), số tiền bay lên (`+2.000K` / `-1.500K`) và hạt ánh vàng bay từ người trả sang người nhận khi đóng tiền thuê hoặc giao dịch.
    - **Tương tác sự kiện:** Hiệu ứng lật thẻ 3D (card flip) khi rút Cơ Hội / Khí Vận, nhà và khách sạn mọc trồi lên kèm ánh sáng khi xây dựng, rung nhẹ màn hình (subtle screen shake) khi dính tiền thuê lớn hoặc vào Trại Giam, và pháo giấy vàng kim (gold confetti) khi hoàn thành trọn bộ màu hoặc giành chiến thắng.
    - **Chuyển cảnh mượt:** Chuyển đổi góc nhìn (2D / 2.5D / Isometric / Follow Cam / 3D), đổi Sáng/Tối và mở/đóng modal đều có easing mượt mà.
  - **Web Audio API Synthesizer:** Tạo âm thanh xúc xắc lăn, bước chân quân cờ, tiếng thu tiền, tiếng xây nhà, còi vào tù, nhạc chiến thắng — nhẹ gọn, không cần file MP3 ngoài, có nút tắt/bật tiếng.
  - **LocalStorage Save/Load:** Lưu/tải snapshot JSON ván chơi cục bộ trên trình duyệt.

---

## Lộ Trình Thực Hiện Theo Từng Bước

1. **Bước 1 — Môi trường & Khởi tạo Solution (`ponytail`):**
   - Cài đặt `.NET 9 SDK` qua `winget`, tạo `MonopolyVN.sln` gồm 3 project gọn (`MonopolyVN.Core`, `MonopolyVN.Web` Blazor WASM, `MonopolyVN.Tests` xUnit), chép logo Kline Space vào `wwwroot/images/kline-space-logo.jpg` và lưu bộ luật `docs/LUAT_CHOI.md`.
2. **Bước 2 — Dữ liệu JSON & Core Game Engine (`ponytail` + `save-systems`):**
   - Tạo 3 file JSON nhúng gọn (`hcm-board.json`, `hcm-expansion.json`, `hcm-cards.json` gồm 48 lá + `CardIdeaAtoms`).
   - Xây dựng `DynamicBoardBuilder`, `ProceduralCardComposer`, `MonopolyEngine` (xúc xắc 2 viên/từng viên, mua/đấu giá/xây đều/thế chấp/giao dịch, bán Thẻ Ra Tù +500K, Trại Giam Ân Xá lượt 5 & Bảo Lãnh 500K, Gỡ Nợ 3 lượt, Ngân quỹ Ngân hàng vô hạn/hữu hạn, House Rules, JSON Save/Load) và `BotAiPlayer`.
3. **Bước 3 — Kiểm thử Core & Cập nhật Graphify (`ponytail` + `graphify`):**
   - Viết bộ test xUnit gọn bao phủ toàn bộ luật cốt lõi, bàn cờ mở rộng (4–20 người) và mô phỏng Bot.
   - Chạy `dotnet test` đạt 100% pass và chạy `graphify update .` để lập đồ thị kiến trúc cho tầng Core.
4. **Bước 4 — Giao diện Blazor WASM, 12 Skin SVG & Đồ họa Tiến hóa (`game-ui-ux` + `game-feel` + `audio-design`):**
   - Xây dựng hệ thống màu Dark/Light Mode (không emoji, icon SVG nét mảnh), `WelcomeGuideModal`, `RulesModal`, Sảnh chờ nhập Tên & chọn 12 Skin SVG.
   - Xây dựng `GameBoard` động $(11+E)\times(11+E)$ với `TileSceneryArt` (0 nhà hiện đất, 1–4 nhà hiện nhà, Khách sạn hiện công trình biểu tượng), 4 góc nhìn CSS (2D, 2.5D, Isometric, Follow Cam), toàn bộ Modals, Turn Timer, Mobile Responsive, hệ thống animation (`1x/2x`), Web Audio SFX và Save/Load `localStorage`.
5. **Bước 5 — Thế Giới Mở 3D Góc Nhìn Thứ Nhất, Online P2P & Chat (`threejs-scene-setup` + `ponytail`):**
   - Dựng `firstPersonWorld.js` (Three.js low-poly + `InstancedMesh` tối ưu FPS, cảnh quan tiến hóa 0 nhà / 1–4 nhà / Khách sạn 3D, kéo chuột 360°, lướt phố theo xúc xắc, chế độ đi bộ `WASD`).
   - Dựng `peerRoom.js` (WebRTC PeerJS Room Code, Host thêm Bot không giới hạn, Bot thay thế khi mất kết nối) và `ChatPanel` + sticker SVG nổi trên đầu quân cờ.
6. **Bước 6 — Server Local (`run.bat`), Cấu hình Vercel, Chạy thử Trình duyệt & Chốt Graphify (`web-game-playtest` + `graphify`):**
   - Tạo `run.bat` (chạy server local/LAN cổng `5173` và tự mở trình duyệt), `vercel.json` và `build-vercel.sh`, kiểm tra `dotnet publish -c Release -o dist`.
   - Chạy app cục bộ và playtest trực tiếp trên trình duyệt (kiểm tra lỗi console, bố cục Dark/Light, xúc xắc, bàn cờ mở rộng, 3D First-Person, Chat & Save/Load).
   - Chạy `graphify update .` lần cuối và lập `walkthrough.md`.

---

## Kế Hoạch Kiểm Thử & Nghiệm Thu (Verification Plan)

### 1. Kiểm Thử Tự Động (Unit & Simulation Tests)
Chạy lệnh từ thư mục `d:\Cookgame\monopoly`:
```powershell
dotnet build MonopolyVN.sln
dotnet test MonopolyVN.sln --verbosity normal
```
- Yêu cầu: 100% test pass, bao gồm cả bài test mô phỏng Bot vs Bot chạy trọn vẹn nhiều lượt mà không phát sinh exception hay kẹt trạng thái.

### 2. Kiểm Thử Trực Tiếp Trên Trình Duyệt (Playtest)
Chạy server Blazor cục bộ:
```powershell
dotnet run --project src/MonopolyVN.Web
```
Sau đó kiểm tra trực tiếp trên trình duyệt (và dùng browser subagent chụp màn hình kiểm tra bố cục & console error):
1. **Luồng Local + Bot:** Tạo ván 1 Người + 2 Bot, tung xúc xắc, kiểm tra animation quân cờ di chuyển, mua đất, rút thẻ Cơ Hội/Khí Vận, Bot tự đi lượt không bị đơ.
2. **Luồng Luật Nâng Cao:** Kiểm tra Đấu giá khi từ chối mua đất, mở bảng Giao Dịch, xây nhà / thế chấp, và Save/Load lại ván chơi.
3. **Luồng Online Room Code:** Mở 2 tab trình duyệt khác nhau, Tab 1 tạo phòng Online lấy Room Code, Tab 2 nhập Room Code vào chung phòng và xác nhận trạng thái đồng bộ thời gian thực giữa 2 tab.
4. **Kiểm tra Console & UI:** Không có lỗi JavaScript/Blazor circuit trong console; bàn cờ 11×11 hiển thị cân đối, dễ đọc trên màn hình desktop.
