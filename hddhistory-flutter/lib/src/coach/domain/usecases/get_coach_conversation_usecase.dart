part of '../../coach.dart';

/// Nạp lại một cuộc trò chuyện đã mở, kèm mọi lượt đã hỏi.
@lazySingleton
class GetCoachConversationUseCase implements BaseUseCase<String, CoachConversation> {
  final ICoachRepository _repository;

  GetCoachConversationUseCase(this._repository);

  @override
  TaskEither<AppException, CoachConversation> call(String id) => _repository.getConversation(id);
}
