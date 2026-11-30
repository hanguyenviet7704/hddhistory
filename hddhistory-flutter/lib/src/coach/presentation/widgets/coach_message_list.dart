part of '../../coach.dart';

/// Toàn bộ cuộc trò chuyện: lời chào, từng cặp hỏi–đáp, câu đang chờ, và các
/// chip mời hỏi tiếp ở cuối.
///
/// `reverse: true` — danh sách neo ở ĐÁY như mọi khung chat: tin mới hiện ngay
/// trên composer mà không cần tự cuộn, và mở lại một cuộc dài thì rơi thẳng
/// xuống lượt cuối thay vì dừng ở lời chào.
class CoachMessageList extends StatelessWidget {
  final CoachState state;

  const CoachMessageList({super.key, required this.state});

  @override
  Widget build(BuildContext context) {
    final cubit = context.read<CoachCubit>();
    final l10n = context.l10n.coach;
    final conversation = state.conversation!;
    final topic = conversation.context.title;

    // Thứ tự đọc từ trên xuống; đảo lại khi dựng vì danh sách reverse.
    final items = <Widget>[
      CoachCoachBubble(
        key: const ValueKey('coach-greeting'),
        child: AppText(
          topic == null ? l10n.greetingFree : l10n.greetingTopic(title: topic),
          maxLines: 100,
          style: coachBodyStyle,
        ),
      ),
      for (final turn in state.turns) ...[
        CoachQuestionBubble(key: ValueKey('q-${turn.id}'), text: turn.question),
        CoachAnswerBubble(key: ValueKey('a-${turn.id}'), turn: turn),
      ],
      if (state.pendingQuestion != null) CoachQuestionBubble(key: const ValueKey('q-pending'), text: state.pendingQuestion!),
      if (state.sending) const CoachTypingIndicator(key: ValueKey('typing')),
      if (!state.sending && state.askError != null)
        _CoachAskError(
          key: const ValueKey('ask-error'),
          failure: state.askError!,
          onRetry: state.canRetryAsk ? () => unawaited(cubit.retryAsk()) : null,
        ),
      if (state.canAsk && state.askError == null)
        CoachNextQuestions(
          key: ValueKey('next-${state.turns.length}'),
          followUps: state.currentFollowUps,
          suggestions: state.currentSuggestions,
          onFollowUp: (entity) => unawaited(cubit.askAboutEntity(entity, question: l10n.followUpQuestion(name: coachShortName(entity.name)))),
          onSuggestion: (question) => unawaited(cubit.ask(question, source: CoachAskSource.suggestion)),
        ),
    ];

    return ListView.builder(
      reverse: true,
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.fromLTRB(14.w, 12.h, 14.w, 16.h),
      itemCount: items.length,
      itemBuilder: (_, index) => Padding(
        padding: EdgeInsets.only(top: 10.h),
        child: items[items.length - 1 - index],
      ),
    );
  }
}

/// Cỡ chữ thân tin nhắn — dùng chung cho lời chào, câu trả lời và câu hỏi để
/// ba loại bong bóng đọc cùng một nhịp.
TextStyle get coachBodyStyle => AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, height: 1.5);

BorderRadius _coachBubbleRadius({required bool fromCoach}) => BorderRadius.only(
  topLeft: Radius.circular(16.r),
  topRight: Radius.circular(16.r),
  // Đuôi nằm về phía người nói: dưới-trái cho coach, dưới-phải cho người đọc.
  bottomLeft: Radius.circular(fromCoach ? 4.r : 16.r),
  bottomRight: Radius.circular(fromCoach ? 16.r : 4.r),
);

/// Bong bóng bên TRÁI — lời của coach.
class CoachCoachBubble extends StatelessWidget {
  final Widget child;
  final Color background;
  final Color border;

  const CoachCoachBubble({
    super.key,
    required this.child,
    this.background = AppCustomColor.backgroundWhite,
    this.border = AppCustomColor.borderDefault,
  });

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.86),
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 11.h),
        decoration: BoxDecoration(
          color: background,
          borderRadius: _coachBubbleRadius(fromCoach: true),
          border: Border.all(color: border),
        ),
        child: child,
      ),
    );
  }
}

/// Bong bóng bên PHẢI — câu người đọc hỏi. `Text` thường chứ không `AppText`:
/// câu người dùng gõ có thể chứa `<`…`>`, và `AppText` sẽ đọc nó thành HTML.
class CoachQuestionBubble extends StatelessWidget {
  final String text;

  const CoachQuestionBubble({super.key, required this.text});

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerRight,
      child: Container(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.8),
        padding: EdgeInsets.symmetric(horizontal: 14.w, vertical: 10.h),
        decoration: BoxDecoration(color: AppCustomColor.brandPrimary700, borderRadius: _coachBubbleRadius(fromCoach: false)),
        child: Text(text, style: coachBodyStyle.copyWith(color: AppCustomColor.textWhite)),
      ),
    );
  }
}

/// "Coach đang soạn…" — ba chấm nhún nối nhau, kèm chữ để người đọc biết đây
/// là coach đang viết chứ không phải app treo.
class CoachTypingIndicator extends StatefulWidget {
  const CoachTypingIndicator({super.key});

  @override
  State<CoachTypingIndicator> createState() => _CoachTypingIndicatorState();
}

class _CoachTypingIndicatorState extends State<CoachTypingIndicator> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100))..repeat();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// 0 → 1 → 0 trong 60% đầu của chu kỳ, lệch 15% giữa các chấm.
  double _phase(double t, int index) {
    final shifted = (t - index * 0.15) % 1.0;
    if (shifted >= 0.6) return 0;

    return shifted < 0.3 ? shifted / 0.3 : 1 - (shifted - 0.3) / 0.3;
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      label: context.l10n.coach.typing,
      child: CoachCoachBubble(
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            AnimatedBuilder(
              animation: _controller,
              builder: (context, _) => Row(
                mainAxisSize: MainAxisSize.min,
                children: List.generate(3, (i) {
                  final phase = _phase(_controller.value, i);

                  return Padding(
                    padding: EdgeInsets.only(right: i == 2 ? 0 : 4.w),
                    child: Transform.translate(
                      offset: Offset(0, -3.h * phase),
                      child: Opacity(
                        opacity: 0.4 + 0.6 * phase,
                        child: Container(
                          width: 6.w,
                          height: 6.w,
                          decoration: const BoxDecoration(color: AppCustomColor.brandPrimary300, shape: BoxShape.circle),
                        ),
                      ),
                    ),
                  );
                }),
              ),
            ),
            SizedBox(width: 10.w),
            ExcludeSemantics(
              child: AppText(context.l10n.coach.typing, maxLines: 1, style: AppStyle.text13.copyWith(color: AppCustomColor.textTertiary)),
            ),
          ],
        ),
      ),
    );
  }
}

/// Lượt hỏi vừa hỏng: câu giải thích, và nút thử lại nếu thử lại có ích.
class _CoachAskError extends StatelessWidget {
  final CoachFailure failure;
  final VoidCallback? onRetry;

  const _CoachAskError({super.key, required this.failure, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    // Tạm nghỉ và hết lượt là trạng thái, không phải sự cố — tông xám, không đỏ.
    final isState = !failure.isRetryable;

    return CoachCoachBubble(
      background: isState ? AppCustomColor.backgroundGray : AppCustomColor.backgroundError,
      border: isState ? AppCustomColor.borderSecondary : AppCustomColor.backgroundError,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: EdgeInsets.only(top: 2.h),
                child: Icon(
                  isState ? Icons.info_outline_rounded : Icons.error_outline_rounded,
                  size: 18.w,
                  color: isState ? AppCustomColor.textTertiary : AppCustomColor.errorRed,
                ),
              ),
              SizedBox(width: 8.w),
              Flexible(
                child: AppText(coachFailureMessage(context, failure), maxLines: 100, style: coachBodyStyle.copyWith(color: AppCustomColor.textSecondary)),
              ),
            ],
          ),
          if (onRetry != null) ...[
            SizedBox(height: 10.h),
            CoachRetryButton(onPressed: onRetry!),
          ],
        ],
      ),
    );
  }
}
