part of '../../../course.dart';

class RoadmapNodeActionHelper {
  const RoadmapNodeActionHelper._();

  static bool _canTapLesson(LessonEntity lesson) => lesson.roadmapProgress != ProcessEnum.notStarted || kDebugMode;

  static void _startRoleplay(BuildContext context, LessonEntity lesson) {
    AppDI.injector.get<RoleplayCubit>()
      ..reset()
      ..setCurrentLesson(lesson)
      ..loadLearningItem(lesson.learningItemId, estimateCompleTime: lesson.estimateCompleTime);
    context.read<RoleplayPointCubit>().reset();
    RoleplayIntroRoute().go(context);
  }

  @visibleForTesting
  static String resolveVideoLessonNodeId(RoadmapEntity roadmap, LessonEntity lesson) {
    final matchedNodeIds = <String>{};

    for (final level in roadmap.levels) {
      for (final node in level.nodes) {
        final matchesOpeningVideo = node.openingVideo.id == lesson.id || node.openingVideoId == lesson.id;
        final matchesClosingVideo = node.closingVideo.id == lesson.id || node.closingVideoId == lesson.id;
        if (matchesOpeningVideo || matchesClosingVideo) {
          matchedNodeIds.add(node.id);
        }
      }
    }

    if (matchedNodeIds.length != 1) return '';
    return matchedNodeIds.first;
  }

  @visibleForTesting
  static String resolveVideoLessonCourseId(RoadmapEntity roadmap, LessonEntity lesson) {
    if (lesson.courseId.isNotEmpty) return lesson.courseId;
    return roadmap.courseId;
  }

  static void _startVideoLesson(BuildContext context, LessonEntity lesson) {
    final roadmap = context.read<CourseRoadmapCubit>().state.roadmap;
    final nodeId = resolveVideoLessonNodeId(roadmap, lesson);
    final courseId = resolveVideoLessonCourseId(roadmap, lesson);
    if (nodeId.isEmpty || courseId.isEmpty) {
      DMessage.showMessage(
        message: context.l10n.videoLesson.unavailableMessage,
        type: MessageType.info,
      );
      return;
    }

    final normalizedLesson = lesson.courseId == courseId ? lesson : lesson.copyWith(courseId: courseId);
    final trackingData = CourseLessonTrackingData.fromLesson(context, normalizedLesson);
    VideoLessonIntroSheet.show(
      context,
      lesson: normalizedLesson,
      nodeId: nodeId,
      trackingData: trackingData,
      onStart: () {
        if (normalizedLesson.roadmapProgress == ProcessEnum.notStarted) {
          final userId = AppDI.injector.get<UserCubit>().state.user.id;
          AppDI.injector.get<ProgressCubit>().updateUserProgressLesson(
            UpdateUserProgressLessonParams(
              lessonId: normalizedLesson.id,
              body: {
                'userId': userId,
                'courseId': courseId,
                'averageScore': 0,
                'passed': false,
              },
            ),
          );
        }

        VideoLessonRoute(
          courseId: courseId,
          nodeId: nodeId,
          lessonId: normalizedLesson.id,
        ).push(context);
      },
    );
  }

  static CourseLevel _resolveCourseLevel(RoadmapEntity roadmap, LessonEntity lesson, CourseLevel fallback) {
    for (final level in roadmap.levels) {
      if (level.roadmapLessonsList.any((item) => item.isSameLesson(lesson))) {
        return level.level;
      }
    }
    return fallback;
  }

  static LessonEntity? _resolveLastInProgressLesson(RoadmapEntity roadmap) {
    return roadmap.lastInProgressLesson ?? roadmap.displayLessons.firstOrNull;
  }

  static void _startLessonAction(
    BuildContext context,
    LessonEntity lesson,
    CourseRoadmapState state,
  ) {
    if (lesson.id.isEmpty) return;
    context.read<CourseRoadmapCubit>().setCurrentLesson(lesson);

    if (!_canTapLesson(lesson)) return;

    final trackingData = CourseLessonTrackingData.fromLesson(context, lesson);
    if (trackingData != null) {
      final itemState = lesson.roadmapProgress == ProcessEnum.done
          ? 'done'
          : 'current';
      AppService.instance.appTrackingService.trackRoadmapItemClick(
        trackingData,
        itemType: lesson.type.trackingName,
        itemState: itemState,
      );
    }

    switch (lesson.type) {
      case LessonType.roleplay:
        _startRoleplay(context, lesson);
        return;
      case LessonType.lesson:
        if (lesson.keypoints.isEmpty) return;
        RoadmapDetailPopup.show(
          context,
          lesson: lesson,
          courseLevel: _resolveCourseLevel(state.roadmap, lesson, state.currentCourseLevel),
        );
        return;
      case LessonType.output:
        return;
      case LessonType.video:
        _startVideoLesson(context, lesson);
        return;
      case LessonType.unknown:
        return;
    }
  }

  static void startLessonAction(BuildContext context, LessonEntity lesson) {
    final state = context.read<CourseRoadmapCubit>().state;
    _startLessonAction(context, lesson, state);
  }

  static void startLastInProgressAction(BuildContext context) {
    final state = context.read<CourseRoadmapCubit>().state;
    final lesson = _resolveLastInProgressLesson(state.roadmap);
    if (lesson == null) return;
    _startLessonAction(context, lesson, state);
  }
}

class RoadmapNodeTimeline extends StatelessWidget {
  final List<LessonEntity> items;
  final bool enableSequentialUnlock;

  const RoadmapNodeTimeline({
    super.key,
    required this.items,
    this.enableSequentialUnlock = true,
  });

  @override
  Widget build(BuildContext context) {
    final displayItems = items.applySequentialUnlock(enableAutoUnlock: enableSequentialUnlock);
    return Column(
      children: List.generate(displayItems.length, (index) {
        final lesson = displayItems[index];
        return RoadmapTimelineItem(
          lesson: lesson,
          isFirst: index == 0,
          isLast: index == displayItems.length - 1,
        );
      }),
    );
  }
}

class RoadmapTimelineItem extends StatelessWidget {
  final LessonEntity lesson;
  final bool isFirst;
  final bool isLast;

  const RoadmapTimelineItem({
    super.key,
    required this.lesson,
    required this.isFirst,
    required this.isLast,
  });

  @override
  Widget build(BuildContext context) {
    return TimelineTile(
      isFirst: isFirst,
      isLast: isLast,
      alignment: TimelineAlign.start,
      indicatorStyle: IndicatorStyle(
        width: 54.w,
        height: 54.w,
        padding: EdgeInsets.zero,
        indicator: RoadmapNodeIndicator(lesson: lesson),
      ),
      beforeLineStyle: const LineStyle(
        color: AppCustomColor.borderSecondary,
        thickness: 2.0,
        dashLength: 4.0,
        dashSpacing: 2.0,
        isDashed: true,
      ),
      afterLineStyle: const LineStyle(
        color: AppCustomColor.borderSecondary,
        thickness: 2.0,
        dashLength: 4.0,
        dashSpacing: 2.0,
        isDashed: true,
      ),
      endChild: Padding(
        padding: EdgeInsets.only(left: 16.w, top: 10.h, bottom: 10.h),
        child: RoadmapNodeContent(
          lesson: lesson,
        ),
      ),
    );
  }
}
