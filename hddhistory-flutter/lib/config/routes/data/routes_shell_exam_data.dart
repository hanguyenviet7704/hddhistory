part of '../routes.dart';

//* Shell routes - Exam (tab thứ năm "Luyện đề", nhánh 6)
class ExamShellBranchData extends StatefulShellBranchData {
  const ExamShellBranchData();
  static final List<NavigatorObserver> $observers = [AppConfig.instance.examRouterObserver];
}

/// Luyện đề THPT môn Lịch sử — gốc của nhánh Luyện đề trên thanh điều hướng dưới.
///
/// Scale như gốc của các tab khác (Thư viện). Cả hai cubit được cấp ở đây:
/// danh sách đọc phiên làm bài để biết khi nào có điểm mới.
class ExamListRoute extends BaseTransitionRouteData with $ExamListRoute {
  const ExamListRoute();

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.scale;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: AppDI.injector.get<ExamListCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ExamSessionCubit>()),
    ],
    child: const ExamListPage(),
  );
}

/// Làm bài. Đi sâu vào một luồng nên trượt từ dưới lên. `mode` là `exam`
/// (thi thử tính giờ) hoặc `practice`; nếu đang có lượt dở dang của đề này,
/// server tiếp tục lượt đó với chế độ ban đầu.
class ExamTakeRoute extends BaseTransitionRouteData with $ExamTakeRoute {
  const ExamTakeRoute({required this.paperId, this.mode = 'exam'});

  final String paperId;
  final String mode;

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.slideFromBottom;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => BlocProvider.value(
    value: AppDI.injector.get<ExamSessionCubit>(),
    child: ExamTakePage(paperId: paperId, mode: ExamMode.fromApi(mode)),
  );
}

/// Kết quả + lời giải. Mở sau khi nộp bài (thay thế trang làm bài) hoặc từ lịch sử.
class ExamResultRoute extends BaseTransitionRouteData with $ExamResultRoute {
  const ExamResultRoute({required this.attemptId});

  final String attemptId;

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.fade;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => BlocProvider.value(
    value: AppDI.injector.get<ExamSessionCubit>(),
    child: ExamResultPage(attemptId: attemptId),
  );
}
