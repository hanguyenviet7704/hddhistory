part of '../../exam.dart';

String _examPartLabel(BuildContext context, ExamQuestionType type) {
  final l10n = context.l10n.exam;
  return type == ExamQuestionType.mcq ? l10n.sectionMcq : l10n.sectionTrueFalse;
}

String _examOptionLetter(String key) => key.toUpperCase();

/// Source text the question quotes. Never truncated: it is the thing the
/// student has to read to answer.
class ExamPassageBlock extends StatelessWidget {
  const ExamPassageBlock({super.key, required this.passage, this.source});

  final String passage;
  final String? source;

  @override
  Widget build(BuildContext context) {
    final hasSource = source != null && source!.trim().isNotEmpty;
    return Container(
      key: const Key('exam-passage'),
      width: double.infinity,
      padding: EdgeInsets.all(14.w),
      decoration: BoxDecoration(
        color: AppCustomColor.brandPrimary50,
        borderRadius: BorderRadius.circular(14.r),
        border: const Border(left: BorderSide(color: AppCustomColor.brandPrimary, width: 3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AppText(
            passage,
            maxLines: 100,
            style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, height: 1.55),
          ),
          if (hasSource) ...[
            8.verticalSpace,
            AppText(
              source!,
              maxLines: 100,
              style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary, fontStyle: FontStyle.italic),
            ),
          ],
        ],
      ),
    );
  }
}

/// The question being answered: part + number, passage, stem, then the
/// options (MCQ) or the four Đúng/Sai statements.
class ExamQuestionView extends StatelessWidget {
  const ExamQuestionView({
    super.key,
    required this.question,
    required this.answer,
    required this.onChoice,
    required this.onStatement,
  });

  final ExamQuestionEntity question;
  final ExamAnswerEntity? answer;
  final void Function(String key) onChoice;
  final void Function(String key, bool value) onStatement;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final hasPassage = question.passage != null && question.passage!.trim().isNotEmpty;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 10.w,
          runSpacing: 6.h,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            ExamTag(label: _examPartLabel(context, question.type)),
            AppText(
              l10n.questionLabel(number: question.number),
              style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w800),
            ),
          ],
        ),
        14.verticalSpace,
        if (hasPassage) ...[
          ExamPassageBlock(passage: question.passage!, source: question.passageSource),
          14.verticalSpace,
        ],
        AppText(
          question.stem,
          maxLines: 100,
          style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, height: 1.5, fontWeight: FontWeight.w600),
        ),
        16.verticalSpace,
        if (question.type == ExamQuestionType.mcq)
          for (final option in question.options) ...[
            ExamOptionTile(
              key: ValueKey('exam-option-${question.order}-${option.key}'),
              letter: _examOptionLetter(option.key),
              text: option.text,
              selected: answer?.choice == option.key,
              onTap: () => onChoice(option.key),
            ),
            8.verticalSpace,
          ]
        else
          for (final statement in question.statements) ...[
            ExamStatementRow(
              key: ValueKey('exam-statement-${question.order}-${statement.key}'),
              letter: statement.key,
              text: statement.text,
              value: answer?.statements[statement.key],
              onChanged: (value) => onStatement(statement.key, value),
            ),
            10.verticalSpace,
          ],
      ],
    );
  }
}

class ExamOptionTile extends StatelessWidget {
  const ExamOptionTile({super.key, required this.letter, required this.text, required this.selected, required this.onTap});

  final String letter;
  final String text;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(14.r);
    return Semantics(
      button: true,
      selected: selected,
      label: '$letter. $text',
      excludeSemantics: true,
      child: Material(
        color: selected ? AppCustomColor.brandPrimary50 : AppCustomColor.backgroundWhite,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(color: selected ? AppCustomColor.brandPrimary : AppCustomColor.borderSecondary, width: selected ? 2 : 1),
        ),
        child: InkWell(
          borderRadius: radius,
          onTap: () {
            AppHaptic.select();
            onTap();
          },
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: 52.h),
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 10.h),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _LetterBadge(letter: letter, filled: selected),
                  12.horizontalSpace,
                  Expanded(
                    child: Padding(
                      padding: EdgeInsets.only(top: 3.h),
                      child: AppText(
                        text,
                        maxLines: 100,
                        style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, height: 1.45),
                      ),
                    ),
                  ),
                  if (selected) ...[8.horizontalSpace, Icon(Icons.check_circle_rounded, size: 20.w, color: AppCustomColor.brandPrimary)],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _LetterBadge extends StatelessWidget {
  const _LetterBadge({required this.letter, required this.filled, this.color = AppCustomColor.brandPrimary});

  final String letter;
  final bool filled;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 28.w,
      height: 28.w,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: filled ? color : Colors.transparent,
        border: Border.all(color: filled ? color : AppCustomColor.neutral300, width: 1.5),
      ),
      child: Text(
        letter,
        style: AppStyle.text13.copyWith(
          color: filled ? AppCustomColor.textWhite : AppCustomColor.textSecondary,
          fontWeight: FontWeight.w800,
          height: 1,
        ),
      ),
    );
  }
}

/// One Đúng/Sai statement: its text and a two-way toggle. Tapping the value
/// already chosen clears it, so a statement can be left blank.
class ExamStatementRow extends StatelessWidget {
  const ExamStatementRow({
    super.key,
    required this.letter,
    required this.text,
    required this.value,
    required this.onChanged,
  });

  final String letter;
  final String text;
  final bool? value;
  final void Function(bool value) onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    return ExamCard(
      padding: EdgeInsets.all(12.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AppText(
                '${letter.toLowerCase()})',
                style: AppStyle.text14.copyWith(color: AppCustomColor.brandPrimary700, fontWeight: FontWeight.w800),
              ),
              8.horizontalSpace,
              Expanded(
                child: AppText(
                  text,
                  maxLines: 100,
                  style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, height: 1.45),
                ),
              ),
            ],
          ),
          10.verticalSpace,
          Row(
            children: [
              Expanded(
                child: _TruthButton(
                  key: ValueKey('exam-statement-$letter-true'),
                  label: l10n.statementTrue,
                  icon: Icons.check_rounded,
                  selected: value == true,
                  onTap: () => onChanged(true),
                ),
              ),
              10.horizontalSpace,
              Expanded(
                child: _TruthButton(
                  key: ValueKey('exam-statement-$letter-false'),
                  label: l10n.statementFalse,
                  icon: Icons.close_rounded,
                  selected: value == false,
                  onTap: () => onChanged(false),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _TruthButton extends StatelessWidget {
  const _TruthButton({super.key, required this.label, required this.icon, required this.selected, required this.onTap});

  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(12.r);
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      child: Material(
        color: selected ? AppCustomColor.brandPrimary : AppCustomColor.backgroundGray,
        borderRadius: radius,
        child: InkWell(
          borderRadius: radius,
          onTap: () {
            AppHaptic.select();
            onTap();
          },
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: 48.h),
            child: Center(
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(icon, size: 18.w, color: selected ? AppCustomColor.textWhite : AppCustomColor.textSecondary),
                  6.horizontalSpace,
                  Flexible(
                    child: AppText(
                      label,
                      maxLines: 2,
                      style: AppStyle.text14.copyWith(
                        color: selected ? AppCustomColor.textWhite : AppCustomColor.textSecondary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- result

/// A graded question: what was asked, what the student chose, what was right
/// and why. Right/wrong is always a word and an icon as well as a colour.
class ExamResultQuestionCard extends StatelessWidget {
  const ExamResultQuestionCard({super.key, required this.question});

  final ExamResultQuestionEntity question;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final hasPassage = question.passage != null && question.passage!.trim().isNotEmpty;
    final explanation = question.explanation?.trim() ?? '';

    return ExamCard(
      key: ValueKey('exam-result-question-${question.order}'),
      padding: EdgeInsets.all(14.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Wrap(
                  spacing: 8.w,
                  runSpacing: 6.h,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    AppText(
                      l10n.questionLabel(number: question.number),
                      style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w800),
                    ),
                    ExamTag(label: _examPartLabel(context, question.type)),
                  ],
                ),
              ),
              8.horizontalSpace,
              _ResultBadge(question: question),
            ],
          ),
          if (question.topic != null && question.topic!.trim().isNotEmpty) ...[
            6.verticalSpace,
            AppText(
              question.topic!,
              maxLines: 3,
              style: AppStyle.text12.copyWith(color: AppCustomColor.textTertiary),
            ),
          ],
          12.verticalSpace,
          if (hasPassage) ...[
            ExamPassageBlock(passage: question.passage!, source: question.passageSource),
            12.verticalSpace,
          ],
          AppText(
            question.stem,
            maxLines: 100,
            style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, height: 1.5, fontWeight: FontWeight.w600),
          ),
          12.verticalSpace,
          if (question.type == ExamQuestionType.mcq)
            for (final option in question.options) ...[
              _ResultOptionTile(question: question, option: option),
              8.verticalSpace,
            ]
          else
            for (final statement in question.statements) ...[
              _ResultStatementTile(statement: statement),
              8.verticalSpace,
            ],
          if (explanation.isNotEmpty) ...[
            4.verticalSpace,
            _ExplanationBlock(text: explanation),
          ],
        ],
      ),
    );
  }
}

class _ResultBadge extends StatelessWidget {
  const _ResultBadge({required this.question});

  final ExamResultQuestionEntity question;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final points = l10n.pointsEarned(points: formatExamScore(question.points));

    final (String label, IconData icon, Color color, Color background) = !question.isAnswered
        ? (l10n.notAnswered, Icons.remove_circle_outline_rounded, AppCustomColor.textSecondary, AppCustomColor.backgroundGray)
        : question.correct
        ? (l10n.correct, Icons.check_circle_rounded, AppCustomColor.textPrimary, AppCustomColor.backgroundSuccess)
        : question.type == ExamQuestionType.trueFalse && (question.correctCount ?? 0) > 0
        ? (
            l10n.partialCorrect(count: question.correctCount ?? 0),
            Icons.timelapse_rounded,
            AppCustomColor.textPrimary,
            AppCustomColor.brandPrimary50,
          )
        : (l10n.incorrect, Icons.cancel_rounded, AppCustomColor.textPrimary, AppCustomColor.backgroundError);

    return Semantics(
      label: '$label, $points',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          ExamTag(label: label, icon: icon, color: color, background: background),
          4.verticalSpace,
          AppText(points, style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary)),
        ],
      ),
    );
  }
}

class _ResultOptionTile extends StatelessWidget {
  const _ResultOptionTile({required this.question, required this.option});

  final ExamResultQuestionEntity question;
  final ExamOptionEntity option;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final isCorrect = option.key == question.correctKey;
    final isChosen = option.key == question.chosenKey;

    final Color border = isCorrect
        ? AppCustomColor.successGreen
        : isChosen
        ? AppCustomColor.errorRed
        : AppCustomColor.borderSecondary;
    final Color background = isCorrect
        ? AppCustomColor.backgroundSuccess
        : isChosen
        ? AppCustomColor.backgroundError
        : Colors.transparent;
    final String? tag = isCorrect && isChosen
        ? l10n.chosenAndCorrect
        : isCorrect
        ? l10n.correctAnswer
        : isChosen
        ? l10n.yourAnswer
        : null;

    return Semantics(
      label: '${_examOptionLetter(option.key)}. ${option.text}${tag == null ? '' : '. $tag'}',
      excludeSemantics: true,
      child: Container(
        padding: EdgeInsets.all(10.w),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(12.r),
          border: Border.all(color: border, width: (isCorrect || isChosen) ? 1.5 : 1),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _LetterBadge(letter: _examOptionLetter(option.key), filled: isCorrect || isChosen, color: isCorrect ? AppCustomColor.successGreen : AppCustomColor.errorRed),
            10.horizontalSpace,
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: EdgeInsets.only(top: 3.h),
                    child: AppText(
                      option.text,
                      maxLines: 100,
                      style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, height: 1.45),
                    ),
                  ),
                  if (tag != null) ...[
                    4.verticalSpace,
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(isCorrect ? Icons.check_rounded : Icons.close_rounded, size: 16.w, color: AppCustomColor.textPrimary),
                        4.horizontalSpace,
                        Flexible(
                          child: AppText(
                            tag,
                            maxLines: 3,
                            style: AppStyle.text12.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ResultStatementTile extends StatelessWidget {
  const _ResultStatementTile({required this.statement});

  final ExamResultStatementEntity statement;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    String word(bool v) => v ? l10n.statementTrue : l10n.statementFalse;
    final chosen = statement.chosen;
    final explanation = statement.explanation?.trim() ?? '';
    final okColor = statement.correct ? AppCustomColor.successGreen : AppCustomColor.errorRed;
    final choiceText = chosen == null ? l10n.notAnswered : l10n.statementChosen(value: word(chosen));

    return Semantics(
      label: '${statement.key}) ${statement.text}. $choiceText. ${l10n.statementCorrect(value: word(statement.answer))}',
      excludeSemantics: true,
      child: Container(
        padding: EdgeInsets.all(10.w),
        decoration: BoxDecoration(
          color: statement.correct ? AppCustomColor.backgroundSuccess : (chosen == null ? AppCustomColor.backgroundGray : AppCustomColor.backgroundError),
          borderRadius: BorderRadius.circular(12.r),
          border: Border.all(color: chosen == null ? AppCustomColor.borderSecondary : okColor, width: 1.2),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AppText(
                  '${statement.key.toLowerCase()})',
                  style: AppStyle.text14.copyWith(color: AppCustomColor.brandPrimary700, fontWeight: FontWeight.w800),
                ),
                8.horizontalSpace,
                Expanded(
                  child: AppText(
                    statement.text,
                    maxLines: 100,
                    style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, height: 1.45),
                  ),
                ),
              ],
            ),
            8.verticalSpace,
            Wrap(
              spacing: 12.w,
              runSpacing: 4.h,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      chosen == null
                          ? Icons.remove_circle_outline_rounded
                          : statement.correct
                          ? Icons.check_circle_rounded
                          : Icons.cancel_rounded,
                      size: 16.w,
                      color: chosen == null ? AppCustomColor.textSecondary : okColor,
                    ),
                    4.horizontalSpace,
                    AppText(choiceText, maxLines: 2, style: AppStyle.text12.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700)),
                  ],
                ),
                AppText(
                  l10n.statementCorrect(value: word(statement.answer)),
                  maxLines: 2,
                  style: AppStyle.text12.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                ),
              ],
            ),
            if (explanation.isNotEmpty) ...[
              6.verticalSpace,
              AppText(
                explanation,
                maxLines: 100,
                style: AppStyle.text13.copyWith(color: AppCustomColor.textSecondary, height: 1.45),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ExplanationBlock extends StatelessWidget {
  const _ExplanationBlock({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(12.w),
      decoration: BoxDecoration(color: AppCustomColor.backgroundGray, borderRadius: BorderRadius.circular(12.r)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.lightbulb_outline_rounded, size: 16.w, color: AppCustomColor.brandPrimary700),
              6.horizontalSpace,
              AppText(
                context.l10n.exam.solution,
                style: AppStyle.text12.copyWith(color: AppCustomColor.brandPrimary700, fontWeight: FontWeight.w800),
              ),
            ],
          ),
          6.verticalSpace,
          AppText(
            text,
            maxLines: 100,
            style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, height: 1.5),
          ),
        ],
      ),
    );
  }
}
