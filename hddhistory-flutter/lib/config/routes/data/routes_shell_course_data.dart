part of '../routes.dart';

//* Shell routes - Course
class CourseShellBranchData extends StatefulShellBranchData {
  const CourseShellBranchData();
  // static final GlobalKey<NavigatorState> $navigatorKey = AppConfig.rootNaviKey;
  static final List<NavigatorObserver> $observers = [AppConfig.instance.courseRouterObserver];
}

//* Shell routes - Explore (course grid). Its own branch so the "Khám phá" tab
//* shows the explore grid (CoursePage) independently of the "Khoá học" roadmap.
class ExploreShellBranchData extends StatefulShellBranchData {
  const ExploreShellBranchData();
  static final List<NavigatorObserver> $observers = [AppConfig.instance.exploreRouterObserver];
}

//* Course Route — registered inside the Course shell branch (see routes_shell.dart)
//* so CoursePage renders within the shell and keeps the bottom navigation bar.
class CourseRoute extends BaseTransitionRouteData with $CourseRoute {
  final int? selectedTabIndex;
  const CourseRoute({this.selectedTabIndex});

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.scale;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: AppDI.injector.get<HomeCubit>()),
      BlocProvider.value(value: AppDI.injector.get<CourseCubit>()),
      // The tab's sections live here; CourseCubit keeps search and "Recent".
      BlocProvider.value(value: AppDI.injector.get<ExploreCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ProgressCubit>()),
      BlocProvider.value(value: AppDI.injector.get<CourseRoadmapCubit>()),
      BlocProvider.value(value: AppDI.injector.get<UserCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ProfileCubit>()),
    ],
    child: CoursePage(selectedTabIndex: selectedTabIndex),
  );
}

class ChangeCourseRoute extends BaseTransitionRouteData with $ChangeCourseRoute {
  const ChangeCourseRoute();

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.scale;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: AppDI.injector.get<HomeCubit>()),
      BlocProvider.value(value: AppDI.injector.get<CourseRoadmapCubit>()),
    ],
    child: const ChangeCoursePage(),
  );
}

class CollectionCoursesRoute extends BaseTransitionRouteData with $CollectionCoursesRoute {
  const CollectionCoursesRoute({required this.collectionId});

  final String collectionId;

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.slideFromRight;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: AppDI.injector.get<HomeCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ExploreCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ProgressCubit>()),
      BlocProvider.value(value: AppDI.injector.get<CourseRoadmapCubit>()),
      BlocProvider.value(value: AppDI.injector.get<PageCubit>()),
    ],
    child: CollectionCoursesPage(collectionId: collectionId),
  );
}

class CategoryCoursesRoute extends BaseTransitionRouteData with $CategoryCoursesRoute {
  const CategoryCoursesRoute({required this.categoryId});

  final String categoryId;

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.slideFromRight;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: AppDI.injector.get<HomeCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ProgressCubit>()),
      BlocProvider.value(value: AppDI.injector.get<CourseRoadmapCubit>()),
      BlocProvider.value(value: AppDI.injector.get<CourseLessonCubit>()),
      BlocProvider.value(value: AppDI.injector.get<PageCubit>()),
    ],
    child: CategoryCoursesPage(categoryId: categoryId),
  );
}

class CourseRoadmapRoute extends BaseTransitionRouteData with $CourseRoadmapRoute {
  const CourseRoadmapRoute();

  @override
  RouteTransitionConfig get transitionConfig => RouteTransitionConfig.scale;

  @override
  Widget buildPageWidget(BuildContext context, GoRouterState state) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: AppDI.injector.get<CourseRoadmapCubit>()),
      BlocProvider.value(value: AppDI.injector.get<CourseLessonCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ProgressCubit>()),
      BlocProvider.value(value: AppDI.injector.get<HomeCubit>()),
      BlocProvider.value(value: AppDI.injector.get<ProfileCubit>()),
      BlocProvider.value(value: AppDI.injector.get<RoleplayPointCubit>()),
      BlocProvider.value(value: AppDI.injector.get<FeedbackCubit>()),
      BlocProvider.value(value: AppDI.injector.get<PageCubit>()),
    ],
    child: const CourseRoadmapPage(),
  );
}
