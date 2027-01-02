# Bộ Luật Chính Thức: Kline Monopoly
*Một sản phẩm thuộc hệ sinh thái **Kline Space***

---

## 1. Hướng Dẫn Nhanh 3 Bước Cho Người Mới

1. **Tung Xúc Xắc & Di Chuyển:** Bấm **Tung Xúc Xắc** để di chuyển quanh các địa danh nổi tiếng TP. Hồ Chí Minh. Mỗi lần đi qua (hoặc dừng tại) ô **XUẤT PHÁT**, bạn nhận ngay **+2.000K** (2 triệu VNĐ).
2. **Mua Đất & Gom Trọn Bộ Màu:** Dừng ở ô đất trống, bạn có thể **Mua** để thu tiền thuê từ người chơi khác. Khi sở hữu **đủ tất cả các ô cùng màu**, tiền thuê tăng **gấp đôi** và bạn được phép **Xây Nhà / Khách Sạn** để tăng tiền thuê lên gấp nhiều lần.
3. **Giao Dịch & Giành Chiến Thắng:** Thương lượng **Giao dịch (Trade)** đất với người khác để hoàn thiện bộ màu, giữ đủ tiền mặt tránh phá sản. Người **cuối cùng còn trụ lại** (hoặc có **tổng tài sản lớn nhất** khi hết giới hạn vòng) là **Tỷ Phú Sài Gòn**!

---

## 2. Thiết Lập Ván Chơi & Tiền Tệ

- **Đơn vị tiền tệ:** Nghìn VNĐ (`K`), ví dụ `1.500K` = 1,5 triệu đồng.
- **Tiền khởi đầu:** Mỗi người chơi bắt đầu với **15.000K** (15 triệu VNĐ) tại ô **XUẤT PHÁT (Ô 0)**.
- **Ngân quỹ Ngân hàng:**
  - Mặc định cho 4 người chơi: tổng quỹ ban đầu **205.800K** (sau khi phát `60.000K` cho 4 người, còn lại **145.800K** dự trữ).
  - Khi thêm người chơi ($N > 4$): quỹ Ngân hàng tự động tăng thêm **+50.000K / mỗi người thêm** (đảm bảo đủ thanh khoản).
  - **Tùy chọn "Ngân hàng vô hạn tiền" (Mặc định BẬT):** Khi **BẬT**, Ngân hàng không bao giờ cạn tiền (tự phát hành thêm nếu cần). Khi **TẮT**, Ngân hàng vận hành theo đúng số dư thực tế (thu tiền mua đất/nhà/thuế vào quỹ, chi thưởng/thế chấp ra từ quỹ — nếu quỹ chạm `0K` sẽ chỉ chi tối đa số tiền hiện có cho đến khi có người nộp tiền lại vào Ngân hàng).
- **Số người chơi:** Mặc định **4 người** (tối thiểu 2 người, hỗ trợ thêm **không giới hạn** người chơi / Bot AI).
- **Chế độ chơi:**
  - **Chơi Offline (Local):** Nhiều người chơi trên cùng một máy (Pass & Play) hoặc đấu với Bot AI.
  - **Chơi Online (Room Code):** Tạo phòng lấy mã 6 ký tự (ví dụ `SG-8429`) và gửi cho bạn bè cùng tham gia thời gian thực. Chủ phòng (Host) có thể **thêm/xóa Bot AI với số lượng tùy ý** ngay trong Phòng Chờ Online (tổng số Người + Bot được tính để mở rộng bàn cờ), và có quyền bấm **Cho Bot chơi thay** nếu có người chơi thật thoát giữa ván.

---

### Thiết lập luật trước trận

- Offline và online dùng chung màn hình luật và bộ preset. Chỉ chủ phòng được chỉnh luật online; khách được xem cấu hình phòng.
- Phòng mới luôn bắt đầu từ phòng chờ, không giữ trạng thái trận cũ. Khách nhận lại toàn bộ luật khi vào phòng hoặc kết nối lại; khi trận bắt đầu, luật được lấy từ trạng thái do chủ phòng gửi và không đổi bởi dữ liệu phòng chờ đến muộn.
- Chủ phòng cần giữ thẻ trình duyệt đang chạy trận. Nếu khách tải lại trang, vào lại bằng mã phòng cũ trong cùng thẻ để trở về đúng người chơi; tên trùng nhau không dùng để xác định người nối lại. Kết nối lại tự động thử tối đa 3 lần khi gián đoạn.
- Chọn preset khôi phục **toàn bộ luật**, kể cả các con số đã chỉnh. Chỉnh tiếp sau khi chọn sẽ hiện **Tùy chỉnh**.
- **Tiền bảo lãnh tù** nhận số nguyên không âm, mặc định **500K**, dùng chung cho bảo lãnh, giá Ngân hàng mua lại Thẻ Ra Tù và giá trị thẻ khi tính tài sản. Các ví dụ 500K bên dưới dùng mức mặc định; trong ván đã chỉnh, áp dụng mức đã chọn.

## 3. Tùy Chọn: Bàn Cờ Mở Rộng Theo Số Người Chơi *(Dynamic Board Scaling)*

Khi bật tùy chọn này tại Sảnh chờ:
- **Từ 2 đến 4 người chơi:** Dùng bàn cờ chuẩn **40 ô** (`11×11`).
- **Từ người chơi thứ 5 trở đi ($N > 4$, đặt $E = N - 4$):**
  - Mỗi khi thêm **1 người chơi**, bàn cờ mở rộng thêm **+4 ô** (1 ô cho mỗi cạnh để bàn cờ luôn vuông vức: kích thước $(11+E)\times(11+E)$, tổng cộng $40 + 4E$ ô).
  - **4 ô tăng thêm cho mỗi người** gồm: **2 ô đất TP.HCM mới + 1 ô Cơ Hội + 1 ô Khí Vận** phân bổ đều 4 cạnh.
  - **Bộ bài Cơ Hội & Khí Vận** tự động tăng thêm số lượng thẻ tương ứng để tránh lặp bài.
  - **Quỹ nhà & khách sạn ngân hàng** tự động mở rộng (`32 + 8E` nhà, `12 + 3E` khách sạn) để không bị thiếu nhà khi đông người.
  - **Zoom / Kéo thả** dùng được với mọi số người chơi. Chọn góc **Theo dõi** để camera đi theo quân cờ của người đang trong lượt.
  - Khi tắt mở rộng bàn cờ, bàn vẫn giữ 40 ô; quỹ tiền và bộ thẻ vẫn tăng theo số người thực tế, còn số nhà/khách sạn giữ mức cơ bản.

---

## 4. Quy Tắc Xúc Xắc & Di Chuyển

- Mỗi lượt, người chơi sử dụng **2 viên xúc xắc 6 mặt** và được tự do chọn **1 trong 2 cách tung**:
  - **Tung 2 Viên Cùng Lúc:** Đổ cả 2 viên ngay lập tức, cộng tổng và di chuyển quân cờ theo chiều kim đồng hồ.
  - **Tung Lần Lượt Từng Viên:**
    1. Bấm **Tung Viên 1** $\rightarrow$ hiện kết quả viên 1 (quân cờ chưa di chuyển, bàn cờ tự động **sáng nhẹ 6 ô đích tiềm năng** bạn có thể đáp xuống).
    2. Bấm **Tung Viên 2** $\rightarrow$ hiện kết quả viên 2, cộng tổng 2 viên rồi quân cờ di chuyển 1 mạch và áp dụng luật Đổ Đôi như bình thường.
- **Đổ Đôi (2 viên cùng số):** Sau khi xử lý xong ô vừa đến, bạn được **tặng thêm 1 lượt tung xúc xắc** nữa.
- **Đổ Đôi 3 Lần Liên Tiếp:** Bị coi là "vượt tốc độ" — hủy lượt đi thứ 3 và phải **Vào Trại Giam** ngay lập tức (không nhận thưởng qua ô Xuất Phát).
- **Qua Ô Xuất Phát:** Bất cứ khi nào đi ngang qua hoặc dừng đúng ô `0`, nhận **+2.000K** (trừ trường hợp bị đưa thẳng vào tù).

---

## 5. Mua Đất, Tiền Thuê & Đấu Giá

### 5.1. Mua Đất, Bảo Hiểm Đất & Đấu Giá
- **Luật đi hết vòng đầu mới được mua *(Mặc định BẬT — có thể tắt tại Sảnh chờ)*:** Người chơi phải đi qua ô **XUẤT PHÁT** ít nhất 1 lần (`LapsCompleted >= 1`) mới được mua bất động sản, mua bảo hiểm đất hoặc tham gia đấu giá.
- **Đấu Giá *(Mặc định TẮT — có thể bật tại Sảnh chờ)*:**
  - Khi **TẮT (mặc định):** Người chơi dừng vào ô đất trống có thể chọn **Mua** hoặc **Bỏ qua** (ô đất vẫn để trống, không đấu giá).
  - Khi **BẬT:** Nút **Bỏ qua** được ẩn; nếu từ chối mua hoặc không đủ tiền, ô đất lập tức mở **Đấu Giá Công Khai** theo giá mở/bước tối thiểu đã chọn (mặc định `100K`/`100K`).
- **Bảo Hiểm Đất *(mặc định BẬT · theo thời gian thực · không giới hạn số ô)*:**
  - Có thể bật/tắt tại thiết lập ván (`EnableLandInsurance`). Trong lượt của mình, người chơi chưa phá sản được mua/gia hạn bảo hiểm cho ô bất động sản **chưa có chủ** và **không đang được người khác bảo hiểm**. Không yêu cầu sở hữu sẵn bất động sản; cần qua vòng đầu (nếu bật luật vòng 1), không âm nợ và đủ tiền trả phí.
  - Biểu phí cơ sở lũy tiến: **1 phút = 15%**, **2 phút = 35%**, **3 phút = 60%**, **4 phút = 90%**, **5 phút = 125%** giá đất (không hoàn lại). Thời gian còn lại trên mỗi ô không được vượt **5 phút**.
  - Khi gia hạn, thời gian còn lại được **làm tròn lên theo phút** để tính phí; chỉ thu chênh lệch giữa hai mức lũy tiến. Ví dụ còn 90 giây được tính là 2 phút; gia hạn 1 phút tính phí cơ sở `60% − 35% = 25%` giá đất và cộng 60 giây vào thời gian thực còn lại.
  - Các mức phí/thời lượng dưới đây là mặc định; P3 cho chỉnh phí phút đầu, bước tăng, phụ phí số ô và giới hạn thời gian.
  - **Không giới hạn số lượng ô bảo hiểm đồng thời**. Phí cả mua mới lẫn gia hạn nhân hệ số **`×(1 + 0,5 × số ô khác đang bảo hiểm)`**, không tính ô đang thao tác (ô đầu: `×1,0`; ô thứ hai: `×1,5`; ô thứ ba: `×2,0`...). Khi có sự kiện *Khủng hoảng thanh khoản*, phí được giảm thêm `20%`; số tiền cuối cùng làm tròn đến đơn vị `K`.
  - Khi còn thời gian bảo hiểm, người khác không thể mua hay đấu giá ô đất đó; người bảo hiểm vẫn phải dừng vào ô để mua theo luật thông thường. Hết giờ, bấm **Hủy bảo hiểm sớm** (không hoàn phí), hoặc ô được mua sẽ giải phóng bảo hiểm. Số ô dùng tính hệ số phí được cập nhật cho lần mua/gia hạn tiếp theo.

### 5.2. Tính Tiền Thuê (Rent)
Khi dừng vào ô đã có chủ (và không bị thế chấp):
- **Đất thường (8 nhóm màu):**
  - Chưa đủ bộ màu: trả theo mức tiền thuê cơ bản.
  - Chủ đất sở hữu **trọn bộ màu** (chưa xây nhà và không có ô nào trong bộ bị thế chấp): tiền thuê **gấp đôi (×2)**.
  - Có nhà (1–4 căn) hoặc Khách sạn: trả theo bảng giá trên sổ đỏ.
- **Hệ thống Giao Thông (4 ô: Bến Xe Miền Tây, Bến Xe Miền Đông Mới, Ga Metro Bến Thành, Sân Bay Tân Sơn Nhất):** Chỉ đếm các trạm cùng chủ **chưa thế chấp**.
  - Chủ đất sở hữu 1 / 2 / 3 / 4 trạm $\rightarrow$ tiền thuê lần lượt là **250K / 500K / 1.000K / 2.000K**.
- **Tiện Ích (2 ô: Điện Lực EVNHCMC & Cấp Nước SAWACO):** Chỉ đếm các công ty cùng chủ **chưa thế chấp**.
  - Chủ sở hữu 1 công ty: tiền thuê $= 40\text{K} \times \text{tổng 2 xúc xắc}$.
  - Chủ sở hữu cả 2 công ty: tiền thuê $= 100\text{K} \times \text{tổng 2 xúc xắc}$.

---

## 6. Xây Nhà & Khách Sạn

- **Điều kiện:** Bạn phải sở hữu **trọn bộ tất cả các ô cùng màu** và **không có ô nào trong bộ đang bị thế chấp**.
- **Luật Xây Đều (EnableEvenBuilding, mặc định BẬT):** Khi bật, phải xây rải đều trên các ô cùng màu — số nhà giữa 2 ô bất kỳ trong cùng nhóm màu không được chênh nhau quá **1 căn**.
- **Nguồn cung độc lập:** Hai công tắc **Nhà vô hạn** (UnlimitedHouses) và **Khách sạn / công trình cấp 5 vô hạn** (UnlimitedHotels) mặc định TẮT ở cả ba preset. Kho hữu hạn tự tính theo mục 3, không nhập số lượng riêng. Sáu loại cấp 5 dùng chung nguồn cung cấp 5. Vô hạn không bỏ yêu cầu trọn bộ màu, các luật xây/bán đều đang bật và giới hạn cấp 5 mỗi ô. HUD hiển thị ∞ cho loại vô hạn.
- **Nâng cấp Cấp 5:** Khi ô cần nâng có 4 nhà và (nếu bật xây đều) mọi ô khác trong nhóm đều có **ít nhất 4 nhà** (có thể đã lên cấp 5), đổi 4 nhà trên ô đó + trả phí xây hiệu dụng để lên **Khách Sạn** hoặc chọn một trong 6 loại công trình nếu bật luật Cấp 5 (xem mục 14.2). Cần còn công trình trong quỹ khách sạn nếu nguồn cung cấp 5 hữu hạn.
- **Bán lại nhà/khách sạn:** Trong lượt, tuân theo công tắc **Bán đều** (EnableEvenSelling, mặc định BẬT). Nhận tỷ lệ `BuildingRefundPercent` (mặc định **50%**) của **giá xây cơ sở `HouseCost` mỗi cấp**, không tính biến động phí xây do sự kiện. Hạ cấp 5 về 4 nhà cần ít nhất 4 nhà trong kho nếu nguồn cung nhà hữu hạn; tiền thực nhận phụ thuộc số dư ngân hàng nếu dùng quỹ hữu hạn.

---

## 7. Thế Chấp & Chuộc Lại

- Chỉ được thế chấp ô đất khi **toàn bộ nhóm màu đó không còn nhà/khách sạn** (phải bán nhà trước).
- **Thế chấp:** Nhận `MortgagePercent` (mặc định **50%**) giá gốc của ô đất từ ngân hàng, làm tròn xuống. Tiền thực nhận phụ thuộc quỹ hữu hạn; giá trị tài sản đất thế chấp dùng cùng tỷ lệ này.
- **Trong khi thế chấp:** Không được thu tiền thuê khi người khác dừng vào ô này (vẫn tính là sở hữu để xét trọn bộ màu, nhưng không được xây nhà).
- **Chuộc lại:** Trả gốc thế chấp cộng `MortgageInterestPercent` (mặc định **10%**) trên gốc thế chấp; phần phí làm tròn lên. Với mặc định, tương đương **55% giá gốc** ở các ô hiện có. *Khủng hoảng thanh khoản* miễn phần phí. Ví dụ đất 1.000K, thế chấp 60%, phí 20%: nhận 600K và chuộc 720K.

---

## 8. Giao Dịch Giữa Người Chơi (Trade)

- **Điều khoản giao dịch nâng cao** (EnableAdvancedTrades): Bật/tắt giảm hoặc miễn thuê, trả sau Xuất Phát, bảo lãnh và chuyển cổ phần. Khi tắt vẫn giao dịch tiền, đất và Thẻ Ra Tù. Chuyển cổ phần còn yêu cầu bật cơ chế cổ phần. Engine kiểm tra luật khi đề nghị và chấp nhận, kể cả qua lệnh online và Bot.

- Trong lượt của mình (trước hoặc sau khi tung xúc xắc), người chơi có thể gửi đề nghị **Giao Dịch** với bất kỳ người chơi nào khác.
- Vật phẩm và điều kiện có thể trao đổi:
  - **Tiền mặt**, **Sổ đỏ bất động sản** (nhóm màu đó chưa có nhà/khách sạn) và **Thẻ Ra Tù Miễn Phí**.
  - **Ưu đãi tiền thuê (Giảm giá / Miễn thuê):** Cam kết giảm `25%`, `50%` hoặc `100%` (Miễn thuê) tiền thuê cho đối tác trong `1 / 2 / 3 / 5` lần dừng trúng bất kỳ ô đất nào của mình. Nếu có nhiều hợp đồng với cùng 1 chủ đất, hệ thống ưu tiên dùng **mức giảm cao nhất trước**; nếu đồng thời giữ **Cổ phần 25%** trên ô đó thì giảm nối tiếp trên phần thuê còn lại.
  - **Trả sau khi qua Xuất Phát (`0..5.000K`):** Tự động trích tiền chuyển cho đối tác ở lần kế tiếp đi qua ô Xuất Phát.
  - **Chuyển nhượng Cổ phần 25%:** Chuyển suất cổ phần đang nắm giữ cho người chơi khác; nếu trả lại đúng chủ đất thì tự động xóa cổ đông, khôi phục 100% quyền sở hữu.
  - **Trả giá lại (Counter-offer):** Khi nhận đề nghị giao dịch, có thể bấm **Trả giá lại** để hủy đề nghị cũ và mở sẵn form đảo chiều nhằm thương lượng tiếp.
- Đề nghị không được để trống hoặc chỉ trao đổi tiền mặt; cần có ít nhất một điều kiện khác như đất, thẻ, bảo lãnh, ưu đãi thuê, trả sau hoặc cổ phần.
- **Bot AI:** Định giá đủ cả Ưu đãi tiền thuê, Trả sau và Cổ phần 25%; biết **Trả giá lại** khi nhận kèo hơi lỗ từ người chơi; chủ động **kêu gọi bảo lãnh** (từ lượt 2 trong tù) và đề nghị mua ô chốt bộ màu (tối đa 1 kèo/lượt, cooldown 3 vòng nếu bị từ chối).
- Nếu giao dịch một ô đất đang bị thế chấp, người nhận giữ nguyên trạng thái thế chấp của ô đất đó.

---

## 9. Thẻ Cơ Hội & Khí Vận

- Khi dừng vào ô **Cơ Hội** hoặc **Khí Vận**, bạn rút lá trên cùng của bộ bài tương ứng và thực hiện ngay hiệu ứng.
- **Bộ 48+ lá bài đời sống Sài Gòn đa dạng** (tự mở rộng thêm khi đông người), gồm các nhóm tình huống đặc sắc:
  - **Di chuyển & Giao thông:** Đi Metro số 1 bay thẳng tới Trạm Giao Thông gần nhất, Kẹt xe Ngã Tư Hàng Xanh lùi 3 ô, Dạo Phố Đi Bộ Nguyễn Huệ / Landmark 81 / Chợ Bến Thành, Về thẳng ô Xuất Phát (+2.000K)...
  - **Kinh tế & Tài lộc:** Trúng số Kiến Thiết TP.HCM, Thưởng Tết, Cổ tức kinh doanh, Lợi nhuận cho thuê mặt bằng...
  - **Tương tác mọi người:** Mở quán Cà phê Bệt đông khách / Tiệc sinh nhật (mỗi người chơi khác gửi tặng tiền cho bạn), hoặc Đắc cử Chủ tịch khu phố (mời cà phê mỗi người chơi khác)...
  - **Sự cố & Bảo trì:** Triều cường Nguyễn Hữu Cảnh / Sửa chữa nâng cấp cơ sở vật chất (nộp phí theo số nhà & khách sạn đang sở hữu), Phạt vi phạm giao thông, Đóng thuế bổ sung...
- **Quy tắc riêng cho Thẻ Ra Tù Miễn Phí:**
  - Được giữ lại trên tay để dùng khi ở Trại Giam (ra tù miễn phí không tốn 500K).
  - **Có thể bán theo 2 cách:**
    1. **Bán nhanh lại cho Ngân hàng:** Nhận ngay **500K** tiền mặt (dùng được bất cứ lúc nào trong lượt hoặc khi đang xử lý nợ); thẻ được trả về cuối bộ bài tương ứng.
    2. **Bán / Trao đổi với người chơi khác:** Tự do thỏa thuận giá tiền hoặc đổi lấy bất động sản qua mục **Giao Dịch (Trade)**.

---

## 10. Trại Giam (Jail)

Các ví dụ dưới đây dùng mặc định bảo lãnh 500K, bắt buộc đóng từ lượt 3 và ân xá lượt 5. Có thể chỉnh cả ba trước trận; mốc ân xá không sớm hơn mốc đóng tiền.

### 3 Cách Vào Tù
1. Dừng đúng ô **VÀO TÙ!** (góc trên-phải).
2. Rút phải thẻ **Cơ Hội / Khí Vận** có lệnh vào tù.
3. Tung xúc xắc **đổ đôi 3 lần liên tiếp** trong cùng một lượt.

*(Lưu ý: Nếu di chuyển bình thường và dừng ở ô Trại Giam thì chỉ là **Thăm Tù** — hoàn toàn miễn phí!)*

### 3 Cách Ra Tù Chủ Động (không cho phép tự đóng 500K đầu lượt)
1. **Dùng Thẻ Ra Tù Miễn Phí** trước khi tung xúc xắc.
2. **Thử vận may đổ đôi:** Nếu đổ đôi sẽ được ra tù và đi ngay theo số xúc xắc đó (không được thưởng thêm lượt).
3. **Bảo Lãnh Ra Tù 2 Chiều (500K):**
   - **Chủ động bảo lãnh từ bên ngoài:** Chỉ được phép gửi đề nghị đóng `500K` bảo lãnh khi chính người bảo lãnh đang **đứng tại ô Thăm Tù** (`Position == JailIndex && !InJail`). Có thể bảo lãnh miễn phí hoặc kèm điều kiện trao đổi đất/tiền.
   - **Kêu gọi bảo lãnh từ người đang ở tù:** Người đang trong Trại Giam được quyền bấm **Kêu gọi bảo lãnh** gửi tới **bất kỳ người chơi hoặc Bot nào đang tự do** (không cần họ đứng ở ô Thăm Tù). Mọi điều kiện đi kèm (tiền/đất/thẻ) **chỉ thuộc về quyền lợi của người bảo lãnh** — người ở tù không được đòi thêm quyền lợi nào ngoài việc được đóng `500K` ra tù ngay.

### Quy Tắc Khi Không Đủ 500K Để Ra Tù & Ân Xá Lượt 5
- Nếu qua **3 lượt** vẫn không đổ đôi:
  - **Trường hợp đủ 500K:** Từ lượt thứ 3 trở đi, nếu không đổ đôi mà đủ `500K`, bắt buộc đóng tiền và di chuyển theo xúc xắc lượt đó.
  - **Trường hợp KHÔNG đủ 500K:** Người chơi **không bị ép ghi nợ hay phá sản** mà tiếp tục ở lại tù lượt 4 và lượt 5 (vẫn được thử đổ đôi mỗi lượt, thu tiền thuê đất, bán tài sản hoặc nhận bảo lãnh từ người chơi khác).
- **Ân Xá Lượt Thứ 5:** Nếu đến **lượt thứ 5** trong tù mà vẫn không đủ `500K` và chưa đổ đôi, người chơi được **Ân Xá Ra Tù Miễn Phí (0K)** và di chuyển ngay theo xúc xắc lượt thứ 5!

*(Trong khi ở tù, bạn vẫn được thu tiền thuê, xây nhà, thế chấp, đấu giá và giao dịch bình thường.)*

---

## 11. Nợ, Cơ Chế Gỡ Nợ & Phá Sản

### 11.1. Cơ Chế Gỡ Nợ 3 Lượt *(Mặc định BẬT — có thể tắt tại Sảnh chờ)*
- Khi bạn phải trả một khoản tiền lớn hơn số tiền mặt hiện có, bạn **không bị phá sản ngay lập tức** mà chuyển sang trạng thái **Đang Ghi Nợ (Số Dư Âm)**:
  - Chủ nợ (người chơi khác hoặc Ngân hàng) vẫn nhận đủ tiền; số dư của bạn chuyển sang số âm (hạn mức nợ tối đa **-5.000K**).
  - Bạn có **3 lượt liên tiếp để gỡ nợ** (đưa số dư về $\ge 0\text{K}$) bằng mọi cách hợp lệ: đi qua ô Xuất Phát (`+2.000K`), thu tiền thuê từ bất động sản, rút thẻ thưởng, **bán Thẻ Ra Tù Miễn Phí (+500K)**, bán nhà/khách sạn, thế chấp đất hoặc giao dịch. Thời hạn giảm khi kết thúc lượt chính; lượt tung thêm do đổ đôi không trừ thời hạn gỡ nợ.
  - **Hạn chế khi đang âm tiền:** Không được mua ô đất mới, không được tham gia đấu giá và không được xây thêm nhà/khách sạn.
  - Ngay khi số dư quay về $\ge 0\text{K}$, trạng thái nợ lập tức được xóa bỏ!
- **Khi nào bị Phá Sản?**
  - Hết **3 lượt gỡ nợ** mà số dư vẫn $< 0\text{K}$, **HOẶC**
  - Số dư tụt dưới **-5.000K** thì chủ lượt chuyển sang **Xử lý nợ** để huy động tiền về ít nhất `-5.000K`. Nếu chưa đạt ngưỡng mà kết thúc lượt hoặc bấm **Phá sản**, người chơi rời ván.

### 11.2. Xử Lý Tài Sản Khi Phá Sản
- Khi chính thức **Phá Sản**, bạn rời khỏi ván đấu:
  - Nhà/khách sạn được gỡ bỏ và hoàn về quỹ xây dựng trước khi chuyển quyền đất. Tiết kiệm và dư nợ Ngân hàng được xóa; các khoản vay P2P, ưu đãi thuê và trả sau liên quan bị hủy; bảo hiểm đất của người phá sản được giải phóng.
  - **Nợ người chơi khác:** Toàn bộ tiền mặt còn lại (nếu có), Thẻ Ra Tù Miễn Phí và sổ đỏ của bạn được chuyển sang cho chủ nợ gần nhất.
  - **Nợ Ngân hàng (thuế / thẻ phạt):** Toàn bộ sổ đỏ của bạn được trả về ngân hàng (xóa thế chấp) để người chơi khác mua/đấu giá lại.
- *(Nếu tắt Gỡ Nợ, số dư âm đưa chủ lượt vào Xử lý nợ với ngưỡng cần đạt là `0K`; phải huy động đủ tiền trong lượt. Kết thúc lượt khi chưa trả đủ hoặc bấm Phá sản sẽ rời ván.)*

### 11.3. Đầu Hàng (Surrender)
- Người chơi có thể chủ động bấm **Đầu hàng** (có bước xác nhận) bất cứ lúc nào trong lượt của mình.
- Khi đầu hàng: toàn bộ nhà/khách sạn được hoàn về quỹ Ngân hàng, trạng thái thế chấp bị xóa, **tất cả đất và Thẻ Ra Tù được trả về Ngân hàng** để các người chơi còn lại tiếp tục mua/đấu giá công bằng. Nếu chỉ còn 1 người chơi trụ lại, người đó chiến thắng ngay.

---

## 12. Tùy Chọn House Rules (Bật/Tắt Tại Sảnh Chờ)

1. **Quỹ Bãi Đậu Xe Miễn Phí (Free Parking Jackpot — Mặc định TẮT):**
   - Khi **BẬT:** Mọi khoản tiền Thuế và tiền phạt nộp Ngân hàng sẽ được gom vào **Quỹ Bãi Đậu Xe**. Người nào dừng đúng ô **Bãi Đậu Xe Miễn Phí** sẽ hốt trọn quỹ thưởng!
   - Khi **TẮT:** Ô Bãi Đậu Xe chỉ là ô nghỉ ngơi an toàn theo đúng luật Monopoly cổ điển.
2. **Chế Độ Giới Hạn Số Vòng (ví dụ 30 / 50 vòng):**
   - Khi **BẬT:** Sau khi hoàn tất số vòng quy định, ván kết thúc lúc chuyển sang vòng kế tiếp. Người chưa phá sản có **Tổng Tài Sản** cao nhất theo `MonopolyEngine.CalculateNetWorth()` thắng: `Tiền mặt + Tiết kiệm − Dư nợ Ngân hàng + Giá trị đất sở hữu + Giá trị cấp xây dựng + Giá trị Thẻ Ra Tù + Gốc cho người khác vay − Gốc vay người khác`. Đất chưa thế chấp tính giá gốc, đất thế chấp tính giá thế chấp theo tỷ lệ đã chọn (mặc định 50%); giá trị cấp xây dựng bằng `Houses × HouseCost` (cấp 5 tính 5 lần giá xây cơ sở); mỗi Thẻ Ra Tù tính bằng tiền bảo lãnh (mặc định 500K). Công thức hiện không định giá riêng cổ phần 25%, ưu đãi thuê hay hợp đồng trả sau.
   - Khi **TẮT:** Chơi theo luật sinh tồn cổ điển đến khi chỉ còn **1 người duy nhất** chưa phá sản.
3. **Cơ Chế Gỡ Nợ 3 Lượt (Mặc định BẬT):**
   - Cho phép người chơi âm tiền tối đa `-5.000K` và có 3 lượt để gỡ về $\ge 0\text{K}$ trước khi phá sản (xem Mục 11). Có thể tắt để chơi luật phá sản tức thì cổ điển.
4. **Ngân Hàng Vô Hạn Tiền (Mặc định BẬT):**
   - Khi **BẬT:** Ngân hàng không bao giờ hết tiền.
   - **Khi TẮT:** Ngân hàng dùng quỹ hữu hạn (chủ phòng tự chỉnh **Quỹ Ngân hàng gốc**, mặc định `205.800K` cho 4 người, tối thiểu `50.000K`, tự tăng `+50.000K` mỗi người thêm) hiển thị trực tiếp trên giao diện.
5. **Hệ Thống Ngân Hàng (Gửi Tiết Kiệm, Vay Ngân Hàng & Vay P2P):**
   - **Gửi tiết kiệm:** Mặc định phải đi hết vòng đầu (`LapsCompleted >= 1`) mới được gửi; bật `AllowFirstLapDeposits` để gửi ngay vòng đầu; rút trong lượt; nếu ngân hàng hữu hạn thiếu tiền thì chỉ trả phần còn đủ và chỉ trừ số thực nhận khỏi sổ gửi. Phần chưa rút được giữ nguyên; khi ngân hàng hết tiền, tiền gửi không đổi; nhận lãi suất quy định (`3% / 5% / 8%`, mặc định `5%/vòng`) mỗi khi qua ô Xuất Phát.
   - **Vay Ngân hàng:** Phải sở hữu ít nhất 1 bất động sản; hạn mức theo tỷ lệ đã chọn (mặc định `50%` tổng giá gốc đất, trần `10.000K`); lãi vay quy định (`8% / 10% / 15%`, mặc định `10%/vòng`) tự trừ khi qua ô Xuất Phát; được trả gốc hoặc tất toán bất cứ lúc nào.
   - **Vay giữa người chơi (P2P Loan):** Có công tắc riêng EnablePlayerLoans, độc lập với gửi/vay Ngân hàng. Khi bật, thỏa thuận số tiền và lãi suất `0%–25%/vòng`; khi người cho vay đồng ý, lãi tự động chuyển cho chủ nợ mỗi lần người vay qua ô Xuất Phát; có thể trả gốc bất cứ lúc nào trong bảng Ngân hàng.

**Các lựa chọn P2** có ở cả tạo ván offline và sảnh online. Mọi preset đặt lại các giá trị dưới đây; cấu hình cũ thiếu trường mới cũng nhận các mặc định này.

| Lựa chọn | Mặc định / giới hạn |
|---|---|
| Xây đều / bán đều | Hai công tắc độc lập, đều BẬT; tắt chỉ bỏ thứ tự xây/bán trong bộ màu. |
| Hoàn tiền bán công trình | 50%; cho nhập 0–100% giá xây cơ sở mỗi cấp. |
| Lượt bắt buộc đóng bảo lãnh / ân xá | 3 / 5, cho nhập 1–100; mốc ân xá tự nâng để không sớm hơn mốc đóng tiền. Đổ đôi được xét trước; đủ tiền vẫn đóng bảo lãnh tại mốc ân xá. |
| Giá mở đấu giá / bước giá tối thiểu | 100K / 100K; mỗi giá trị 1–1.000.000K. Chỉ hiện khi bật đấu giá. Được tăng nhiều hơn bước tối thiểu. |
| Gửi tiết kiệm ngay vòng đầu | TẮT; bật cho gửi trước lần đầu qua Xuất Phát, độc lập luật mua đất vòng đầu. Chỉ có tác dụng khi bật Ngân hàng. |
| Tỷ lệ thế chấp / phí chuộc | 50% / 10%; mỗi giá trị 0–100%, phí chuộc tính trên gốc thế chấp. |

**Các lựa chọn P3** dùng chung offline/online, được lưu trong JSON và đặt lại đầy đủ khi chọn preset:

| Nhóm | Tham số và mặc định |
|---|---|
| Bảo hiểm | Phút đầu 15% giá đất (1–100%); mỗi phút tiếp theo tăng 5 điểm % (0–100); phụ phí mỗi ô khác 50% (0–200%); thời gian còn lại tối đa 5 phút (1–5). Phí lũy tiến = `phí đầu × m + bước × m × (m−1) / 2`. Gia hạn thu phần chênh, số phút còn lại làm tròn lên; Khủng hoảng thanh khoản vẫn giảm 20%. |
| Cổ phần | Một suất mỗi ô; tỷ lệ cổ tức/giảm thuê 25%; giá mua 40%, giá khi Siết tín dụng 35%, mua lại 50% giá gốc đất. Mỗi tỷ lệ cho chỉnh 1–100%. |
| Thị trường | Xác suất xuất hiện 35% (0–100%). Mỗi loại có trọng số 0–100 và thời lượng 1–3.600 giây. Khi xuất hiện, xác suất chọn loại = trọng số / tổng trọng số. Trọng số 0 loại bỏ riêng loại đó; tất cả bằng 0 luôn bình ổn. Mặc định trọng số 6/6/6/5/4/3/2,5/1,5/1 và thời lượng như mục 14.1. |
| Tiền thuê | Hệ số 100% (0–300%), áp dụng cho đất/trạm/tiện ích sau sự kiện và trước ưu đãi thuê/cổ phần. Bảng thuê trong sổ đỏ là cơ sở; thuê hiện tại hiển thị riêng. |
| Thuế | Hệ số thuế ô bàn cờ 100% (0–300%). Không thay đổi tiền phạt, bảo trì hoặc phí trên thẻ bài. Quỹ Bãi Đậu Xe nhận đúng số thuế thực thu; bàn 3D hiện mức đã chỉnh, kể cả 0K. |
| Hạn mức vay | 50% tổng giá gốc đất đang sở hữu (0–100%), vẫn chịu trần vay tuyệt đối. Giá trị 0 không cho vay mới. |

Giá mua/mua lại cổ phần và tiền thuê cuối cùng làm tròn đến K như trước; chia cổ tức không làm tăng tổng tiền thuê. Các tùy chọn chỉ có tác dụng khi bật cơ chế tương ứng. Không thay đổi cường độ hiệu ứng của chín sự kiện hoặc sáu công trình cấp 5 trong đợt này.

**Bộ Luật Mẫu** được tạo đầy đủ từ GameRulePresets, khôi phục toàn bộ cấu hình khi chọn; trạng thái mặc định mô tả ở các mục trên là cấu hình ban đầu, không áp dụng cho mọi mẫu:

| Mẫu | Các thay đổi chính |
|---|---|
| Sài Gòn Pro (`pro`) | Bật vay giữa người chơi, giao dịch nâng cao, vòng đầu mới mua, mở rộng bàn cờ, bảo hiểm, ngân hàng, gỡ nợ, vĩ mô, Cấp 5, cổ phần và lãi vay tăng bậc; tắt đấu giá và quỹ Bãi Đậu Xe; không giới hạn vòng/đồng hồ lượt. |
| Cổ điển thuần (`classic`) | Bật đấu giá; tắt quỹ Bãi Đậu Xe, vay giữa người chơi, giao dịch nâng cao, vòng đầu mới mua, mở rộng bàn cờ, bảo hiểm, ngân hàng, gỡ nợ, vĩ mô, Cấp 5, cổ phần và lãi vay tăng bậc; không giới hạn vòng/đồng hồ lượt. |
| Siêu tốc 20 vòng (`blitz`) | Bật vay giữa người chơi, giao dịch nâng cao, mở rộng bàn cờ, bảo hiểm, ngân hàng, gỡ nợ, vĩ mô, Cấp 5, cổ phần, lãi vay tăng bậc và quỹ Bãi Đậu Xe; tắt vòng đầu mới mua và đấu giá; giới hạn 20 vòng, 30 giây/lượt. |


---

## 13. Bàn Cờ 4 Hình Dáng, Nhân Vật VIP & Đồng Bộ 3D

### 13.1. Bốn Hình Dáng Bàn Cờ
Ngay tại khối **Tạo Ván Mới** trên Màn hình chính, người chơi chọn 1 trong 4 hình dáng bàn cờ (đảo 3D Sài Gòn phía sau biến đổi trực tiếp):
1. **Hình vuông:** Bố cục 4 cạnh cổ điển.
2. **Chữ nhật ngang:** Tối ưu tỷ lệ màn hình rộng `16:9`.
3. **Vòng tròn (Elip):** Khép kín mềm mại với đường nối liền mạch.
4. **Đường uốn lượn:** 4 cánh lượn sóng hữu cơ quanh quảng trường trung tâm.

### 13.2. Nhân Vật VIP & Hiệu Ứng Riêng
Ngoài **12 nhân vật Sài Gòn**, **Tủ Nhân Vật** có **8 VIP**, chia thành hai nhóm **Shinobi** và **Saiyan**, mỗi nhóm 4 nhân vật (tổng cộng **20 nhân vật**). Danh mục và tên hiệu ứng được khai báo trong `CharacterSkinCatalog` tại `src/MonopolyVN.Core/Models/CharacterSkin.cs`.

**Shinobi VIP:**

| Nhân vật VIP | Di chuyển | Nhận tiền | Rút thẻ |
|---|---|---|---|
| **Naruto** | Chạy Ninja | Ảnh Phân Thân | Rasengan |
| **Sasuke** | Chạy Ninja | Hỏa Độn | Chidori |
| **Itachi** | Đàn Quạ | Hỏa Độn | Sharingan |
| **Minato** | Phi Lôi Thần Thuật | Triệu Hồi Cóc | Rasengan |

**Saiyan VIP:** Có hiệu ứng riêng cho thẻ Khí Vận (`CardSkill`) và Cơ Hội (`ChanceSkill`).

| Nhân vật VIP | Di chuyển | Nhận tiền | Thẻ Khí Vận | Thẻ Cơ Hội |
|---|---|---|---|---|
| **Goku** | SSJ1 Cân Đẩu Vân | SSJ2 Kamehameha | SSJ Blue Genkidama | SSJ God Dragon Fist |
| **Vegeta** | SSJ1 Bay | SSJ2 Final Flash | SSJ Blue Final Explosion | SSJ God Galick Gun |
| **Gohan** | SSJ1 Bay | Great Saiyaman Kamehameha | Mystic Masenko | Beast Makankosappo |
| **Trunks** | SSJ1 Bay | SSJ2 Burning Attack | SSJ Rage Sword of Hope | SSJ4 Final Flash |

*(Lưu ý: hiệu ứng VIP chỉ mang tính **hình ảnh & âm thanh giải trí**, không thay đổi tiền thưởng, xúc xắc hay luật chơi. Nhân vật thường có mã `vip` là **Đại Gia Phú Mỹ Hưng**, không thuộc nhóm 8 VIP có cờ `IsVip`.)*

### 13.3. Nhịp Hoạt Ảnh 3D Đồng Bộ
- **Xúc xắc 3D:** Cả lượt của bạn, Bot AI, lượt đổ đôi thưởng, hết giờ tự tung lẫn đối phương Online P2P đều nảy xúc xắc 3D trong khay trung tâm và dừng 1 nhịp trước khi quân cờ nhảy từng ô.
- **Thẻ Cơ Hội / Khí Vận:** Quân cờ phải đáp hẳn xuống ô → cọc thẻ trung tâm phát sáng & phóng lá bài 3D bay lên → hộp thoại thẻ úp mặt mới hiện ra để bạn bấm lật.

---

## 14. Kinh Tế Vĩ Mô, 6 Công Trình Cấp 5 & Cổ Phần Đất Đối Thủ *(Mặc định BẬT — có bật/tắt tại Sảnh chờ)*

### 14.1. Biến Động Thị Trường Vĩ Mô (`EnableMarketEvents`)
Mặc định: cứ mỗi **120 giây** khi thị trường bình ổn, hệ thống kiểm tra xác suất (**65%** bình ổn, **35%** kích hoạt 1 trong 9 sự kiện kéo dài 120–180 giây):
- **Phổ biến (5%–6%):** *Kích cầu đô thị* (`-25%` phí xây), *Lạm phát vật liệu* (`+30%` phí xây), *Sốt đất cục bộ* (`+40%` thuê 1 nhóm màu), *Lãi suất vàng* (`+3%` lãi gửi tiết kiệm).
- **Trung bình (2,5%–4%):** *Suy thoái nhẹ* (`-30%` thuê toàn bản đồ), *Cao điểm giao thông* (Trạm & Tiện ích `×1,5`), *Siết tín dụng* (`+4%` lãi vay, giá cổ phần còn `35%`).
- **Hiếm (1%–1,5%):** *Bùng nổ du lịch* (`+35%` thuê ô có nhà, qua Xuất Phát `+500K`), *Khủng hoảng thanh khoản* (`-45%` thuê, giảm `20%` phí bảo hiểm, chuộc thế chấp bằng gốc, miễn phần phí).

### 14.2. Đa Dạng 6 Công Trình Cấp 5 (`EnableTier5SpecialBuildings`)
Khi nâng cấp từ 4 nhà lên cấp 5 (tắt thì chỉ dùng Khách sạn cổ điển):
- **Khách Sạn:** Thuê `100%` tối đa.
- **Trung Tâm Thương Mại:** Thuê `80%`, thêm `+300K` hoa hồng từ Ngân hàng mỗi lượt khách.
- **Công Viên:** Thuê `65%`, cộng `+25%` thuê cho mọi ô khác cùng nhóm màu (chưa thế chấp).
- **Tháp Văn Phòng:** Thuê `75%`, thu thụ động `+350K` mỗi lần qua Xuất Phát.
- **Trung Tâm Giải Trí:** Thuê `85%`, miễn nhiễm *Suy thoái / Khủng hoảng*, `+30%` thuê khi khách đổ đôi.
- **Trụ Sở Tài Chính:** Thuê `85%`, chặn mua cổ phần cả nhóm màu & giảm `2%` lãi vay Ngân hàng (tối đa `-6%`).

### 14.3. Cổ Phần Đất Đối Thủ (`EnablePropertyShares`)
Các tỷ lệ dưới đây là mặc định, tùy chỉnh ở P3 theo mục 12.
- Đầu tư trực tiếp **1 suất 25%** trên ô đất thường của đối thủ chưa thế chấp, chưa có cổ đông và nhóm màu không có *Trụ Sở Tài Chính* (tối đa **2 suất/người**).
- **Giá mua:** `40%` giá gốc (`35%` khi *Siết tín dụng*), trả thẳng cho chủ đất.
- **Quyền lợi:** Chia `25%` cổ tức tiền thuê khi người thứ 3 dừng vào; giảm `25%` nếu cổ đông dừng vào.
- **Mua lại:** Chủ đất được mua lại bất cứ lúc nào với giá `50%` giá gốc.

### 14.4. Lãi Vay Tăng Bậc (`EnableProgressiveLoanRate`)
Mỗi lần qua Xuất Phát mà còn dư nợ vay Ngân hàng (`BankLoan > 0`), lãi suất tăng thêm `+2%` (tối đa `+10%`); tự reset về `0` khi tất toán.
