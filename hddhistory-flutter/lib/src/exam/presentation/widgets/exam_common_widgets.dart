part of '../../exam.dart';

/// 7.25 -> "7,25", 8 -> "8", 0.5 -> "0,5". Scores move in 0,05 steps.
String formatExamScore(double value) {
  var text = value.toStringAsFixed(2);
  if (text.contains('.')) {
    text = text.replaceFirst(RegExp(r'0+$'), '').replaceFirst(RegExp(r'\.$'), '');
  }
  return text.replaceAll('.', ',');
}

/// Seconds -> "49:05" (or "1:02:03" past an hour).
String formatExamClock(int totalSeconds) {
  final seconds = totalSeconds < 0 ? 0 : totalSeconds;
  final h = seconds ~/ 3600;
  final m = (seconds % 3600) ~/ 60;
  final s = seconds % 60;
  String two(int n) => n.toString().padLeft(2, '0');
  return h > 0 ? '$h:${two(m)}:${two(s)}' : '${two(m)}:${two(s)}';
}

String formatExamDate(DateTime? value) {
  if (value == null) return '';
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(value.day)}/${two(value.month)}/${value.year} ${two(value.hour)}:${two(value.minute)}';
}

String formatExamDuration(BuildContext context, int? seconds) {
  if (seconds == null) return '-';
  return context.l10n.exam.durationValue(minutes: seconds ~/ 60, seconds: seconds % 60);
}

/// Back arrow · centred title · optional trailing widget. Same shape as the
/// Library sub-screens' header, 44 tall so the back target is 44x44.
class ExamTopBar extends StatelessWidget {
  const ExamTopBar({super.key, required this.title, required this.onBack, this.trailing, this.showBack = true});

  final String title;
  final VoidCallback onBack;

  /// False on the tab root, which has nothing to go back to.
  final bool showBack;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(12.w, MediaQuery.paddingOf(context).top + 8.h, 16.w, 8.h),
      child: SizedBox(
        height: 48.h,
        child: Row(
          children: [
            if (showBack)
              Semantics(
                button: true,
                label: context.l10n.common.back,
                excludeSemantics: true,
                child: InkResponse(
                  key: const Key('exam-back-button'),
                  onTap: () {
                    AppHaptic.select();
                    onBack();
                  },
                  radius: 24.w,
                  child: SizedBox(
                    width: 48.w,
                    height: 48.h,
                    child: Icon(Icons.arrow_back_ios_new_rounded, size: 20.w, color: AppCustomColor.textPrimary),
                  ),
                ),
              ),
            if (!showBack) 8.horizontalSpace,
            Expanded(
              child: AppText(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppStyle.text18.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
              ),
            ),
            ?trailing,
          ],
        ),
      ),
    );
  }
}

/// Empty and error states. A scrollable so pull-to-refresh still works on it.
class ExamMessageView extends StatelessWidget {
  const ExamMessageView({
    super.key,
    required this.icon,
    required this.title,
    required this.body,
    required this.actionLabel,
    required this.onAction,
  });

  final IconData icon;
  final String title;
  final String body;
  final String actionLabel;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.fromLTRB(32.w, 56.h, 32.w, 32.h),
      children: [
        Center(
          child: Container(
            width: 84.w,
            height: 84.w,
            decoration: const BoxDecoration(color: AppCustomColor.brandPrimary50, shape: BoxShape.circle),
            child: Icon(icon, size: 40.w, color: AppCustomColor.brandPrimary),
          ),
        ),
        20.verticalSpace,
        AppText(
          title,
          textAlign: TextAlign.center,
          maxLines: 100,
          style: AppStyle.text18.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
        ),
        8.verticalSpace,
        AppText(
          body,
          textAlign: TextAlign.center,
          maxLines: 100,
          style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary),
        ),
        24.verticalSpace,
        Center(
          child: OutlinedButton(
            key: const Key('exam-message-action'),
            style: OutlinedButton.styleFrom(
              minimumSize: Size(0, 48.h),
              padding: EdgeInsets.symmetric(horizontal: 24.w),
              side: const BorderSide(color: AppCustomColor.brandPrimary),
            ),
            onPressed: () {
              AppHaptic.select();
              onAction();
            },
            child: AppText(
              actionLabel,
              style: AppStyle.text14.copyWith(color: AppCustomColor.brandPrimary, fontWeight: FontWeight.w700),
            ),
          ),
        ),
      ],
    );
  }
}

/// Grey placeholder blocks shown while a screen loads. Static on purpose: no
/// motion to switch off for reduce-motion.
class ExamSkeleton extends StatelessWidget {
  const ExamSkeleton({super.key, this.itemCount = 4, this.itemHeight = 92});

  final int itemCount;
  final double itemHeight;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: context.l10n.exam.loading,
      child: ExcludeSemantics(
        child: ListView.separated(
          physics: const NeverScrollableScrollPhysics(),
          padding: EdgeInsets.fromLTRB(20.w, 8.h, 20.w, 20.h),
          itemCount: itemCount,
          separatorBuilder: (_, _) => 12.verticalSpace,
          itemBuilder: (_, _) => Container(
            height: itemHeight.h,
            decoration: BoxDecoration(color: AppCustomColor.neutral100, borderRadius: BorderRadius.circular(16.r)),
          ),
        ),
      ),
    );
  }
}

/// A bordered surface used by paper rows, history rows and the result cards.
class ExamCard extends StatelessWidget {
  const ExamCard({super.key, required this.child, this.onTap, this.padding, this.semanticLabel});

  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry? padding;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(16.r);
    final card = Material(
      color: AppCustomColor.backgroundWhite,
      shape: RoundedRectangleBorder(
        borderRadius: radius,
        side: const BorderSide(color: AppCustomColor.borderSecondary),
      ),
      child: InkWell(
        borderRadius: radius,
        onTap: onTap == null
            ? null
            : () {
                AppHaptic.select();
                onTap!();
              },
        child: Padding(padding: padding ?? EdgeInsets.all(16.w), child: child),
      ),
    );
    if (onTap == null) return card;
    return Semantics(button: true, label: semanticLabel, excludeSemantics: semanticLabel != null, child: card);
  }
}

class ExamSectionTitle extends StatelessWidget {
  const ExamSectionTitle(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20.w, 20.h, 20.w, 10.h),
      child: Semantics(
        header: true,
        child: AppText(
          text,
          maxLines: 3,
          style: AppStyle.text16.copyWith(color: AppCustomColor.textPrimary, fontWeight: FontWeight.w700),
        ),
      ),
    );
  }
}

/// Small pill: "Thi thử" / "Luyện tập" and similar tags.
class ExamTag extends StatelessWidget {
  const ExamTag({super.key, required this.label, this.icon, this.color = AppCustomColor.brandPrimary700, this.background = AppCustomColor.brandPrimary50});

  final String label;
  final IconData? icon;
  final Color color;
  final Color background;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: 10.w, vertical: 4.h),
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(99.r)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[Icon(icon, size: 14.w, color: color), 4.horizontalSpace],
          Flexible(
            child: AppText(
              label,
              maxLines: 2,
              style: AppStyle.text12.copyWith(color: color, fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }
}
