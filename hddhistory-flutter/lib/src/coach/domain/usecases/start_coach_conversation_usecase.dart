part of '../../coach.dart';

/// Mở cuộc trò chuyện mới — tự do, về một thực thể, hoặc về một keypoint.
@lazySingleton
class StartCoachConversationUseCase {
  final ICoachRepository _repository;

  StartCoachConversationUseCase(this._repository);

  TaskEither<AppException, CoachConversation> call({String? entityId, String? keypointId}) =>
      _repository.startConversation(entityId: entityId, keypointId: keypointId);
}
