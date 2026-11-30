part of '../../coach.dart';

/// Cuộc trò chuyện gần nhất của mỗi bối cảnh, trong bộ nhớ của lần chạy app.
///
/// Đóng sheet là đặt điện thoại xuống, không phải kết thúc: mở lại bong bóng
/// trong một lúc thì thấy đúng những gì vừa hỏi, không phải một màn chào mới.
/// Quá [ttl] không đụng tới thì coi như chuyện cũ và mở cuộc mới — câu hỏi
/// sáng nay không nên chờ sẵn ở đó tới tối.
///
/// Chỉ giữ id. Nội dung luôn nạp lại từ server, nên đổi tài khoản giữa chừng
/// chỉ tốn một lần 404 rồi mở cuộc mới, không lộ gì của người trước.
@lazySingleton
class CoachConversationMemory {
  static const Duration ttl = Duration(minutes: 30);

  final Map<String, ({String id, DateTime at})> _byContext = {};

  /// Khoá bối cảnh: mỗi thực thể, mỗi keypoint, và hỏi tự do là một ngăn.
  static String keyFor({String? entityId, String? keypointId}) {
    if (entityId != null && entityId.isNotEmpty) return 'entity:$entityId';
    if (keypointId != null && keypointId.isNotEmpty) return 'keypoint:$keypointId';

    return 'free';
  }

  String? recall(String key, {DateTime? now}) {
    final entry = _byContext[key];
    if (entry == null) return null;
    if ((now ?? DateTime.now()).difference(entry.at) > ttl) {
      _byContext.remove(key);

      return null;
    }

    return entry.id;
  }

  void remember(String key, String id, {DateTime? now}) {
    if (id.isEmpty) return;
    _byContext[key] = (id: id, at: now ?? DateTime.now());
  }

  void forget(String key) => _byContext.remove(key);
}
