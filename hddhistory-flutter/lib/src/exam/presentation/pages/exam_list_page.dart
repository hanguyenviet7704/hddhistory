part of '../../exam.dart';

/// "Luyện đề THPT môn Lịch sử": the published papers on top, the student's
/// submitted attempts below.
class ExamListPage extends StatefulWidget {
  const ExamListPage({super.key});

  @override
  State<ExamListPage> createState() => _ExamListPageState();
}

class _ExamListPageState extends State<ExamListPage> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      unawaited(context.read<ExamListCubit>().ensureLoaded());
    });
  }

  Future<void> _pickMode(ExamSummaryEntity paper) async {
    final mode = await showModalBottomSheet<ExamMode>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: AppCustomColor.backgroundWhite,
      builder: (_) => _ExamModeSheet(paper: paper),
    );
    if (mode == null || !mounted) return;
    unawaited(ExamTakeRoute(paperId: paper.id, mode: mode.apiValue).push(context));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;

    // A finished attempt changes the history and each paper's last score.
    return BlocListener<ExamSessionCubit, ExamSessionState>(
      listenWhen: (previous, current) => previous.status != ExamSessionStatus.result && current.status == ExamSessionStatus.result,
      listener: (context, _) => unawaited(context.read<ExamListCubit>().refreshHistory()),
      child: Scaffold(
        key: const Key('exam-list-page'),
        backgroundColor: studyThemeScaffoldColor(context, AppCustomColor.backgroundWhite),
        body: Column(
          children: [
            ExamTopBar(title: l10n.title, onBack: () => context.back(), showBack: false),
            Expanded(
              child: BlocBuilder<ExamListCubit, ExamListState>(
                builder: (context, state) {
                  final cubit = context.read<ExamListCubit>();
                  return switch (state.status) {
                    ExamListStatus.initial || ExamListStatus.loading => const ExamSkeleton(),
                    ExamListStatus.failure => ExamMessageView(
                      icon: Icons.cloud_off_rounded,
                      title: l10n.loadFailedTitle,
                      body: (state.errorMessage?.trim().isNotEmpty ?? false) ? state.errorMessage!.trim() : l10n.loadFailed,
                      actionLabel: l10n.retry,
                      onAction: cubit.load,
                    ),
                    ExamListStatus.empty || ExamListStatus.loaded => RefreshIndicator(
                      onRefresh: cubit.refresh,
                      child: _ExamListBody(state: state, onPickPaper: _pickMode),
                    ),
                  };
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ExamListBody extends StatelessWidget {
  const _ExamListBody({required this.state, required this.onPickPaper});

  final ExamListState state;
  final void Function(ExamSummaryEntity paper) onPickPaper;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    // Clear the floating tab bar, which stays on screen on this route.
    final bottom = floatingNavBarHeight(context) + 24.h + resumeChipClearance(context);

    if (state.status == ExamListStatus.empty) {
      // Nothing published yet. Past attempts (if any) stay reachable under the message.
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.only(bottom: bottom),
        children: [
          Padding(
            padding: EdgeInsets.fromLTRB(32.w, 56.h, 32.w, 8.h),
            child: Column(
              key: const Key('exam-empty'),
              children: [
                Container(
                  width: 84.w,
                  height: 84.w,
                  decoration: const BoxDecoration(color: AppCustomColor.brandPrimary50, shape: BoxShape.circle),
                  child: Icon(Icons.history_edu_rounded, size: 40.w, color: AppCustomColor.brandPrimary),
                ),
                20.verticalSpace,
                AppText(
                  l10n.emptyTitle,
                  textAlign: TextAlign.center,
                  maxLines: 100,
                  style: AppStyle.text18.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                ),
                8.verticalSpace,
                AppText(
                  l10n.emptyBody,
                  textAlign: TextAlign.center,
                  maxLines: 100,
                  style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary),
                ),
                20.verticalSpace,
                OutlinedButton(
                  key: const Key('exam-empty-reload'),
                  style: OutlinedButton.styleFrom(
                    minimumSize: Size(0, 48.h),
                    padding: EdgeInsets.symmetric(horizontal: 24.w),
                    side: const BorderSide(color: AppCustomColor.brandPrimary),
                  ),
                  onPressed: () {
                    AppHaptic.select();
                    unawaited(context.read<ExamListCubit>().refresh());
                  },
                  child: AppText(
                    l10n.reload,
                    style: AppStyle.text14.copyWith(color: AppCustomColor.brandPrimary, fontWeight: FontWeight.w700),
                  ),
                ),
              ],
            ),
          ),
          if (state.history.isNotEmpty) ..._historySection(context),
        ],
      );
    }

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.only(bottom: bottom),
      children: [
        ExamSectionTitle(l10n.papersSection),
        for (final paper in state.exams)
          Padding(
            padding: EdgeInsets.fromLTRB(20.w, 0, 20.w, 10.h),
            child: _ExamPaperCard(
              paper: paper,
              last: state.lastAttemptOf(paper.id),
              onTap: () => onPickPaper(paper),
            ),
          ),
        ..._historySection(context),
      ],
    );
  }

  List<Widget> _historySection(BuildContext context) {
    final l10n = context.l10n.exam;
    return [
      ExamSectionTitle(l10n.historySection),
      if (state.history.isEmpty)
        Padding(
          padding: EdgeInsets.symmetric(horizontal: 20.w),
          child: AppText(
            l10n.historyEmpty,
            maxLines: 100,
            style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary),
          ),
        )
      else
        for (final attempt in state.history)
          Padding(
            padding: EdgeInsets.fromLTRB(20.w, 0, 20.w, 10.h),
            child: _ExamHistoryCard(attempt: attempt, paper: state.paperById(attempt.paperId)),
          ),
    ];
  }
}

class _ExamPaperCard extends StatelessWidget {
  const _ExamPaperCard({required this.paper, required this.last, required this.onTap});

  final ExamSummaryEntity paper;
  final ExamHistoryEntity? last;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final meta = l10n.paperMeta(year: paper.year, count: paper.questionCount, minutes: paper.durationMinutes);
    final lastLabel = last == null ? null : l10n.lastScore(score: formatExamScore(last!.score), max: formatExamScore(last!.maxScore));

    return ExamCard(
      key: ValueKey('exam-paper-${paper.id}'),
      onTap: onTap,
      semanticLabel: '${paper.title}. $meta${lastLabel == null ? '' : '. $lastLabel'}',
      child: Row(
        children: [
          Container(
            width: 44.w,
            height: 44.w,
            decoration: const BoxDecoration(color: AppCustomColor.brandPrimary50, shape: BoxShape.circle),
            child: Icon(Icons.description_outlined, size: 22.w, color: AppCustomColor.brandPrimary),
          ),
          12.horizontalSpace,
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AppText(
                  paper.title,
                  maxLines: 3,
                  style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                ),
                4.verticalSpace,
                AppText(
                  [if (paper.code.isNotEmpty) l10n.paperCode(code: paper.code), meta].join(' · '),
                  maxLines: 3,
                  style: AppStyle.text13.copyWith(color: AppCustomColor.textSecondary),
                ),
                if (lastLabel != null) ...[
                  6.verticalSpace,
                  ExamTag(label: lastLabel, icon: Icons.emoji_events_outlined),
                ],
              ],
            ),
          ),
          8.horizontalSpace,
          Icon(Icons.chevron_right_rounded, size: 24.w, color: AppCustomColor.textTertiary),
        ],
      ),
    );
  }
}

class _ExamHistoryCard extends StatelessWidget {
  const _ExamHistoryCard({required this.attempt, required this.paper});

  final ExamHistoryEntity attempt;
  final ExamSummaryEntity? paper;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final title = paper?.title ?? l10n.unknownPaper;
    final score = '${formatExamScore(attempt.score)}/${formatExamScore(attempt.maxScore)}';
    final modeLabel = attempt.mode == ExamMode.exam ? l10n.modeBadgeExam : l10n.modeBadgePractice;
    final detail = [formatExamDate(attempt.submittedAt), formatExamDuration(context, attempt.durationSec)].where((e) => e.isNotEmpty && e != '-').join(' · ');

    return ExamCard(
      key: ValueKey('exam-attempt-${attempt.id}'),
      onTap: () => ExamResultRoute(attemptId: attempt.id).push(context),
      semanticLabel: '$title. $modeLabel. ${l10n.historyScoreSemantics(score: score)}. $detail',
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                AppText(
                  title,
                  maxLines: 3,
                  style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                ),
                6.verticalSpace,
                Wrap(
                  spacing: 8.w,
                  runSpacing: 4.h,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    ExamTag(label: modeLabel, color: AppCustomColor.textSecondary, background: AppCustomColor.backgroundGray),
                    if (detail.isNotEmpty)
                      AppText(detail, maxLines: 2, style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary)),
                  ],
                ),
              ],
            ),
          ),
          12.horizontalSpace,
          AppText(
            score,
            style: AppStyle.text20.copyWith(color: AppCustomColor.brandPrimary700, fontWeight: FontWeight.w800),
          ),
        ],
      ),
    );
  }
}

class _ExamModeSheet extends StatelessWidget {
  const _ExamModeSheet({required this.paper});

  final ExamSummaryEntity paper;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20.w, 0, 20.w, 20.h),
      child: Column(
        key: const Key('exam-mode-sheet'),
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AppText(
            l10n.modeSheetTitle,
            maxLines: 3,
            style: AppStyle.text18.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w800),
          ),
          4.verticalSpace,
          AppText(
            paper.title,
            maxLines: 3,
            style: AppStyle.text13.copyWith(color: AppCustomColor.textSecondary),
          ),
          16.verticalSpace,
          _ModeOption(
            optionKey: const Key('exam-mode-exam'),
            icon: Icons.timer_outlined,
            title: l10n.modeExamTitle(minutes: paper.durationMinutes),
            body: l10n.modeExamBody,
            highlighted: true,
            onTap: () => Navigator.of(context).pop(ExamMode.exam),
          ),
          10.verticalSpace,
          _ModeOption(
            optionKey: const Key('exam-mode-practice'),
            icon: Icons.edit_note_rounded,
            title: l10n.modePracticeTitle,
            body: l10n.modePracticeBody,
            onTap: () => Navigator.of(context).pop(ExamMode.practice),
          ),
          12.verticalSpace,
          AppText(
            l10n.resumeHint,
            maxLines: 100,
            style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary),
          ),
        ],
      ),
    );
  }
}

class _ModeOption extends StatelessWidget {
  const _ModeOption({
    required this.optionKey,
    required this.icon,
    required this.title,
    required this.body,
    required this.onTap,
    this.highlighted = false,
  });

  final Key optionKey;
  final IconData icon;
  final String title;
  final String body;
  final VoidCallback onTap;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(16.r);
    return Semantics(
      button: true,
      label: '$title. $body',
      excludeSemantics: true,
      child: Material(
        key: optionKey,
        color: highlighted ? AppCustomColor.brandPrimary50 : AppCustomColor.backgroundWhite,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(color: highlighted ? AppCustomColor.brandPrimary : AppCustomColor.borderSecondary, width: highlighted ? 1.5 : 1),
        ),
        child: InkWell(
          borderRadius: radius,
          onTap: () {
            AppHaptic.select();
            onTap();
          },
          child: Padding(
            padding: EdgeInsets.all(14.w),
            child: Row(
              children: [
                Icon(icon, size: 26.w, color: AppCustomColor.brandPrimary),
                12.horizontalSpace,
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      AppText(
                        title,
                        maxLines: 3,
                        style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                      ),
                      4.verticalSpace,
                      AppText(
                        body,
                        maxLines: 100,
                        style: AppStyle.text13.copyWith(color: AppCustomColor.textSecondary),
                      ),
                    ],
                  ),
                ),
                Icon(Icons.chevron_right_rounded, size: 24.w, color: AppCustomColor.textTertiary),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
