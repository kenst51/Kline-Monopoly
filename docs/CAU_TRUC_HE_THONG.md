# Cấu Trúc Hệ Thống Code — Kline Monopoly

Tài liệu mô tả kiến trúc, vai trò từng file, các luồng xử lý chính và bảng tra cứu nhanh cho mã nguồn **Kline Monopoly** (thuộc hệ sinh thái **Kline Space**).

---

## 1. Tổng Quan Kiến Trúc & Công Nghệ

- **Ngôn ngữ & nền tảng:** C# / `.NET 9` (`net9.0`), `Blazor WebAssembly Standalone` (biên dịch thành file tĩnh).
- **Dữ liệu game:** JSON nhúng (`EmbeddedResource`) đọc bằng `System.Text.Json`, không phụ thuộc cơ sở dữ liệu hay server backend.
- **Đồ họa & âm thanh:** CSS Grid / CSS 3D Perspective, Vector SVG tự vẽ, `Three.js` (WebGL cho góc nhìn thứ nhất 3D), `Web Audio API`.
- **Online Multiplayer:** WebRTC Peer-to-Peer qua `PeerJS` (máy Chủ phòng chạy `MonopolyEngine` và đồng bộ trạng thái).
- **Kiểm thử:** `xUnit` (`tests/MonopolyVN.Tests`).
- **Triển khai:** Chạy cục bộ/LAN qua `run.bat`, deploy tĩnh lên `Vercel` qua `vercel.json` + `build-vercel.sh`.

```mermaid
flowchart TD
    subgraph Root["Tài liệu & Triển khai"]
        SLN["MonopolyVN.sln"]
        RunBat["run.bat (Local / LAN :5173)"]
        Vercel["vercel.json + build-vercel.sh"]
        Docs["docs/LUAT_CHOI.md & CAU_TRUC_HE_THONG.md"]
    end

    subgraph Web["src/MonopolyVN.Web (Blazor WebAssembly)"]
        Pages["Pages: Home, GameBoard, OnlineLobby"]
        Layout["Layout: MainLayout"]
        Shared["Components/Shared: UiIcon, CharacterAvatar, TileSceneryArt, ChatPanel"]
        Modals["Components/Modals: 7 modals nghiệp vụ & luật chơi"]
        Session["Services/GameSessionService"]
        JSFX["wwwroot/js/gameEffects.js (klineFx)"]
        JS3D["wwwroot/js/engine3d/* (klineEngine3d — Three.js r188 ESM)"]
        JSPeer["wwwroot/js/peerRoom.js (klinePeer)"]
    end

    subgraph Core["src/MonopolyVN.Core (Pure C# Class Library)"]
        Data["Data: hcm-board.json, hcm-expansion.json, hcm-cards.json + JsonBoardLoader"]
        Models["Models: GameState, BoardTile, PlayerState, GameConfig, CardDefinition, CharacterSkin, AuctionAndTrade"]
        Engine["Engine: DynamicBoardBuilder, ProceduralCardComposer, MonopolyEngine"]
        AI["AI: BotAiPlayer"]
    end

    subgraph Tests["tests/MonopolyVN.Tests (xUnit)"]
        CoreTests["CoreTests.cs (22 ca kiểm thử)"]
    end

    Pages --> Session
    Layout --> Session
    Modals --> Session
    Shared --> Session
    Pages --> Shared
    Pages --> Modals
    Pages --> JS3D
    Pages --> JSPeer
    Session --> JSFX
    Session --> Engine
    Session --> AI
    Engine --> Models
    Engine --> Data
    AI --> Engine
    CoreTests --> Engine
    CoreTests --> AI
    CoreTests --> Data
```

Phụ thuộc giữa các project đi theo một chiều: `MonopolyVN.Web` và `MonopolyVN.Tests` cùng tham chiếu `MonopolyVN.Core`; tầng Core không phụ thuộc giao diện web hay JavaScript.

---

## 2. Cây Thư Mục & Vai Trò Từng File

### Thư mục gốc & tài liệu
| File | Vai trò |
|---|---|
| `MonopolyVN.sln` | File solution liên kết 3 project (`Core`, `Web`, `Tests`). |
| `run.bat` | Khởi chạy server Kestrel tại `http://localhost:5173`, in địa chỉ IP LAN Wi-Fi và tự mở trình duyệt. |
| `vercel.json` | Cấu hình build command, `outputDirectory: "dist/wwwroot"` và SPA rewrite về `/index.html`. |
| `build-vercel.sh` | Cài `.NET 9 SDK` (nếu thiếu trên máy build) và chạy `dotnet publish -c Release -o dist`. |
| `docs/LUAT_CHOI.md` | Bộ luật chính thức của trò chơi (đồng bộ với `RulesModal.razor`). |
| `docs/HUONG_DAN_CHOI.md` | Hướng dẫn từng bước cách chơi, dùng 5 góc nhìn, 3D, Online P2P và quản lý tài sản. |
| `docs/CAU_TRUC_HE_THONG.md` | Tài liệu kiến trúc & bảo trì mã nguồn này. |

### `src/MonopolyVN.Core/` — Luật chơi, dữ liệu & Bot AI
| File | Vai trò |
|---|---|
| `MonopolyVN.Core.csproj` | Khai báo thư viện `net9.0` và nhúng `Data\*.json` thành `EmbeddedResource`. |
| `Data/hcm-board.json` | 40 ô chuẩn TP. Hồ Chí Minh (8 nhóm màu, 4 trạm giao thông, 2 tiện ích, thuế, thẻ, 4 ô góc). |
| `Data/hcm-expansion.json` | Kho 42 địa danh mở rộng dùng khi số người chơi lớn hơn 4. |
| `Data/hcm-cards.json` | 48 lá gốc (24 Cơ Hội, 24 Khí Vận) và kho `ideaAtoms` để sinh thẻ động. |
| `Data/JsonBoardLoader.cs` | Đọc và giải tuần tự 3 file JSON nhúng bằng `System.Text.Json`. |
| `Models/BoardTile.cs` | Định nghĩa `TileType`, `SceneryType`, `ColorGroup`, `BoardTile`, `PropertyState`. |
| `Models/CardDefinition.cs` | Định nghĩa `CardDeckType`, `CardEffectType`, `CardDefinition`, `CardIdeaAtoms`, `CardDataFile`. |
| `Models/CharacterSkin.cs` | Danh mục 12 skin nhân vật (`CharacterSkinCatalog`), bảng màu hào quang và hàm sinh màu HSL góc vàng. |
| `Models/PlayerState.cs` | Định nghĩa `PlayerSetup`, `PlayerStats`, `PlayerState` (tiền, vị trí, `LapsCompleted`, tù, nợ, thẻ Ra Tù, cờ Bot/mất kết nối). |
| `Models/GameConfig.cs` | Các hằng số mặc định, enum `BoardShape` (`Square`, `Rectangle`, `Circle`, `Winding`) và cờ cấu hình ván đấu (hình dáng bàn cờ, mở rộng bàn cờ, `RequireFirstLapToBuy`, `EnableAuction = false`, `MaxLandInsuranceMinutes = 5`, ngân hàng vô hạn, gửi/vay ngân hàng, gỡ nợ, bãi đậu xe, giới hạn vòng, đồng hồ lượt, thẻ tự chế). |
| `Models/AuctionAndTrade.cs` | Định nghĩa `AuctionState`, `TradeOffer` (kèm cờ `IncludesBailout`, `RequestsBailout`) và `PlayerLoan` (vay tiền giữa người chơi). |
| `Models/GameState.cs` | Định nghĩa `TurnPhase`, `GameEventType`, `GameEvent`, `ChatMessage` và toàn bộ trạng thái serializable `GameState` (`SaveVersion = 1`, kích thước khung `BoardWidthUnits`/`BoardHeightUnits` và khung an toàn trung tâm `CenterBox*`). |
| `Engine/BoardLayoutCalculator.cs` | Tính tọa độ chuẩn hóa (`LayoutX`, `LayoutY`, `FacingAngle`) và khung trung tâm không đè ô đất cho cả 4 hình dáng bàn cờ (`Square`, `Rectangle`, `Circle`, `Winding`), làm nguồn sự thật duy nhất cho cả giao diện 2D/2.5D/Isometric và Góc nhìn thứ nhất 3D. |
| `Engine/DynamicBoardBuilder.cs` | Tạo bàn cờ chuẩn 40 ô hoặc mở rộng `40 + 4E` ô, tự sinh ô & màu mới, mở rộng ngân quỹ/quỹ nhà và gọi `BoardLayoutCalculator.ApplyLayout`. |
| `Engine/ProceduralCardComposer.cs` | Tổ hợp thẻ Cơ Hội/Khí Vận mới từ `ideaAtoms` + các ô đất thực tế trên bàn cờ mở rộng và trộn thẻ tự chế. |
| `Models/OnlineGameAction.cs` | Định nghĩa `OnlineActionType` (30 lệnh) và DTO `OnlineGameAction` tuần tự hóa qua JSON cho giao thức Online P2P. |
| `Engine/MonopolyEngine.cs` | Máy trạng thái và toàn bộ luật chơi: xúc xắc 2 viên/từng viên, luật vòng 1 mới mua, bảo hiểm đất lũy tiến theo thời gian, mua/đấu giá (mặc định tắt), xây đều/khách sạn, thế chấp, giao dịch + bảo lãnh 2 chiều, bán Thẻ Ra Tù (+500K), ân xá tù lượt 5, gỡ nợ 3 lượt, đầu hàng (`Surrender`), phá sản, ngân quỹ hữu hạn/vô hạn, gửi lãi kép/vay Ngân hàng & P2P, `ExecuteOnlineAction`, Save/Load JSON, chat. |
| `AI/BotAiPlayer.cs` | Bot AI 3 cấp độ khó (`Easy` / `Medium` / `Hard`) xử lý mọi `TurnPhase`, Ngân hàng (gửi/rút/vay/trả), chọn 6 công trình Cấp 5, đầu tư/mua lại cổ phần 25%, bảo hiểm mảnh ghép bộ màu, phản ứng 9 sự kiện vĩ mô và chặn độc quyền trong Giao dịch/Đấu giá. |

### `src/MonopolyVN.Web/` — Giao diện Blazor WebAssembly & JS Interop
| File | Vai trò |
|---|---|
| `MonopolyVN.Web.csproj` | Project Blazor WASM Standalone `net9.0`, tham chiếu `MonopolyVN.Core`. |
| `Program.cs` | Điểm khởi động WASM, đăng ký `HttpClient` và `GameSessionService` (Scoped). |
| `App.razor` / `_Imports.razor` | Định tuyến SPA và danh sách `@using` dùng chung. |
| `Layout/MainLayout.razor` | Header thương hiệu Kline Space (đổi tốc độ `0.5x/1x/2x`, bật/tắt nhạc nền BGM, hiệu ứng âm thanh, Sáng/Tối, nút Bộ Luật), footer và nơi gắn `WelcomeGuideModal` / `RulesModal`. |
| `Services/GameSessionService.cs` | Trung tâm điều phối phía client: giữ `MonopolyEngine`, `DispatchActionAsync` (dùng chung cho Local/Host/Guest), vòng lặp Bot, đồng hồ lượt, bộ đếm ngược bảo hiểm đất 1s, hoạt ảnh nhảy từng ô (`VisualPositions`), Banner lãi tiết kiệm/sự kiện (`ActiveBanner`), âm thanh, lưu/tải `localStorage`, bong bóng biểu cảm. |
| `Services/OnlineRoomService.cs` | Quản lý kết nối WebRTC/PeerJS sống xuyên suốt toàn bộ phiên (`/` ↔ `/online/*` ↔ `/game`), hỗ trợ nút `← Về sảnh` giữ phòng sống, khối `QUAY LẠI PHÒNG (SG...)`, đồng bộ đổi Tên/Skin/Hào quang từ Tủ Nhân Vật (`update_profile`), `Đóng phòng / Rời phòng` và tự kéo Khách vào `/game`. |
| `Pages/Home.razor` | Màn hình chính chuẩn game (Full-Bleed 3D Title Screen trên nền đảo Sài Gòn xoay trực tiếp): 6 khối chế độ nổi (`CHƠI NGAY`, `TIẾP TỤC VÁN`, `PHÒNG ONLINE`, `TỦ NHÂN VẬT`, `THẺ TỰ CHẾ`, `HƯỚNG DẪN`) và các bảng nổi tập trung (`setup` 2 tab Nhanh/Luật nâng cao, `online`, `wardrobe`). |
| `Pages/GameBoard.razor` | Màn hình chơi chính Full-Bleed 3D Diorama + Floating HUD (Desktop đầy đủ 2 thanh camera & dock rộng; Mobile Dọc `390×844` & Ngang `844×390` dùng dải Avatar gọn, nút `Góc nhìn` popover, Dock 1 hàng + nút `⋯`). |
| `Pages/OnlineLobby.razor` | Phòng chờ P2P Online (`/online/host` và `/online/join/{JoinCode}`) trên nền 3D Diorama sống: 2 tab (**Phòng & Người chơi** / **Hình dáng & Luật chơi**), Host thêm/xóa Bot không giới hạn, chỉnh đủ 4 hình dáng & 10 luật và đồng bộ `config`/`lobby`/`state`/`chat` trực tiếp sang máy Khách. |
| `Components/Shared/UiIcon.razor` | Bộ icon vector SVG nét mảnh dùng chung toàn app (không dùng emoji). |
| `Components/Shared/CharacterAvatar.razor` | Vẽ 12 skin nhân vật vector SVG kèm viền màu hào quang. |
| `Components/Shared/TileSceneryArt.razor` | Đồ họa phong cảnh tiến hóa cho từng ô (0 nhà hiện đất nền + cờ chủ sở hữu; 1–4 nhà hiện đúng số căn nhà; cấp 5 hiện khách sạn / công trình biểu tượng). |
| `Components/Shared/AudioMixerPopover.razor` | Popover âm thanh tối giản dưới nút Loa trên Header: 3 thanh trượt (`Tổng`, `Nhạc nền`, `Hiệu ứng`) + tắt/bật nhanh từng kênh (bật nhạc tự trộn 6 bài vui tươi). |
| `Components/Shared/ChatPanel.razor` | Khung chat thu gọn bên phải kèm thanh thả biểu cảm SVG. |
| `Components/Modals/WelcomeGuideModal.razor` | Hướng dẫn nhanh 3 bước hiện lần đầu vào game (có lưu tùy chọn không hiện lại). |
| `Components/Modals/RulesModal.razor` | Modal tra cứu bộ luật mở từ Header bất cứ lúc nào. |
| `Components/Modals/PropertyDetailModal.razor` | Xem sổ đỏ, bảng giá thuê, nút xây/bán nhà và thế chấp/chuộc lại. |
| `Components/Modals/PortfolioModal.razor` | Bảng quản lý toàn bộ tài sản đang sở hữu của một người chơi, tổng tài sản, tiền thuê hiện tại và thao tác xây/bán/thế chấp nhanh. |
| `Components/Modals/AuctionModal.razor` | Đấu giá công khai (+100K, +500K, bỏ lượt). |
| `Components/Modals/BankModal.razor` | Giao diện Gửi tiết kiệm (khóa vòng 1), Vay Ngân hàng (50% đất, trần 10.000K), Vay giữa người chơi (P2P Loan) và hộp thoại duyệt yêu cầu vay. |
| `Components/Modals/TradeModal.razor` | Tạo và duyệt đề nghị giao dịch (tiền, đất chưa có nhà, Thẻ Ra Tù, bảo lãnh 2 chiều `IncludesBailout` / `RequestsBailout`). |
| `Components/Modals/CardModal.razor` | Mở thẻ Cơ Hội / Khí Vận 2 bước (úp mặt logo Kline Space → bấm mở lật 3D 180° → thực hiện; Bot tự lật). |
| `Components/Modals/GameOverModal.razor` | Bảng xếp hạng tổng tài sản và thống kê cuối ván. |
| `wwwroot/index.html` | Màn hình loading Kline Space, favicon, nạp `three.min.js`, `peerjs.min.js` và 3 script JS nội bộ. |
| `wwwroot/css/monopoly.css` | Toàn bộ biến màu Dark/Light (`data-theme`), layout desktop/mobile, bàn cờ CSS Grid/3D và keyframes animation. |
| `wwwroot/css/app.css` | CSS gốc còn lại của template Blazor. |
| `wwwroot/images/kline-space-logo.jpg` | Logo thương hiệu Kline Space dùng ở loading, header, lobby, tâm bàn cờ và mặt thẻ. |
| `wwwroot/js/audio/soundEngine.js` | Đối tượng `window.klineAudio`: bộ trộn Web Audio 3 bus (`Master` + Limiter, `MusicDuck` -> `Music`, `SFX`), **6 bản nhạc nền vui tươi tự động trộn bài ngẫu nhiên**, SFX biến thiên cao độ, lưu `kline_monopoly_audio_v2`. |
| `wwwroot/js/gameEffects.js` | Đối tượng `window.klineFx`: chuyển tiếp hàm âm thanh sang `window.klineAudio`, quản lý `localStorage`, theme (mặc định `light`), rung màn hình, pháo giấy vàng kim. |
| `wwwroot/js/engine3d/engineBridge.js` | Điểm giao tiếp duy nhất `window.klineEngine3d` cho Blazor WASM & trang sandbox tĩnh `engine3d-preview.html` (bao gồm `focusPlayer`, `focusTile`, `zoomBy`, `playMoneyTransferFx`, `playConfettiFx`, `setShakeEnabled`, listener phím tắt Desktop). |
| `wwwroot/js/engine3d/SceneCore.js` | Lõi WebGL (`WebGLRenderer`, `ACESFilmicToneMapping`, `PCFShadowMap`, `THREE.Timer`, `ResizeObserver`, chất lượng `high`/`low`, `dispose()`). |
| `wwwroot/js/engine3d/LightingRig.js` | IBL `RoomEnvironment` + `PMREMGenerator`, chuyển đổi mượt giữa **Saigon Daylight** (chống lóa) và **Saigon Nightlife** kèm registry vật liệu phát sáng về đêm. |
| `wwwroot/js/engine3d/CameraRig.js` | `OrbitControls` damping, 5 góc nhìn mượt (`iso`, `top`, `tilt`, `follow`, `fpv`) có bù trừ Dock HUD-safe, `focusWorldPoint`, `zoomBy`, xoay 90°, `fitBoard()`, `WASD` dạo phố & trauma shake. |
| `wwwroot/js/engine3d/TextureFactory.js` | Sinh & cache HiDPI `CanvasTexture` (`512×640`, `SRGBColorSpace`): icon vector sắc nét cho mọi ô đặc biệt, **dải chủ sở hữu + sao/vương miện cấp nhà**, vân gỗ đảo, quảng trường Kline Space, 2 cọc thẻ, bảng thế chấp & mặt xúc xắc. |
| `wwwroot/js/engine3d/BoardBuilder.js` | Dựng đảo Diorama Sài Gòn tỉ lệ Monopoly chuẩn cho cả 4 hình dáng (`Square`, `Rectangle`, `Circle`, `Winding`), viền đồng, công viên nhiều tầng tán + đèn phố cổ điển + ghế đá, **đài phun nước động**, **2 Buýt sông Sài Gòn**, **cầu tàu gỗ**, shader sông Sài Gòn mượt, mây & quảng trường trung tâm. |
| `wwwroot/js/engine3d/BuildingFactory.js` | Nhà phố Sài Gòn 1–4 căn (tỉ lệ phóng lớn `1.26×`, cửa sổ phát sáng đêm), cờ chủ sở hữu (`1.18×`), khách sạn 5 sao, trạm xe buýt & 9 landmark biểu tượng TP.HCM kèm animation mọc `easeOutBack`. |
| `wwwroot/js/engine3d/TokenFactory.js` | 12 tượng figurine 3D stylized với đế màu hào quang, tự dàn hàng khi đứng chung ô & animation nhảy parabol `squash & stretch`. |
| `wwwroot/js/engine3d/DiceRig.js` | 2 viên xúc xắc 3D nảy vật lý trong khay nỉ trung tâm, khóa mặt trên chính xác theo `Die1`/`Die2`. |
| `wwwroot/js/engine3d/VfxSystem.js` | Hệ thống hạt nhẹ, `Landing Ring`, **Tiền bay 3D parabol** (`spawnMoneyTransfer`), **Pháo giấy 3D** (`spawnConfettiBurst`), vòng nhấp nháy ô tiềm năng & Raycasting ô đất + **khay xúc xắc 3D** (`OnTileHovered`, `OnTileClicked`, `OnDiceTrayClicked`). |
| `wwwroot/engine3d-preview.html` | Trang sandbox tĩnh độc lập dùng trực tiếp `engine3d/` để test ánh sáng, 4 hình dáng bàn cờ, landmark, xúc xắc & chất lượng 3D không cần chạy Blazor. |
| `wwwroot/images/avatars/*.jpg` | Bộ chân dung nhân vật phong cách *Stylized 3D Toy / Figurine Render* (`tycoon`, `astronaut`, `aodai`, `shipper`, `businessman`, `trader`, `barista`, `hacker`, `artist`, `robot`; `cyclo`/`vip` tạm fallback SVG). |
| `wwwroot/images/cards/*.jpg` | 2 artwork mặt lưng thẻ bài đắp nổi 3D (`chance-back.jpg`, `community-back.jpg`). |
| `wwwroot/js/peerRoom.js` | Đối tượng `window.klinePeer`: quản lý kết nối Host/Guest WebRTC qua PeerJS. |

### `tests/MonopolyVN.Tests/` — Kiểm thử tự động
| File | Vai trò |
|---|---|
| `MonopolyVN.Tests.csproj` | Project xUnit `net9.0`, tham chiếu `MonopolyVN.Core`. |
| `CoreTests.cs` | 22 ca kiểm thử: nạp JSON, mở rộng bàn cờ 4–20 người, xúc xắc từng viên, luật hết vòng 1 mới mua, bỏ qua không mua, đổ đôi 2 lần liên tiếp & không trừ lượt gỡ nợ, ân xá tù lượt 5, xây đều/khách sạn/thế chấp, bán Thẻ Ra Tù, bảo lãnh 2 chiều, gửi/vay Ngân hàng, vay P2P giữa người chơi, đầu hàng, Bot đấu giá, Save/Load JSON và mô phỏng 8 Bot. |

---

## 3. Các Luồng Hoạt Động Chính

### 3.1. Vòng đời lượt chơi (`TurnPhase`)

```mermaid
stateDiagram-v2
    [*] --> WaitingForRoll
    WaitingForRoll --> WaitingForSecondDie : RollFirstDie (sáng 6 ô đích)
    WaitingForRoll --> AwaitingBuyDecision : RollBothDice vào đất trống
    WaitingForSecondDie --> AwaitingBuyDecision : RollSecondDie vào đất trống
    WaitingForRoll --> AwaitingCardAck : Vào ô Cơ Hội / Khí Vận
    WaitingForRoll --> ResolvingDebt : Vượt trần nợ hoặc tắt Gỡ Nợ
    WaitingForRoll --> TurnEndReady : Xử lý xong ô / ở lại tù
    AwaitingBuyDecision --> TurnEndReady : Mua đất
    AwaitingBuyDecision --> InAuction : Từ chối / không đủ tiền
    InAuction --> TurnEndReady : Kết thúc đấu giá
    AwaitingCardAck --> TurnEndReady : AcknowledgeDrawnCard
    ResolvingDebt --> TurnEndReady : Bán tài sản đủ ngưỡng
    ResolvingDebt --> GameOver : Phá sản còn 1 người
    TurnEndReady --> WaitingForRoll : Hết lượt / đổ đôi đi tiếp
    TurnEndReady --> GameOver : Hết giới hạn vòng / còn 1 người
```

### 3.2. Mở rộng bàn cờ & sinh thẻ động
- Khi `EnableDynamicBoardScaling = true` và số người chơi `N > 4` (đặt `E = N - 4`):
  - Cạnh bàn cờ vuông: `BoardSideLength = 11 + E`.
  - Tổng số ô: `40 + 4E` (mỗi người thêm cộng 2 đất mới + 1 Cơ Hội + 1 Khí Vận rải đều 4 cạnh).
  - Vị trí 4 góc động: Xuất Phát `0`, Trại Giam `10 + E`, Bãi Đậu Xe `20 + 2E`, Vào Tù `30 + 3E`.
  - Khi vượt quá 42 địa danh trong `hcm-expansion.json`, `DynamicBoardBuilder` tự sinh thêm ô mới và màu HSL góc vàng.
  - `BankMoney` khởi tạo từ `205.800K + 50.000K * E` (trừ tiền phát cho người chơi); số nhà `32 + 8E`, số khách sạn `12 + 3E`.
  - `ProceduralCardComposer` thêm `3 * E` lá mới cho mỗi bộ bài (kết hợp `ideaAtoms` và tên ô thực tế trên bàn cờ) và bổ sung Thẻ Ra Tù theo tỉ lệ.

### 3.3. Cầu nối C# và JavaScript (JS Interop)
1. **`klineFx` (`wwwroot/js/gameEffects.js`):** được `GameSessionService`, `GameBoard` và `ChatPanel` gọi để phát âm thanh tổng hợp Web Audio, đổi `data-theme`, đọc/ghi `localStorage` (`kline_monopoly_save_v1`, `kline_monopoly_profile_v1`, `kline_monopoly_guide_seen_v1`, `kline_monopoly_quality_v1`, `kline_monopoly_theme`), rung màn hình và bắn pháo giấy.
2. **`klineEngine3d` (`wwwroot/js/engine3d/engineBridge.js`):** Blazor truyền snapshot trạng thái (`mount`, `mountPreview`, `syncState`, `playDiceRoll`, `hopToken`, `triggerBuildFx`, `setPotentialTargets`, `setTheme`, `setQuality`, `setCameraPreset`, `rotateBoard90`, `fitBoard`, `setFreeWalk`, `unmount`) xuống Three.js `r188` ESM. Ngược lại, `VfxSystem` dùng `DotNetObjectReference` gọi `[JSInvokable]` `OnTileHovered(int)` và `OnTileClicked(int)` trên `GameBoard.razor` để hiện thẻ callout và mở Sổ Đỏ.
3. **`klinePeer` (`wwwroot/js/peerRoom.js`):** `OnlineLobby.razor` dùng `DotNetObjectReference` để nhận callback (`OnPeerReady`, `OnGuestConnected`, `OnHostReceiveMessage`, `OnGuestReceiveMessage`, `OnGuestDisconnected`, `OnPeerError`). Host giữ `MonopolyEngine` gốc và broadcast JSON `state`/`lobby`; Guest gửi `join`/`chat` về Host.

### 3.4. Lưu & tải ván chơi
- `MonopolyEngine.SerializeState()` ghi toàn bộ `GameState` (có `SaveVersion = 1`) ra JSON và lưu vào `localStorage` thông qua `GameSessionService.SaveCurrentGameAsync()` sau mỗi thao tác hợp lệ.
- Khi tải lại, `MonopolyEngine.LoadFromJson()` kiểm tra `SaveVersion`, số người chơi và số ô tối thiểu trước khi khởi tạo lại engine.

---

## 4. Bảng Tra Cứu Nhanh: Muốn Sửa Gì Thì Mở File Nào?

| Nhu cầu chỉnh sửa | File cần mở |
|---|---|
| Đổi tên ô, quận, giá mua, tiền thuê hoặc chi phí xây nhà | `src/MonopolyVN.Core/Data/hcm-board.json` |
| Thêm địa danh cho bàn cờ mở rộng | `src/MonopolyVN.Core/Data/hcm-expansion.json` |
| Thêm/sửa 48 lá Cơ Hội & Khí Vận hoặc kho ý tưởng tự sinh | `src/MonopolyVN.Core/Data/hcm-cards.json` |
| Điều chỉnh thuật toán sinh thẻ động khi đông người | `src/MonopolyVN.Core/Engine/ProceduralCardComposer.cs` |
| Điều chỉnh công thức mở rộng bàn cờ, ngân quỹ, số nhà/khách sạn | `src/MonopolyVN.Core/Engine/DynamicBoardBuilder.cs` |
| Sửa luật chơi (xúc xắc, đấu giá, xây đều, thế chấp, tù, ân xá, gỡ nợ, giao dịch) | `src/MonopolyVN.Core/Engine/MonopolyEngine.cs` |
| Thay đổi giá trị mặc định (tiền khởi đầu, trần nợ, tiền bảo lãnh) | `src/MonopolyVN.Core/Models/GameConfig.cs` |
| Điều chỉnh độ thông minh hoặc mức tiền dự phòng của Bot AI | `src/MonopolyVN.Core/AI/BotAiPlayer.cs` |
| Thêm skin nhân vật mới hoặc bảng màu hào quang | `src/MonopolyVN.Core/Models/CharacterSkin.cs` và `src/MonopolyVN.Web/Components/Shared/CharacterAvatar.razor` |
| Chỉnh đồ họa lô đất, nhà 1–4 căn, khách sạn / công trình biểu tượng 2D (trong Sổ Đỏ) | `src/MonopolyVN.Web/Components/Shared/TileSceneryArt.razor` |
| Chỉnh ánh sáng Ngày/Đêm, IBL & bóng đổ 3D | `src/MonopolyVN.Web/wwwroot/js/engine3d/LightingRig.js` |
| Chỉnh đảo Diorama, mặt sông shader & quảng trường 4 hình dáng | `src/MonopolyVN.Web/wwwroot/js/engine3d/BoardBuilder.js` |
| Chỉnh texture HiDPI ô đất, chữ & mặt xúc xắc | `src/MonopolyVN.Web/wwwroot/js/engine3d/TextureFactory.js` |
| Chỉnh mô hình 3D nhà phố & 9 landmark Sài Gòn | `src/MonopolyVN.Web/wwwroot/js/engine3d/BuildingFactory.js` |
| Chỉnh 12 figurine 3D, hoạt ảnh nhảy & xúc xắc 3D | `TokenFactory.js` và `DiceRig.js` trong `src/MonopolyVN.Web/wwwroot/js/engine3d/` |
| Chỉnh 5 preset camera, xoay 90°, trauma shake & `WASD` dạo phố | `src/MonopolyVN.Web/wwwroot/js/engine3d/CameraRig.js` |
| Xem/thử đồ họa 3D độc lập không cần chạy Blazor | `src/MonopolyVN.Web/wwwroot/engine3d-preview.html` |
| Đổi bảng màu *Saigon Tabletop Tactile*, Floating HUD hoặc responsive mobile | `src/MonopolyVN.Web/wwwroot/css/monopoly.css` |
| Chỉnh âm thanh, 6 bài nhạc nền tự trộn hoặc SFX biến thiên cao độ | `src/MonopolyVN.Web/wwwroot/js/audio/soundEngine.js` và `AudioMixerPopover.razor` |
| Chỉnh hiệu ứng pháo giấy / rung màn hình / `localStorage` | `src/MonopolyVN.Web/wwwroot/js/gameEffects.js` |
| Chỉnh logic vòng lặp Bot, Turn Timer hoặc key `localStorage` | `src/MonopolyVN.Web/Services/GameSessionService.cs` |
| Sửa giao diện sảnh chờ, tạo/xóa Bot, thẻ tự chế | `src/MonopolyVN.Web/Pages/Home.razor` |
| Sửa bàn cờ, góc nhìn, Zoom/Pan và thanh nút trong lượt | `src/MonopolyVN.Web/Pages/GameBoard.razor` |
| Sửa phòng chờ Online P2P hoặc giao thức đồng bộ PeerJS | `src/MonopolyVN.Web/Pages/OnlineLobby.razor` và `src/MonopolyVN.Web/wwwroot/js/peerRoom.js` |
| Cập nhật nội dung hướng dẫn & bộ luật hiển thị | `docs/HUONG_DAN_CHOI.md`, `docs/LUAT_CHOI.md` và `src/MonopolyVN.Web/Components/Modals/RulesModal.razor` |
| Chỉnh cổng chạy local hoặc cấu hình deploy Vercel | `run.bat`, `vercel.json`, `build-vercel.sh` |

---

## 5. Lệnh Chạy, Kiểm Thử & Deploy

```powershell
# Chạy server local / LAN (cổng 5173) và tự mở trình duyệt
.\run.bat

# Build toàn bộ solution
dotnet build MonopolyVN.sln

# Chạy toàn bộ unit test (32 ca kiểm thử Core)
dotnet test MonopolyVN.sln --verbosity minimal

# Đóng gói bản tĩnh Release cho Vercel (xuất ra dist/wwwroot)
dotnet publish src/MonopolyVN.Web/MonopolyVN.Web.csproj -c Release -o dist --nologo

# Cập nhật đồ thị kiến trúc mã nguồn sau khi chỉnh sửa code
graphify update .
```
