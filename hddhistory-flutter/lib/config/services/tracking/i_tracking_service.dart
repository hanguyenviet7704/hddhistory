part of '../services.dart';

abstract interface class ITrackingService {
  //* Base events - reused for all projects
  Future<void> initialize();
  Future<void> trackScreenView(String screenName);
  Future<void> trackEvent(String eventName, {Map<String, dynamic>? parameters});
  Future<void> setUserProperties(Map<String, dynamic> properties);
  Future<void> trackError(dynamic exception, {StackTrace? stackTrace, Map<String, dynamic>? context, String? errorType});

  //* Splash & Onboarding events
  Future<void> trackSplashScrView({String? userId});
  Future<void> trackObdNameScrView();
  Future<void> trackObdNameClick();
  Future<void> trackObdNameContinue();
  Future<void> trackObdWelcomeScrView();
  Future<void> trackObdWelcomeContinue();
  Future<void> trackObdAgeScrView();
  Future<void> trackObdAgeClick();
  Future<void> trackObdAgeContinue(String age);
  Future<void> trackObdAgeBack();
  Future<void> trackObdGenderScrView();
  Future<void> trackObdGenderClick();
  Future<void> trackObdGenderContinue(String gender);
  Future<void> trackObdGenderBack();
  Future<void> trackObdLearningGoalScrView();
  Future<void> trackObdLearningGoalClick();
  Future<void> trackObdLearningGoalContinue(String learningGoal);
  Future<void> trackObdLearningGoalBack();
  Future<void> trackObdCategoryScrView();
  Future<void> trackObdCategoryClick();
  Future<void> trackObdCategoryContinue(List<String> categories);
  Future<void> trackObdCategoryBack();
  Future<void> trackObdMotivation1ScrView();
  Future<void> trackObdMotivation1Continue();
  Future<void> trackObdStrugglesScrView();
  Future<void> trackObdStrugglesClick();
  Future<void> trackObdStrugglesContinue(List<String> struggles);
  Future<void> trackObdStrugglesBack();
  Future<void> trackObdMotivation2ScrView();
  Future<void> trackObdMotivation2Continue();
  Future<void> trackObdHowToLearnScrView();
  Future<void> trackObdHowToLearnSwipe();
  Future<void> trackObdHowToLearnContinue();
  Future<void> trackObdHowToLearnBack();
  Future<void> trackObdFeedbackScrView();
  Future<void> trackObdFeedbackSwipe();
  Future<void> trackObdFeedbackContinue();
  Future<void> trackObdDailyTimeScrView();
  Future<void> trackObdDailyTimeClick();
  Future<void> trackObdDailyTimeContinue(String dailyTime);
  Future<void> trackObdDailyTimeBack();
  Future<void> trackObdLearningTimeScrView();
  Future<void> trackObdLearningTimeClick();
  Future<void> trackObdLearningTimeContinue(String learningTime);
  Future<void> trackObdLearningTimeBack();
  Future<void> trackObdMotivation3ScrView();
  Future<void> trackObdMotivation3Click();
  Future<void> trackObdCompleteScrView();
  Future<void> trackObdCompleteClick();
  Future<void> trackObdNotificationGateView();
  Future<void> trackObdNotificationNotifyMeClick();
  Future<void> trackObdNotificationMaybeLaterClick();

  //* Home events
  Future<void> trackHomeScrView();
  Future<void> trackHomeStreakPopupView({required int currentStreak});
  Future<void> trackHomeStreakPopupClose({required int currentStreak});
  Future<void> trackInAppSurveyEntryView({required String source});
  Future<void> trackInAppSurveySendClick({
    required String source,
    required String branchId,
    required int branchIndex,
    required List<String> selectedOptionIds,
    required bool feedbackEmpty,
  });
  Future<void> trackInAppSurveySendFailure({
    required String source,
    required String branchId,
    required int branchIndex,
    required List<String> selectedOptionIds,
    required bool feedbackEmpty,
    required String errorType,
  });

  Future<void> trackRoadmapScrView(
    CourseTrackingData trackingData, {
    required String roadmapSource,
  });
  Future<void> trackRoadmapItemClick(
    CourseLessonTrackingData trackingData, {
    required String itemType,
    required String itemState,
  });
  Future<void> trackRoadmapItemScroll(CourseTrackingData trackingData);
  Future<void> trackRoadmapQuickLearningClick(
    CourseTrackingData trackingData, {
    required String startType,
  });
  Future<void> trackHowItWorkScrView(
    CourseLessonTrackingData trackingData, {
    required String source,
  });
  Future<void> trackVideoLessonPopupView(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonPopupClose(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonStartClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonScrView(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonExitClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required int videoPosition,
  });
  Future<void> trackVideoLessonPlayClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonPauseClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required int videoPosition,
  });
  Future<void> trackVideoLessonSeek(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required int seekFromSecond,
    required int seekToSecond,
    int? seekLatencyMs,
  });
  Future<void> trackVideoLessonPlayerInit(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String initStatus,
    required String warmupState,
    int? timeToFirstFrameMs,
  });
  Future<void> trackVideoLessonNotesView(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonAddNoteClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String noteMode,
    required int atSecond,
  });
  Future<void> trackVideoLessonNoteSaveClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String noteMode,
    String? noteId,
    required int atSecond,
  });
  Future<void> trackVideoLessonNoteEditClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String noteId,
    required String noteMode,
  });
  Future<void> trackVideoLessonNoteDeleteClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String noteId,
  });
  Future<void> trackVideoLessonSummaryView(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonSummaryScroll(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonSummaryClose(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonShareClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonQuizView(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String questionId,
    required int atSecond,
  });
  Future<void> trackVideoLessonQuizCheck(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String questionId,
    required int atSecond,
    required bool isCorrect,
  });
  Future<void> trackVideoLessonQuizResultView(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String questionId,
    required int atSecond,
    required bool isCorrect,
  });
  Future<void> trackVideoLessonQuizContinue(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
    required String questionId,
    required int atSecond,
    required bool isCorrect,
  });
  Future<void> trackVideoLessonCompleteView(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });
  Future<void> trackVideoLessonMarkCompleteClick(
    CourseLessonTrackingData trackingData, {
    required String nodeId,
  });

  //* Keypoint audio events
  Future<void> trackKeypointAudioPopupView(KeypointTrackingData trackingData);
  Future<void> trackKeypointAudioPopupExitClick(KeypointTrackingData trackingData);
  Future<void> trackKeypointAudioModeSwitch(
    KeypointTrackingData trackingData, {
    required String mode,
    required String entryPoint,
    int? audioPosition,
  });
  Future<void> trackKeypointAudioPlayClick(KeypointTrackingData trackingData);
  Future<void> trackKeypointAudioPauseClick(
    KeypointTrackingData trackingData, {
    required int audioPosition,
  });
  Future<void> trackKeypointAudioSpeedSelect(
    KeypointTrackingData trackingData, {
    required double speed,
  });
  Future<void> trackKeypointAudioCompleteView(KeypointTrackingData trackingData);
  Future<void> trackKeypointAudioCompleteContinueClick(KeypointTrackingData trackingData);

  //* Keypoint events
  Future<void> trackKeypointTheoryScroll(KeypointTrackingData trackingData);
  Future<void> trackKeypointTheoryScrView(
    KeypointTrackingData trackingData, {
    required String source,
  });
  Future<void> trackKeypointTheoryContinueClick(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseScrView(
    KeypointTrackingData trackingData, {
    required String source,
  });
  Future<void> trackKeypointExerciseMultiClick(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseDrag(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseArrange(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseRecordAnswer(
    KeypointTrackingData trackingData, {
    required String answerType,
  });
  Future<void> trackKeypointExerciseRecordTyping(
    KeypointTrackingData trackingData, {
    required String typingInteraction,
  });
  Future<void> trackKeypointExerciseRecordVoice(
    KeypointTrackingData trackingData, {
    required String recordInteraction,
  });
  Future<void> trackKeypointExerciseCheckClick(
    KeypointTrackingData trackingData, {
    required bool answerCorrect,
  });
  Future<void> trackKeypointExerciseResultView(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseExplainClick(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseExplainView(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseExplainReplay(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseScroll(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseContinue(KeypointTrackingData trackingData);
  Future<void> trackKeypointExerciseExplainClose(KeypointTrackingData trackingData);
  Future<void> trackKeypointFinishScrView(
    KeypointTrackingData trackingData, {
    required bool isDoneCourse,
  });
  Future<void> trackKeypointBadgeUpdateScrView(KeypointTrackingData trackingData);
  Future<void> trackKeypointFinishComplete(KeypointTrackingData trackingData);
  Future<void> trackKeypointExitPopupView(
    KeypointTrackingData trackingData, {
    required String mode,
    required String cardType,
    required int cardIndex,
  });
  Future<void> trackKeypointExitPopupClick(
    KeypointTrackingData trackingData, {
    required String option,
  });
  Future<void> trackCompletionStreakSuccessView({
    required String variant,
    required int currentStreak,
  });
  Future<void> trackCompletionStreakSuccessCommitClick({
    required String variant,
    required int currentStreak,
  });

  //* Roleplay events
  Future<void> trackRoleplayInfoScrView(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayInfoContinueClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayOverviewExitClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayOverviewScroll(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayMissionsView(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayMissionsScroll(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayStartClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayConvScrView(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayConvExitClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayConvScroll(
    RoleplayTrackingData trackingData, {
    required String haveQuiz,
  });
  Future<void> trackRoleplayVoiceInteraction(
    RoleplayTrackingData trackingData, {
    required String voiceAction,
  });
  Future<void> trackRoleplayQuizImp(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizExpandedView(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizExpandedClose(
    RoleplayTrackingData trackingData, {
    required String interactType,
  });
  Future<void> trackRoleplayQuizSingSelect(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizMultiSelect(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizDrag(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizArrange(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizRecordAns(
    RoleplayTrackingData trackingData, {
    required String answerType,
  });
  Future<void> trackRoleplayQuizRecordTyping(
    RoleplayTrackingData trackingData, {
    required String typingInteraction,
  });
  Future<void> trackRoleplayQuizRecordVoice(
    RoleplayTrackingData trackingData, {
    required String recordInteraction,
  });
  Future<void> trackRoleplayQuizCheck(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizResultView(
    RoleplayTrackingData trackingData, {
    required String source,
  });
  Future<void> trackRoleplayQuizResultScroll(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizContinue(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizReviewReplay(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizCollapsedClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayQuizCollapsedReplay(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayCompleteClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayDoneScrView(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayDoneResultClick(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayResultScrView(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayResultScroll(RoleplayTrackingData trackingData);
  Future<void> trackRoleplayResultContinue(RoleplayTrackingData trackingData);
  Future<void> trackBadgeCompleteScrView({RoleplayTrackingData? trackingData});

  //* Feedback events
  Future<void> trackFeedbackCompleteLessonView(
    CourseTrackingData trackingData, {
    required String source,
  });
  Future<void> trackFeedbackCompleteLessonSend(
    CourseTrackingData trackingData, {
    required String source,
  });
  Future<void> trackFeedbackIncompleteLessonView(
    CourseTrackingData trackingData, {
    required String source,
  });
  Future<void> trackFeedbackIncompleteLessonSend(
    CourseTrackingData trackingData, {
    required String source,
  });


  Future<void> trackProfileUpgradeClick({String? source});

  //* Achievement events
  Future<void> trackProfileAchieveScrView();
  Future<void> trackProfileAchieveBackClick();
  Future<void> trackProfileBadgeCloseClick();

  //* My course events
  Future<void> trackMycourseScrView();
  Future<void> trackMycourseBackClick();
  Future<void> trackProfileMycourseCatClick(String skill);
  Future<void> trackProfileMycourseItemClick(String course);
  Future<void> trackProfileMycourseExplore();

  //* Sign in events
  Future<void> trackSigninScrView(String source);
  Future<void> trackSigninMethodClick(String loginType);

  //* Setting events
  Future<void> trackSettingScrView();
  Future<void> trackSettingScroll();
  Future<void> trackSettingBackClick();
  Future<void> trackSettingProfileEditClick();
  Future<void> trackSettingProfileDoneClick();
  Future<void> trackProfileDeleteScrView();
  Future<void> trackProfileDeleteOptionClick(String value);
  Future<void> trackSettingTermClick();
  Future<void> trackSettingLogoutClick();
  Future<void> trackSettingNotifToggle(bool enabled);
  Future<void> trackSettingHapticToggle(bool enabled);

  Future<void> trackSettingBadgeClick(CourseTrackingData trackingData);
  Future<void> trackSettingBadgeSlide(CourseTrackingData trackingData);
  Future<void> trackSettingBadgeDetailView(CourseTrackingData trackingData);
  Future<void> trackSettingBadgeDetailSlide(CourseTrackingData trackingData);
  Future<void> trackSettingBadgeGoCourse(CourseTrackingData trackingData);
}
