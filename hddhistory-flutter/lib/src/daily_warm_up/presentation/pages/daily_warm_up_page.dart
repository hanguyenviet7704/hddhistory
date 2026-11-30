part of '../../daily_warm_up.dart';

class DailyWarmUpPage extends StatefulWidget {
  const DailyWarmUpPage({super.key});

  @override
  State<DailyWarmUpPage> createState() => _DailyWarmUpPageState();
}

class _DailyWarmUpPageState extends State<DailyWarmUpPage> {
  bool _entryMarkScheduled = false;

  /// True while this page is waiting on a load it did not get pre-filled with
  /// (deeplink entry). A load that ends `closed`/`failure` then closes the page
  /// — including Home's own entry check when it was already in flight as the
  /// link landed, which otherwise left a spinner forever.
  bool _awaitingLoad = false;

  @override
  void initState() {
    super.initState();
    // Home chỉ push trang này SAU khi cubit đã ở `entry`. Mở bằng deeplink thì
    // không ai nạp dữ liệu trước, cubit còn `initial`/`closed` → trang trắng.
    // Tự nạp ở đây; không có gì để làm thì đóng trang.
    final status = context.read<DailyWarmUpCubit>().state.status;
    const ready = {
      DailyWarmUpStatus.entry,
      DailyWarmUpStatus.question,
      DailyWarmUpStatus.result,
      DailyWarmUpStatus.completion,
    };
    if (ready.contains(status)) return;
    _awaitingLoad = true;
    if (status != DailyWarmUpStatus.loading) unawaited(_loadOnDemand());
  }

  Future<void> _loadOnDemand() async {
    final cubit = context.read<DailyWarmUpCubit>();
    final userId = context.read<UserCubit>().state.user.id;
    final now = DateTime.now();
    final localDate = '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
    final opened = await cubit.loadForDeeplink(userId: userId, localDate: localDate);
    if (opened || !mounted || !_awaitingLoad) return;
    // Refused without loading (a check already running): the listener closes
    // the page when that one ends.
    if (cubit.state.status == DailyWarmUpStatus.loading) return;
    _awaitingLoad = false;
    _closeOrGoHome(context);
  }

  /// Only reached on deeplink entry (Home pushes this page already in
  /// `entry`). The load can end while the page is still transitioning in, and
  /// `pop()` on a go_router page mid-push trips the Navigator's lifecycle
  /// assertion — so go to Home declaratively instead of popping.
  void _closeOrGoHome(BuildContext context) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      HomeRoute().go(context);
    });
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<DailyWarmUpCubit, DailyWarmUpState>(
      listenWhen: (previous, current) {
        return previous.status != current.status ||
            previous.latestResult != current.latestResult ||
            previous.suggestedCourse != current.suggestedCourse ||
            previous.hasMarkedShown != current.hasMarkedShown;
      },
      listener: _handleStateChanged,
      builder: (context, state) {
        final cubit = context.read<DailyWarmUpCubit>();
        _scheduleEntryPresentedMark(cubit, state);
        return switch (state.status) {
          DailyWarmUpStatus.entry => DailyWarmUpEntryStep(
            onStart: cubit.startWarmUp,
            onMaybeLater: () async {
              await cubit.dismissEntry();
              if (!context.mounted) return;
              _closeRoute(context);
            },
          ),
          DailyWarmUpStatus.question || DailyWarmUpStatus.result => DailyWarmUpQuestionStep(
            state: state,
            onClose: () {
              cubit.closeFlow();
              _closeRoute(context);
            },
            onCheck: () => cubit.checkCurrentQuestion(),
            onSelectChoice: cubit.selectChoiceAnswer,
            onSetOrderedOptionIds: cubit.setOrderedOptionIds,
            onPlaceOption: (slotIndex, optionId) => cubit.placeOption(slotIndex: slotIndex, optionId: optionId),
            onRemovePlacedOption: cubit.removePlacedOption,
            onToggleWordIndex: cubit.toggleWordIndex,
          ),
          DailyWarmUpStatus.completion => DailyWarmUpCompletionStep(
            state: state,
            onStartLesson: () async {
              final canRoute = await cubit.startTodayLesson();
              if (!context.mounted) return;
              if (canRoute) {
                context.read<PageCubit>().requestHomeBranchResetOnNextSelection();
                CourseRoadmapRoute().go(context);
                return;
              }
              cubit.closeFlow();
              _closeRoute(context);
            },
            onExploreMore: () async {
              await cubit.exploreMore();
              if (context.mounted) _closeRoute(context);
            },
          ),
          _ => const Scaffold(body: Center(child: CircularProgressIndicator.adaptive())),
        };
      },
    );
  }

  void _handleStateChanged(BuildContext context, DailyWarmUpState state) {
    final cubit = context.read<DailyWarmUpCubit>();

    _scheduleEntryPresentedMark(cubit, state);

    if (_awaitingLoad) {
      if (state.status == DailyWarmUpStatus.entry) _awaitingLoad = false;
      if (state.status == DailyWarmUpStatus.closed || state.status == DailyWarmUpStatus.failure) {
        _awaitingLoad = false;
        _closeOrGoHome(context);
        return;
      }
    }

    if (state.status == DailyWarmUpStatus.result && state.latestResult != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!context.mounted) return;
        _showResultSheet(
          context,
          state.latestResult!,
          question: state.currentQuestion,
          explanationText: state.currentQuestion?.explanationText ?? '',
        );
      });
    }

    if (state.status == DailyWarmUpStatus.completion && state.suggestedCourse == null && !state.isLoadingCourse) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (context.mounted) cubit.loadSuggestedCourse();
      });
    }
  }

  void _scheduleEntryPresentedMark(DailyWarmUpCubit cubit, DailyWarmUpState state) {
    if (state.status != DailyWarmUpStatus.entry || state.hasMarkedShown || _entryMarkScheduled) return;
    _entryMarkScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      await cubit.markEntryPresented();
      if (mounted) _entryMarkScheduled = false;
    });
  }

  Future<void> _showResultSheet(
    BuildContext context,
    DailyWarmUpAnswerResultEntity result, {
    required QuestionEntity? question,
    required String explanationText,
  }) async {
    if (ModalRoute.of(context)?.isCurrent != true) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) => DailyWarmUpResultBottomSheet(
        result: result,
        question: question,
        explanationText: explanationText,
        onContinue: () {
          Navigator.of(sheetContext).pop();
          context.read<DailyWarmUpCubit>().continueFromResult();
        },
      ),
    );
  }

  void _closeRoute(BuildContext context) {
    if (context.canPop()) context.pop();
  }
}
