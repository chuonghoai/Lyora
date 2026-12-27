**Bảng 2.9: Đặc tả chức năng chặn người dùng**

| **Trường thông tin** | **Nội dung đặc tả** |
| :--- | :--- |
| **Mã use case** | **UC09** |
| **Tên chức năng** | Chặn người dùng |
| **Mô tả** | Use case này cho phép người dùng chủ động chặn một tài khoản khác để bảo vệ sự riêng tư và tránh bị làm phiền (tự động ngắt quan hệ bạn bè, hủy lời mời kết bạn đang chờ, hạn chế nhìn thấy hồ sơ/bài viết và ngăn nhắn tin giữa hai bên), đồng thời quản lý danh sách đã chặn và bỏ chặn khi cần. |
| **Tác nhân** | Người dùng |
| **Trigger** | Người dùng nhấn tùy chọn "Chặn" trên trang cá nhân/khu vực tương tác của một thành viên, hoặc truy cập mục "Danh sách đã chặn" trong phần Cài đặt & quyền riêng tư. |
| **Tiền điều kiện** | Người dùng đã đăng nhập với vai trò Người dùng và tài khoản đang hoạt động. Tài khoản mục tiêu không phải chính mình và không phải tài khoản quản trị hệ thống. |
| **Hậu điều kiện** | Quan hệ chặn được lưu và đồng bộ ngay lập tức cho hai phía; nếu trước đó hai người là bạn bè hoặc đang có lời mời kết bạn thì quan hệ đó tự động bị xóa. Khi bỏ chặn, hai bên có thể tìm thấy nhau, xem nội dung công khai và gửi lại lời mời kết bạn như bình thường. |
| **Luồng chính** | **1. Chặn một người dùng:**<br>1.1 Actor mở trang cá nhân hoặc khu vực tương tác với người dùng muốn chặn và nhấn "Chặn".<br>1.2 Hệ thống hiển thị hộp thoại xác nhận nêu rõ hệ quả của việc chặn (hủy kết bạn, ngừng nhắn tin và ẩn tương tác giữa hai bên).<br>1.3 Actor nhấn "Xác nhận chặn".<br>1.4 Hệ thống ghi nhận trạng thái chặn, tự động gỡ quan hệ bạn bè/lời mời đang chờ, cập nhật giao diện theo thời gian thực và thông báo đã chặn thành công.<br>**2. Xem danh sách đã chặn và bỏ chặn:**<br>2.1 Actor mở menu tài khoản, vào "Cài đặt & quyền riêng tư" và chọn "Danh sách đã chặn".<br>2.2 Hệ thống hiển thị danh sách những tài khoản Actor đã chặn kèm thời điểm chặn.<br>2.3 Actor nhấn "Bỏ chặn" cạnh tài khoản muốn gỡ và xác nhận.<br>2.4 Hệ thống gỡ trạng thái chặn, cập nhật lại danh sách và thông báo đã bỏ chặn thành công. |
| **Luồng thay thế** | + 1.2.1 / 2.3.1 Nếu Actor nhấn "Hủy" tại hộp thoại xác nhận, hệ thống đóng hộp thoại và giữ nguyên trạng thái cũ.<br>+ 2.2.1 Actor có thể tìm kiếm trong danh sách đã chặn nếu danh sách có nhiều tài khoản. |
| **Luồng ngoại lệ** | + 1.1.1 Nếu Actor cố tự chặn chính mình hoặc chặn tài khoản Quản trị viên/Quản trị cấp cao, hệ thống từ chối thao tác và hiển thị thông báo không được phép.<br>+ 1.4.1 Nếu tài khoản mục tiêu không còn tồn tại hoặc đã bị Actor chặn trước đó, hệ thống báo lỗi phù hợp và làm mới lại giao diện.<br>+ 1.4.2 / 2.4.1 Nếu kết nối máy chủ bị gián đoạn khi thực hiện chặn hoặc bỏ chặn, hệ thống không thay đổi trạng thái và nhắc Actor thử lại. |
