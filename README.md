# Web đặt chỗ sân khấu 3D

Khách nhìn quanh sân khấu 360°, ngồi thử từng ghế, chọn ghế trên hình 3D hoặc sơ đồ 2D, quét VietQR rồi nhận vé có mã QR. Nhân viên soát vé, quản lý đơn và Sale / CTV làm việc ngay trên web. Thương hiệu, nghệ sĩ, lịch diễn, giá vé và tài khoản nhận tiền trong mã nguồn đều là dữ liệu mẫu.

<img src="public/anh/san-khau-nf.webp" width="640" alt="Sân khấu gỗ tròn giữa rừng thông lúc trời tối, nhìn từ khu ghế khán giả">

## Chạy thử

Cần Node.js 20 trở lên (nodejs.org). Mở Terminal ở thư mục mã nguồn rồi chạy:

    npm install
    npm run demo     # mở http://localhost:3000, thanh toán giả lập
    npm test

Nếu nhận mã nguồn bằng gói zip rời thì chép hết ảnh trong `anh-dem.zip`, `anh-hoang-hon.zip`, `anh-ngay.zip` vào `public/anh` trước. Thiếu ảnh thì web vẫn đặt vé được nhưng khung 3D sẽ báo không tải được ảnh.

Bản chạy thử có sẵn ba tài khoản nội bộ, mật khẩu chung `demo1234`: `admin` (quản trị), `soatve` (soát vé), `sale` (Sale / CTV, hoa hồng 10%). Vào bằng nút Sale / CTV ở góc phải hoặc mở thẳng địa chỉ `/#noi-bo`.

## Sửa nội dung

`public/data.js` chứa thương hiệu, hotline, tài khoản nhận tiền, lịch diễn, giá vé, mã ưu đãi và bảng 869 ghế. Sơ đồ 2D vẽ từ bảng ghế này, không gian 3D đánh dấu ghế trống và ghế đã bán theo bảng này. Khi đã bán vé, đừng đổi mã của ghế đã bán.

`public/anh` chứa ảnh 360° của không gian 3D ở ba chế độ sáng, chụp từ mô hình dựng bằng Blender (bộ dựng nằm riêng, không kèm ở đây). Mỗi góc có vài cỡ, từ gói nhỏ hiện ngay tới bản 3K, 4K; trang tự tải dần theo màn hình và tốc độ mạng của khách. Đổi vị trí ghế, hình sân khấu hay đèn neon trên phông thì phải chụp lại ảnh; đổi tên thương hiệu, giá, lịch diễn thì không cần.

## Mở bán thật

Chạy `npm start` với các biến môi trường sau (không đặt `DEMO`):

| Biến | Ý nghĩa |
| --- | --- |
| `ADMIN_PASSWORD` | Mật khẩu tài khoản `admin`, từ 8 ký tự. Bắt buộc ở lần chạy đầu. |
| `SITE_URL` | Địa chỉ web, ví dụ `https://ve.tenmien.vn`. Dùng trong email và payOS. |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | Lấy ở my.payos.vn. Khai báo webhook là `SITE_URL` + `/api/payos`. Tiền về là vé tự xuất. |
| `SMTP_URL`, `MAIL_FROM` | Hộp thư gửi vé, ví dụ `smtps://ten%40gmail.com:matkhauungdung@smtp.gmail.com`. Bỏ trống thì không gửi email. |
| `PORT`, `DATA_FILE` | Cổng (3000) và file dữ liệu (`data.json`). |
| `TRUST_PROXY` | Đặt `1` khi web đứng sau Nginx hoặc Cloudflare Tunnel. |

Không dùng payOS thì điền tài khoản ngân hàng thật vào `public/data.js`: khách vẫn quét mã VietQR, nhưng nhân viên phải bấm Đã nhận tiền trong mục Đơn hàng.

Web cần chạy qua HTTPS, nếu không điện thoại không cho mở camera soát vé. Sao lưu `data.json` hằng ngày.

## Các file

- `booking.js`: luật đặt vé (giữ chỗ 10 phút, giá, ưu đãi, đơn, vé, hoa hồng, soát vé).
- `server.js`: máy chủ HTTP, payOS, tài khoản. `mail.js`: email vé.
- `public/app.js`: trang khách. `public/staff.js`: trang nội bộ. `public/tickets.js`: vé, mã QR, mã vạch.
- `public/scene.js`: không gian 3D (nhìn quanh, ngồi thử, tour, đi dạo, đánh dấu ghế) dựng từ ảnh trong `public/anh`, không cần WebGL hay card đồ họa. `public/anh/goc.js`: vị trí từng điểm chụp, máy tự tạo.
- `public/plan.js`: sơ đồ 2D.

## Giới hạn đang chấp nhận

- Một tiến trình, lưu một file JSON. Đổi sang cơ sở dữ liệu khi cần chạy nhiều máy chủ.
- Trang khách hỏi lại trạng thái ghế mỗi 5 giây. Đổi sang WebSocket khi có hàng nghìn khách cùng lúc.
- Ngồi thử dùng ảnh chụp ở ghế gần nhất trong 44 ghế đã chụp (cách không quá 3,4 m), có ghi rõ trên màn hình. Muốn đúng từng ghế thì chụp thêm.
- Hoàn tiền làm tay: đơn hiện Cần hoàn tiền, nhân viên chuyển khoản lại rồi bấm Đã hoàn tiền.
