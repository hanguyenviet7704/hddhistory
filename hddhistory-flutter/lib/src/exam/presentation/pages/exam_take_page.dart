part of '../../exam.dart';

/// Doing an exam: one question at a time, a clock for the timed mode, a grid
/// to jump around, and a draft that saves itself.
class ExamTakePage extends StatefulWidget {
  const ExamTakePage({super.key, required this.paperId, required this.mode});

  final String paperId;
  final ExamMode mode;

  @override
  State<ExamTakePage> createState() => _ExamTakePageState();
}

class _ExamTakePageState extends State<ExamTakePage> with WidgetsBindingObserver {
  late final ExamSessionCubit _cubit;
  bool _allowPop = false;

  @override
  void initState() {
    super.initState();
    _cubit = context.read<ExamSessionCubit>();
    WidgetsBinding.instance.addObserver(this);
    // Synchronous on purpose: the first frame must already read `loading`, not
    // the previous attempt's leftovers.
    unawaited(_cubit.open(paperId: widget.paperId, mode: widget.mode));
    WidgetsBinding.instance.addPostFrameCallback((_) => _ensureRouteName());
  }

  /// The floating nav must stay hidden while a paper is being taken: its prev /
  /// next / submit bar lives exactly where the pill sits. The route observer
  /// writes this page's name on push, but a dismissed dialog or sheet hands the
  /// pointer back to the page UNDER it (the exam list, a primary route) and the
  /// pill reappears — so the page re-asserts its own name, like the lesson page
  /// does. Only while it is the current route of the branch on screen.
  void _ensureRouteName() {
    if (!mounted || !canAssertOwnRouteName(context)) return;
    AppDI.injector.get<PageCubit>().setCurrentRouteName(RouteNamed.examTake);
  }

  void _ensureRouteNameAfterFrame() {
    WidgetsBinding.instance.addPostFrameCallback((_) => _ensureRouteName());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_cubit.leave());
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive) {
      unawaited(_cubit.flushDraft());
    } else if (state == AppLifecycleState.resumed) {
      _cubit.syncClock();
    }
  }

  Future<void> _confirmLeave() async {
    final state = _cubit.state;
    // Nothing to protect while loading, failed, or already graded.
    if (state.status != ExamSessionStatus.taking) {
      _exit();
      return;
    }
    final l10n = context.l10n.exam;
    final leave = await _confirm(
      title: l10n.leaveTitle,
      body: state.isTimed ? l10n.leaveBodyExam : l10n.leaveBodyPractice,
      confirmLabel: l10n.leaveAction,
      cancelLabel: l10n.keepWorking,
    );
    _ensureRouteNameAfterFrame();
    if (leave == true) _exit();
  }

  void _exit() {
    if (!mounted) return;
    setState(() => _allowPop = true);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.back();
    });
  }

  Future<void> _confirmSubmit() async {
    final state = _cubit.state;
    if (state.status != ExamSessionStatus.taking) return;
    final l10n = context.l10n.exam;
    final total = state.questions.length;
    final submit = await _confirm(
      title: l10n.submitConfirmTitle,
      body: l10n.submitConfirmBody(answered: state.answeredCount, total: total),
      confirmLabel: l10n.submitConfirmAction,
      cancelLabel: l10n.keepWorking,
    );
    _ensureRouteNameAfterFrame();
    if (submit == true) unawaited(_cubit.submit());
  }

  Future<bool?> _confirm({required String title, required String body, required String confirmLabel, required String cancelLabel}) {
    return showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        key: const Key('exam-confirm-dialog'),
        backgroundColor: AppCustomColor.backgroundWhite,
        title: Text(title, style: AppStyle.text18.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w800)),
        content: Text(body, style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary, height: 1.5)),
        actions: [
          TextButton(
            key: const Key('exam-confirm-cancel'),
            style: TextButton.styleFrom(minimumSize: Size(48.w, 48.h)),
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(cancelLabel, style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary, fontWeight: FontWeight.w700)),
          ),
          TextButton(
            key: const Key('exam-confirm-accept'),
            style: TextButton.styleFrom(minimumSize: Size(48.w, 48.h)),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(confirmLabel, style: AppStyle.text14.copyWith(color: AppCustomColor.brandPrimary, fontWeight: FontWeight.w800)),
          ),
        ],
      ),
    );
  }

  Future<void> _openGrid() async {
    AppHaptic.select();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: AppCustomColor.backgroundWhite,
      builder: (_) => BlocProvider.value(
        value: _cubit,
        child: _ExamQuestionGridSheet(onSelect: (index) => _cubit.goTo(index)),
      ),
    );
    _ensureRouteNameAfterFrame();
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<ExamSessionCubit, ExamSessionState>(
      listenWhen: (previous, current) => previous.status != current.status,
      listener: (context, state) => _ensureRouteNameAfterFrame(),
      child: _buildBody(context),
    );
  }

  Widget _buildBody(BuildContext context) {
    final l10n = context.l10n.exam;
    return BlocConsumer<ExamSessionCubit, ExamSessionState>(
      listenWhen: (previous, current) => previous.status != current.status && current.status == ExamSessionStatus.result,
      listener: (context, state) {
        final attemptId = state.result?.attemptId;
        if (attemptId == null) return;
        AppHaptic.success();
        // Replace, so Back from the result lands on the list, not on a graded paper.
        ExamResultRoute(attemptId: attemptId).pushReplacement(context);
      },
      builder: (context, state) {
        final taking = state.status == ExamSessionStatus.taking || state.status == ExamSessionStatus.submitting;

        return PopScope(
          canPop: _allowPop || !taking,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop) unawaited(_confirmLeave());
          },
          child: Scaffold(
            key: const Key('exam-take-page'),
            backgroundColor: studyThemeScaffoldColor(context, AppCustomColor.backgroundWhite),
            body: switch (state.status) {
              ExamSessionStatus.initial || ExamSessionStatus.loading || ExamSessionStatus.result => Column(
                children: [
                  ExamTopBar(title: l10n.loadingPaper, onBack: _confirmLeave),
                  const Expanded(child: ExamSkeleton(itemCount: 3, itemHeight: 140)),
                ],
              ),
              ExamSessionStatus.failure => Column(
                children: [
                  ExamTopBar(title: l10n.title, onBack: _confirmLeave),
                  Expanded(
                    child: ExamMessageView(
                      icon: Icons.cloud_off_rounded,
                      title: l10n.paperFailedTitle,
                      body: (state.errorMessage?.trim().isNotEmpty ?? false) ? state.errorMessage!.trim() : l10n.paperFailed,
                      actionLabel: l10n.retry,
                      onAction: () => _cubit.open(paperId: widget.paperId, mode: widget.mode),
                    ),
                  ),
                ],
              ),
              ExamSessionStatus.taking || ExamSessionStatus.submitting => _TakingBody(
                state: state,
                onBack: _confirmLeave,
                onSubmit: _confirmSubmit,
                onOpenGrid: _openGrid,
              ),
            },
          ),
        );
      },
    );
  }
}

class _TakingBody extends StatelessWidget {
  const _TakingBody({required this.state, required this.onBack, required this.onSubmit, required this.onOpenGrid});

  final ExamSessionState state;
  final VoidCallback onBack;
  final VoidCallback onSubmit;
  final VoidCallback onOpenGrid;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final cubit = context.read<ExamSessionCubit>();
    final question = state.currentQuestion;
    final total = state.questions.length;
    final isLast = state.currentIndex >= total - 1;
    final submitting = state.status == ExamSessionStatus.submitting;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return Stack(
      children: [
        Column(
          children: [
            ExamTopBar(
              title: state.paper?.title ?? l10n.title,
              onBack: onBack,
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (state.isTimed) _ExamTimerPill(remainingSeconds: state.remainingSeconds ?? 0),
                  TextButton(
                    key: const Key('exam-submit-top-button'),
                    style: TextButton.styleFrom(minimumSize: Size(48.w, 48.h), padding: EdgeInsets.symmetric(horizontal: 10.w)),
                    onPressed: submitting ? null : onSubmit,
                    child: AppText(
                      l10n.submit,
                      style: AppStyle.text14.copyWith(color: AppCustomColor.brandPrimary, fontWeight: FontWeight.w800),
                    ),
                  ),
                ],
              ),
            ),
            _ProgressStrip(state: state),
            if (state.errorMessage != null && !submitting)
              _InlineNotice(
                key: const Key('exam-submit-error'),
                icon: Icons.error_outline_rounded,
                text: l10n.submitFailed,
                background: AppCustomColor.backgroundError,
              )
            else if (state.saveFailed)
              _InlineNotice(
                key: const Key('exam-save-error'),
                icon: Icons.cloud_off_rounded,
                text: l10n.saveFailed,
                background: AppCustomColor.brandPrimary50,
              ),
            Expanded(
              child: question == null
                  ? const SizedBox.shrink()
                  : AnimatedSwitcher(
                      duration: reduceMotion ? Duration.zero : const Duration(milliseconds: 180),
                      child: SingleChildScrollView(
                        key: ValueKey('exam-question-${question.order}'),
                        padding: EdgeInsets.fromLTRB(20.w, 8.h, 20.w, 24.h),
                        child: ExamQuestionView(
                          question: question,
                          answer: state.answers[question.order],
                          onChoice: (key) => cubit.selectChoice(question, key),
                          onStatement: (key, value) => cubit.setStatement(question, key, value),
                        ),
                      ),
                    ),
            ),
            _BottomNav(
              isFirst: state.currentIndex <= 0,
              isLast: isLast,
              busy: submitting,
              onGrid: onOpenGrid,
              onPrevious: cubit.previous,
              onNext: cubit.next,
              onSubmit: onSubmit,
            ),
          ],
        ),
        if (submitting)
          Positioned.fill(
            child: ColoredBox(
              key: const Key('exam-submitting-overlay'),
              color: AppCustomColor.backgroundWhite.withValues(alpha: 0.88),
              child: Center(
                child: Semantics(
                  liveRegion: true,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const CircularProgressIndicator(color: AppCustomColor.brandPrimary),
                      16.verticalSpace,
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: 32.w),
                        child: AppText(
                          state.timedOut ? l10n.timeUp : l10n.submitting,
                          textAlign: TextAlign.center,
                          maxLines: 100,
                          style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _ExamTimerPill extends StatelessWidget {
  const _ExamTimerPill({required this.remainingSeconds});

  final int remainingSeconds;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final urgent = remainingSeconds <= 300;
    final time = formatExamClock(remainingSeconds);
    return Semantics(
      label: l10n.timeLeftSemantics(time: time),
      excludeSemantics: true,
      child: Container(
        key: const Key('exam-timer'),
        padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 6.h),
        decoration: BoxDecoration(
          color: urgent ? AppCustomColor.backgroundError : AppCustomColor.brandPrimary50,
          borderRadius: BorderRadius.circular(99.r),
          border: Border.all(color: urgent ? AppCustomColor.errorRed : AppCustomColor.brandPrimary200),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.timer_outlined, size: 16.w, color: AppCustomColor.textPrimary),
            4.horizontalSpace,
            Text(
              time,
              style: AppStyle.text14.copyWith(
                color: AppCustomColor.textPrimary,
                fontWeight: FontWeight.w800,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ProgressStrip extends StatelessWidget {
  const _ProgressStrip({required this.state});

  final ExamSessionState state;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final total = state.questions.length;
    final answered = state.answeredCount;
    return Padding(
      padding: EdgeInsets.fromLTRB(20.w, 4.h, 20.w, 8.h),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 12.w,
            runSpacing: 2.h,
            children: [
              AppText(
                l10n.progressLabel(current: state.currentIndex + 1, total: total),
                style: AppStyle.text13.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
              ),
              AppText(
                l10n.answeredCount(answered: answered, total: total),
                style: AppStyle.text13.copyWith(color: AppCustomColor.textSecondary),
              ),
            ],
          ),
          6.verticalSpace,
          ClipRRect(
            borderRadius: BorderRadius.circular(99.r),
            child: LinearProgressIndicator(
              value: total == 0 ? 0 : answered / total,
              minHeight: 6.h,
              backgroundColor: AppCustomColor.neutral100,
              color: AppCustomColor.brandPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

class _InlineNotice extends StatelessWidget {
  const _InlineNotice({super.key, required this.icon, required this.text, required this.background});

  final IconData icon;
  final String text;
  final Color background;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        margin: EdgeInsets.fromLTRB(20.w, 0, 20.w, 6.h),
        padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 8.h),
        decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(12.r)),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 18.w, color: AppCustomColor.textPrimary),
            8.horizontalSpace,
            Expanded(
              child: AppText(
                text,
                maxLines: 100,
                style: AppStyle.text12.copyWith(color: AppCustomColor.textPrimary, height: 1.4),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _BottomNav extends StatelessWidget {
  const _BottomNav({
    required this.isFirst,
    required this.isLast,
    required this.busy,
    required this.onGrid,
    required this.onPrevious,
    required this.onNext,
    required this.onSubmit,
  });

  final bool isFirst;
  final bool isLast;
  final bool busy;
  final VoidCallback onGrid;
  final VoidCallback onPrevious;
  final VoidCallback onNext;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    return Container(
      padding: EdgeInsets.fromLTRB(12.w, 10.h, 16.w, MediaQuery.paddingOf(context).bottom + 10.h),
      decoration: const BoxDecoration(
        color: AppCustomColor.backgroundWhite,
        border: Border(top: BorderSide(color: AppCustomColor.borderSecondary)),
      ),
      child: Row(
        children: [
          Semantics(
            button: true,
            label: l10n.openGrid,
            excludeSemantics: true,
            child: IconButton(
              key: const Key('exam-grid-button'),
              tooltip: l10n.openGrid,
              constraints: BoxConstraints(minWidth: 48.w, minHeight: 48.h),
              onPressed: busy ? null : onGrid,
              icon: Icon(Icons.grid_view_rounded, size: 24.w, color: AppCustomColor.brandPrimary700),
            ),
          ),
          Expanded(
            child: Align(
              alignment: Alignment.centerRight,
              child: Wrap(
                spacing: 8.w,
                runSpacing: 8.h,
                alignment: WrapAlignment.end,
                children: [
                  OutlinedButton(
                    key: const Key('exam-prev-button'),
                    style: OutlinedButton.styleFrom(
                      minimumSize: Size(48.w, 48.h),
                      padding: EdgeInsets.symmetric(horizontal: 16.w),
                      side: const BorderSide(color: AppCustomColor.borderSecondary),
                    ),
                    onPressed: (isFirst || busy) ? null : onPrevious,
                    child: AppText(
                      l10n.previous,
                      style: AppStyle.text14.copyWith(color: isFirst ? AppCustomColor.textQuaternary : AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                    ),
                  ),
                  FilledButton(
                    key: Key(isLast ? 'exam-submit-button' : 'exam-next-button'),
                    style: FilledButton.styleFrom(
                      backgroundColor: AppCustomColor.brandPrimary,
                      minimumSize: Size(48.w, 48.h),
                      padding: EdgeInsets.symmetric(horizontal: 20.w),
                    ),
                    onPressed: busy ? null : (isLast ? onSubmit : onNext),
                    child: AppText(
                      isLast ? l10n.submit : l10n.next,
                      style: AppStyle.text14.copyWith(color: AppCustomColor.textWhite, fontWeight: FontWeight.w800),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Jump-to-question sheet: every number, grouped by part. Answered cells are
/// filled, the current one has a heavy outline, and a legend plus each cell's
/// semantic label spell it out, so state is never colour alone.
class _ExamQuestionGridSheet extends StatelessWidget {
  const _ExamQuestionGridSheet({required this.onSelect});

  final void Function(int index) onSelect;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    return BlocBuilder<ExamSessionCubit, ExamSessionState>(
      builder: (context, state) {
        final questions = state.questions;
        final parts = <ExamQuestionType>[
          if (questions.any((q) => q.type == ExamQuestionType.mcq)) ExamQuestionType.mcq,
          if (questions.any((q) => q.type == ExamQuestionType.trueFalse)) ExamQuestionType.trueFalse,
        ];

        return SingleChildScrollView(
          key: const Key('exam-grid-sheet'),
          padding: EdgeInsets.fromLTRB(20.w, 0, 20.w, 24.h),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              AppText(
                l10n.gridTitle,
                maxLines: 3,
                style: AppStyle.text18.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w800),
              ),
              4.verticalSpace,
              AppText(
                l10n.answeredCount(answered: state.answeredCount, total: questions.length),
                style: AppStyle.text13.copyWith(color: AppCustomColor.textSecondary),
              ),
              12.verticalSpace,
              Wrap(
                spacing: 16.w,
                runSpacing: 6.h,
                children: [
                  _LegendDot(label: l10n.legendAnswered, filled: true),
                  _LegendDot(label: l10n.legendUnanswered, filled: false),
                ],
              ),
              for (final part in parts) ...[
                16.verticalSpace,
                AppText(
                  _examPartLabel(context, part),
                  maxLines: 3,
                  style: AppStyle.text14.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
                ),
                10.verticalSpace,
                Wrap(
                  spacing: 8.w,
                  runSpacing: 8.h,
                  children: [
                    for (var i = 0; i < questions.length; i++)
                      if (questions[i].type == part)
                        _GridCell(
                          key: ValueKey('exam-grid-${questions[i].order}'),
                          number: questions[i].number,
                          answered: state.isAnswered(questions[i]),
                          current: i == state.currentIndex,
                          onTap: () {
                            onSelect(i);
                            Navigator.of(context).pop();
                          },
                        ),
                  ],
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}

class _LegendDot extends StatelessWidget {
  const _LegendDot({required this.label, required this.filled});

  final String label;
  final bool filled;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 16.w,
          height: 16.w,
          decoration: BoxDecoration(
            color: filled ? AppCustomColor.brandPrimary : Colors.transparent,
            borderRadius: BorderRadius.circular(5.r),
            border: Border.all(color: filled ? AppCustomColor.brandPrimary : AppCustomColor.neutral300, width: 1.5),
          ),
        ),
        6.horizontalSpace,
        AppText(label, style: AppStyle.text12.copyWith(color: AppCustomColor.textSecondary)),
      ],
    );
  }
}

class _GridCell extends StatelessWidget {
  const _GridCell({super.key, required this.number, required this.answered, required this.current, required this.onTap});

  final int number;
  final bool answered;
  final bool current;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.exam;
    final radius = BorderRadius.circular(12.r);
    final status = answered ? l10n.legendAnswered : l10n.legendUnanswered;
    return Semantics(
      button: true,
      selected: current,
      label: '${l10n.questionLabel(number: number)}, $status',
      excludeSemantics: true,
      child: Material(
        color: answered ? AppCustomColor.brandPrimary : Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(
            color: current ? AppCustomColor.textPrimary : (answered ? AppCustomColor.brandPrimary : AppCustomColor.neutral300),
            width: current ? 2.5 : 1.5,
          ),
        ),
        child: InkWell(
          borderRadius: radius,
          onTap: onTap,
          child: SizedBox(
            width: 48.w,
            height: 48.h,
            child: Center(
              child: Text(
                '$number',
                style: AppStyle.text14.copyWith(
                  color: answered ? AppCustomColor.textWhite : AppCustomColor.textPrimary,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
