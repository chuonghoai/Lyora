# Danh sách 21 Use Case cốt lõi — Lyora

---

### Nhóm 1: Xác thực & Tài khoản (4 UC)
| Mã UC | Tên Use Case | Tác nhân | Phạm vi chức năng chính |
| :--- | :--- | :--- | :--- |
| **UC01** | Đăng ký tài khoản | Guest | Nhập thông tin, nhận và xác thực mã OTP qua email để tạo tài khoản. |
| **UC02** | Đăng nhập | Guest, Client, Admin, Super Admin | Đăng nhập (JWT Access/Refresh), đăng xuất, xem và thu hồi phiên đăng nhập trên các thiết bị khác. |
| **UC03** | Quên mật khẩu | Guest | Gửi OTP qua email, xác thực mã OTP và đặt lại mật khẩu mới. |
| **UC04** | Quản lý hồ sơ cá nhân & Đổi mật khẩu | Client, Admin, Super Admin | Xem/chỉnh sửa thông tin cá nhân, cập nhật ảnh đại diện/ảnh bìa và đổi mật khẩu. |

---

### Nhóm 2: Bảng tin, Bài viết & Tương tác (3 UC)
| Mã UC | Tên Use Case | Tác nhân | Phạm vi chức năng chính |
| :--- | :--- | :--- | :--- |
| **UC05** | Xem bảng tin, Video & Tìm kiếm nội dung | Guest, Client | Xem bảng tin (mới nhất, đề xuất AI, phổ biến), xem luồng Video, xem theo Hashtag và tìm kiếm bài viết/người dùng. |
| **UC06** | Quản lý bài viết | Client, Admin | Đăng bài đa phương tiện (văn bản, ảnh, video, âm thanh, quyền riêng tư, `@mention`, `#hashtag`), chỉnh sửa, xóa bài; tích hợp lớp AI kiểm duyệt tự động. |
| **UC07** | Gợi ý nội dung bài viết bằng AI | Client, Admin | Nhập ý chính/media đính kèm và chọn giọng điệu để AI tạo nội dung bài viết gợi ý. |

---

### Nhóm 3: Bạn bè & Hội nhóm cộng đồng (4 UC)
| Mã UC | Tên Use Case | Tác nhân | Phạm vi chức năng chính |
| :--- | :--- | :--- | :--- |
| **UC08** | Quản lý kết bạn & Gợi ý kết bạn | Client | Gửi/chấp nhận/hủy lời mời kết bạn, hủy kết bạn, khám phá gợi ý kết bạn (bạn chung, quanh đây theo vị trí, AI). |
| **UC09** | Chặn người dùng | Client | Chặn người dùng để ngăn tương tác/nhắn tin, xem danh sách đã chặn và bỏ chặn. |
| **UC10** | Tham gia & Tương tác trong nhóm cộng đồng | Client | Khám phá hội nhóm, gửi yêu cầu/trả lời câu hỏi tham gia, mời bạn bè, đăng bài trong nhóm và rời nhóm. |
| **UC11** | Tạo & Quản trị Hội nhóm cộng đồng | Client *(Quản trị nhóm)* | Tạo/sửa/giải tán nhóm, duyệt yêu cầu gia nhập, duyệt bài viết chờ duyệt, phân quyền thành viên và ghim bài viết. |

---

### Nhóm 4: Nhắn tin thời gian thực & Trợ lý AI (3 UC)
| Mã UC | Tên Use Case | Tác nhân | Phạm vi chức năng chính |
| :--- | :--- | :--- | :--- |
| **UC12** | Nhắn tin / Nhóm chat | Client, Admin | Tạo hội thoại 1-1/nhóm chat, quản lý thành viên nhóm chat, gửi tin nhắn đa phương tiện/chia sẻ bài viết, cảm xúc tin nhắn và trạng thái đang nhập. |
| **UC13** | Tóm tắt cuộc hội thoại bằng AI | Client | Yêu cầu AI tóm tắt nhanh nội dung tin nhắn trong cuộc hội thoại xã hội và xem lại các bản tóm tắt. |
| **UC14** | Trò chuyện với Trợ lý Lyora AI | Client, Admin | Hỏi đáp thời gian thực (streaming) với trợ lý Lyora AI, dừng/thử lại phản hồi và quản lý lịch sử trò chuyện AI. |

---

### Nhóm 5: Thông báo, An toàn & Hỗ trợ người dùng (2 UC)
| Mã UC | Tên Use Case | Tác nhân | Phạm vi chức năng chính |
| :--- | :--- | :--- | :--- |
| **UC15** | Báo cáo vi phạm & Gửi khiếu nại | Client, Guest | Báo cáo bài viết/tài khoản vi phạm; gửi yêu cầu duyệt thủ công/khiếu nại bài viết bị ẩn; gửi và tra cứu khiếu nại mở khóa tài khoản bị khóa. |
| **UC16** | Gửi yêu cầu hỗ trợ & Trao đổi với Quản trị viên | Client | Tạo yêu cầu hỗ trợ theo danh mục, theo dõi trạng thái xử lý và nhắn tin trực tiếp với Admin phụ trách. |

---

### Nhóm 6: Quản trị hệ thống & Kiểm duyệt — Admin Portal (5 UC)
| Mã UC | Tên Use Case | Tác nhân | Phạm vi chức năng chính |
| :--- | :--- | :--- | :--- |
| **UC17** | Quản lý tài khoản người dùng | Admin, Super Admin | Xem danh sách/thống kê, tạo tài khoản, khóa/mở khóa, đánh dấu vi phạm ảnh đại diện/ảnh bìa; **xóa vĩnh viễn tài khoản** *(chỉ Super Admin)*. |
| **UC18** | Kiểm duyệt nội dung (Bài viết, Bình luận, Hashtag & Hội nhóm) | Admin, Super Admin | Ẩn/khôi phục/đánh dấu vi phạm/xóa bài viết & bình luận, duyệt hàng đợi bài bị AI chặn, kiểm duyệt/ghim Hashtag, khóa/mở khóa/giải tán hội nhóm. |
| **UC19** | Xử lý báo cáo vi phạm & Khiếu nại | Admin, Super Admin | Xử lý vụ việc báo cáo bài viết/tài khoản (cảnh cáo, ẩn/xóa bài, khóa tài khoản), duyệt/từ chối khiếu nại bài viết và khiếu nại mở khóa tài khoản. |
| **UC20** | Tiếp nhận hỗ trợ người dùng & Nhắn tin quản trị | Admin, Super Admin | Tiếp nhận/cập nhật yêu cầu hỗ trợ, phối hợp thêm Admin, chủ động liên hệ khiếu nại (`outreach`) và nhắn tin nội bộ Admin (1-1/nhóm). |
| **UC21** | Quản trị AI, Thống kê hoạt động & Cài đặt hệ thống | Admin, Super Admin | Bật/tắt & cấu hình runtime AI, xem dashboard/biểu đồ hoạt động/báo cáo AI (CSV), kiểm tra & đánh giá sức khỏe hệ thống bằng AI, cập nhật **giới hạn nội dung** *(chỉ Super Admin)*. |
