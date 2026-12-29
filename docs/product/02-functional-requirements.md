# Functional Requirements — V1

Mỗi hàng là một nhóm yêu cầu có thể được phân rã thành endpoint/UI riêng khi lập API contract. Quyền cuối cùng phải được kiểm tra tại backend; bảng vai trò mô tả nhóm được phép, không thay cho ma trận quyền chi tiết.

## Khách hàng

| Mã | Nhóm/phạm vi | Vai trò truy cập | Acceptance Criteria |
|---|---|---|---|
| `FR-CUS-01` | Tài khoản: đăng ký, đăng nhập/đăng xuất, quên mật khẩu, cập nhật hồ sơ | Guest, Customer | Guest tạo tài khoản hợp lệ và đăng nhập được; yêu cầu đặt lại không làm lộ tài khoản có tồn tại hay không; Customer cập nhật hồ sơ và phiên đăng xuất không còn truy cập tài nguyên cần xác thực. |
| `FR-CUS-02` | Catalog: danh mục, danh sách/chi tiết, tìm kiếm, lọc, sắp xếp, phân trang | Guest, Customer | Truy vấn lọc/sắp xếp trả kết quả nhất quán; phân trang không lặp/mất bản ghi trong cùng snapshot truy vấn; sản phẩm ẩn không xuất hiện ở storefront. |
| `FR-CUS-03` | Biến thể: chọn màu/size, xem SKU/giá/tình trạng còn hàng | Guest, Customer | Chỉ biến thể hoạt động được chọn; giá và tồn hiển thị theo biến thể; không cho thêm biến thể hết hàng như còn hàng. |
| `FR-CUS-04` | Giỏ: thêm, đổi số lượng, xóa biến thể | Customer | Số lượng phải là số nguyên dương trong giới hạn tồn; giỏ được đọc lại sau thay đổi; giá checkout được backend xác minh lại. |
| `FR-CUS-05` | Địa chỉ nhận hàng: thêm/sửa/xóa/chọn mặc định; hỗ trợ địa giới 2/3 cấp | Customer | Customer quản lý được địa chỉ của chính mình; một địa chỉ được chọn khi checkout; trường địa giới phù hợp cấu hình cấp địa phương. |
| `FR-CUS-06` | Đặt hàng COD: xác nhận hàng, địa chỉ, ship cố định, coupon | Customer | Backend tính lại subtotal/discount/shipping/total; khi thiếu tồn/coupon không hợp lệ thì không tạo đơn một phần và có thông báo lỗi phù hợp. |
| `FR-CUS-07` | Đơn hàng: lịch sử, chi tiết, trạng thái và yêu cầu hủy | Customer | Customer chỉ xem đơn của mình; gửi hủy chỉ khi thỏa điều kiện chuyển trạng thái; kết quả xử lý hiển thị cùng trạng thái mới. |
| `FR-CUS-08` | Đánh giá mặt hàng đã mua | Customer | Chỉ dòng hàng đủ điều kiện sau mua được đánh giá; một dòng hàng không nhận quá một đánh giá; nội dung hiển thị theo trạng thái kiểm duyệt. |
| `FR-CUS-09` | Yêu cầu đổi/trả trong 7 ngày sau giao thành công | Customer | Chỉ đơn đã giao còn trong thời hạn được gửi yêu cầu; chọn được từng dòng hàng; có thể đính ảnh và theo dõi trạng thái xử lý. |
| `FR-CUS-10` | Thông tin cửa hàng và chính sách | Guest, Customer | Trang hiển thị thông tin liên hệ/chính sách đã được cấu hình; nội dung công khai không yêu cầu đăng nhập. |

## Quản trị

| Mã | Nhóm/phạm vi | Vai trò truy cập | Acceptance Criteria |
|---|---|---|---|
| `FR-ADM-01` | Dashboard: chỉ số đơn hàng, doanh thu, sản phẩm | Staff, Admin | Người có quyền xem được số liệu theo kỳ; bộ lọc kỳ được phản ánh trong kết quả; dữ liệu ngoài quyền không được trả về. |
| `FR-ADM-02` | Sản phẩm/danh mục: tạo, sửa, trạng thái hiển thị | Staff, Admin | Tiêu chí nghiệm thu Slice 4: người có quyền tạo/sửa dữ liệu hợp lệ; vô hiệu hóa logic giữ tham chiếu/lịch sử; thay đổi phản ánh khi tải lại. **Triển khai hiện tại chưa hoàn tất.** |
| `FR-ADM-03` | Hình ảnh sản phẩm | Staff, Admin | Tiêu chí nghiệm thu Slice 4: MIME thật JPEG/PNG/WebP, tối đa 5 MiB, ownership, một ảnh chính và promote xác định. **Upload chưa được triển khai trong branch này.** |
| `FR-ADM-04` | Biến thể/tồn kho: màu, size, SKU, giá, số lượng | Staff, Admin | Tiêu chí nghiệm thu Slice 4: SKU/tổ hợp không trùng; lookup màu/size có sẵn; trạng thái active và tồn hợp lệ. **CRUD chưa được triển khai trong branch này.** |
| `FR-ADM-05` | Đơn hàng: xem, xử lý hủy, cập nhật giao hàng | Staff, Admin | Chỉ chuyển trạng thái hợp lệ; lịch sử ghi người/thời điểm; hủy từ yêu cầu đã lưu hoàn tồn nguyên tử đúng một lần. |
| `FR-ADM-06` | Trạng thái thanh toán COD | Staff, Admin | Chỉ ghi nhận `unpaid → paid` sau `delivered`, tách khỏi chuyển giao hàng; không reversal và không có payment history riêng trong schema. |
| `FR-ADM-07` | Đổi trả: duyệt/từ chối, ghi chú, đổi biến thể/hoàn tiền | Staff, Admin | Có thể xử lý từng yêu cầu; thông tin hoàn tiền và kết quả đổi chỉ lưu khi cần; khách thấy trạng thái/kết quả phù hợp. |
| `FR-ADM-08` | Khách hàng: hồ sơ, lịch sử mua, khóa/mở tài khoản | Staff, Admin | Người có quyền tra cứu lịch sử liên quan; khóa tài khoản ngăn hành vi bị chính sách cấm; thao tác mở khóa khôi phục quyền phù hợp. |
| `FR-ADM-09` | Coupon: mã, điều kiện, giới hạn tổng và mỗi tài khoản | Staff, Admin | Mã và thời hạn được xác thực; giới hạn được kiểm tra tại checkout; hai checkout đồng thời không vượt giới hạn đã cấu hình. |
| `FR-ADM-10` | Kiểm duyệt đánh giá | Staff, Admin | Người có quyền ẩn/duyệt theo chính sách; trạng thái thay đổi được phản ánh ở storefront; hành động không xóa ràng buộc đơn hàng. |
| `FR-ADM-11` | Báo cáo, vai trò quản trị và cấu hình cửa hàng | Admin; Staff chỉ theo quyền được cấp | Admin cấu hình phí ship/liên hệ/chính sách và vai trò; báo cáo lọc theo khoảng thời gian; backend từ chối thao tác vượt quyền. |

## Ranh giới Guest/Customer/Staff/Admin

- **Guest:** chỉ dùng chức năng công khai; không có quyền thay đổi dữ liệu cá nhân/đơn.
- **Customer:** truy cập dữ liệu và thao tác mua hàng thuộc chính tài khoản mình.
- **Staff:** thao tác vận hành được Admin cấp; không mặc định có quyền quản trị vai trò/cấu hình nhạy cảm.
- **Admin:** quản trị toàn cửa hàng và phân quyền. Endpoint phải xác thực vai trò/quyền ở server.
