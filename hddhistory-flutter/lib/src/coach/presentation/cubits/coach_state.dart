part of '../../coach.dart';

/// Trạng thái MỞ cuộc trò chuyện. Một lượt hỏi đang chạy không đổi trạng thái
/// này — nó có cờ [CoachState.sending] riêng, để danh sách tin không nháy
/// thành vòng xoay mỗi lần hỏi.
enum CoachLoadStatus { initial, loading, ready, failure }

@freezed
abstract class CoachState with _$CoachState {
  const factory CoachState({
    @Default(CoachLoadStatus.initial) CoachLoadStatus status,
    CoachConversation? conversation,
    @Default(<CoachTurn>[]) List<CoachTurn> turns,

    /// Câu vừa gửi, chưa có trả lời — hiện ngay bên phải trong lúc chờ, và ở
    /// lại khi lượt hỏng để bấm thử lại.
    String? pendingQuestion,
    @Default(CoachAskSource.typed) CoachAskSource pendingSource,
    @Default(false) bool sending,

    /// Lý do mở không được (chỉ có khi [status] là failure).
    CoachFailure? openError,

    /// Lý do lượt hỏi gần nhất hỏng; null khi nó thành công.
    CoachFailure? askError,
  }) = _CoachState;
}

extension CoachStateX on CoachState {
  bool get isReady => status == CoachLoadStatus.ready && conversation != null;

  /// Coach tạm nghỉ hoặc đã hết lượt hôm nay — composer khoá, không có nút
  /// thử lại.
  bool get isBlocked => askError != null && !askError!.isRetryable;

  bool get canAsk => isReady && !sending && !isBlocked;

  bool get canRetryAsk => !sending && pendingQuestion != null && askError != null && askError!.isRetryable;

  /// Gợi ý đang mời hỏi: của lượt cuối, hoặc gợi ý mở đầu khi chưa hỏi gì.
  List<String> get currentSuggestions {
    if (turns.isEmpty) return conversation?.suggestions ?? const [];

    return turns.last.suggestions;
  }

  List<CoachEntityRef> get currentFollowUps => turns.isEmpty ? const [] : turns.last.followUps;
}
