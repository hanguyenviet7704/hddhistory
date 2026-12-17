part of '../../spaced_review.dart';

class ReviewPlayerBottomCta extends StatelessWidget {
  const ReviewPlayerBottomCta({
    super.key,
    required this.label,
    required this.enabled,
    required this.onPressed,
    this.isLoading = false,
    this.width,
    this.enableSafeArea = false,
  });

  final String label;
  final bool enabled;
  final bool isLoading;
  final double? width;
  final VoidCallback onPressed;
  final bool enableSafeArea;

  @override
  Widget build(BuildContext context) {
    final background = enabled ? const Color(0xFFB5860F) : const Color(0xFFE3E8EF);
    final foreground = enabled ? Colors.white : const Color(0xFF7F8EA4);

    final button = SizedBox(
      width: width ?? double.infinity,
      height: 54.h,
      child: ElevatedButton(
        onPressed: enabled && !isLoading
            ? () {
                AppHaptic.select();
                onPressed();
              }
            : null,
        style: ElevatedButton.styleFrom(
          fixedSize: width == null ? null : Size(width!, 54.h),
          minimumSize: width == null ? null : Size.zero,
          tapTargetSize: width == null ? null : MaterialTapTargetSize.shrinkWrap,
          disabledBackgroundColor: background,
          disabledForegroundColor: foreground,
          backgroundColor: background,
          foregroundColor: foreground,
          elevation: 0,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(1000.r)),
        ),
        child: isLoading
            ? SizedBox(
                width: 20.w,
                height: 20.w,
                child: const CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
              )
            : AppText(
                label,
                style: AppStyle.text16.copyWith(
                  color: foreground,
                  fontWeight: FontWeight.w600,
                ),
              ),
      ),
    );

    Widget child = Padding(
      padding: EdgeInsets.fromLTRB(20.w, 12.h, 20.w, 16.h),
      child: width == null
          ? button
          : Center(
              child: button,
            ),
    );

    return enableSafeArea
        ? SafeArea(
            top: false,
            child: child,
          )
        : child;
  }
}
