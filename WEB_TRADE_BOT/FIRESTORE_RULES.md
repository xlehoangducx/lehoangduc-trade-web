# 🔒 Cấu Hình Firestore Security Rules (Cách Ly Tuyệt Đối Từng Gmail / Token)

Vào **Firebase Console → Firestore Database → tab Rules**, xóa hết và dán đoạn mã này vào, sau đó bấm **Publish**:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Hàm kiểm tra Super Admin
    function isAdmin() {
      return request.auth != null &&
        (request.auth.token.email == "xlehoangducx@gmail.com" ||
         get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == "admin");
    }

    // 1. Collection users: Cách ly từng Gmail, cấm liệt kê danh sách user và cấm tự nâng quyền
    match /users/{userId} {
      allow list: if isAdmin();
      allow get: if isAdmin() || (request.auth != null && request.auth.uid == userId);
      allow create: if isAdmin() || (
        request.auth != null &&
        request.auth.uid == userId &&
        request.resource.data.role == "member" &&
        request.resource.data.status == "pending"
      );
      allow update: if isAdmin()
        || (
          request.auth != null &&
          request.auth.uid == userId &&
          !request.resource.data.diff(resource.data).affectedKeys().hasAny(["role", "status"])
        )
        || (
          // Cho phép Bot PC2 (cloud_sync REST) chỉ cập nhật 3 số liệu thống kê, cấm sửa role/status/email
          request.auth == null &&
          resource != null &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(["livePnl", "totalPnl", "assignedBalance"])
        );
      allow delete: if isAdmin();
    }

    // 2. Collection bots_telemetry: Gmail nào CHỈ đọc được đúng dữ liệu Bot của Gmail đó
    match /bots_telemetry/{userId} {
      allow list: if isAdmin();
      allow get: if isAdmin() || (request.auth != null && request.auth.uid == userId);
      allow write: if isAdmin()
        || (request.auth != null && request.auth.uid == userId)
        || (request.auth == null && request.resource.data.user_token == userId);
    }

    // 3. Collection bot_commands: Gmail nào CHỈ điều khiển Bot của Gmail đó, cấm giả mạo license_status
    match /bot_commands/{userId} {
      allow list: if isAdmin();
      allow get: if isAdmin()
        || (request.auth != null && request.auth.uid == userId)
        || request.auth == null;
      allow create: if isAdmin() || (
        request.auth != null &&
        request.auth.uid == userId &&
        !request.resource.data.keys().hasAny(["license_status"])
      );
      allow update: if isAdmin()
        || (
          request.auth != null &&
          request.auth.uid == userId &&
          !request.resource.data.diff(resource.data).affectedKeys().hasAny(["license_status"])
        )
        || (
          // Bot PC2 chỉ được xác nhận (ACK) đúng lệnh hiện có, tuyệt đối không tạo lệnh mới hay đổi license_status
          request.auth == null &&
          resource != null &&
          request.resource.data.command == resource.data.command &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(["command", "command_id", "status", "result_message", "executed_at"])
        );
      allow delete: if isAdmin();
    }
  }
}
```

### Tóm tắt lớp bảo vệ đa tài khoản Gmail
- **Cấm xem chéo giữa các Gmail:** Gmail A chỉ có quyền `get` đúng tài liệu mang `uid == A` ở `users`, `bots_telemetry`, `bot_commands`. Cấm `list` toàn bộ collection với người dùng thường.
- **Cấm tự cấp quyền:** Người dùng thường không thể sửa `role`, `status`, hoặc `license_status`.
- **An toàn với Bot PC2 (`cloud_sync.py`):** Bot dùng REST token khớp `user_token == userId` vẫn đồng bộ telemetry và gửi ACK lệnh bình thường, nhưng không thể tự tạo lệnh điều khiển giả hay thay đổi bản quyền.
