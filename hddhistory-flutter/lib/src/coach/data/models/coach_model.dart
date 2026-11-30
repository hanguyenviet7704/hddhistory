part of '../../coach.dart';

/// Hình dạng đường truyền của các endpoint `/api/v1/coach/*` phía người học
/// (spec coach lịch sử §5b).
///
/// Mọi trường đều có mặc định: server đang được viết song song, và một trường
/// thiếu không được phép làm cả cuộc trò chuyện ném lỗi giải mã. Enum có
/// `unknownEnumValue` vì cùng lý do — một loại thực thể hay trạng thái mới ở
/// server phải rơi về dạng hiển thị được, không phải một lỗi.

@freezed
abstract class CoachStatusModel with _$CoachStatusModel {
  const factory CoachStatusModel({@Default(false) bool enabled}) = _CoachStatusModel;

  factory CoachStatusModel.fromJson(Map<String, dynamic> json) => _$CoachStatusModelFromJson(json);
}

@freezed
abstract class CoachEntityRefModel with _$CoachEntityRefModel {
  const factory CoachEntityRefModel({
    @Default('') String id,
    @JsonKey(unknownEnumValue: KgEntityType.unknown) @Default(KgEntityType.unknown) KgEntityType type,
    @Default('') String name,
  }) = _CoachEntityRefModel;

  factory CoachEntityRefModel.fromJson(Map<String, dynamic> json) => _$CoachEntityRefModelFromJson(json);
}

@freezed
abstract class CoachFactModel with _$CoachFactModel {
  const factory CoachFactModel({
    @Default(0) int n,
    @Default('') String text,
    @Default(<String>[]) List<String> sources,
  }) = _CoachFactModel;

  factory CoachFactModel.fromJson(Map<String, dynamic> json) => _$CoachFactModelFromJson(json);
}

@freezed
abstract class CoachTurnModel with _$CoachTurnModel {
  const factory CoachTurnModel({
    @Default('') String id,
    @Default('') String question,
    @Default('') String answer,
    @JsonKey(unknownEnumValue: CoachTurnStatus.answered) @Default(CoachTurnStatus.answered) CoachTurnStatus status,
    @Default(<CoachFactModel>[]) List<CoachFactModel> facts,
    @Default(<CoachEntityRefModel>[]) List<CoachEntityRefModel> entities,
    @Default(<CoachEntityRefModel>[]) List<CoachEntityRefModel> followUps,
    @Default(<String>[]) List<String> suggestions,
    String? createdAt,
  }) = _CoachTurnModel;

  factory CoachTurnModel.fromJson(Map<String, dynamic> json) => _$CoachTurnModelFromJson(json);
}

@freezed
abstract class CoachContextModel with _$CoachContextModel {
  const factory CoachContextModel({
    @JsonKey(unknownEnumValue: CoachContextKind.free) @Default(CoachContextKind.free) CoachContextKind kind,
    String? title,
    @Default(<CoachEntityRefModel>[]) List<CoachEntityRefModel> entities,
  }) = _CoachContextModel;

  factory CoachContextModel.fromJson(Map<String, dynamic> json) => _$CoachContextModelFromJson(json);
}

@freezed
abstract class CoachConversationModel with _$CoachConversationModel {
  const factory CoachConversationModel({
    @Default('') String id,
    @Default(CoachContextModel()) CoachContextModel context,
    @Default(<String>[]) List<String> suggestions,
    @Default(<CoachTurnModel>[]) List<CoachTurnModel> turns,
    String? createdAt,
  }) = _CoachConversationModel;

  factory CoachConversationModel.fromJson(Map<String, dynamic> json) => _$CoachConversationModelFromJson(json);
}

extension CoachEntityRefModelX on CoachEntityRefModel {
  CoachEntityRef toEntity() => CoachEntityRef(id: id, type: type, name: name);
}

extension CoachFactModelX on CoachFactModel {
  CoachFact toEntity() => CoachFact(n: n, text: text, sources: sources.where((s) => s.trim().isNotEmpty).toList());
}

/// Một tham chiếu không có id là dữ liệu hỏng, không phải một chip rỗng — bỏ
/// hẳn thay vì dựng một chip bấm vào sẽ hỏi "Kể cho mình về ".
List<CoachEntityRef> _coachRefs(List<CoachEntityRefModel> models) =>
    models.where((m) => m.id.isNotEmpty && m.name.trim().isNotEmpty).map((m) => m.toEntity()).toList();

List<String> _coachSuggestions(List<String> raw) => raw.map((s) => s.trim()).where((s) => s.isNotEmpty).toList();

extension CoachTurnModelX on CoachTurnModel {
  CoachTurn toEntity() => CoachTurn(
    id: id,
    question: question,
    answer: answer,
    status: status,
    // Dữ kiện đánh số từ 1; số 0 là trường bị thiếu, không có marker nào trỏ tới.
    facts: facts.where((f) => f.n > 0 && f.text.trim().isNotEmpty).map((f) => f.toEntity()).toList(),
    entities: _coachRefs(entities),
    followUps: _coachRefs(followUps),
    suggestions: _coachSuggestions(suggestions),
    createdAt: createdAt == null ? null : DateTime.tryParse(createdAt!)?.toLocal(),
  );
}

extension CoachContextModelX on CoachContextModel {
  CoachContext toEntity() {
    final cleanTitle = title?.trim() ?? '';

    return CoachContext(
      kind: kind,
      title: cleanTitle.isEmpty ? null : cleanTitle,
      entities: _coachRefs(entities),
    );
  }
}

extension CoachConversationModelX on CoachConversationModel {
  CoachConversation toEntity() => CoachConversation(
    id: id,
    context: context.toEntity(),
    suggestions: _coachSuggestions(suggestions),
    turns: turns.map((t) => t.toEntity()).toList(),
    createdAt: createdAt == null ? null : DateTime.tryParse(createdAt!)?.toLocal(),
  );
}
