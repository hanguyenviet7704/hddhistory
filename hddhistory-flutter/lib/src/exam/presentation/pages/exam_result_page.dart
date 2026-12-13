part of '../../exam.dart';

/// Score, breakdown and the worked solution of every question.
///
/// Reached right after submitting (state is already in the cubit) or from the
/// history list (the cubit fetches it).
class ExamResultPage extends StatefulWidget {
  const ExamResultPage({super.key, required this.attemptId});

  final String attemptId;

  @override
  State<ExamResultPage> createState() => _ExamResultPageState();
}

class _ExamResultPageState extends State<ExamResultPage> {
  bool _wrongOnly = false;

  @override
  void initState() {
    super.initState();
    unawaited(context.read<ExamSessionCubit>().openResult(widget.attemptId));
    // pushReplacement from the take page fires no didPush for this route.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !canAssertOwnRouteName(context)) return;
      AppDI.injector.get<PageCubit>().setCurrentRouteName(RouteNamed.examResult);
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;

    return Scaffold(
      key: const Key('exam-result-page'),
      backgroundColor: studyThemeScaffoldColor(context, AppCustomColor.backgroundWhite),
      body: Column(
        children: [
          ExamTopBar(title: l10n.resultTitle, onBack: () => context.back()),
          Expanded(
            child: BlocBuilder<ExamSessionCubit, ExamSessionState>(
              builder: (context, state) {
                final result = state.result;
                if (state.status == ExamSessionStatus.failure) {
                  return ExamMessageView(
                    icon: Icons.cloud_off_rounded,
                    title: l10n.resultFailedTitle,
                    body: (state.errorMessage?.trim().isNotEmpty ?? false) ? state.errorMessage!.trim() : l10n.resultFailed,
                    actionLabel: l10n.retry,
                    onAction: () => context.read<ExamSessionCubit>().openResult(widget.attemptId),
                  );
                }
                if (state.status != ExamSessionStatus.result || result == null || result.attemptId != widget.attemptId) {
                  return const ExamSkeleton(itemCount: 3, itemHeight: 160);
                }
                return _ResultBody(
                  result: result,
                  wrongOnly: _wrongOnly,
                  onFilterChanged: (value) {
                    if (value == _wrongOnly) return;
                    AppHaptic.select();
                    setState(() => _wrongOnly = value);
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _ResultBody extends StatelessWidget {
  const _ResultBody({required this.result, required this.wrongOnly, required this.onFilterChanged});

  final ExamResultEntity result;
  final bool wrongOnly;
  final void Function(bool wrongOnly) onFilterChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final wrongSet = result.wrongOrders.toSet();
    // `wrongOrders` is the server's verdict; fall back to the per-question flag
    // if an older attempt came back without it.
    final wrong = result.questions.where((q) => wrongSet.isEmpty ? !q.correct : wrongSet.contains(q.order)).toList();
    final visible = wrongOnly ? wrong : result.questions;

    return ListView(
      key: const Key('exam-result-list'),
      padding: EdgeInsets.fromLTRB(20.w, 4.h, 20.w, MediaQuery.paddingOf(context).bottom + 24.h),
      children: [
        _ScoreSummary(result: result),
        if (result.pendingReview) ...[
          10.verticalSpace,
          Semantics(
            container: true,
            child: Row(
              key: const Key('exam-pending-review-note'),
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.info_outline_rounded, size: 16.w, color: AppCustomColor.textSecondary),
                6.horizontalSpace,
                Expanded(
                  child: AppText(
                    l10n.pendingReview,
                    maxLines: 100,
                    style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary, height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        ],
        16.verticalSpace,
        Wrap(
          spacing: 10.w,
          runSpacing: 8.h,
          children: [
            _FilterChip(
              key: const Key('exam-filter-all'),
              label: l10n.filterAll,
              selected: !wrongOnly,
              onTap: () => onFilterChanged(false),
            ),
            _FilterChip(
              key: const Key('exam-filter-wrong'),
              label: l10n.filterWrong(count: wrong.length),
              selected: wrongOnly,
              onTap: () => onFilterChanged(true),
            ),
          ],
        ),
        14.verticalSpace,
        if (visible.isEmpty)
          Padding(
            padding: EdgeInsets.symmetric(vertical: 32.h),
            child: Column(
              key: const Key('exam-no-wrong'),
              children: [
                Icon(Icons.verified_outlined, size: 40.w, color: AppCustomColor.brandPrimary),
                10.verticalSpace,
                AppText(
                  l10n.noWrong,
                  textAlign: TextAlign.center,
                  maxLines: 100,
                  style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary),
                ),
              ],
            ),
          )
        else
          for (final question in visible) ...[
            ExamResultQuestionCard(question: question),
            12.verticalSpace,
          ],
      ],
    );
  }
}

class _ScoreSummary extends StatelessWidget {
  const _ScoreSummary({required this.result});

  final ExamResultEntity result;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final total = result.questions.length;
    final score = formatExamScore(result.score);
    final max = formatExamScore(result.maxScore);

    return Container(
      key: const Key('exam-score-summary'),
      width: double.infinity,
      padding: EdgeInsets.all(18.w),
      decoration: BoxDecoration(
        color: AppCustomColor.brandPrimary50,
        borderRadius: BorderRadius.circular(20.r),
        border: Border.all(color: AppCustomColor.brandPrimary200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AppText(
            result.title,
            maxLines: 3,
            style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary, fontWeight: FontWeight.w600),
          ),
          6.verticalSpace,
          Semantics(
            label: l10n.scoreSemantics(score: score, max: max),
            excludeSemantics: true,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.baseline,
              textBaseline: TextBaseline.alphabetic,
              children: [
                Text(
                  score,
                  style: AppStyle.text28.copyWith(fontSize: 44.sp, color: AppCustomColor.brandPrimary900, fontWeight: FontWeight.w800, height: 1.1),
                ),
                6.horizontalSpace,
                Text(
                  l10n.scoreMax(max: max),
                  style: AppStyle.text18.copyWith(color: AppCustomColor.textSecondary, fontWeight: FontWeight.w700),
                ),
              ],
            ),
          ),
          14.verticalSpace,
          Wrap(
            spacing: 20.w,
            runSpacing: 10.h,
            children: [
              _Stat(label: l10n.mcqScoreLabel, value: formatExamScore(result.mcqScore)),
              _Stat(label: l10n.trueFalseScoreLabel, value: formatExamScore(result.trueFalseScore)),
              _Stat(label: l10n.correctLabel, value: l10n.correctSummary(correct: result.correctCount, total: total)),
              _Stat(label: l10n.durationLabel, value: formatExamDuration(context, result.durationSec)),
            ],
          ),
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: '$label: $value',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          AppText(label, maxLines: 2, style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary)),
          2.verticalSpace,
          AppText(
            value,
            maxLines: 2,
            style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w800),
          ),
        ],
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({super.key, required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      excludeSemantics: true,
      child: Material(
        color: selected ? AppCustomColor.brandPrimary : AppCustomColor.brandPrimary50,
        borderRadius: BorderRadius.circular(99.r),
        child: InkWell(
          borderRadius: BorderRadius.circular(99.r),
          onTap: onTap,
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: 48.h),
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: 16.w),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (selected) ...[Icon(Icons.check_rounded, size: 16.w, color: AppCustomColor.textWhite), 6.horizontalSpace],
                  AppText(
                    label,
                    maxLines: 2,
                    style: AppStyle.text13.copyWith(
                      color: selected ? AppCustomColor.textWhite : AppCustomColor.brandPrimary700,
                      fontWeight: FontWeight.w700,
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
