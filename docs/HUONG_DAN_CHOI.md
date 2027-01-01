# Hướng Dẫn Chơi — Kline Monopoly

Tài liệu hướng dẫn từng bước để bắt đầu và sử dụng đầy đủ tính năng trong **Kline Monopoly** (thuộc hệ sinh thái **Kline Space**).

---

## 1. Khởi chạy trò chơi

- **Chạy trên máy cục bộ / mạng LAN:** Double-click `run.bat` tại thư mục gốc. Trình duyệt tự mở `http://localhost:5173`. Điện thoại hoặc máy tính cùng Wi-Fi có thể truy cập theo dòng `LAN Wi-Fi` in trên cửa sổ terminal.
- **Chơi trên bản web (Vercel):** Mở đường dẫn đã triển khai từ kho mã nguồn (cấu hình sẵn trong `vercel.json` và `build-vercel.sh`).

---

## 2. Màn Hình Chính & Thiết Lập Ván Chơi

Màn hình chính là **Đảo Diorama 3D Sài Gòn** tràn toàn màn hình với 6 khối chức năng nổi:
1. **Tủ Nhân Vật (hoặc thẻ Hồ Sơ góc trên-trái):** Nhập tên, chọn trong **12 nhân vật Sài Gòn + 4 Shinobi VIP** (`Naruto`, `Sasuke`, `Itachi`, `Minato`) và 12 màu hào quang.
2. **Chơi Ngay (khối Tạo Ván Mới — 2 tab):**
   - **Tab Thiết lập nhanh:** Chọn 1 trong 4 hình dáng bàn cờ (**Vuông**, **Chữ nhật ngang**, **Vòng tròn**, **Đường uốn lượn** — đảo 3D phía sau đổi trực tiếp), thêm/xóa Người hoặc Bot không giới hạn, chọn **độ khó riêng cho từng Bot (Dễ / TB / Khó)**.
   - **Tab Luật nâng cao:** Tùy chỉnh các luật phụ (Vòng 1 mới mua, Đấu giá, Mở rộng bàn cờ `40+4E`, Ngân hàng vô hạn/hữu hạn tự chỉnh quỹ gốc, Gửi lãi kép / Vay tăng bậc, Biến động thị trường 9 sự kiện, 6 công trình Cấp 5, Cổ phần đất 25%, Gỡ nợ 3 lượt, Quỹ Bãi Đậu Xe mặc định tắt, Giới hạn vòng, Đồng hồ lượt).
3. **Tiếp Tục Ván:** Tự hiện nổi bật khi trình duyệt có ván đấu đã lưu.
4. **Phòng Online:** Tạo phòng P2P lấy mã (vd: `SG8429`) hoặc nhập mã để vào phòng bạn bè.
5. **Thẻ Tự Chế:** Thêm ý tưởng Cơ Hội / Khí Vận riêng vào bộ bài.
6. **Hướng Dẫn & Bộ Luật:** Mở **Hướng dẫn nhanh 5 bước tương tác** hoặc **Sổ Tay Bộ Luật 11 chương** (nút `Bộ Luật` trên Header).

---

## 3. Chơi Online qua mã phòng (P2P)

1. Chọn tab **Phòng Online (P2P)** ở Sảnh chờ.
2. **Chủ phòng (Host):** Bấm **Tạo phòng Online mới**, gửi mã phòng (dạng `SG...`) cho bạn bè. Trước khi bấm Bắt đầu, Host có thể bấm **+ Bot** không giới hạn hoặc xóa Bot.
3. **Người chơi khác:** Nhập mã phòng và bấm **Vào**.
4. **Trong ván đấu Online:** Mọi thao tác của người chơi (tung xúc xắc, mua đất, bảo hiểm, ngân hàng, giao dịch, đấu giá, xây/bán nhà, chat) đều được đồng bộ P2P về Chủ phòng (Host) và cập nhật tức thì cho cả phòng. Nếu lỡ tải lại trang, Guest có thể nhập lại mã phòng bằng đúng tên cũ để nối lại ván đang chơi; nếu mất kết nối hẳn, Host thấy nút **Cho Bot chơi thay** ngay dưới thẻ của người đó.

---

## 4. Thao tác trong ván đấu

- **Tung xúc xắc:**
  - **Tung 2 viên:** Đổ cả 2 viên cùng lúc và di chuyển ngay.
  - **Tung từng viên:** Đổ viên 1 để xem trước 6 ô đích tiềm năng sáng lên trên bàn cờ, sau đó bấm **Tung viên 2** để di chuyển.
- **Quản lý tài sản:**
  - Dưới mỗi thẻ người chơi có **dải thẻ màu nhỏ** của từng ô đất đang giữ — bấm trực tiếp để mở sổ đỏ (xây/bán nhà, thế chấp/chuộc lại).
  - Bấm nút **Tài sản (N)** để mở bảng tổng hợp toàn bộ sổ đỏ, tổng tài sản và thao tác nhanh.
- **Bảo hiểm đất & Đấu giá:** Tính năng **Đấu giá** mặc định tắt tại Sảnh chờ (khi tắt bạn có nút **Mua** / **Bỏ qua**; khi bật sẽ ẩn nút **Bỏ qua** và không mua đất trống sẽ mở đấu giá từ 100K). Khi đã sở hữu tối thiểu 1 bất động sản, bấm vào ô đất trống (hoặc nút nhanh trên bàn cờ) để mua **Bảo hiểm đất** theo thời gian thực (`1p: 15%`, `2p: 35%`, `3p: 60%`, gia hạn tối đa `5p: 125%` giá đất). Mỗi người chỉ được bảo hiểm tối đa 1 ô và chỉ được bảo hiểm ô mới khi ô đó đã có chủ.
- **Mở thẻ Cơ Hội / Khí Vận (2 bước):** Lá bài xuất hiện úp mặt với logo Kline Space — bấm **Mở thẻ** (hoặc chạm vào thẻ) để lật 3D 180° xem nội dung rồi bấm **Thực hiện**. Khi Bot rút, thẻ tự lật và dừng một nhịp để bạn kịp đọc.
- **Giao dịch & Bảo lãnh ra tù:** Bấm **Giao dịch** để trao đổi tiền, đất chưa có nhà, Thẻ Ra Tù. Người bên ngoài chỉ được chủ động **đóng bảo lãnh 500K** khi đang đứng tại ô **Thăm Tù**; ngược lại, người đang ở tù có nút **Kêu gọi bảo lãnh** kèm điều kiện gửi tới bất kỳ người chơi hoặc Bot nào đang tự do.
- **Ngân hàng & Vay vốn:** Bấm nút **Ngân hàng** ở sidebar trái để **Gửi tiết kiệm** (mở sau khi hết vòng 1, nhận lãi mỗi vòng qua Xuất Phát), **Vay Ngân hàng** (cần ít nhất 1 bất động sản, tối đa `50%` giá đất, trần `10.000K`), hoặc gửi đề nghị **Vay người chơi** với lãi suất thỏa thuận `0%–25%/vòng`.
- **Bán Thẻ Ra Tù Miễn Phí:** Có thể bán nhanh cho Ngân hàng nhận `+500K` ngay trên thẻ người chơi hoặc trong bảng Tài sản.
- **Đầu hàng:** Bấm nút **Đầu hàng** ở cuối sidebar trái và xác nhận. Toàn bộ đất, nhà và Thẻ Ra Tù sẽ được trả về Ngân hàng để các người chơi còn lại tiếp tục.

---

## 5. Góc nhìn 3D, Chất lượng & Tiện ích

- **Full-Bleed 3D Diorama Sài Gòn:** Toàn bộ bàn cờ hiển thị bằng WebGL 3D thật (Three.js `r188` ESM) nổi giữa mặt sông Sài Gòn gợn sóng. Rê chuột qua ô đất 3D để xem thẻ thông tin nhanh (tên, quận, chủ sở hữu, số nhà, giá thuê); bấm trực tiếp lên ô để mở **Sổ Đỏ**.
- **5 góc nhìn mượt:** Chuyển trực tiếp ở cụm nút góc phải trên (`Iso`, `Trên cao`, `Gần`, `Theo dõi`, `Dạo phố`). Kéo chuột để xoay quanh đảo, cuộn chuột để zoom, bấm **Xoay** (90°) hoặc **Vừa khung**.
- **Dạo phố 3D (`WASD`):** Kéo chuột để xoay nhìn `360°`. Bấm **Bật WASD** để tự do dạo phố bằng `W A S D` hoặc phím mũi tên.
- **Chất lượng đồ họa (`3D: Cao` / `3D: Nhẹ`):** Nút ở góc phải trên giúp giảm tải bóng đổ & độ phân giải trên điện thoại / máy yếu (tự lưu tùy chọn).
- **Ban ngày / Phố đêm:** Mặc định mở **Saigon Daylight** (ban ngày nắng ấm). Bấm nút mặt trời/mặt trăng trên Header nổi để chuyển sang **Saigon Nightlife** (cửa sổ, landmark & đèn đường phát sáng).
- **Chat & Thả biểu cảm:** Bấm nút **Chat** ở góc phải trên để mở ngăn kéo trượt gọn bên phải mà không che bàn cờ.
- **Header nổi & Âm thanh:** Chuyển 3 nấc tốc độ hoạt ảnh (`0.5x` / `1x` / `2x`), bấm nút **Loa** để mở bảng chỉnh 3 thanh trượt (**Tổng / Nhạc nền / Hiệu ứng**) và tắt/bật từng kênh (khi bật nhạc nền, game **tự động trộn ngẫu nhiên 6 bản nhạc vui tươi**), chuyển **Ban ngày / Phố đêm**, và mở **Bộ Luật** bất cứ lúc nào.
