part of '../../../course.dart';

class CourseRoadmapFloatingButton extends StatelessWidget {
  final VoidCallback onPressed;
  final String? label;

  const CourseRoadmapFloatingButton({
    super.key,
    required this.onPressed,
    this.label,
  });

  @override
  Widget build(BuildContext context) {
    final hasProgress = context.select<CourseRoadmapCubit, bool>(
      (cubit) => cubit.state.roadmap.levels.any((level) => level.hasRoadmapProgress),
    );
    // Whole roadmap finished → there's nothing left to "continue", so hide the
    // CTA entirely.
    final isRoadmapCompleted = context.select<CourseRoadmapCubit, bool>(
      (cubit) => cubit.state.roadmap.isAllCurrentRoadmapContentCompleted,
    );
    if (isRoadmapCompleted) return const SizedBox.shrink();
    final labelText =
        label ??
        (hasProgress ? context.l10n.courseroadmap.continueLearningButton : context.l10n.courseroadmap.startLessonButton);
    return Semantics(
      button: true,
      label: labelText,
      child: AppButton.primary(
        key: const Key('course-roadmap-floating-button'),
        onPressed: onPressed,
        padding: EdgeInsets.symmetric(horizontal: 20.w, vertical: 10.h),
        borderRadius: BorderRadius.circular(1000.r),
        child: AppText(
          labelText,
          style: AppStyle.textBold16.copyWith(
            color: AppCustomColor.textWhite,
            height: 1.5,
          ),
          textAlign: TextAlign.center,
          maxLines: 1,
        ),
      ),
    );
  }
}
