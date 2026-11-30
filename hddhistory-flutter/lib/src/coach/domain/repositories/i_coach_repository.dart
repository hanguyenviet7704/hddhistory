part of '../../coach.dart';

/// Mọi lỗi trả về mang `message` là một [CoachFailure.code] — đọc lại bằng
/// [CoachFailure.fromMessage].
abstract class ICoachRepository {
  TaskEither<AppException, bool> getStatus();

  TaskEither<AppException, CoachConversation> startConversation({String? entityId, String? keypointId});

  TaskEither<AppException, CoachConversation> getConversation(String id);

  TaskEither<AppException, CoachTurn> ask({required String conversationId, required String text});
}
