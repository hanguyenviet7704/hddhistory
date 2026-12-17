part of '../../library.dart';

/// The roadmap's `(...)` menu (design `3 · Learning` → Course detail, and
/// `_HDDhistory App` → COURSE OPTIONS SHEET): save the course or share it.
class CourseOptionsSheet extends StatelessWidget {
  const CourseOptionsSheet({
    super.key,
    required this.courseId,
    required this.courseTitle,
    required this.onSaveToggled,
  });

  final String courseId;
  final String courseTitle;

  /// Fired with the state the bookmark landed in, so the roadmap can raise its
  /// toast where the design puts it — over the course, not over the sheet the
  /// tap just dismissed.
  final void Function(bool isSaved) onSaveToggled;

  static Future<void> show(
    BuildContext context, {
    required String courseId,
    required String courseTitle,
    required void Function(bool isSaved) onSaveToggled,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      barrierColor: AppCustomColor.scrimOverlay,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(26.r)),
      ),
      builder: (_) => BlocProvider.value(
        value: AppDI.injector.get<SavedCubit>(),
        child: CourseOptionsSheet(
          courseId: courseId,
          courseTitle: courseTitle,
          onSaveToggled: onSaveToggled,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.library;
    final bottomInset = MediaQuery.viewPaddingOf(context).bottom;
    final isSaved = context.select<SavedCubit, bool>(
      (cubit) => cubit.state.isCourseSaved(courseId),
    );

    return Container(
      key: const ValueKey('course-options-sheet'),
      decoration: BoxDecoration(
        color: AppCustomColor.backgroundWhite,
        borderRadius: BorderRadius.vertical(top: Radius.circular(26.r)),
      ),
      padding: EdgeInsets.fromLTRB(12.w, 10.h, 12.w, 20.h + bottomInset),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 38.w,
            height: 4.h,
            margin: EdgeInsets.only(bottom: 10.h),
            decoration: BoxDecoration(
              color: const Color(0xFFE3E5EC),
              borderRadius: BorderRadius.circular(99.r),
            ),
          ),
          _CourseOptionRow(
            key: const Key('course-options-save'),
            label: isSaved ? l10n.unsaveCourseLabel : l10n.saveCourseLabel,
            svg: _savedSvg(
              _kSavedBookmarkSvg,
              stroke: AppCustomColor.brandPrimary,
              fill: isSaved ? AppCustomColor.brandPrimary : null,
            ),
            onTap: () async {
              final saved = await context.read<SavedCubit>().toggleCourse(courseId);
              onSaveToggled(saved);
              if (context.mounted) Navigator.of(context).maybePop();
            },
          ),
          _CourseOptionRow(
            key: const Key('course-options-share'),
            label: l10n.shareCourseLabel,
            svg: _savedSvg(_kSavedShareSvg, stroke: AppCustomColor.brandPrimary),
            onTap: () async {
              // Close first: our own share sheet replaces this one rather
              // than stacking, and the platform sheet it eventually opens
              // would sit behind ours on iOS.
              Navigator.of(context).maybePop();
              final course = AppDI.injector.get<HomeCubit>().state.currentCourse;
              if (!context.mounted) return;
              // Only the roadmap's own course can be pictured — anywhere else
              // the id would not match what HomeCubit is holding, so fall back
              // to the text share rather than picture the wrong course.
              if (course.id != courseId) {
                await shareSavedCourse(context, title: courseTitle);
                return;
              }
              await CourseShareSheet.show(
                context,
                courseId: courseId,
                courseTitle: courseTitle,
                courseDescription: _shareDescription(course),
                coverUrl: course.image,
              );
            },
          ),
        ],
      ),
    );
  }

  /// The blurb printed on the story card.
  ///
  /// Read from the ROADMAP, not from the course: `/categories` deliberately
  /// omits `description` (5 languages, ~30% of that payload, and no list
  /// surface renders it), so `HomeCubit.currentCourse.description` is always
  /// empty and the card shipped with a title and nothing under it. The roadmap
  /// carries the blurb for exactly this reason and is already loaded — the
  /// header two taps up prints the same string.
  ///
  /// The course value stays as the fallback in case a build starts sending it
  /// again, and the id check keeps a stale roadmap from lending its blurb to a
  /// different course.
  String _shareDescription(CourseEntity course) {
    final roadmap = AppDI.injector.get<CourseRoadmapCubit>().state.roadmap;
    if (roadmap.courseId == courseId) {
      final blurb = roadmap.courseDescription.text.trim();
      if (blurb.isNotEmpty) return blurb;
    }
    return course.description.text.trim();
  }
}

/// One row: a tinted 40 icon tile and a 16/700 label (design).
class _CourseOptionRow extends StatelessWidget {
  const _CourseOptionRow({
    super.key,
    required this.label,
    required this.svg,
    required this.onTap,
  });

  final String label;
  final String svg;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: label,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          AppHaptic.select();
          onTap();
        },
        child: Padding(
          padding: EdgeInsets.all(14.w),
          child: Row(
            children: [
              Container(
                width: 40.w,
                height: 40.w,
                decoration: BoxDecoration(
                  color: _kSavedTileGrey,
                  borderRadius: BorderRadius.circular(12.r),
                ),
                alignment: Alignment.center,
                child: SvgPicture.string(svg, width: 21.w, height: 21.w),
              ),
              14.horizontalSpace,
              Expanded(
                child: AppText(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: AppFont.mulish,
                    fontSize: 16.sp,
                    fontWeight: FontWeight.w700,
                    color: AppCustomColor.textPrimary,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
