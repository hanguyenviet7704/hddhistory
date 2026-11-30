part of '../../coach.dart';

/// Hỏi coach một câu trong một cuộc trò chuyện.
///
/// Trim và kiểm độ dài Ở ĐÂY, cùng luật với server (1–500 ký tự sau trim): một
/// câu rỗng hay quá dài là lỗi chắc chắn, không đáng một vòng mạng. Đếm bằng
/// `length` (đơn vị UTF-16) như `string.length` bên NestJS, không đếm theo
/// grapheme — một câu có emoji phải bị chặn ở đúng chỗ server sẽ chặn.
@lazySingleton
class AskCoachUseCase {
  final ICoachRepository _repository;

  AskCoachUseCase(this._repository);

  TaskEither<AppException, CoachTurn> call({required String conversationId, required String text}) {
    final question = text.trim();
    if (conversationId.isEmpty || question.isEmpty || question.length > kCoachQuestionMaxLength) {
      return TaskEither.left(AppException.invalidInput(CoachFailure.invalid.code));
    }

    return _repository.ask(conversationId: conversationId, text: question);
  }
}
