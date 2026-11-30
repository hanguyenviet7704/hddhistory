part of '../../coach.dart';

/// Trạng thái coach nếu DI đã dựng nó — null trong các widget test không
/// đăng ký coach, để những màn có lối vào coach vẫn dựng được ở đó.
CoachStatusCubit? coachStatusCubitOrNull() =>
    AppDI.injector.isRegistered<CoachStatusCubit>() ? AppDI.injector.get<CoachStatusCubit>() : null;

/// Chỉ dựng [builder] khi coach đang bật. Tự hỏi trạng thái nếu chưa có.
class CoachGate extends StatefulWidget {
  final WidgetBuilder builder;

  const CoachGate({super.key, required this.builder});

  @override
  State<CoachGate> createState() => _CoachGateState();
}

class _CoachGateState extends State<CoachGate> {
  final CoachStatusCubit? _status = coachStatusCubitOrNull();

  @override
  void initState() {
    super.initState();
    final status = _status;
    if (status != null && !status.state.isSettled) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(status.ensureLoaded());
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = _status;
    if (status == null) return const SizedBox.shrink();

    return BlocBuilder<CoachStatusCubit, CoachAvailability>(
      bloc: status,
      builder: (context, availability) => availability.isEnabled ? widget.builder(context) : const SizedBox.shrink(),
    );
  }
}

/// Nút "Hỏi Coach về …" trên hồ sơ thực thể và sau một bài học.
///
/// [filled] là nút chính của màn (sau bài học); viền là lối phụ nằm giữa nội
/// dung (hồ sơ thực thể), nơi nó không được giành mắt với chính hồ sơ.
class CoachAskButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final bool filled;

  const CoachAskButton({super.key, required this.label, required this.onPressed, this.filled = false});

  @override
  Widget build(BuildContext context) {
    final foreground = filled ? AppCustomColor.textWhite : AppCustomColor.brandPrimary700;

    return Semantics(
      button: true,
      child: Material(
        color: filled ? AppCustomColor.brandPrimary700 : AppCustomColor.brandPrimary50,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(999.r),
          side: filled ? BorderSide.none : const BorderSide(color: AppCustomColor.borderBrand),
        ),
        child: InkWell(
          customBorder: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999.r)),
          onTap: onPressed,
          child: Container(
            constraints: BoxConstraints(minHeight: filled ? 52.h : 44.h),
            padding: EdgeInsets.symmetric(horizontal: 18.w, vertical: 10.h),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.auto_stories_rounded, size: 18.w, color: foreground),
                SizedBox(width: 8.w),
                Flexible(
                  child: AppText(
                    label,
                    maxLines: 2,
                    textAlign: TextAlign.center,
                    style: (filled ? AppStyle.textBold16 : AppStyle.textBold14).copyWith(color: foreground),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
