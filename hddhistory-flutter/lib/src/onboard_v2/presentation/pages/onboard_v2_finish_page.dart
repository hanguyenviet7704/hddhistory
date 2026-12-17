part of '../../onboard_v2.dart';

/// Bước cuối của onboarding. S10 (kết quả) không kết thúc onboarding — nó ghi
/// khoá đã chọn lên [OnboardV2Cubit] (`chosenCourse`, null = xem kho khoá học)
/// rồi bàn giao sang đây; màn này tự đánh dấu hoàn tất onboarding, ghi thứ tự
/// chủ đề theo nhánh đã chọn ([OnboardV2State.selectedCategoryIds]) và điều
/// hướng thẳng về Home (hoặc lộ trình khoá đã chọn).
class OnboardV2FinishPage extends StatefulWidget {
  const OnboardV2FinishPage({super.key});

  @override
  State<OnboardV2FinishPage> createState() => _OnboardV2FinishPageState();
}

class _OnboardV2FinishPageState extends State<OnboardV2FinishPage> {
  bool _isNavigating = false;

  @override
  Widget build(BuildContext context) {
    return BlocListener<OnboardV2Cubit, OnboardV2State>(
      listenWhen: (previous, current) => previous.currentPage != current.currentPage && current.currentPage == OnboardV2PageStep.p11Finish,
      listener: (context, state) => unawaited(_startExplore()),
      child: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, result) {
          if (didPop) return;
          context.read<OnboardV2Cubit>().goBack();
        },
        child: const Scaffold(
          key: Key('onboard_v2_finish_page'),
          backgroundColor: AppCustomColor.backgroundWhite,
          body: Center(child: CircularProgressIndicator()),
        ),
      ),
    );
  }

  /// Performs the handoff. The flow always ends at Home (or the chosen
  /// course's roadmap).
  Future<void> _startExplore() async {
    if (_isNavigating) return;
    setState(() => _isNavigating = true);

    OnboardV2Tracking.track(TrackingKey.onboardV2P9StartExploreClick);

    final cubit = context.read<OnboardV2Cubit>();
    // Reliably persist isOnboarded=true (awaited + retried) before leaving
    // onboarding, so check-onboarding recognises this device on reinstall.
    // Started here to run alongside the prewarm below; awaited just before
    // we navigate away.
    final onboardedSave = cubit.markUserOnboarded();
    // `.timeout` only guards against a SLOW future — an outright throw (the
    // prewarm's HomeCubit.initializeData, or the retried update use case)
    // would otherwise propagate out of this await and skip _dispatchHome()
    // entirely, leaving _isNavigating stuck true and the CTA permanently
    // disabled — the last button of onboarding. Catch and log instead; the
    // handoff below must run either way.
    try {
      // Home đã prewarm từ S9; chờ cho xong (hoặc timeout) để Home không lạnh.
      await cubit.prewarmHomeData().timeout(const Duration(seconds: 6), onTimeout: () {});
      if (!mounted) return;
      // Cap the wait so a slow/offline network can't trap the CTA on a spinner;
      // the retry keeps running in the background past the timeout.
      await onboardedSave.timeout(const Duration(seconds: 6), onTimeout: () {});
    } catch (error) {
      LogDev.warning('[OnboardV2FinishPage] prewarm/onboarded save failed: $error');
    }
    if (!mounted) return;
    _dispatchHome();
  }

  void _dispatchHome() {
    try {
      final onboardCubit = context.read<OnboardV2Cubit>();
      final userCubit = context.read<UserCubit>();
      // isOnboarded is now persisted (awaited + retried) in _startExplore
      // before reaching here — see OnboardV2Cubit.markUserOnboarded — so there's
      // no fire-and-forget call at this point anymore.
      userCubit.setOnboardingCategoryOrder(onboardCubit.state.selectedCategoryIds);
      final chosenCourse = onboardCubit.state.chosenCourse;
      OnboardV2Tracking.track(TrackingKey.onboardV2Complete, parameters: {'chosen_course_id': chosenCourse?.id});
      if (chosenCourse != null && chosenCourse.id.isNotEmpty) {
        _openChosenCourseRoadmap(chosenCourse);
      } else {
        HomeRoute().go(context);
        // .go() to a branch root doesn't re-fire the route observer, so without
        // this PageCubit.currentRouteName stays on whatever it was before
        // onboarding — see all other Home entry points (e.g. UserCubit.initApp).
        context.read<PageCubit>().setCurrentRouteName(RouteNamed.home);
      }
      userCubit.setIsUserPassOnboarding(false);
    } catch (error) {
      LogDev.warning('[OnboardV2FinishPage] route dispatch failed: $error');
      if (mounted) setState(() => _isNavigating = false);
    }
  }

  /// Xong onboarding thì mở thẳng LỘ TRÌNH của khoá user vừa chọn ở S10, chứ
  /// không thả về Home — chọn khoá xong mà vẫn phải tự đi tìm nó thì câu hỏi
  /// vừa rồi thành vô nghĩa. Nhánh "xem kho khoá học" (không chọn khoá) vẫn về
  /// Home như cũ.
  ///
  /// Đi qua `selectCourseFromCourseId` chứ không `selectCourse`: khoá gợi ý có
  /// thể không nằm trong danh mục chủ đề đã tải, và chỉ hàm này mới có nhánh
  /// dự phòng tự nạp lộ trình theo id. Các cubit lấy thẳng từ DI vì cây
  /// provider của route onboarding không có chúng.
  void _openChosenCourseRoadmap(CourseEntity course) {
    AppDI.injector.get<CourseRoadmapCubit>().setRoadmapSource('onboarding');
    AppDI.injector.get<HomeCubit>().selectCourseFromCourseId(course.id);
    CourseRoadmapRoute().go(context);
    // Cũng vì `.go()` sang gốc nhánh không bắn lại route observer — giống hệt
    // lối vào lộ trình từ thẻ khoá học ở Home.
    context.read<PageCubit>().setCurrentRouteName(RouteNamed.courseRoadmap);
  }
}
