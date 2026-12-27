**Bảng 2.13: Đặc tả chức năng tóm tắt cuộc hội thoại bằng AI**

| **Trường thông tin** | **Nội dung đặc tả** |
| :--- | :--- |
| **Mã use case** | **UC13** |
| **Tên chức năng** | Tóm tắt cuộc hội thoại bằng AI |
| **Mô tả** | Use case này cho phép người dùng yêu cầu AI tổng hợp và tóm tắt nhanh nội dung chính của các tin nhắn trong một cuộc hội thoại xã hội (1-1 hoặc nhóm chat), giúp tiết kiệm thời gian nắm bắt thông tin khi bỏ lỡ nhiều tin nhắn; đồng thời lưu lại lịch sử các bản tóm tắt để xem lại. |
| **Tác nhân** | Người dùng |
| **Trigger** | Người dùng mở một cuộc hội thoại xã hội tại trang Tin nhắn và nhấn nút "Tóm tắt bằng AI" (hoặc mở danh sách các bản tóm tắt đã tạo). |
| **Tiền điều kiện** | Người dùng đã đăng nhập với vai trò Người dùng, đang là thành viên hợp lệ của cuộc hội thoại xã hội đó và cuộc hội thoại có nội dung tin nhắn đủ để AI tổng hợp. |
| **Hậu điều kiện** | Bản tóm tắt các ý chính được tạo thành công, hiển thị rõ ràng trên giao diện người dùng và được lưu vào danh sách lịch sử tóm tắt của cuộc hội thoại để tra cứu lại sau này. |
| **Luồng chính** | **1. Tạo bản tóm tắt tin nhắn mới:**<br>1.1 Actor mở một cuộc hội thoại xã hội (1-1 hoặc nhóm chat) trên website.<br>1.2 Actor nhấn nút "Tóm tắt tin nhắn bằng AI" (có thể chọn mốc tin nhắn bắt đầu muốn tổng hợp).<br>1.3 Hệ thống kiểm tra quyền tham gia, thu thập đoạn tin nhắn liên quan và gửi yêu cầu tới dịch vụ AI để phân tích.<br>1.4 Hệ thống nhận kết quả, lưu thành một bản tóm tắt mới và hiển thị nội dung tóm tắt súc tích các chủ đề/ý chính cho Actor.<br>**2. Xem lại lịch sử các bản tóm tắt:**<br>2.1 Actor mở mục "Lịch sử tóm tắt" trong bảng thông tin cuộc hội thoại.<br>2.2 Hệ thống hiển thị danh sách các bản tóm tắt đã tạo kèm thời gian.<br>2.3 Actor chọn một bản tóm tắt bất kỳ để xem lại nội dung chi tiết. |
| **Luồng thay thế** | + 2.3.1 Actor có thể xem lại bản tóm tắt cũ ngay lập tức mà không cần gửi lại yêu cầu cho AI.<br>+ 1.4.1 Sau khi xem bản tóm tắt, Actor có thể đóng khung tóm tắt để quay về đọc hoặc trả lời tin nhắn như bình thường. |
| **Luồng ngoại lệ** | + 1.3.1 Nếu cuộc hội thoại chưa có đủ tin nhắn văn bản để tổng hợp, hệ thống thông báo không đủ dữ liệu để tóm tắt.<br>+ 1.3.2 Nếu Actor không phải thành viên của cuộc hội thoại hoặc đang mở kênh hội thoại hỗ trợ quản trị, hệ thống không cho phép sử dụng chức năng này.<br>+ 1.3.3 Nếu Actor gửi yêu cầu tóm tắt quá dày đặc trong thời gian ngắn, hệ thống tạm giới hạn và nhắc thử lại sau.<br>+ 1.4.2 Nếu dịch vụ AI tạm gián đoạn hoặc quá thời gian xử lý, hệ thống thông báo lỗi rõ ràng và giữ nguyên lịch sử các bản tóm tắt cũ. |
