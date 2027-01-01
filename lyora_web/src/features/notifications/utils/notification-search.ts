import type {
  AdminNotificationRouteResolution,
  AppNotification,
  NotificationKind,
} from "../types/notification.types";

export interface NotificationTypeMeta {
  labelVi: string;
  searchKeywords: string;
}

export const NOTIFICATION_TYPE_META: Record<NotificationKind, NotificationTypeMeta> = {
  FRIEND_REQUEST: {
    labelVi: "Lời mời kết bạn",
    searchKeywords: "loi moi ket ban friend request ban be",
  },
  FRIEND_REQUEST_ACCEPTED: {
    labelVi: "Chấp nhận kết bạn",
    searchKeywords: "chap nhan ket ban friend request accepted dong y ban be",
  },
  POST_HIDDEN: {
    labelVi: "Bài viết bị ẩn",
    searchKeywords: "bai viet bi an post hidden hide kiem duyet",
  },
  POST_RESTORED: {
    labelVi: "Khôi phục bài viết",
    searchKeywords: "khoi phuc bai viet post restored restore mo lai",
  },
  POST_REMOVED: {
    labelVi: "Gỡ bài viết",
    searchKeywords: "go bai viet xoa bai post removed remove delete",
  },
  COMMENT_REMOVED: {
    labelVi: "Gỡ bình luận",
    searchKeywords: "go binh luan xoa binh luan comment removed remove delete",
  },
  POST_APPEAL_SUBMITTED: {
    labelVi: "Khiếu nại bài viết",
    searchKeywords: "khieu nai bai viet gui khieu nai post appeal submitted review",
  },
  POST_APPEAL_REJECTED: {
    labelVi: "Từ chối khiếu nại",
    searchKeywords: "tu choi khieu nai post appeal rejected reject",
  },
  POST_AI_REVIEW_SUBMITTED: {
    labelVi: "Bài viết chờ duyệt AI",
    searchKeywords: "bai viet ai chan cho duyet thu cong kiem duyet admin ai review submitted pending",
  },
  POST_AI_REVIEW_APPROVED: {
    labelVi: "Bài viết đã được duyệt",
    searchKeywords: "bai viet da duoc admin duyet dang bai ai review approved published",
  },
  POST_AI_REVIEW_REJECTED: {
    labelVi: "Từ chối đăng bài viết",
    searchKeywords: "bai viet khong duoc duyet tu choi dang ai review rejected denied",
  },
  POST_VIOLATION_FLAGGED: {
    labelVi: "Vi phạm bài viết",
    searchKeywords: "canh bao vi pham bai viet bao cao post violation flagged report",
  },
  AVATAR_VIOLATION_FLAGGED: {
    labelVi: "Vi phạm ảnh đại diện",
    searchKeywords: "vi pham anh dai dien avatar violation flagged profile",
  },
  COVER_VIOLATION_FLAGGED: {
    labelVi: "Vi phạm ảnh bìa",
    searchKeywords: "vi pham anh bia cover violation flagged banner",
  },
  POST_REACTED: {
    labelVi: "Cảm xúc bài viết",
    searchKeywords: "cam xuc bai viet thich reaction reacted like",
  },
  POST_COMMENTED: {
    labelVi: "Bình luận mới",
    searchKeywords: "binh luan moi bai viet post commented comment",
  },
  COMMENT_REPLIED: {
    labelVi: "Phản hồi bình luận",
    searchKeywords: "phan hoi tra loi binh luan comment replied reply",
  },
  COMMENT_REACTED: {
    labelVi: "Cảm xúc bình luận",
    searchKeywords: "cam xuc binh luan comment reacted like reaction",
  },
  POST_SHARED: {
    labelVi: "Chia sẻ bài viết",
    searchKeywords: "chia se bai viet post shared share",
  },
  POST_MENTIONED: {
    labelVi: "Nhắc đến trong bài viết",
    searchKeywords: "nhac den tag mention bai viet post mentioned",
  },
  COMMENT_MENTIONED: {
    labelVi: "Nhắc đến trong bình luận",
    searchKeywords: "nhac den tag mention binh luan comment mentioned",
  },
  SYSTEM_ANNOUNCEMENT: {
    labelVi: "Thông báo hệ thống",
    searchKeywords: "thong bao he thong co dinh system announcement notice",
  },
  SUPPORT_REQUEST_CREATED: {
    labelVi: "Yêu cầu hỗ trợ mới",
    searchKeywords: "yeu cau ho tro moi support request created client",
  },
  SUPPORT_REQUEST_ACCEPTED: {
    labelVi: "Tiếp nhận yêu cầu hỗ trợ",
    searchKeywords: "tiep nhan yeu cau ho tro chap nhan support request accepted",
  },
  SUPPORT_ADMIN_ADDED: {
    labelVi: "Thêm quản trị viên hỗ trợ",
    searchKeywords: "them quan tri vien ho tro support admin added collaborator",
  },
  SUPPORT_ADMIN_REMOVED: {
    labelVi: "Gỡ quản trị viên khỏi hội thoại",
    searchKeywords: "go xoa quan tri vien hoi thoai support admin removed",
  },
  SUPPORT_ADMIN_ASSIGNED: {
    labelVi: "Phân công hỗ trợ",
    searchKeywords: "phan cong ho tro support admin assigned duoc them hoi thoai",
  },
  SUPPORT_OUTREACH_INITIATED: {
    labelVi: "Liên hệ hỗ trợ từ quản trị",
    searchKeywords: "lien he ho tro tu quan tri support outreach initiated admin",
  },
  GROUP_JOIN_REQUEST: {
    labelVi: "Yêu cầu gia nhập nhóm",
    searchKeywords: "hoi nhom yeu cau gia nhap xin vao nhom cho duyet group join request",
  },
  GROUP_JOIN_APPROVED: {
    labelVi: "Được duyệt vào hội nhóm",
    searchKeywords: "hoi nhom duoc duyet chap nhan gia nhap group join approved",
  },
  GROUP_JOIN_REJECTED: {
    labelVi: "Từ chối gia nhập nhóm",
    searchKeywords: "hoi nhom tu choi gia nhap group join rejected",
  },
  GROUP_INVITATION: {
    labelVi: "Lời mời vào hội nhóm",
    searchKeywords: "loi moi tham gia hoi nhom group invitation",
  },
  GROUP_POST_PENDING: {
    labelVi: "Bài viết chờ duyệt trong nhóm",
    searchKeywords: "bai viet cho duyet kiem duyet trong hoi nhom group post pending",
  },
  GROUP_POST_APPROVED: {
    labelVi: "Bài viết trong nhóm đã duyệt",
    searchKeywords: "bai viet trong hoi nhom da duoc duyet group post approved",
  },
  GROUP_POST_REJECTED: {
    labelVi: "Bài viết trong nhóm bị từ chối",
    searchKeywords: "bai viet trong hoi nhom bi tu choi ly do group post rejected",
  },
  GROUP_ROLE_UPDATED: {
    labelVi: "Cập nhật vai trò nhóm",
    searchKeywords: "cap nhat vai tro quan tri vien hoi nhom group role updated",
  },
  GROUP_MEMBER_REMOVED: {
    labelVi: "Rời khỏi danh sách nhóm",
    searchKeywords: "xoa khoi hoi nhom group member removed",
  },
  GROUP_LOCKED: {
    labelVi: "Hội nhóm bị tạm khóa",
    searchKeywords: "hoi nhom bi tam khoa group locked",
  },
  GROUP_UNLOCKED: {
    labelVi: "Hội nhóm được mở khóa",
    searchKeywords: "hoi nhom duoc mo khoa group unlocked",
  },
  GROUP_REMOVED: {
    labelVi: "Hội nhóm đã giải tán",
    searchKeywords: "hoi nhom da giai tan xoa group removed",
  },
  GROUP_VIOLATION_FLAGGED: {
    labelVi: "Vi phạm hội nhóm",
    searchKeywords: "vi pham hoi nhom canh bao group violation flagged",
  },
  GROUP_AVATAR_VIOLATION_FLAGGED: {
    labelVi: "Vi phạm ảnh đại diện nhóm",
    searchKeywords: "vi pham anh dai dien hoi nhom group avatar violation flagged",
  },
  GROUP_COVER_VIOLATION_FLAGGED: {
    labelVi: "Vi phạm ảnh bìa nhóm",
    searchKeywords: "vi pham anh bia hoi nhom group cover violation flagged",
  },
  REPORT_RESOLVED: {
    labelVi: "Báo cáo đã được xử lý",
    searchKeywords: "bao cao vi pham da duoc xu ly ket qua report resolved",
  },
  REPORT_DISMISSED: {
    labelVi: "Báo cáo đã được xem xét",
    searchKeywords: "bao cao vi pham khong vi pham bo qua report dismissed",
  },
  ACCOUNT_WARNED: {
    labelVi: "Cảnh cáo vi phạm",
    searchKeywords: "canh cao tai khoan vi pham tieu chuan cong dong account warned warning",
  },
  ACCOUNT_APPEAL_APPROVED: {
    labelVi: "Khiếu nại tài khoản được chấp nhận",
    searchKeywords: "khieu nai tai khoan duoc chap nhan mo khoa account appeal approved",
  },
  REPORT_SUBMITTED: {
    labelVi: "Báo cáo vi phạm mới",
    searchKeywords: "bao cao vi pham moi nguoi dung gui kiem duyet report submitted",
  },
  ACCOUNT_APPEAL_SUBMITTED: {
    labelVi: "Khiếu nại tài khoản mới",
    searchKeywords: "khieu nai tai khoan bi khoa moi xin mo khoa account appeal submitted",
  },
  FOLLOWED_USER_POST: {
    labelVi: "Bài viết mới từ người bạn theo dõi",
    searchKeywords: "bai viet moi nguoi theo doi followed user post",
  },
  GROUP_CHAT_JOIN_REQUEST: {
    labelVi: "Yêu cầu vào nhóm trò chuyện",
    searchKeywords: "yeu cau vao nhom tro chuyen phe duyet group chat join request",
  },
  GROUP_CHAT_BLOCKED_INVITE: {
    labelVi: "Cảnh báo lời mời nhóm có người đã chặn",
    searchKeywords: "nguoi chan moi vao nhom tro chuyen group chat blocked invite",
  },
  GROUP_CHAT_BLOCKED_MEMBER_ADDED: {
    labelVi: "Người bạn đã chặn vào nhóm trò chuyện",
    searchKeywords: "nguoi bi chan vao nhom tro chuyen group chat blocked member added",
  },
};

const USER_RELATED_TYPES = new Set<NotificationKind>([
  "ACCOUNT_WARNED",
  "ACCOUNT_APPEAL_APPROVED",
  "REPORT_RESOLVED",
  "REPORT_DISMISSED",
  "AVATAR_VIOLATION_FLAGGED",
  "COVER_VIOLATION_FLAGGED",
  "FRIEND_REQUEST",
  "FRIEND_REQUEST_ACCEPTED",
]);

const POST_AND_COMMENT_TYPES = new Set<NotificationKind>([
  "POST_HIDDEN",
  "POST_RESTORED",
  "POST_REMOVED",
  "COMMENT_REMOVED",
  "POST_VIOLATION_FLAGGED",
  "POST_REACTED",
  "POST_COMMENTED",
  "COMMENT_REPLIED",
  "COMMENT_REACTED",
  "POST_SHARED",
  "POST_MENTIONED",
  "COMMENT_MENTIONED",
]);

const SUPPORT_TYPES = new Set<NotificationKind>([
  "SUPPORT_REQUEST_CREATED",
  "SUPPORT_REQUEST_ACCEPTED",
  "SUPPORT_ADMIN_ADDED",
  "SUPPORT_ADMIN_REMOVED",
  "SUPPORT_ADMIN_ASSIGNED",
  "SUPPORT_OUTREACH_INITIATED",
]);

export function normalizeNotificationSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

export function getNotificationTypeLabel(type: NotificationKind): string {
  return NOTIFICATION_TYPE_META[type]?.labelVi ?? "Thông báo";
}

export function matchesNotificationSearch(
  notification: AppNotification,
  rawQuery: string,
): boolean {
  const normalizedQuery = normalizeNotificationSearchText(rawQuery);
  if (!normalizedQuery) return true;

  const tokens = normalizedQuery.split(" ").filter(Boolean);
  if (tokens.length === 0) return true;

  const typeMeta = NOTIFICATION_TYPE_META[notification.type];
  const corpus = normalizeNotificationSearchText(
    [
      notification.title,
      notification.description,
      notification.actor?.fullName ?? "",
      notification.type,
      notification.type.replace(/_/g, " "),
      notification.targetPath ?? "",
      typeMeta?.labelVi ?? "",
      typeMeta?.searchKeywords ?? "",
    ].join(" "),
  );

  return tokens.every((token) => corpus.includes(token));
}

function safeDecodePathSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function resolveAdminNotificationRoute(
  notification: AppNotification,
): AdminNotificationRouteResolution {
  if (notification.type === "SYSTEM_ANNOUNCEMENT") {
    return { targetPath: null, isSystemFixed: true, destinationLabel: null };
  }

  const rawPath = notification.targetPath?.trim();
  if (!rawPath) {
    return { targetPath: null, isSystemFixed: true, destinationLabel: null };
  }

  if (!rawPath.startsWith("/") || rawPath.startsWith("//") || rawPath.startsWith("/\\")) {
    return { targetPath: null, isSystemFixed: true, destinationLabel: null };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawPath, "https://lyora.local");
  } catch {
    return { targetPath: null, isSystemFixed: true, destinationLabel: null };
  }

  const pathname = parsedUrl.pathname.replace(/\/+$/, "") || "/";

  if (rawPath.startsWith("/admin")) {
    if (pathname === "/admin/posts") {
      if (parsedUrl.searchParams.get("tab") === "appeals") {
        return {
          targetPath: rawPath,
          isSystemFixed: false,
          destinationLabel: "Khiếu nại bài viết",
        };
      }
      if (parsedUrl.searchParams.get("tab") === "ai-reviews") {
        return {
          targetPath: rawPath,
          isSystemFixed: false,
          destinationLabel: "Chờ duyệt AI",
        };
      }
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel:
          parsedUrl.searchParams.has("postId") || rawPath.includes("postId=")
            ? "Chi tiết bài viết"
            : "Quản lý bài viết",
      };
    }

    if (/^\/admin\/users\/[^/]+$/.test(pathname)) {
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel: "Hồ sơ người dùng",
      };
    }

    if (pathname === "/admin/users") {
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel: "Quản lý người dùng",
      };
    }

    if (/^\/admin\/groups\/[^/]+$/.test(pathname)) {
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel: "Chi tiết hội nhóm",
      };
    }

    if (pathname === "/admin/groups") {
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel: "Quản lý hội nhóm",
      };
    }

    if (pathname === "/admin/messages") {
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel: "Hội thoại quản trị",
      };
    }

    if (pathname === "/admin/support") {
      if (
        parsedUrl.searchParams.get("tab") === "conversations" ||
        parsedUrl.searchParams.has("conversationId")
      ) {
        return {
          targetPath: rawPath,
          isSystemFixed: false,
          destinationLabel: "Hội thoại hỗ trợ",
        };
      }
      if (
        parsedUrl.searchParams.has("requestId") ||
        rawPath.includes("requestId=")
      ) {
        return {
          targetPath: rawPath,
          isSystemFixed: false,
          destinationLabel: "Chi tiết yêu cầu hỗ trợ",
        };
      }
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel: "Hỗ trợ người dùng",
      };
    }

    if (pathname === "/admin/reports") {
      return {
        targetPath: rawPath,
        isSystemFixed: false,
        destinationLabel:
          parsedUrl.searchParams.get("tab") === "account-appeals"
            ? "Khiếu nại tài khoản"
            : "Báo cáo & Kiểm duyệt",
      };
    }

    return {
      targetPath: rawPath,
      isSystemFixed: false,
      destinationLabel: "Bảng điều khiển",
    };
  }

  const postMatch = pathname.match(/^\/posts?\/([^/]+)$/);
  if (postMatch) {
    const postId = safeDecodePathSegment(postMatch[1]).trim();
    if (postId) {
      return {
        targetPath: `/admin/posts?postId=${encodeURIComponent(postId)}`,
        isSystemFixed: false,
        destinationLabel: "Chi tiết bài viết",
      };
    }
  }

  if (notification.type === "POST_AI_REVIEW_SUBMITTED") {
    return {
      targetPath: "/admin/posts?tab=ai-reviews",
      isSystemFixed: false,
      destinationLabel: "Chờ duyệt AI",
    };
  }

  if (
    notification.type === "POST_APPEAL_SUBMITTED" ||
    notification.type === "POST_APPEAL_REJECTED"
  ) {
    return {
      targetPath: "/admin/posts?tab=appeals",
      isSystemFixed: false,
      destinationLabel: "Khiếu nại bài viết",
    };
  }

  if (
    USER_RELATED_TYPES.has(notification.type) ||
    pathname === "/friends" ||
    pathname.startsWith("/friends/") ||
    pathname === "/me" ||
    pathname.startsWith("/me/")
  ) {
    const actorId = notification.actorId?.trim();
    if (actorId) {
      return {
        targetPath: `/admin/users/${encodeURIComponent(actorId)}`,
        isSystemFixed: false,
        destinationLabel: "Hồ sơ người dùng",
      };
    }
    return {
      targetPath: "/admin/users",
      isSystemFixed: false,
      destinationLabel: "Quản lý người dùng",
    };
  }

  if (POST_AND_COMMENT_TYPES.has(notification.type)) {
    return {
      targetPath: "/admin/posts",
      isSystemFixed: false,
      destinationLabel: "Quản lý bài viết",
    };
  }

  if (
    notification.type.startsWith("GROUP_") ||
    pathname === "/groups" ||
    pathname.startsWith("/groups/")
  ) {
    const groupMatch = pathname.match(/^\/groups\/([^/]+)$/);
    if (groupMatch) {
      const groupId = safeDecodePathSegment(groupMatch[1]).trim();
      if (groupId) {
        return {
          targetPath: `/admin/groups/${encodeURIComponent(groupId)}`,
          isSystemFixed: false,
          destinationLabel: "Chi tiết hội nhóm",
        };
      }
    }
    return {
      targetPath: "/admin/groups",
      isSystemFixed: false,
      destinationLabel: "Quản lý hội nhóm",
    };
  }

  if (SUPPORT_TYPES.has(notification.type) || pathname === "/support") {
    if (
      parsedUrl.searchParams.get("tab") === "conversations" ||
      parsedUrl.searchParams.has("conversationId")
    ) {
      return {
        targetPath: `/admin/support${parsedUrl.search}`,
        isSystemFixed: false,
        destinationLabel: "Hội thoại hỗ trợ",
      };
    }
    if (parsedUrl.searchParams.has("requestId")) {
      return {
        targetPath: `/admin/support${parsedUrl.search}`,
        isSystemFixed: false,
        destinationLabel: "Chi tiết yêu cầu hỗ trợ",
      };
    }
    return {
      targetPath: "/admin/support",
      isSystemFixed: false,
      destinationLabel: "Hỗ trợ người dùng",
    };
  }

  return {
    targetPath: "/admin",
    isSystemFixed: false,
    destinationLabel: "Bảng điều khiển",
  };
}
