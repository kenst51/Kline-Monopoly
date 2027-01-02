# Cấu Trúc Hệ Thống Code — Kline Monopoly

Tài liệu mô tả kiến trúc, vai trò từng file, các luồng xử lý chính và bảng tra cứu nhanh cho mã nguồn **Kline Monopoly** (thuộc hệ sinh thái **Kline Space**).

## Bổ sung giao diện Sài Gòn và điện thoại (02/01/2027)

- `wwwroot/css/saigon-game.css` áp dụng sau stylesheet chính. Trên điện thoại, CSS grid cấp riêng vùng 3D và các hàng HUD; màn hình ngang chuyển thông tin/hành động sang cột bên phải. Kích thước renderer lấy đúng vùng còn lại, kể cả khi Safari thay chiều cao vùng nhìn.
- `Components/Shared/TileSummary.razor` hiển thị ô đang xem hoặc vị trí quân đến lượt. Giá, thuế, chủ sở hữu, thế chấp và tiền thuê lấy từ `Session`/`Engine`. Chạm đất không tự mở giao dịch; nút Chi tiết mở sổ đất hiện có.
- `GameUiController.js` đo bố cục qua `ResizeObserver` và `visualViewport`, giữ tiêu điểm trong hộp thoại và dọn observer/listener khi rời ván. HUD không gọi .NET mỗi frame.
- `CameraRig` có hai trạng thái độc lập: preset và quyền điều khiển thủ công. Chạm ô đơn thuần giữ preset; kéo/zoom tạm ngừng bám. `top` tính khoảng cách theo FOV và các góc bao bàn; `follow` bám vị trí quân của `currentPlayerId` trong snapshot. Xoay máy giữ chế độ đang chọn.
- `SaigonQuarter.js` dựng một cụm nhà phố/chợ nguyên bản bằng ba nhóm `InstancedMesh`. `LightingRig`, `TextureFactory` và vật liệu công trình dùng bảng màu ban ngày sáng, dịu hơn. Dữ liệu và luật chơi giữ trong Core.
- `.graphifyignore` loại mã thư viện công cụ/skill và báo cáo sinh ra khỏi graph game. Graph cũ trước đợt nâng cấp được sao lưu trong `plans/reports/mobile-saigon/graph-before/`. Sau thay đổi mã, chạy `graphify update .`; dùng `--force` khi đã có bản sao và chủ động thu hẹp corpus.
- Kiểm tra giao diện tương tác: `tests/ui/mobile-saigon-check.cjs`. Kết quả, ảnh và giới hạn kiểm chứng: `plans/reports/mobile-saigon/RESULTS.md`.

---

## 1. Tổng Quan Kiến Trúc & Công Nghệ

- **Ngôn ngữ & nền tảng:** C# / `.NET 9` (`net9.0`), `Blazor WebAssembly Standalone` (biên dịch thành file tĩnh).
- **Dữ liệu game:** JSON nhúng (`EmbeddedResource`) đọc bằng `System.Text.Json`, không cần cơ sở dữ liệu hay backend game riêng. Chơi online vẫn dùng dịch vụ báo hiệu PeerJS và STUN/TURN cho kết nối WebRTC.
- **Đồ họa & âm thanh:** `Three.js` dựng toàn bộ bàn cờ WebGL với 5 góc camera; CSS/SVG cho HUD và modal; `Web Audio API` tổng hợp nhạc nền và hiệu ứng.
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
        Modals["Components/Modals: 9 modal nghiệp vụ, hướng dẫn & luật chơi"]
        Session["Services/GameSessionService"]
        Room["Services/OnlineRoomService"]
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
        CoreTests["CoreTests + RuleConfiguration + P2Rules + P3Rules + OnlineRoomService (130 ca xUnit)"]
    end

    Pages --> Session
    Layout --> Session
    Modals --> Session
    Shared --> Session
    Pages --> Shared
    Pages --> Modals
    Pages --> JS3D
    Pages --> Room
    Room --> JSPeer
    Room --> Session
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
| `Models/BoardTile.cs` | Định nghĩa `TileType`, `SceneryType`, `ColorGroup`, `BoardTile` (kèm `SceneryLabel` cho 8 phân loại bất động sản + 2 hạ tầng), `PropertyState`. |
| `Models/CardDefinition.cs` | Định nghĩa `CardDeckType`, `CardEffectType`, `CardDefinition`, `CardIdeaAtoms`, `CardDataFile`. |
| `Models/CharacterSkin.cs` | `CharacterSkinCatalog`: 12 nhân vật thường (`Standard`) + 8 VIP (4 `VipShinobi`, 4 `VipSaiyan`), tổng 20 skin (`All`); `Vip` gộp hai nhóm VIP, `IsVipSkin` nhận diện VIP; tên hiệu ứng `MoveSkill`/`IncomeSkill`/`CardSkill`/`ChanceSkill`, bảng màu hào quang và hàm sinh màu HSL góc vàng. Skin thường có mã `vip` (Đại Gia Phú Mỹ Hưng) không có cờ `IsVip`. Danh sách tại [Bộ Luật, mục 13.2](LUAT_CHOI.md#132-nhân-vật-vip--hiệu-ứng-riêng). |
| `Models/PlayerState.cs` | Định nghĩa `PlayerSetup`, `PlayerStats`, `PlayerState` (tiền, vị trí, `LapsCompleted`, tù, nợ, thẻ Ra Tù, cờ Bot/mất kết nối). |
| `Models/GameConfig.cs` | Các hằng số mặc định, enum `BoardShape` (`Square`, `Rectangle`, `Circle`, `Winding`) và cờ cấu hình ván đấu (hình dáng bàn cờ, mở rộng bàn cờ, `RequireFirstLapToBuy`, `EnableAuction = false`, `MaxLandInsuranceMinutes = 5`, ngân hàng vô hạn, gửi/vay ngân hàng, gỡ nợ, bãi đậu xe, giới hạn vòng, đồng hồ lượt, thẻ tự chế). |
| `Models/GameConfig.AdvancedEconomy.cs` | Các tham số P3 có giới hạn; MarketEventRule chứa trọng số và thời lượng từng sự kiện, tự khôi phục mặc định nếu cấu hình cũ thiếu trường. |
| Models/GameRulePresets.cs | Tạo GameConfig đầy đủ theo Pro / Cổ điển / Siêu tốc; dùng chung offline và online, không giữ sót giá trị đã chỉnh. |
| `Models/AuctionAndTrade.cs` | Định nghĩa `AuctionState`, `TradeOffer` (kèm cờ `IncludesBailout`, `RequestsBailout`) và `PlayerLoan` (vay tiền giữa người chơi). |
| `Models/GameState.cs` | Định nghĩa `TurnPhase`, `GameEventType`, `GameEvent`, `ChatMessage` và toàn bộ trạng thái serializable `GameState` (`SaveVersion = 1`, kích thước khung `BoardWidthUnits`/`BoardHeightUnits` và khung an toàn trung tâm `CenterBox*`). |
| `Engine/BoardLayoutCalculator.cs` | Tính tọa độ chuẩn hóa (`LayoutX`, `LayoutY`, `FacingAngle`) và khung trung tâm không đè ô đất cho cả 4 hình dáng bàn cờ (`Square`, `Rectangle`, `Circle`, `Winding`), làm nguồn sự thật duy nhất cho cả giao diện 2D/2.5D/Isometric và Góc nhìn thứ nhất 3D. |
| `Engine/DynamicBoardBuilder.cs` | Tạo bàn cờ chuẩn 40 ô hoặc mở rộng `40 + 4E` ô, tự sinh ô & màu mới, mở rộng ngân quỹ/quỹ nhà và gọi `BoardLayoutCalculator.ApplyLayout`. |
| `Engine/ProceduralCardComposer.cs` | Tổ hợp thẻ Cơ Hội/Khí Vận mới từ `ideaAtoms` + các ô đất thực tế trên bàn cờ mở rộng và trộn thẻ tự chế. |
| `Models/OnlineGameAction.cs` | Định nghĩa `OnlineActionType` (33 lệnh) và DTO `OnlineGameAction` tuần tự hóa qua JSON cho giao thức Online P2P. |
| `Engine/MonopolyEngine.cs` | Máy trạng thái và toàn bộ luật chơi: xúc xắc 2 viên/từng viên, luật vòng 1 mới mua, bảo hiểm đất lũy tiến theo thời gian, mua/đấu giá (mặc định tắt), xây đều/khách sạn, thế chấp, giao dịch + bảo lãnh 2 chiều, bán Thẻ Ra Tù (+500K), ngưỡng đóng bảo lãnh/ân xá tù tùy chọn (mặc định 3/5), gỡ nợ 3 lượt, đầu hàng (`Surrender`), phá sản, ngân quỹ hữu hạn/vô hạn, gửi lãi kép/vay Ngân hàng & P2P, `ExecuteOnlineAction`, Save/Load JSON, chat. |
| `AI/BotAiPlayer.cs` | Bot AI 4 chế độ (`Easy` / `Medium` / `Hard` / `Free`, tương ứng Dễ / TB / Khó / Tự do) xử lý mọi `TurnPhase`, Ngân hàng (gửi/rút/vay/trả), chọn 6 công trình Cấp 5, đầu tư/mua lại cổ phần 25%, bảo hiểm mảnh ghép bộ màu, phản ứng 9 sự kiện vĩ mô và chặn độc quyền trong Giao dịch/Đấu giá. Chế độ Tự do dùng các ngưỡng quyết định ngẫu nhiên. |

### `src/MonopolyVN.Web/` — Giao diện Blazor WebAssembly & JS Interop
| File | Vai trò |
|---|---|
| `MonopolyVN.Web.csproj` | Project Blazor WASM Standalone `net9.0`, tham chiếu `MonopolyVN.Core`. |
| `Program.cs` | Điểm khởi động WASM, đăng ký `HttpClient`, `GameSessionService` và `OnlineRoomService` (Scoped). |
| `App.razor` / `_Imports.razor` | Định tuyến SPA và danh sách `@using` dùng chung. |
| `Layout/MainLayout.razor` | Header thương hiệu Kline Space (`home-utility-only` ở góc trên phải tại `/` để tránh trùng logo), đổi tốc độ `0.5x/1x/2x`, bảng Âm thanh, Sáng/Tối, Bộ Luật và nơi gắn `WelcomeGuideModal` / `RulesModal`. |
| `Services/GameSessionService.cs` | Trung tâm điều phối phía client: giữ `MonopolyEngine`, `DispatchActionAsync` (Local/Host/Guest), vòng lặp Bot, đồng hồ lượt, bảo hiểm đất 1s, hoạt ảnh nhảy từng ô (`VisualPositions`), tiền bay 3D / pháo giấy 3D, `ReduceMotion`, âm thanh (`Master: 0.90 / Music: 0.80 / SFX: 0.85`), lưu/tải `localStorage`. |
| `Services/OnlineRoomService.cs` | Quản lý kết nối WebRTC/PeerJS xuyên suốt (`/` ↔ `/online/*` ↔ `/game`), phân biệt phòng chờ với trận đã bắt đầu bằng `_matchStarted`, theo dõi `ConnectionMode` (`ready` / `direct` / `relay` / `connecting` / `error`). Phòng mới dọn engine cũ; khách nhận đầy đủ GameConfig khi vào/nối lại và tự chuyển tới `/game`. |
| `Pages/Home.razor` | Màn hình chính chuẩn **Dark Royal Glass** trên nền đảo Sài Gòn 3D: biểu trưng nổi 3D không khung, cụm nút Chơi (`CHƠI NGAY`, `TIẾP TỤC`, `PHÒNG ONLINE`, `VỀ PHÒNG`), Thanh Dock 4 icon đáy (`Nhân vật`, `Thẻ chế`, `Hướng dẫn`, `Bộ luật`) và các bảng nổi (`setup` với RuleSettings dùng chung + 3 Bộ Luật Mẫu + 6 nhóm luật `.game-switch`/`.seg-pills`, `online`, `wardrobe`). |
| Components/Shared/RuleSettings.razor | Form/preset luật dùng chung; ConfigChanged trả cấu hình cho Home hoặc OnlineRoomService.SetLobbyConfigAsync. Khóa fieldset với khách online. |
| `Pages/GameBoard.razor` | Màn hình chơi chính Full-Bleed 3D Diorama + Floating HUD: dirty-check `_lastEngineSyncSig` tối ưu `syncState`, tương tác trực tiếp (`OnDiceTrayClicked`, `OnTileHovered`, `OnTileClicked`, `FocusPlayer`), phím tắt Desktop (`Space`, `B`, `R`, `F`, `1–5`, `Esc`), chạm thẻ Avatar mở `PortfolioModal` + badge `.hud-mobile-round-chip` trên Mobile. |
| `Pages/OnlineLobby.razor` | Phòng chờ P2P Online (`/online/host` và `/online/join/{JoinCode}`) trên nền 3D: khung `.room-code-hero` kèm nút **Sao chép mã**, badge trạng thái mạng (`P2P trực tiếp` / `Relay 4G/5G`) & nút **`Thử lại`**, 2 tab (Phòng & Người chơi / Hình dáng & RuleSettings dùng chung + 3 Bộ Luật Mẫu + 6 nhóm luật đồng bộ sang Khách). |
| `Components/Shared/UiIcon.razor` | Bộ icon vector SVG nét mảnh dùng chung toàn app (không dùng emoji). |
| `Components/Shared/CharacterAvatar.razor` | Vẽ 12 skin nhân vật thường + 8 VIP (4 Shinobi + 4 Saiyan) kèm viền màu hào quang. |
| `Components/Shared/TileSceneryArt.razor` | Minh họa SVG **`320×110`** sắc nét theo bầu trời chuyển sắc Sài Gòn, 8 cảnh quan nền `SceneryType`, tiến hóa cấp `0 → 1–4 → 5` (đủ 9 Landmark) và Trạm/Tiện ích (`EVN`/`SAWACO`). |
| `Components/Shared/AudioMixerPopover.razor` | Popover âm thanh dưới nút Loa trên Header: 3 thanh trượt (`Tổng`, `Nhạc nền`, `Hiệu ứng`), nút tắt/bật từng kênh và công tắc `.game-switch` **Giảm rung / chuyển động** (`ReduceMotion`). |
| `Components/Shared/ChatPanel.razor` | Khung chat thu gọn bên phải kèm thanh thả biểu cảm SVG. |
| `Components/Modals/WelcomeGuideModal.razor` | Hướng dẫn nhanh tương tác hiện lần đầu vào game (có lưu tùy chọn không hiện lại). |
| `Components/Modals/RulesModal.razor` | Modal tra cứu bộ luật 11 chương mở từ Header hoặc Thanh Dock đáy; danh sách VIP lấy trực tiếp từ `CharacterSkinCatalog`. |
| `Components/Modals/PropertyDetailModal.razor` | Sổ Đỏ chuẩn Tabletop: nhãn phân loại `SceneryLabel`, khung ảnh `116px`, 3 thẻ `.deed-stat` (`Giá xây`, `Thế chấp`, `Chuộc lại`), cổ phần 25% & bảo hiểm đất. |
| `Components/Modals/PortfolioModal.razor` | Bảng quản lý tài sản kèm 3 thẻ `.stat-badge`, nút **`Soi vị trí`** trên bàn cờ, nhãn `SceneryLabel` và cuộn mượt 2 chiều trên Mobile. |
| `Components/Modals/AuctionModal.razor` | Đấu giá công khai với khung `.auction-hero`, Avatar người dẫn đầu và nút `.tactile-btn`. |
| `Components/Modals/BankModal.razor` | Ngân hàng & Vay vốn: 2 tab `.modal-tab-bar`, 2 thẻ `.finance-card`, chip chọn nhanh tiền, thanh hạn mức `.loan-meter`, chọn đối tác P2P bằng `.partner-chip-grid` (xếp 1 cột trên Mobile) & `.seg-pills` lãi suất. |
| `Components/Modals/TradeModal.razor` | Giao dịch & bảo lãnh 2 chiều: chọn đối tác bằng `.partner-chip-grid`, công tắc `.game-switch` bảo lãnh, ưu đãi tiền thuê `.seg-pills`. |
| `Components/Modals/CardModal.razor` | Mở thẻ Cơ Hội / Khí Vận 2 bước (úp mặt logo Kline Space → bấm mở lật 3D 180° → thực hiện; Bot tự lật). |
| `Components/Modals/GameOverModal.razor` | Bục vinh danh Top 3 (`.podium-grid`) kèm Avatar lớn, bảng xếp hạng tổng tài sản và thống kê cuối ván. |
| `wwwroot/index.html` | Màn hình loading Kline Space, `viewport-fit=cover`, import map Three.js `r188` ESM, nạp `peerjs.min.js` và script nội bộ. |
| `wwwroot/ice-config.json` | File cấu hình tĩnh nạp thêm `meteredApiUrl` hoặc `extraIceServers` (TURN riêng cho mạng 4G/5G mà không cần build lại C#). |
| `wwwroot/css/monopoly.css` | Toàn bộ hệ thống design Tabletop Game Sang Trọng & Dark Royal Glass: `.game-switch`, `.seg-pills` (kèm `.seg-pills > button`), `.player-slot-card`, `.modal-tab-bar`, `.finance-card`, khóa bôi đen & `touch-action: none` trên Mobile, responsive `100dvh` + `safe-area-inset`. |
| `wwwroot/css/app.css` | CSS gốc còn lại của template Blazor. |
| `wwwroot/images/kline-space-logo.jpg` | Logo thương hiệu Kline Space dùng ở loading, header, lobby, tâm bàn cờ và mặt thẻ. |
| `wwwroot/js/audio/soundEngine.js` | Đối tượng `window.klineAudio`: bộ trộn Web Audio 3 bus (`Master` + Limiter, `Music` có Warm EQ -> `MusicDuck`, `SFX` kèm `tick`), **12 bản nhạc đa thể loại** (cấu trúc 128 bước `A → A' → B → A'`, arpeggio, shuffle không lặp 3 bài gần nhất), lưu `kline_monopoly_audio_v3`. |
| `wwwroot/js/gameEffects.js` | Đối tượng `window.klineFx`: chuyển tiếp hàm âm thanh sang `window.klineAudio`, quản lý `localStorage`, theme (mặc định `light`), rung màn hình, pháo giấy vàng kim. |
| `wwwroot/js/engine3d/engineBridge.js` | Điểm giao tiếp duy nhất `window.klineEngine3d` cho Blazor WASM & trang sandbox tĩnh `engine3d-preview.html` (bao gồm `focusPlayer`, `focusTile`, `zoomBy`, `playMoneyTransferFx`, `playConfettiFx`, `setShakeEnabled`, listener phím tắt Desktop). |
| `wwwroot/js/engine3d/SceneCore.js` | Lõi WebGL (`WebGLRenderer`, `ACESFilmicToneMapping`, `PCFShadowMap`, `THREE.Timer`, `ResizeObserver`, chất lượng `high`/`low`, `dispose()`). |
| `wwwroot/js/engine3d/LightingRig.js` | IBL `RoomEnvironment` + `PMREMGenerator`, chuyển đổi mượt giữa **Saigon Daylight** (chống lóa) và **Saigon Nightlife** kèm registry vật liệu phát sáng về đêm. |
| `wwwroot/js/engine3d/CameraRig.js` | `OrbitControls` damping, 5 góc nhìn mượt (`iso`, `top`, `tilt`, `follow`, `fpv`) có bù trừ Dock HUD-safe, `focusWorldPoint`, `zoomBy`, xoay 90°, `fitBoard()`, `WASD` dạo phố & trauma shake. |
| `wwwroot/js/engine3d/TextureFactory.js` | Sinh & cache HiDPI `CanvasTexture` (`512×640`, `SRGBColorSpace`): icon vector sắc nét cho mọi ô đặc biệt, **nhãn & watermark 8 phân loại**, **dải chủ sở hữu + sao/vương miện cấp nhà**, vân gỗ đảo, quảng trường Kline Space, 2 cọc thẻ, bảng thế chấp & mặt xúc xắc. |
| `wwwroot/js/engine3d/BoardBuilder.js` | Dựng đảo Diorama Sài Gòn tỉ lệ Monopoly chuẩn cho cả 4 hình dáng (`Square`, `Rectangle`, `Circle`, `Winding`), viền đồng, công viên nhiều tầng tán + đèn phố cổ điển + ghế đá, **đài phun nước động**, **2 Buýt sông Sài Gòn**, **cầu tàu gỗ**, shader sông Sài Gòn mượt, mây & quảng trường trung tâm. |
| `wwwroot/js/engine3d/BuildingFactory.js` | Tiểu cảnh nền cấp 0 + 8 biến thể nhà phố 1–4 căn + **8 Công trình Đỉnh cao cấp 5** theo 8 phân loại `SceneryType`, cờ chủ sở hữu (`1.18×`), trạm xe buýt, tiện ích **EVN / SAWACO** & 9 landmark biểu tượng TP.HCM kèm animation mọc `easeOutBack`. |
| `wwwroot/js/engine3d/TokenFactory.js` | 12 tượng figurine 3D stylized + 8 VIP (4 Shinobi + 4 Saiyan) anime/GLB với đế màu hào quang, tự dàn hàng khi đứng chung ô & animation nhảy parabol `squash & stretch`. |
| `wwwroot/js/engine3d/DiceRig.js` | 2 viên xúc xắc 3D nảy vật lý trong khay nỉ trung tâm, khóa mặt trên chính xác theo `Die1`/`Die2`. |
| `wwwroot/js/engine3d/VfxSystem.js` | Hệ thống hạt nhẹ, `Landing Ring`, **Tiền bay 3D parabol** (`spawnMoneyTransfer`), **Pháo giấy 3D** (`spawnConfettiBurst`), vòng nhấp nháy ô tiềm năng, chặn `contextmenu` trên canvas & Raycasting ô đất + **khay xúc xắc 3D** (`OnTileHovered`, `OnTileClicked`, `OnDiceTrayClicked`). |
| `wwwroot/engine3d-preview.html` | Trang sandbox tĩnh độc lập dùng trực tiếp `engine3d/` để test ánh sáng, 4 hình dáng bàn cờ, landmark, xúc xắc & chất lượng 3D không cần chạy Blazor. |
| `wwwroot/images/avatars/*.jpg` | Bộ chân dung nhân vật phong cách *Stylized 3D Toy / Figurine Render* (`tycoon`, `astronaut`, `aodai`, `shipper`, `businessman`, `trader`, `barista`, `hacker`, `artist`, `robot`; `cyclo`/`vip` tạm fallback SVG). |
| `wwwroot/images/cards/*.jpg` | 2 artwork mặt lưng thẻ bài đắp nổi 3D (`chance-back.jpg`, `community-back.jpg`). |
| `wwwroot/js/peerRoom.js` | Đối tượng `window.klinePeer`: WebRTC qua PeerJS với STUN/TURN dự phòng. Có generation để bỏ callback cũ sau dispose/retry, timeout báo hiệu/kênh dữ liệu 14s, thử lại tối đa 3 lần (1,5/3/5s), tải cấu hình ICE tùy chọn tối đa 4,5s mỗi request. ID khách giữ trong sessionStorage theo phòng; mất báo hiệu ở chủ phòng dùng Peer.reconnect để giữ kênh đang mở. |

### `tests/MonopolyVN.Tests/` — Kiểm thử tự động
| File | Vai trò |
|---|---|
| `MonopolyVN.Tests.csproj` | Project xUnit `net9.0`, tham chiếu `MonopolyVN.Core`. |
| `CoreTests.cs` | **46 ca xUnit** từ **33 phương thức `[Fact]` + 2 phương thức `[Theory]` với 13 bộ `[InlineData]`** (5 bộ mở rộng bàn cờ, 8 bộ bố cục). Bao gồm dữ liệu JSON, bàn cờ 4–20 người và 4 hình dáng, xúc xắc, vòng đầu, bỏ qua mua đất, bảo hiểm nhiều ô, tù/ân xá, xây/thế chấp, ngân hàng/vay P2P, đầu hàng, danh mục nhân vật, lệnh online, vĩ mô/công trình/cổ phần, Bot (có chế độ Tự do), giao dịch nâng cao, Save/Load và mô phỏng nhiều Bot. |
| RuleConfigurationTests.cs | **27 ca xUnit** kiểm tra nguồn cung độc lập, nâng/hạ cấp và hoàn kho, bảo toàn tiền gửi, luật qua lệnh online, preset, JSON/lưu tải và tiền bảo lãnh dùng chung. |
| `P3RulesTests.cs` | **30 ca xUnit** kiểm tra phí/gia hạn/khoảng thời gian bảo hiểm, cổ tức và giảm thuê 1–100%, bảo toàn dòng tiền, thuê/thuế/vay, trọng số và thời lượng sự kiện, mặc định cũ, cấu hình thiếu/null và preset độc lập. |
| `P2RulesTests.cs` | **22 ca xUnit** cho xây/bán đều độc lập, kho hữu hạn khi nâng/hạ cấp, tỷ lệ hoàn tiền/thế chấp/chuộc, ngưỡng tù, gửi vòng đầu, bot đấu giá, tràn số bước giá, preset và lưu/tải. |
| `OnlineRoomServiceTests.cs` | **5 ca xUnit** chạy trực tiếp hai service C# với IJSRuntime giả: phòng mới sau trận cũ, đầy đủ luật P1/P2/P3 lobby → trận, quyền sửa của khách, nối lại đúng ID dù trùng tên và bỏ callback sau rời phòng. |
| `../p2p/peerRoom.test.cjs` | **9 ca Node.js** mô phỏng transport/timer để kiểm tra hủy phiên khi đang tải ICE, fallback timeout, lỗi báo hiệu, retry hữu hạn, ID khách ổn định, timeout trước data open và close muộn của kênh cũ. |
| `../p2p/p3-browser-check.cjs` | Kiểm tra trình duyệt thật: bốn kích thước giao diện, nhập liệu/preset, hai tiến trình Chromium riêng kết nối PeerJS/WebRTC, quyền chỉ đọc của khách, đồng bộ P2/P3, đối chiếu cấu hình lưu và nối lại sau tải trang. Nhận đường dẫn Playwright, Chromium và thư mục bằng chứng qua tham số; không dùng hồ sơ Chrome cá nhân. |
| `../p2p/turn-relay-check.cjs` | Chẩn đoán bổ trợ: dùng cấu hình ICE của ứng dụng, hai RTCPeerConnection thật với relay-only trên một máy, trao đổi dữ liệu và kiểm tra candidate được chọn. Chạy từ origin localhost; xuất report.json không ghi thông tin xác thực TURN. Không chứng nhận kết nối giữa hai thiết bị Wi-Fi/4G thật. |

Kiểm tra giao diện P2 trên Chrome ẩn danh (1536×864): bật đấu giá hiện giá mở/bước giá; đổi giá mở thành 350K rồi chọn Cổ điển thuần khôi phục 100K; tăng lượt bắt buộc bảo lãnh 3→8 tự nâng ân xá 5→8; bật gửi ngay vòng đầu và gửi 1.000K trước lần tung đầu, tiền mặt 15.000K→14.000K, tiết kiệm 0K→1.000K. Đồng bộ toàn bộ P2 được kiểm tra qua hai service chủ phòng/khách với transport giả; chưa thử P2 trên hai thiết bị thật.

P3: tổng 130 ca xUnit và 9 ca transport Node.js đạt. Đã kiểm tra trực tiếp bố cục tại 1280×720, 1024×600, 390×844 và 844×390: không tràn ngang hoặc chồng điều khiển trong bảng sự kiện; nhập giá trị, giới hạn số và đặt lại preset đúng. Hai tiến trình Chromium riêng kết nối P2P trực tiếp qua máy chủ báo hiệu PeerJS thật: khách bị khóa ô nhập, nhận đúng 12 tham số P3, 6 giá trị P2 và trọng số/thời lượng sự kiện đã đổi; preset đồng nhất hai phía; cấu hình JSON đã lưu giống nhau khi vào trận và sau khi khách tải lại rồi nối lại bằng cùng mã phòng/ID. Không có lỗi JavaScript. Thử nghiệm P2P dùng đồ họa Nhẹ và giảm chuyển động trong hồ sơ thử nghiệm; chưa kiểm tra hai thiết bị vật lý hoặc mạng 4G/5G.

Kiểm tra TURN bổ trợ: cấu hình hiện chưa có TURN riêng. Phép thử relay-only từ localhost không nhận relay candidate trong 20 giây, WebRTC báo lỗi tra cứu STUN/TURN 701; DNS qua hệ điều hành vẫn phân giải được tên máy chủ. Đây là kết quả trong môi trường kiểm thử hiện tại, chưa đủ để quy lỗi cho mã game hoặc kết luận dịch vụ TURN không hoạt động ở mạng khác. Chưa có quyền điều khiển thiết bị thứ hai/mạng 4G hoặc URL triển khai được xác nhận để thực hiện phép thử Wi-Fi ↔ 4G thật.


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
    AwaitingBuyDecision --> InAuction : Từ chối mua khi bật đấu giá
    AwaitingBuyDecision --> TurnEndReady : Bỏ qua khi tắt đấu giá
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
- Quỹ tiền và bộ thẻ vẫn tăng theo số người thực tế ngay cả khi tắt mở rộng bàn cờ: `bankPool = max(50.000K, CustomBankBaseMoney) + 50.000K * max(0, N - 4)`, `BankMoney = max(0, bankPool - N * StartingMoney)`. Bộ thẻ thêm `3 * max(0, N - 4)` lá mỗi bộ và tổng cộng `floor(max(0, N - 4) / 4)` Thẻ Ra Tù, phân bổ luân phiên giữa hai bộ. Quỹ nhà/khách sạn chỉ tăng khi bật mở rộng bàn cờ.

### 3.3. Cầu nối C# và JavaScript (JS Interop)
1. **`klineFx` (`wwwroot/js/gameEffects.js`):** được `GameSessionService`, `GameBoard` và `ChatPanel` gọi để phát âm thanh tổng hợp Web Audio, đổi `data-theme`, đọc/ghi `localStorage` (`kline_monopoly_save_v1`, `kline_monopoly_profile_v1`, `kline_monopoly_guide_seen_v1`, `kline_monopoly_quality_v1`, `kline_monopoly_theme`), rung màn hình và bắn pháo giấy.
2. **`klineEngine3d` (`wwwroot/js/engine3d/engineBridge.js`):** Blazor truyền snapshot trạng thái (`mount`, `mountPreview`, `syncState`, `playDiceRoll`, `hopToken`, `triggerBuildFx`, `setPotentialTargets`, `setTheme`, `setQuality`, `setCameraPreset`, `rotateBoard90`, `fitBoard`, `setFreeWalk`, `unmount`) xuống Three.js `r188` ESM. Ngược lại, `VfxSystem` dùng `DotNetObjectReference` gọi `[JSInvokable]` `OnTileHovered(int)` và `OnTileClicked(int)` trên `GameBoard.razor` để hiện thẻ callout và mở Sổ Đỏ.
3. **`klinePeer` (`wwwroot/js/peerRoom.js`):** `OnlineRoomService` giữ `DotNetObjectReference` để nhận callback (`OnPeerReady`, `OnGuestConnected`, `OnHostReceiveMessage`, `OnGuestReceiveMessage`, `OnGuestDisconnected`, `OnPeerError`), duy trì phòng khi chuyển trang. Host giữ `MonopolyEngine` gốc và broadcast JSON `state`/`lobby`; Guest gửi `join`/`update_profile`/`action`/`chat` về Host. `OnlineLobby.razor` sử dụng service để hiển thị và thao tác với phòng.

### 3.4. Lưu & tải ván chơi
- `MonopolyEngine.SerializeState()` ghi toàn bộ `GameState` (có `SaveVersion = 1`) ra JSON và lưu vào `localStorage` thông qua `GameSessionService.SaveCurrentGameAsync()` sau mỗi thao tác hợp lệ.
- Khi tải lại, `MonopolyEngine.LoadFromJson()` kiểm tra `SaveVersion`, số người chơi và số ô tối thiểu trước khi khởi tạo lại engine.

### 3.5. Bảo hiểm đất theo thời gian thực
- `GameConfig.EnableLandInsurance` mặc định bật; `InsuranceMaxMinutes` giới hạn thời gian còn lại trên mỗi ô (1–5 phút). Điều kiện và biểu phí được mô tả tại [Bộ Luật, mục 5.1](LUAT_CHOI.md#51-mua-đất-bảo-hiểm-đất--đấu-giá).
- `MonopolyEngine.CanBuyOrExtendLandInsurance()` kiểm tra tính năng, người chơi, vòng đầu, ô chưa có chủ/không do người khác bảo hiểm, thời gian và khả năng trả phí; không yêu cầu có sẵn bất động sản, không giới hạn số ô bảo hiểm đồng thời. `ExecuteOnlineAction()` yêu cầu người gửi lệnh mua/gia hạn hoặc hủy bảo hiểm là chủ lượt.
- `GetLandInsuranceCost()` lấy chênh lệch phần trăm lũy tiến theo thời gian còn lại làm tròn lên phút, nhân giá đất và hệ số số lượng từ `GetLandInsuranceQuantityMultiplier()`; áp dụng giảm phí khi có sự kiện thị trường rồi làm tròn số tiền.
- `BuyOrExtendLandInsurance()` thu phí và lưu người giữ chỗ/thời gian trên `PropertyState.InsuredByPlayerId` và `InsuranceSecondsRemaining`. `GetActiveInsuranceCount()` đếm trực tiếp từ các ô; `PlayerState.InsuranceLockedTileIndex` không còn dùng để giới hạn một ô và được xóa khi mua/gia hạn.
- `GameSessionService` chạy bộ đếm bảo hiểm mỗi giây và gọi `TickLandInsurance()`; bảo hiểm được giải phóng khi hết giờ, hủy sớm (`CancelLandInsurance`) hoặc mua đất (`ReleaseInsuranceOnPurchase`).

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
| `Models/GameConfig.AdvancedEconomy.cs` | Các tham số P3 có giới hạn; MarketEventRule chứa trọng số và thời lượng từng sự kiện, tự khôi phục mặc định nếu cấu hình cũ thiếu trường. |
| Models/GameRulePresets.cs | Tạo GameConfig đầy đủ theo Pro / Cổ điển / Siêu tốc; dùng chung offline và online, không giữ sót giá trị đã chỉnh. |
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
| Chỉnh âm thanh, 12 bản nhạc nền tự chuyển ngẫu nhiên hoặc SFX biến thiên cao độ | `src/MonopolyVN.Web/wwwroot/js/audio/soundEngine.js` và `AudioMixerPopover.razor` |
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

# Chạy toàn bộ unit test C# (130 ca xUnit; gồm các bộ dữ liệu Theory)
dotnet test MonopolyVN.sln --verbosity minimal

# Kiểm tra vòng đời transport P2P (9 ca Node.js, không cần thêm package)
node --test tests/p2p/peerRoom.test.cjs

# Kiểm tra UI và WebRTC thật; thay các đường dẫn mẫu bằng bản cài sẵn trên máy
node tests/p2p/p3-browser-check.cjs "path/to/playwright" "path/to/chromium.exe" "tmp/p3-check"
# Có thể đặt P3_SKIP_OFFLINE=1 để chỉ chạy lại phần P2P; report.json và ảnh nằm trong thư mục đầu ra.

# Kiểm tra đường TURN bổ trợ (không thay phép thử hai thiết bị qua Wi-Fi/4G)
node tests/p2p/turn-relay-check.cjs "path/to/playwright" "path/to/chromium.exe" "tmp/turn-check"

# Đóng gói bản tĩnh Release cho Vercel (xuất ra dist/wwwroot)
dotnet publish src/MonopolyVN.Web/MonopolyVN.Web.csproj -c Release -o dist --nologo

# Cập nhật đồ thị kiến trúc mã nguồn sau khi chỉnh sửa code
graphify update .
```

## Luồng cấu hình luật trước trận

GameRulePresets.Create → GameConfig → RuleSettings → Home.Config hoặc OnlineRoomService.SetLobbyConfigAsync → DynamicBoardBuilder / MonopolyEngine. Online serialize toàn bộ cấu hình trong gói lobby; lưu game giữ các cờ trong GameState.Config. Khách chỉ xem cấu hình, chỉ chủ phòng được thay đổi.

UnlimitedHouses và UnlimitedHotels bỏ kiểm tra tồn kho theo từng loại; không dùng số giả rất lớn và không thay điều kiện sở hữu/xây đều. Xây, nâng/hạ cấp, bán, phá sản và đầu hàng chỉ cập nhật bộ đếm của nguồn cung hữu hạn. EnablePlayerLoans và EnableAdvancedTrades được kiểm tra trong engine; Bot tránh đề xuất điều khoản đã tắt. JailBail chặn giá trị âm và dùng trong thanh toán, định giá Bot, thông báo.

WithdrawFromBank gọi PayFromBank trước rồi giảm BankDeposit theo số thực chi, giữ nguyên phần tiền gửi chưa rút.
