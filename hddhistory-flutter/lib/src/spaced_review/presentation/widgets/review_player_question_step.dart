part of '../../spaced_review.dart';

class ReviewPlayerQuestionStep extends StatelessWidget {
  const ReviewPlayerQuestionStep({
    super.key,
    required this.state,
    required this.onClose,
    required this.onCheck,
    required this.onSelectChoice,
    required this.onSetOrderedOptionIds,
    required this.onPlaceOption,
    required this.onRemovePlacedOption,
    required this.onToggleWordIndex,
  });

  final SpacedReviewState state;
  final VoidCallback onClose;
  final VoidCallback onCheck;
  final ValueChanged<int> onSelectChoice;
  final ValueChanged<List<int>> onSetOrderedOptionIds;
  final void Function(int slotIndex, int optionId) onPlaceOption;
  final ValueChanged<int> onRemovePlacedOption;
  final ValueChanged<int> onToggleWordIndex;

  @override
  Widget build(BuildContext context) {
    final question = state.currentQuestion;
    if (question == null) return const SizedBox.shrink();

    final questionKey = ValueKey('${question.id}-${state.currentQuestionIndex}');
    final questionContent = ListView(
      padding: EdgeInsets.only(bottom: 20.h),
      children: [
        24.verticalSpace,
        Padding(
          padding: EdgeInsets.symmetric(horizontal: 20.w),
          child: AppText(
            question.questionText,
            maxLines: 12,
            style: AppStyle.text20.copyWith(
              color: const Color(0xFF0D121C),
              fontWeight: FontWeight.w700,
              height: 1.5,
            ),
          ),
        ),
        20.verticalSpace,
        _buildQuestionBody(context, question),
      ],
    );

    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
                child: Row(
                  children: [
                    IconButton(
                      onPressed: () {
                        AppHaptic.select();
                        onClose();
                      },
                      icon: Icon(
                        Icons.close_rounded,
                        color: const Color(0xFF0D121C),
                      ),
                    ),
                    Expanded(
                      child: Center(
                        child: ReviewPlayerProgressDots(
                          count: state.usableQuestions.length,
                          currentIndex: state.currentQuestionIndex,
                        ),
                      ),
                    ),
                    SizedBox(width: 48.w),
                  ],
                ),
              ),
              Expanded(
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 180),
                  switchInCurve: Curves.easeOutCubic,
                  child: KeyedSubtree(key: questionKey, child: questionContent),
                ),
              ),
            ],
          ),
        ),
      bottomNavigationBar: ReviewPlayerBottomCta(
        label: context.l10n.reviewPlayer.check,
        enabled: state.canCheckCurrentQuestion,
        onPressed: onCheck,
        enableSafeArea: true,
      ),
    );
  }

  Widget _buildQuestionBody(BuildContext context, QuestionEntity question) {
    final payload = question.typedPayload;
    return switch (payload) {
      QuestionSingleChoicePayloadEntity() || QuestionMultipleChoicePayloadEntity() || QuestionSingleChoiceNoCorrectAnswerPayloadEntity() => ReviewPlayerChoiceBody(
        state: state,
        question: question,
        onSelectChoice: onSelectChoice,
      ),
      QuestionDragAndDropPayloadEntity(:final answers) => ReviewPlayerDragDropBody(
        state: state,
        question: question,
        slotCount: answers.length,
        onPlaceOption: onPlaceOption,
        onRemovePlacedOption: onRemovePlacedOption,
      ),
      QuestionArrangeTheSequencePayloadEntity() => ReviewPlayerArrangeBody(
        state: state,
        question: question,
        onSetOrderedOptionIds: onSetOrderedOptionIds,
      ),
      QuestionCuesPlacementPayloadEntity(:final targetArea) => ReviewPlayerCuesBody(
        state: state,
        question: question,
        words: _targetWords(targetArea),
        onPlaceOption: onPlaceOption,
        onRemovePlacedOption: onRemovePlacedOption,
      ),
      QuestionStressPlacementPayloadEntity(:final targetArea) => ReviewPlayerStressBody(
        state: state,
        words: _targetWords(targetArea),
        onToggleWordIndex: onToggleWordIndex,
      ),
      _ => const SizedBox.shrink(),
    };
  }
}
