# UniConnect – Node.js + MySQL (bản chạy trên Vercel)

## Cập nhật website (dành cho người phát triển)
Website chạy tại https://toanmva.xyz. Repo này đã nối với Vercel: mỗi lần push lên nhánh `main`, Vercel tự build và đưa bản mới lên web sau khoảng một phút.

1. `git clone https://github.com/vanh3009/uniconnect.git`
2. Sửa code rồi commit.
3. `git push origin main`
4. Xem dấu tích cạnh commit trên GitHub: tích xanh là bản mới đã lên web, dấu đỏ là build lỗi và web vẫn chạy bản cũ.

Lưu ý:
- Push lên `main` là lên web thật ngay, không qua bước duyệt. Push lên nhánh khác không làm thay đổi web thật.
- Mật khẩu database và các khóa nằm trong Environment Variables của Vercel, không nằm trong repo. Đừng commit `db-config.json` đã điền hay file `.env`.
- Chạy thử trên máy: `npm install`, điền thông tin một MySQL riêng vào `db-config.json`, rồi `npm start`. Đừng dùng database thật để thử.

## Triển khai lên Vercel
1. Đưa toàn bộ thư mục này lên GitHub (`db-config.json` đã bị `.gitignore`, đừng đưa mật khẩu lên GitHub).
2. Vercel → Add New → Project → chọn repo. **Framework Preset: Other**, để trống Build/Output (đã cấu hình trong `vercel.json`).
3. Settings → **Environment Variables** (áp dụng cho Production), tối thiểu:
   `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `SETUP_KEY`, **`SESSION_SECRET`** (chuỗi ngẫu nhiên dài), `PUBLIC_URL` (vd `https://uni-connect2.vercel.app`).
   Nếu MySQL bắt buộc TLS (TiDB Cloud, Aiven, PlanetScale…) thêm `DB_SSL=1`.
4. **MySQL phải truy cập được từ internet** (host nội bộ của Vibe Host sẽ không dùng được). Chọn vùng (region) của function gần vùng đặt MySQL: Settings → Functions → Function Region.
5. Redeploy, mở `https://tên-miền/setup`, nhập `SETUP_KEY` để tạo quản trị viên, xong nên xóa `SETUP_KEY`.

## Khác biệt so với bản chạy liên tục
- Mỗi request khóa một dòng `rev` trong MySQL (giao dịch), nạp lại dữ liệu nếu bản sao khác vừa ghi, xử lý, ghi xuống MySQL rồi mới trả lời. Nhờ vậy không mất dữ liệu và không bị ghi đè lẫn nhau, nhưng các request được xử lý lần lượt nên phù hợp quy mô nhỏ–vừa.
- Cập nhật tức thời qua SSE (`/api/events`) bị tắt; trình duyệt tự làm mới dữ liệu mỗi 30 giây.
- Giới hạn tần suất đăng nhập/đăng ký (chống dò mật khẩu) chỉ tính theo từng bản sao function.
- Bảng `nhom4_data` thêm một dòng `rev`; dữ liệu cũ dùng nguyên, không cần di chuyển.
- Chạy local hoặc trên host thường vẫn dùng `npm start` như cũ.
- Nếu đã đặt `SEED_REPLACE=1`, xóa biến đó sau lần nạp đầu (nếu không, mỗi lần function khởi động lạnh sẽ nạp lại tin mẫu).

---

Giao diện giữ nguyên (`public/index.html`). Máy chủ `server.js` lưu mọi dữ liệu vào MySQL, bảng `nhom4_data` (tự tạo lần chạy đầu).

## Các bước trên Vibe Host
1. Mở `mysql-instance` → lấy **host, cổng, tên database, user, mật khẩu**.
2. Triển khai website → **Tải tệp lên** → chọn file ZIP này. Ở bước "Chuẩn bị", nếu có ô lệnh: build `npm run build`, start `npm start`.
3. **Cách A (dễ nhất):** mở file `db-config.json` trong ZIP, điền DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME và SETUP_KEY (chuỗi bí mật tự đặt), lưu lại rồi nén lại thành ZIP. Không đưa file này lên GitHub công khai.
   **Cách B:** để trống `db-config.json` và dùng tab **Cấu hình** của dự án → thêm biến môi trường theo `.env.example` (ít nhất DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, SETUP_KEY).
4. Triển khai lại, mở `https://tên-miền/setup`, nhập SETUP_KEY để tạo tài khoản quản trị.

## Lưu ý
- MySQL 8 dùng `caching_sha2_password`. Server tự thử lần lượt: kết nối thường, TLS, rồi lấy khóa công khai (an toàn trong mạng nội bộ); nhật ký ghi "MySQL: dùng cách …". Muốn chỉ định: `DB_SSL=1` (chỉ thử TLS trước) hoặc `DB_ALLOW_PUBLIC_KEY=1` (dùng thẳng cách lấy khóa công khai).
- Nếu MySQL chỉ cho kết nối từ trong cùng nền tảng, dùng đúng host nội bộ mà trang `mysql-instance` hiển thị.
- Mỗi lần khởi động, máy chủ in dòng "Đã kết nối MySQL…" trong nhật ký. Nếu thấy "THIẾU THÔNG TIN MYSQL" nghĩa là chưa đặt đủ biến môi trường.
- Đã hỗ trợ tải CV dạng PDF. Chưa hỗ trợ gửi email/quên mật khẩu (quản trị viên đặt lại mật khẩu ở trang Tài khoản).
- **Bảo mật:** gói ZIP này để trống `db-config.json`. Nếu điền thông tin MySQL vào file đó, đừng chia sẻ ZIP đã điền. Tạo quản trị viên xong nên xóa `SETUP_KEY`. Tên bảng `nhom4_data` và cookie `nhom4` được giữ nguyên để dữ liệu và phiên đăng nhập cũ không bị mất.
- Chạy một tiến trình duy nhất (dữ liệu giữ trong bộ nhớ và ghi xuống MySQL sau mỗi thay đổi). Đừng bật nhiều bản sao cùng lúc.

## Tin mẫu
Lần đầu tạo quản trị viên, hệ thống nạp 64 tin tuyển dụng mẫu (phủ đủ 18 lĩnh vực, 5 hình thức, nhiều thành phố và tin làm từ xa) (`seed-jobs.json`). Database đã chạy từ trước (đang có 55 tin) sẽ **tự được bổ sung** 9 tin mới khi khởi động, không cần đặt biến nào; tin quản trị đã xóa không bị nạp lại. Chỉ khi muốn xóa toàn bộ tin mẫu cũ và nạp lại từ đầu mới dùng `SEED_REPLACE=1` (triển khai xong nhớ xóa biến đó đi; tin do doanh nghiệp đăng không bị ảnh hưởng). Hạn nộp mới của 55 tin cũ chỉ áp dụng cho database mới hoặc khi dùng `SEED_REPLACE=1`.

## Tính phí
Mặc định **tắt**. Quản trị viên vào trang quản trị → tab **Thu phí** để bật, chỉnh giá và số lượng miễn phí; tab **Đơn hàng** để theo dõi, xác nhận thủ công, hủy, đánh dấu hoàn tiền, xuất CSV.

**Nguyên tắc:** sinh viên dùng miễn phí hoàn toàn. Doanh nghiệp đăng tin và nhận ứng viên miễn phí, không giới hạn; chỉ trả phí cho công cụ nâng cao (giá mặc định, đổi được ở tab Thu phí):
- **Gói Pro** 299.000đ/30 ngày hoặc 799.000đ/90 ngày: thẻ điểm phỏng vấn nhiều người (tiêu chí do công ty đặt, mỗi thành viên chấm riêng), kho nhân tài riêng (lưu hồ sơ đã ứng tuyển, gắn nhãn), xuất danh sách ứng viên sang Google Sheets bằng liên kết riêng (`=IMPORTDATA`).
- **20 lượt chấm điểm hồ sơ bằng AI** 99.000đ: điểm 0-100, tóm tắt, điểm mạnh, điều cần làm rõ, câu hỏi gợi ý phỏng vấn. Kết quả chỉ để tham khảo, sinh viên không nhìn thấy.
- **Xác minh doanh nghiệp** 499.000đ (một lần): quản trị viên xét duyệt rồi cấp huy hiệu Đã xác minh; nếu từ chối thì đơn được ghi chú cần hoàn tiền.
- Chỉ tài khoản chủ công ty mới thanh toán; thành viên nhóm dùng chung gói của công ty.
- Các mục thu phí cũ (Premium sinh viên, tin nổi bật, mở khóa hồ sơ, hạn mức tin đăng) đã bỏ. Hồ sơ từng bị khóa tự hiện đầy đủ. Các ô "tin miễn phí/hồ sơ miễn phí" trong tab Thu phí không còn tác dụng.

**Chấm điểm AI:** cần biến `ANTHROPIC_API_KEY` (tùy chọn `AI_MODEL`, mặc định `claude-sonnet-5-5`). Hệ thống gửi nội dung tin tuyển dụng và phần thông tin học vấn, kỹ năng, câu trả lời, điểm test của ứng viên tới Anthropic (không gửi họ tên, email). Hãy ghi rõ điều này trong chính sách quyền riêng tư và thông báo cho sinh viên khi thu thập hồ sơ.

**Cổng thanh toán** (điền biến ở `.env.example`/`db-config.json`, chỉ cần cổng nào bạn dùng; đặt `PUBLIC_URL` là địa chỉ website):
- VNPay: điền `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`; trong trang VNPay đặt IPN URL là `<PUBLIC_URL>/api/pay/vnpay/ipn`.
- MoMo: điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`. Địa chỉ thông báo tự gửi theo từng đơn (`/api/pay/momo/ipn`).
- PayOS: điền `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`; đăng ký webhook `<PUBLIC_URL>/api/pay/payos/webhook` trong kênh thanh toán PayOS.
- Mặc định VNPay và MoMo dùng môi trường thử (sandbox). Khi chạy thật đổi `VNPAY_URL` và `MOMO_ENDPOINT` như ghi trong `.env.example`.
- Quyền lợi chỉ được cộng khi chữ ký của cổng hợp lệ và số tiền khớp đơn. Nếu thông báo của cổng bị lỡ, quản trị viên bấm "Xác nhận đã thu" ở tab Đơn hàng sau khi đối chiếu với cổng.
