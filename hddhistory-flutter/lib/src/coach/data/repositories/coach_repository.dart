part of '../../coach.dart';

@LazySingleton(as: ICoachRepository)
class CoachRepository with RestfulRequestHandlerMixin implements ICoachRepository {
  final CoachApi _api;

  CoachRepository(this._api);

  // Mọi lời gọi đều im lặng (không toast): sheet tự hiện lỗi của nó, bằng câu
  // riêng cho từng mã (coach tạm nghỉ, hết lượt, tư liệu chưa truy cập được).
  // Toast chung của mixin sẽ nói chồng lên đúng câu đó bằng thông điệp thô.

  @override
  TaskEither<AppException, bool> getStatus() {
    return callApiWithTransform<CoachStatusModel, bool>(
      apiCall: _api.getStatus,
      transform: (model) => model.enabled,
      defaultValue: false,
      enableErrorMessages: false,
    ).mapLeft(_toCoachException);
  }

  @override
  TaskEither<AppException, CoachConversation> startConversation({String? entityId, String? keypointId}) {
    final body = <String, dynamic>{
      if (entityId != null && entityId.isNotEmpty) 'entityId': entityId,
      // Server nhận tối đa MỘT trong hai (400 nếu gửi cả hai), nên thực thể
      // thắng: nó là bối cảnh hẹp hơn.
      if ((entityId == null || entityId.isEmpty) && keypointId != null && keypointId.isNotEmpty) 'keypointId': keypointId,
    };

    return callApiWithTransform<CoachConversationModel, CoachConversation>(
      apiCall: () => _api.startConversation(body),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    ).mapLeft(_toCoachException);
  }

  @override
  TaskEither<AppException, CoachConversation> getConversation(String id) {
    return callApiWithTransform<CoachConversationModel, CoachConversation>(
      apiCall: () => _api.getConversation(id),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    ).mapLeft(_toCoachException);
  }

  @override
  TaskEither<AppException, CoachTurn> ask({required String conversationId, required String text}) {
    return callApiWithTransform<CoachTurnModel, CoachTurn>(
      apiCall: () => _api.ask(conversationId, {'text': text}),
      transform: (model) => model.toEntity(),
      enableErrorMessages: false,
    ).mapLeft(_toCoachException);
  }
}

/// Gói lý do hỏng vào `AppException` dưới dạng mã [CoachFailure.code] — xem
/// ghi chú ở [CoachFailure]. Mã HTTP chỉ được đọc ở đây, trong tầng data.
AppException _toCoachException(AppException exception) => AppException.server(coachFailureOf(exception).code);

@visibleForTesting
CoachFailure coachFailureOf(AppException exception) {
  return switch (exception) {
    FromDioException(error: final error) => _coachFailureOfDio(error),
    ConnectionException() => CoachFailure.network,
    _ => CoachFailure.unknown,
  };
}

CoachFailure _coachFailureOfDio(DioException error) {
  switch (error.type) {
    case DioExceptionType.connectionError:
    case DioExceptionType.connectionTimeout:
    case DioExceptionType.receiveTimeout:
    case DioExceptionType.sendTimeout:
      return CoachFailure.network;
    default:
      break;
  }

  return switch (error.response?.statusCode) {
    400 => CoachFailure.invalid,
    403 => CoachFailure.paused,
    404 => CoachFailure.notFound,
    429 => CoachFailure.quotaReached,
    503 => CoachFailure.unavailable,
    _ => CoachFailure.unknown,
  };
}
