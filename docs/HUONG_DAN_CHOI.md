# Hướng Dẫn Chơi — Kline Monopoly

Tài liệu hướng dẫn từng bước để bắt đầu và sử dụng đầy đủ tính năng trong **Kline Monopoly** (thuộc hệ sinh thái **Kline Space**).

## Chơi trên điện thoại

- Khi mở ván ở màn hình dọc, camera theo quân của người đến lượt. Chọn **Toàn bàn** để quan sát tài sản và **Về quân** để quay lại lượt đang diễn ra.
- Kéo để xoay hoặc thu/phóng sẽ tạm ngừng camera tự bám; nút **Về quân** bật lại. Chạm một ô để đọc tên, giá và chủ sở hữu trong thẻ thông tin dưới bàn; chọn **Chi tiết** để mở sổ đất. **Về vị trí** bỏ ô đang xem và hiện lại vị trí quân đến lượt.
- Có thể xoay ngang giữa ván. Bàn nằm bên trái, thông tin và hành động nằm bên phải; ván và góc nhìn đã chọn được giữ lại.
- Với hơn bốn người, chọn **Người chơi (N)** để mở danh sách đầy đủ; danh sách thu gọn vẫn hiện người đến lượt. Chạm tên người chơi để xem sổ tài sản.
- Nút **⋯** mở ngân hàng, giao dịch, lưu ván và đầu hàng. Các hành động chỉ được phép theo luật và lượt của ván hiện tại; ví dụ luật yêu cầu đi hết vòng đầu vẫn ngăn mua đất ở vòng đầu.

---

## 1. Khởi chạy trò chơi

- **Chạy trên máy cục bộ / mạng LAN:** Double-click `run.bat` tại thư mục gốc. Trình duyệt tự mở `http://localhost:5173`. Điện thoại hoặc máy tính cùng Wi-Fi có thể truy cập theo dòng `LAN Wi-Fi` in trên cửa sổ terminal.
- **Chơi trên bản web (Vercel):** Mở đường dẫn đã triển khai từ kho mã nguồn (cấu hình sẵn trong `vercel.json` và `build-vercel.sh`).

---

## 2. Màn Hình Chính & Thiết Lập Ván Chơi

Màn hình chính là **Đảo Diorama 3D Sài Gòn** tràn toàn màn hình, có cụm nút chơi, thẻ hồ sơ ở góc trên-trái và thanh dock tiện ích phía dưới. Các chức năng chính gồm:
1. **Tủ Nhân Vật (hoặc thẻ Hồ Sơ góc trên-trái):** Nhập tên, chọn trong **12 nhân vật Sài Gòn + 8 VIP** gồm 4 Shinobi (`Naruto`, `Sasuke`, `Itachi`, `Minato`) và 4 Saiyan (`Goku`, `Vegeta`, `Gohan`, `Trunks`), cùng 12 màu hào quang. VIP có hiệu ứng riêng, không thay đổi luật chơi; xem danh sách tại [Bộ Luật, mục 13.2](LUAT_CHOI.md#132-nhân-vật-vip--hiệu-ứng-riêng).
2. **Chơi Ngay (khối Tạo Ván Mới — 2 tab):**
   - **Tab Thiết lập nhanh:** Chọn 1 trong 4 hình dáng bàn cờ (**Vuông**, **Chữ nhật ngang**, **Vòng tròn**, **Đường uốn lượn** — đảo 3D phía sau đổi trực tiếp), thêm/xóa Người hoặc Bot không giới hạn, chọn **chế độ riêng cho từng Bot (Dễ / TB / Khó / Tự do)**. Chế độ Tự do dùng các ngưỡng quyết định ngẫu nhiên.
   - **Tab Luật nâng cao:** Chọn Bộ Luật Mẫu hoặc tùy chỉnh các luật phụ (Vòng 1 mới mua, Đấu giá, Bảo hiểm đất, Mở rộng bàn cờ `40+4E`, Ngân hàng vô hạn/hữu hạn tự chỉnh quỹ gốc, Gửi lãi kép / Vay tăng bậc, Biến động thị trường 9 sự kiện, 6 công trình Cấp 5, Cổ phần đất 25%, Gỡ nợ 3 lượt, Quỹ Bãi Đậu Xe mặc định tắt, Giới hạn vòng, Đồng hồ lượt). P2 bổ sung xây/bán đều độc lập, tỷ lệ hoàn tiền công trình, lượt tù/ân xá, giá mở/bước đấu giá, gửi tiết kiệm vòng đầu và tỷ lệ thế chấp/phí chuộc. P3 bổ sung phí/thời lượng bảo hiểm, tỷ lệ/giá cổ phần, xác suất và trọng số/thời lượng từng sự kiện, hệ số tiền thuê/thuế và tỷ lệ hạn mức vay. Bộ Luật Mẫu thay đổi các mặc định; xem [Bộ Luật, mục 12](LUAT_CHOI.md#12-tùy-chọn-house-rules-bậttắt-tại-sảnh-chờ).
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
- **Bảo hiểm đất & Đấu giá:** Tính năng **Đấu giá** mặc định tắt tại Sảnh chờ (khi tắt bạn có nút **Mua** / **Bỏ qua**; khi bật sẽ ẩn nút **Bỏ qua** và không mua đất trống sẽ mở đấu giá theo giá mở/bước giá đã chọn, mặc định 100K/100K). **Bảo hiểm đất** mặc định bật: trong lượt của mình, bấm ô đất chưa có chủ để giữ chỗ theo thời gian thực. Không cần sở hữu sẵn bất động sản; cần qua vòng đầu nếu bật luật vòng 1, không âm nợ và đủ tiền trả phí. Có thể bảo hiểm nhiều ô đồng thời, nhưng phí mua/gia hạn tăng theo số ô khác đang bảo hiểm. Mỗi ô giữ tối đa 5 phút; hết giờ, hủy sớm hoặc được mua thì kết thúc bảo hiểm. Xem biểu phí và điều kiện tại [Bộ Luật, mục 5.1](LUAT_CHOI.md#51-mua-đất-bảo-hiểm-đất--đấu-giá).
- **Mở thẻ Cơ Hội / Khí Vận (2 bước):** Lá bài xuất hiện úp mặt với logo Kline Space — bấm **Mở thẻ** (hoặc chạm vào thẻ) để lật 3D 180° xem nội dung rồi bấm **Thực hiện**. Khi Bot rút, thẻ tự lật và dừng một nhịp để bạn kịp đọc.
- **Giao dịch & Bảo lãnh ra tù:** Bấm **Giao dịch** để trao đổi tiền, đất chưa có nhà, Thẻ Ra Tù. Người bên ngoài chỉ được chủ động **đóng bảo lãnh 500K** khi đang đứng tại ô **Thăm Tù**; ngược lại, người đang ở tù có nút **Kêu gọi bảo lãnh** kèm điều kiện gửi tới bất kỳ người chơi hoặc Bot nào đang tự do.
- **Ngân hàng & Vay vốn:** Bấm nút **Ngân hàng** trên thanh hành động dưới màn hình (Mobile: mở nút **⋯**) để **Gửi tiết kiệm** (mặc định mở sau vòng 1; có thể bật gửi ngay vòng đầu, nhận lãi mỗi vòng qua Xuất Phát), **Vay Ngân hàng** (cần ít nhất 1 bất động sản, tổng dư nợ theo tỷ lệ đã chọn (mặc định `50%` tổng giá gốc đất đang sở hữu), trần mặc định `10.000K`), hoặc gửi đề nghị **Vay người chơi** với lãi suất thỏa thuận `0%–25%/vòng`.
- **Bán Thẻ Ra Tù Miễn Phí:** Có thể bán nhanh cho Ngân hàng nhận `+500K` ngay trên thẻ người chơi hoặc trong bảng Tài sản.
- **Đầu hàng:** Bấm nút **Đầu hàng** trên thanh hành động dưới màn hình (Mobile: mở nút **⋯**) và xác nhận. Toàn bộ đất, nhà và Thẻ Ra Tù sẽ được trả về Ngân hàng để các người chơi còn lại tiếp tục.

---

## 5. Góc nhìn 3D, Chất lượng & Tiện ích

- **Full-Bleed 3D Diorama Sài Gòn:** Toàn bộ bàn cờ hiển thị bằng WebGL 3D thật (Three.js `r188` ESM) nổi giữa mặt sông Sài Gòn gợn sóng. Rê chuột qua ô đất 3D để xem thẻ thông tin nhanh (tên, quận, chủ sở hữu, số nhà, giá thuê); bấm trực tiếp lên ô để mở **Sổ Đỏ**.
- **5 góc nhìn mượt:** Chuyển trực tiếp ở cụm nút góc phải trên (`Iso`, `Trên cao`, `Gần`, `Theo dõi`, `Dạo phố`). Kéo chuột để xoay quanh đảo, cuộn chuột để zoom, bấm **Xoay** (90°) hoặc **Vừa khung**.
- **Dạo phố 3D (`WASD`):** Kéo chuột để xoay nhìn `360°`. Bấm **Bật WASD** để tự do dạo phố bằng `W A S D` hoặc phím mũi tên.
- **Chất lượng đồ họa (`3D: Cao` / `3D: Nhẹ`):** Nút ở góc phải trên giúp giảm tải bóng đổ & độ phân giải trên điện thoại / máy yếu (tự lưu tùy chọn).
- **Ban ngày / Phố đêm:** Mặc định mở **Saigon Daylight** (ban ngày nắng ấm). Bấm nút mặt trời/mặt trăng trên Header nổi để chuyển sang **Saigon Nightlife** (cửa sổ, landmark & đèn đường phát sáng).
- **Chat & Thả biểu cảm:** Bấm nút **Chat** ở góc phải trên để mở ngăn kéo trượt gọn bên phải mà không che bàn cờ.
- **Header nổi & Âm thanh:** Chuyển 3 nấc tốc độ hoạt ảnh (`0.5x` / `1x` / `2x`), bấm nút **Loa** để mở bảng chỉnh 3 thanh trượt (**Tổng / Nhạc nền / Hiệu ứng**) và tắt/bật từng kênh. Khi bật nhạc nền, game **tự chuyển ngẫu nhiên giữa 12 bản nhạc đa thể loại**, tránh lặp 3 bản vừa phát; nhạc được tổng hợp bằng Web Audio. Có thể chuyển **Ban ngày / Phố đêm** và mở **Bộ Luật** bất cứ lúc nào.
