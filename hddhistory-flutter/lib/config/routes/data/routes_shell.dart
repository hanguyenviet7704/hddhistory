part of '../routes.dart';

@TypedStatefulShellRoute<MainShellRouteData>(
  branches: <TypedStatefulShellBranch<StatefulShellBranchData>>[
    TypedStatefulShellBranch<HomeShellBranchData>(
      routes: [
        TypedGoRoute<HomeRoute>(
          path: RoutePath.home,
          name: RouteNamed.home,
          routes: [
            TypedGoRoute<HomeLearningStreakRoute>(
              path: RoutePath.homeLearningStreak,
              name: RouteNamed.homeLearningStreak,
            ),
            TypedGoRoute<DailyWarmUpRoute>(
              path: RoutePath.dailyWarmUp,
              name: RouteNamed.dailyWarmUp,
            ),
            //? Spaced Review ("Ôn tập hôm nay")
            TypedGoRoute<SpacedReviewQuestionRoute>(path: RoutePath.spacedReviewQuestion, name: RouteNamed.spacedReviewQuestion),
            TypedGoRoute<SpacedReviewCompletionRoute>(path: RoutePath.spacedReviewCompletion, name: RouteNamed.spacedReviewCompletion),
          ],
        ),
      ],
    ),
    TypedStatefulShellBranch<CourseShellBranchData>(
      routes: [
        TypedGoRoute<CourseRoadmapRoute>(
          path: RoutePath.courseRoadmap,
          name: RouteNamed.courseRoadmap,
          routes: [
            //? Category Courses (full grid for one category)
            TypedGoRoute<CategoryCoursesRoute>(
              path: RoutePath.categoryCourses,
              name: RouteNamed.categoryCourses,
            ),
            //? Warm Up (return-refresher)
            TypedGoRoute<WarmUpIntroRoute>(path: RoutePath.warmUpIntro, name: RouteNamed.warmUpIntro),
            TypedGoRoute<WarmUpQuestionRoute>(path: RoutePath.warmUpQuestion, name: RouteNamed.warmUpQuestion),
            TypedGoRoute<WarmUpCompletionRoute>(path: RoutePath.warmUpCompletion, name: RouteNamed.warmUpCompletion),
            //? Change Course
            TypedGoRoute<ChangeCourseRoute>(
              path: RoutePath.changeCourse,
              name: RouteNamed.changeCourse,
            ),
            //? Course - Lesson
            TypedGoRoute<LessonRoute>(path: RoutePath.lesson, name: RouteNamed.lesson),
            TypedGoRoute<NoCorrectAnswerDocumentRoute>(
              path: RoutePath.noCorrectAnswerDocument,
              name: RouteNamed.noCorrectAnswerDocument,
            ),
            TypedGoRoute<ReviewTimeRoute>(path: RoutePath.reviewTime, name: RouteNamed.reviewTime),
            TypedGoRoute<KeypointCompleteRoute>(path: RoutePath.keypointComplete, name: RouteNamed.keypointComplete),
            TypedGoRoute<BadgeProgressRoute>(path: RoutePath.badgeProgress, name: RouteNamed.badgeProgress),

            //? Course - Roleplay
            TypedGoRoute<RoleplayIntroRoute>(
              path: RoutePath.roleplayIntro,
              name: RouteNamed.roleplayIntro,
              routes: [
                TypedGoRoute<RoleplayRoute>(path: RoutePath.roleplay, name: RouteNamed.roleplay),
                TypedGoRoute<RoleplayCompleteRoute>(path: RoutePath.roleplayComplete, name: RouteNamed.roleplayComplete),
                TypedGoRoute<RoleplayFeedbackRoute>(path: RoutePath.roleplayFeedback, name: RouteNamed.roleplayFeedback),
              ],
            ),
            TypedGoRoute<OutputPracticeRoute>(
              path: RoutePath.outputPractice,
              name: RouteNamed.outputPractice,
            ),
            TypedGoRoute<VideoLessonRoute>(
              path: RoutePath.videoLesson,
              name: RouteNamed.videoLesson,
            ),
          ],
        ),
      ],
    ),
    TypedStatefulShellBranch<SettingShellBranchData>(
      routes: [
        TypedGoRoute<ProfileRoute>(
          path: RoutePath.profile,
          name: RouteNamed.profile,
          routes: [
            TypedGoRoute<ProfileInfoRoute>(path: RoutePath.profileInfo, name: RouteNamed.profileInfo),
            // Direct children of the Settings screen, NOT nested under a
            // `setting` route of their own any more.
            //
            // ProfileRoute and SettingRoute both render SettingPage since the
            // two screens merged (2026-09-04), and `.go()` on a grandchild
            // builds its whole ancestor chain — so opening Ngôn ngữ stacked TWO
            // identical Settings pages under the sheet. Closing it left the
            // reader on the copy, and the back arrow appeared to do nothing
            // because the screen behind was the same screen (owner, 2026-09-05:
            // "phải bấm 2 lần nút thoát góc trái trên mới ra được").
            TypedGoRoute<NotificationRoute>(path: RoutePath.notification, name: RouteNamed.notification),
            TypedGoRoute<ManageSubscriptionRoute>(path: RoutePath.manageSubscription, name: RouteNamed.manageSubscription),
          ],
        ),
      ],
    ),
    //? Explore branch — appended last so existing branch indices (home=0,
    //? course=1, setting=2) are unchanged; this branch is index 3.
    TypedStatefulShellBranch<ExploreShellBranchData>(
      routes: [
        TypedGoRoute<CourseRoute>(
          path: RoutePath.course,
          name: RouteNamed.course,
          routes: [
            TypedGoRoute<CollectionCoursesRoute>(
              path: RoutePath.collectionCourses,
              name: RouteNamed.collectionCourses,
            ),
            TypedGoRoute<ImportLessonRoute>(
              path: RoutePath.importLesson,
              name: RouteNamed.importLesson,
              routes: [
                TypedGoRoute<ImportGeneratingRoute>(
                  path: RoutePath.importGenerating,
                  name: RouteNamed.importGenerating,
                ),
              ],
            ),
          ],
        ),
      ],
    ),
    //? Library branch — nhánh 4 (trước là 5, dịch lên một bậc khi nhánh Habit
    //? bị gỡ). My Creations (`myLessons`) moved here from the Setting branch
    //? with the Library tab: the row that opens it now lives on this branch,
    //? and a push must stay inside its own branch to be visible.
    TypedStatefulShellBranch<LibraryShellBranchData>(
      routes: [
        TypedGoRoute<LibraryRoute>(
          path: RoutePath.library,
          name: RouteNamed.library,
          routes: [
            TypedGoRoute<LibraryHistoryRoute>(
              path: RoutePath.libraryHistory,
              name: RouteNamed.libraryHistory,
            ),
            TypedGoRoute<SavedCoursesRoute>(
              path: RoutePath.savedCourses,
              name: RouteNamed.savedCourses,
            ),
            TypedGoRoute<SavedCardsRoute>(
              path: RoutePath.savedCards,
              name: RouteNamed.savedCards,
            ),
            TypedGoRoute<WeekRecapArchiveRoute>(
              path: RoutePath.weekRecapArchive,
              name: RouteNamed.weekRecapArchive,
            ),
            TypedGoRoute<WeekRecapRoute>(
              path: RoutePath.weekRecap,
              name: RouteNamed.weekRecap,
            ),
            TypedGoRoute<KnowledgeGraphSearchRoute>(
              path: RoutePath.knowledgeGraph,
              name: RouteNamed.knowledgeGraph,
            ),
            TypedGoRoute<KnowledgeGraphEntityRoute>(
              path: RoutePath.knowledgeGraphEntity,
              name: RouteNamed.knowledgeGraphEntity,
            ),
            TypedGoRoute<MyLessonsRoute>(
              path: RoutePath.myLessons,
              name: RouteNamed.myLessons,
              routes: [
                TypedGoRoute<LessonReaderRoute>(path: RoutePath.lessonReader, name: RouteNamed.lessonReader),
              ],
            ),
          ],
        ),
      ],
    ),
    //? Community branch — appended last so existing branch indices are
    //? unchanged; this branch is index 6. Every community screen is nested
    //? under it: a push from another branch would render in that branch's
    //? navigator, which is off screen.
    TypedStatefulShellBranch<CommunityShellBranchData>(
      routes: [
        TypedGoRoute<CommunityRoute>(
          path: RoutePath.community,
          name: RouteNamed.community,
          routes: [
            TypedGoRoute<CommunityTopicRoute>(
              path: RoutePath.communityTopic,
              name: RouteNamed.communityTopic,
            ),
            TypedGoRoute<CommunityPostRoute>(
              path: RoutePath.communityPost,
              name: RouteNamed.communityPost,
            ),
            TypedGoRoute<CommunityWeeklyRoute>(
              path: RoutePath.communityWeekly,
              name: RouteNamed.communityWeekly,
            ),
            TypedGoRoute<CommunityChatRoute>(
              path: RoutePath.communityChat,
              name: RouteNamed.communityChat,
            ),
            TypedGoRoute<CommunityComposeRoute>(
              path: RoutePath.communityCompose,
              name: RouteNamed.communityCompose,
            ),
            TypedGoRoute<CommunityNotificationRoute>(
              path: RoutePath.communityNotifications,
              name: RouteNamed.communityNotifications,
            ),
          ],
        ),
      ],
    ),
    //? Exam branch — appended last (index 6) so no existing branch index moves.
    //? Take and result are children of the list: a push from another branch
    //? would render in that branch's navigator, which is off screen.
    TypedStatefulShellBranch<ExamShellBranchData>(
      routes: [
        TypedGoRoute<ExamListRoute>(
          path: RoutePath.exam,
          name: RouteNamed.exam,
          routes: [
            TypedGoRoute<ExamTakeRoute>(path: RoutePath.examTake, name: RouteNamed.examTake),
            TypedGoRoute<ExamResultRoute>(path: RoutePath.examResult, name: RouteNamed.examResult),
          ],
        ),
      ],
    ),
  ],
)
class MainShellRouteData extends StatefulShellRouteData {
  const MainShellRouteData();

  static final GlobalKey<NavigatorState> $parentNavigatorKey = AppConfig.instance.rootNaviKey;

  @override
  Page<void> pageBuilder(
    BuildContext context,
    GoRouterState state,
    StatefulNavigationShell navigationShell,
  ) {
    return CustomTransitionPage(
      name: RouteNamed.shellRoute,
      key: state.pageKey,
      child: ScaffoldLayout(navigationShell: navigationShell),
      transitionsBuilder: (context, animation, secondaryAnimation, child) {
        return FadeTransition(
          opacity: CurveTween(curve: Curves.easeInOutCirc).animate(animation),
          child: child,
        );
      },
    );
  }
}
