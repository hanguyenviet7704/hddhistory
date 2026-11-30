part of '../../coach.dart';

/// Số ký tự tối đa của một câu hỏi — khớp giới hạn server (`text` 1–500 ký
/// tự sau khi trim). Composer chặn gõ quá, use case chặn lần nữa để không gửi
/// một request chắc chắn bị 400.
const int kCoachQuestionMaxLength = 500;

/// Cách coach xử lý một câu hỏi.
///
/// Giá trị `@JsonValue` khớp `CoachTurnStatus` của API. Không có nhánh
/// `unknown`: một trạng thái lạ từ server được đọc thành [answered] (xem
/// `CoachTurnModel`) — câu trả lời vẫn là câu trả lời, chỉ mất kiểu hiển thị
/// riêng.
enum CoachTurnStatus {
  /// Trả lời được, mọi khẳng định có dẫn `[n]`.
  @JsonValue('answered')
  answered,

  /// Đồ thị không có đủ dữ kiện — coach nói rõ và gợi ý thực thể gần nhất.
  @JsonValue('no_data')
  noData,

  /// Câu hỏi không phải lịch sử Việt Nam — coach từ chối lịch sự.
  @JsonValue('out_of_scope')
  outOfScope,

  /// Coach không diễn đạt chắc được, nên trích nguyên dữ kiện của tư liệu.
  @JsonValue('fallback')
  fallback,
}

extension CoachTurnStatusX on CoachTurnStatus {
  /// Tên trên đường truyền — dùng lại cho tham số tracking để số liệu ghép
  /// thẳng được với `history_coach_turns.status` bên API.
  String get raw => switch (this) {
    CoachTurnStatus.answered => 'answered',
    CoachTurnStatus.noData => 'no_data',
    CoachTurnStatus.outOfScope => 'out_of_scope',
    CoachTurnStatus.fallback => 'fallback',
  };
}

/// Cuộc trò chuyện mở từ đâu: tự do, từ hồ sơ một thực thể, hay sau một bài.
enum CoachContextKind {
  @JsonValue('free')
  free,
  @JsonValue('entity')
  entity,
  @JsonValue('keypoint')
  keypoint,
}

/// Vì sao một lời gọi coach hỏng — đủ để màn hình chọn câu và quyết định có
/// cho thử lại hay không, mà không phải biết gì về HTTP.
///
/// Tầng data đổi mã HTTP thành một giá trị ở đây và gói [code] vào
/// `AppException`; cubit đọc ngược lại bằng [fromMessage]. Đi đường vòng qua
/// chuỗi vì `runUseCase` của dự án chỉ đưa thông điệp lỗi cho `onFailure`.
enum CoachFailure {
  /// 403 — admin đang tắt coach.
  paused,

  /// 429 — đã hỏi hết số câu trong ngày.
  quotaReached,

  /// 503 — đồ thị tri thức tạm thời không truy cập được.
  unavailable,

  /// 404 — cuộc trò chuyện (hoặc keypoint) không còn / không thuộc người này.
  notFound,

  /// 400 — câu hỏi rỗng, quá dài, hoặc thực thể không có trong đồ thị.
  invalid,

  /// Không có mạng / hết giờ chờ.
  network,

  /// Mọi thứ khác.
  unknown;

  String get code => 'coach_failure.$name';

  static CoachFailure fromMessage(String message) =>
      CoachFailure.values.firstWhere((failure) => failure.code == message, orElse: () => CoachFailure.unknown);

  /// Thử lại có ích không. Coach tạm nghỉ và hết lượt hôm nay là trạng thái
  /// của server, bấm lại lúc này chỉ nhận đúng câu trả lời đó lần nữa.
  bool get isRetryable => this != CoachFailure.paused && this != CoachFailure.quotaReached;
}

/// Một thực thể trong đồ thị được coach nhắc tới. Dùng lại [KgEntityType] của
/// tính năng tra cứu đồ thị để chip ở đây mang đúng icon và màu của hồ sơ.
@freezed
abstract class CoachEntityRef with _$CoachEntityRef {
  const factory CoachEntityRef({
    required String id,
    required KgEntityType type,
    required String name,
  }) = _CoachEntityRef;
}

/// Một dữ kiện được dẫn trong câu trả lời. [n] khớp marker `[n]` trong
/// `CoachTurn.answer`; [sources] là TÊN nguồn, server đã tra sẵn.
@freezed
abstract class CoachFact with _$CoachFact {
  const factory CoachFact({
    required int n,
    required String text,
    @Default(<String>[]) List<String> sources,
  }) = _CoachFact;
}

/// Một lượt hỏi–đáp.
@freezed
abstract class CoachTurn with _$CoachTurn {
  const factory CoachTurn({
    required String id,
    required String question,

    /// Có marker `[1]`, `[2]`… khớp [facts].
    required String answer,
    required CoachTurnStatus status,
    @Default(<CoachFact>[]) List<CoachFact> facts,

    /// Thực thể coach dựa vào để trả lời.
    @Default(<CoachEntityRef>[]) List<CoachEntityRef> entities,

    /// 0–3 thực thể đáng hỏi tiếp.
    @Default(<CoachEntityRef>[]) List<CoachEntityRef> followUps,

    /// 0–3 câu hỏi gợi ý tiếp.
    @Default(<String>[]) List<String> suggestions,
    DateTime? createdAt,
  }) = _CoachTurn;
}

/// Bối cảnh cuộc trò chuyện. [title] là tên thực thể / tiêu đề bài, null khi
/// hỏi tự do.
@freezed
abstract class CoachContext with _$CoachContext {
  const factory CoachContext({
    @Default(CoachContextKind.free) CoachContextKind kind,
    String? title,
    @Default(<CoachEntityRef>[]) List<CoachEntityRef> entities,
  }) = _CoachContext;
}

@freezed
abstract class CoachConversation with _$CoachConversation {
  const factory CoachConversation({
    required String id,
    @Default(CoachContext()) CoachContext context,

    /// Câu hỏi gợi ý mở đầu.
    @Default(<String>[]) List<String> suggestions,
    @Default(<CoachTurn>[]) List<CoachTurn> turns,
    DateTime? createdAt,
  }) = _CoachConversation;
}
