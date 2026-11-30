part of '../../coach.dart';

/// Một sheet coach: mở (hoặc nối lại) cuộc trò chuyện, rồi hỏi từng câu.
///
/// `@injectable` (factory) chứ không phải singleton như phần lớn cubit của dự
/// án: mỗi lần mở sheet là một cubit mới, sheet đóng thì cubit đóng theo. Cái
/// cần sống lâu hơn sheet — cuộc trò chuyện nào đang dở — nằm ở
/// [CoachConversationMemory], chỉ là một id.
@injectable
class CoachCubit extends Cubit<CoachState> with CubitUseCaseHandlerMixin<CoachState> {
  final StartCoachConversationUseCase _start;
  final GetCoachConversationUseCase _get;
  final AskCoachUseCase _ask;
  final CoachConversationMemory _memory;

  CoachCubit(this._start, this._get, this._ask, this._memory) : super(const CoachState());

  String? _entityId;
  String? _keypointId;

  String get _contextKey => CoachConversationMemory.keyFor(entityId: _entityId, keypointId: _keypointId);

  /// Nối lại cuộc gần nhất của bối cảnh này nếu còn, không thì mở cuộc mới.
  Future<void> open({String? entityId, String? keypointId}) async {
    _entityId = entityId;
    _keypointId = keypointId;

    final rememberedId = _memory.recall(_contextKey);
    if (rememberedId != null) {
      var resumed = false;
      await runUseCase<CoachConversation>(
        usecase: () => _get(rememberedId),
        buildLoadingState: () => state.copyWith(status: CoachLoadStatus.loading, openError: null),
        // Cuộc cũ không nạp được (đã hết hạn, đổi tài khoản, mất mạng): im lặng
        // mở cuộc mới bên dưới. Nếu là mất mạng thật thì lần mở mới hỏng theo
        // và nói đúng điều đó.
        onFailure: (_) => _memory.forget(_contextKey),
        onSuccess: (conversation) {
          resumed = true;
          _apply(conversation);
        },
      );
      if (resumed || isClosed) return;
    }

    await _startNew();
  }

  /// Nút thử lại của màn "không mở được".
  Future<void> retryOpen() => _startNew();

  /// Bỏ cuộc đang có, mở cuộc mới cùng bối cảnh.
  Future<void> restart() async {
    if (state.sending) return;
    _memory.forget(_contextKey);
    await _startNew();
  }

  /// Hỏi một câu. Bỏ qua khi đang gửi, khi coach đã khoá (tạm nghỉ / hết
  /// lượt), hoặc khi câu rỗng — nút gửi đã tắt trong mấy trường hợp đó, đây là
  /// chốt thứ hai cho bàn phím và chip.
  Future<void> ask(String text, {CoachAskSource source = CoachAskSource.typed}) async {
    final question = text.trim();
    final conversation = state.conversation;
    if (question.isEmpty || conversation == null || !state.canAsk) return;

    await _send(conversation.id, question, source);
  }

  /// Chip "hỏi tiếp" của một thực thể. [question] đã dựng sẵn ở tầng hiển thị
  /// ("Kể cho mình về {tên}") vì câu chữ là của l10n, không phải của cubit.
  Future<void> askAboutEntity(CoachEntityRef entity, {required String question}) async {
    if (!state.canAsk) return;
    CoachTracking.followUpTap(entity);
    await ask(question, source: CoachAskSource.followUp);
  }

  /// Gửi lại đúng câu vừa hỏng.
  Future<void> retryAsk() async {
    final question = state.pendingQuestion;
    if (question == null || !state.canRetryAsk) return;

    // 404: cuộc trò chuyện không còn trên server — mở lại cùng bối cảnh rồi
    // hỏi lại đúng câu đó, thay vì bắt người đọc gõ lại.
    if (state.askError == CoachFailure.notFound) {
      _memory.forget(_contextKey);
      await _startNew();
      if (isClosed || !state.isReady) return;
    }

    await _send(state.conversation!.id, question, CoachAskSource.retry);
  }

  Future<void> _startNew() => runUseCase<CoachConversation>(
    usecase: () => _start(entityId: _entityId, keypointId: _keypointId),
    buildLoadingState: () => state.copyWith(status: CoachLoadStatus.loading, openError: null),
    onFailure: (message) {
      if (isClosed) return;
      emit(state.copyWith(status: CoachLoadStatus.failure, openError: CoachFailure.fromMessage(message)));
    },
    onSuccess: _apply,
  );

  void _apply(CoachConversation conversation) {
    _memory.remember(_contextKey, conversation.id);
    if (isClosed) return;
    emit(CoachState(status: CoachLoadStatus.ready, conversation: conversation, turns: conversation.turns));
  }

  Future<void> _send(String conversationId, String question, CoachAskSource source) => runUseCase<CoachTurn>(
    usecase: () => _ask(conversationId: conversationId, text: question),
    buildLoadingState: () => state.copyWith(sending: true, pendingQuestion: question, pendingSource: source, askError: null),
    onFailure: (message) {
      final failure = CoachFailure.fromMessage(message);
      CoachTracking.askFailed(failure: failure, source: source);
      if (isClosed) return;
      emit(state.copyWith(sending: false, askError: failure));
    },
    onSuccess: (turn) {
      CoachTracking.ask(status: turn.status, source: source);
      // Nhớ lại ngay cả khi sheet đã đóng giữa chừng: lượt này đã nằm trên
      // server, mở lại sheet thì nó phải có mặt.
      _memory.remember(_contextKey, conversationId);
      if (isClosed) return;
      emit(state.copyWith(sending: false, pendingQuestion: null, askError: null, turns: [...state.turns, turn]));
    },
  );
}
