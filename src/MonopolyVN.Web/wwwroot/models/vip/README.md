# Hướng Dẫn Thêm Mô Hình 3D `.glb` Cho Nhân Vật VIP

Thư mục này chứa các file mô hình 3D `.glb` tùy chọn cho 8 nhân vật VIP (`naruto`, `sasuke`, `itachi`, `minato`, `goku`, `vegeta`, `gohan`, `trunks`).

## 1. Cách thêm mô hình mới
1. Xuất hoặc tải file `.glb` (khuyến nghị từ **Tripo3D**, **Meshy**, **Sketchfab** hoặc **Blender**, đã áp dụng transform & kích thước gọn dưới ~5 MB).
2. Đặt tên file đúng theo ID nhân vật: ví dụ `goku.glb`, `naruto.glb`, `vegeta.glb`... và chép vào thư mục này.
3. Mở file `manifest.json` và thêm ID vào mảng `"available"`:
   ```json
   {
     "targetHeight": 1.85,
     "available": ["goku", "naruto"]
   }
   ```
4. Tải lại trang game — hệ thống tự động nạp mô hình `.glb` thật, tự căn chiều cao chuẩn **1.85 unit**, đặt 2 bàn chân chạm mặt đất (`y = 0`) và bật đổ bóng.

## 2. Quy ước tên Animation Clip (tùy chọn)
Nếu file `.glb` có xương & animation, đặt tên clip gợi ý:
- `Idle` (hoặc bất kỳ clip đầu tiên nào): tư thế đứng thở nhẹ.
- `Run` / `Walk` / `Fly`: phát tự động khi nhân vật di chuyển qua các ô.
- `Attack` / `Cast` / `Skill`: phát ngắn khi nhận tiền hoặc mở ô Khí Vận / Cơ Hội.

## 3. Thử nghiệm nhanh trước khi chép vào dự án
Mở trang sandbox `engine3d-preview.html` và bấm nút **Nạp thử .glb** để chọn trực tiếp file `.glb` trên máy tính và xem ngay trên bàn cờ 3D.
