part of '../../coach.dart';

/// Mở coach lịch sử trong một sheet cao ~90% màn hình.
///
/// Tối đa MỘT trong [entityId] (hồ sơ một thực thể) và [keypointId] (vừa học
/// xong một bài); không có gì là hỏi tự do. [entry] là lối vào cho tracking —
/// một trong các hằng [CoachEntry].
///
/// Đẩy lên navigator GỐC: thanh nav nổi nằm trong Stack của shell, phía trên
/// navigator của từng tab, nên một sheet mở từ trong tab sẽ bị thanh nav che
/// mất composer.
Future<void> showCoachSheet(BuildContext context, {String? entityId, String? keypointId, String? entry}) async {
  final kind = (entityId?.isNotEmpty ?? false)
      ? CoachContextKind.entity
      : (keypointId?.isNotEmpty ?? false)
      ? CoachContextKind.keypoint
      : CoachContextKind.free;
  CoachTracking.open(entry: entry ?? CoachEntry.bubble, context: kind);
  AppHaptic.select();

  await showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.transparent,
    barrierColor: AppCustomColor.bottomSheetScrim,
    builder: (_) => BlocProvider<CoachCubit>(
      create: (_) => AppDI.injector.get<CoachCubit>()..open(entityId: entityId, keypointId: keypointId),
      child: const _CoachSheet(),
    ),
  );
}

class _CoachSheet extends StatelessWidget {
  const _CoachSheet();

  @override
  Widget build(BuildContext context) {
    // Cao 90% khi bàn phím đóng. Khi bàn phím mở, SizedBox bị ràng buộc của
    // sheet ép lại cho vừa phần còn lại — composer luôn nằm ngay trên bàn phím.
    final height = MediaQuery.sizeOf(context).height * 0.9;

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SizedBox(
        height: height,
        child: ClipRRect(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20.r)),
          child: Material(
            color: AppCustomColor.backgroundBrandSoft,
            child: BlocConsumer<CoachCubit, CoachState>(
              listenWhen: (previous, current) => previous.askError != current.askError || previous.openError != current.openError,
              listener: (context, state) {
                // Admin tắt coach giữa chừng: cất cả bong bóng lẫn các nút lối
                // vào đi ngay, không đợi lần mở app sau.
                if (state.askError == CoachFailure.paused || state.openError == CoachFailure.paused) {
                  coachStatusCubitOrNull()?.markPaused();
                }
              },
              builder: (context, state) {
                final cubit = context.read<CoachCubit>();

                return Column(
                  children: [
                    _CoachSheetHeader(
                      contextTitle: state.isReady ? state.conversation!.context.title : null,
                      onRestart: state.isReady && state.turns.isNotEmpty && !state.sending ? () => unawaited(cubit.restart()) : null,
                    ),
                    Expanded(
                      child: switch (state.status) {
                        CoachLoadStatus.initial || CoachLoadStatus.loading => const _CoachLoading(),
                        CoachLoadStatus.failure => _CoachOpenFailure(
                          failure: state.openError ?? CoachFailure.unknown,
                          onRetry: () => unawaited(cubit.retryOpen()),
                        ),
                        CoachLoadStatus.ready => CoachMessageList(state: state),
                      },
                    ),
                    if (state.isReady)
                      CoachComposer(
                        enabled: state.canAsk,
                        sending: state.sending,
                        blockedHint: switch (state.askError) {
                          CoachFailure.paused => context.l10n.coach.inputHintPaused,
                          CoachFailure.quotaReached => context.l10n.coach.inputHintQuota,
                          _ => null,
                        },
                        onSend: (text) => unawaited(cubit.ask(text)),
                      ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

/// Tay nắm, tên coach, bối cảnh đang nói, "cuộc mới" và "đóng".
class _CoachSheetHeader extends StatelessWidget {
  final String? contextTitle;
  final VoidCallback? onRestart;

  const _CoachSheetHeader({required this.contextTitle, required this.onRestart});

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.coach;
    final title = contextTitle;

    return Container(
      decoration: const BoxDecoration(
        color: AppCustomColor.backgroundWhite,
        border: Border(bottom: BorderSide(color: AppCustomColor.borderDefault)),
      ),
      padding: EdgeInsets.fromLTRB(16.w, 8.h, 8.w, 10.h),
      child: Column(
        children: [
          Container(
            width: 36.w,
            height: 4.h,
            decoration: BoxDecoration(color: AppCustomColor.borderSecondary, borderRadius: BorderRadius.circular(99.r)),
          ),
          SizedBox(height: 10.h),
          Row(
            children: [
              const CoachAvatar(),
              SizedBox(width: 10.w),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    AppText(l10n.title, maxLines: 1, style: AppStyle.textBold16.copyWith(color: AppCustomColor.textPrimary)),
                    SizedBox(height: 2.h),
                    AppText(l10n.subtitle, maxLines: 1, style: AppStyle.text12.copyWith(color: AppCustomColor.textTertiary)),
                  ],
                ),
              ),
              if (onRestart != null)
                IconButton(
                  tooltip: l10n.restart,
                  onPressed: () {
                    AppHaptic.select();
                    onRestart!();
                  },
                  icon: Icon(Icons.add_comment_outlined, size: 22.w, color: AppCustomColor.iconPrimary),
                ),
              IconButton(
                tooltip: l10n.close,
                onPressed: () => Navigator.of(context).maybePop(),
                icon: Icon(Icons.close_rounded, size: 24.w, color: AppCustomColor.iconPrimary),
              ),
            ],
          ),
          if (title != null) ...[
            SizedBox(height: 8.h),
            Align(
              alignment: Alignment.centerLeft,
              child: Container(
                margin: EdgeInsets.only(right: 8.w),
                padding: EdgeInsets.symmetric(horizontal: 12.w, vertical: 6.h),
                decoration: BoxDecoration(
                  color: AppCustomColor.brandPrimary50,
                  borderRadius: BorderRadius.circular(999.r),
                  border: Border.all(color: AppCustomColor.borderBrand),
                ),
                child: Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(text: '${l10n.contextLead} · ', style: AppStyle.text12.copyWith(color: AppCustomColor.textTertiary)),
                      TextSpan(text: title, style: AppStyle.textBold12.copyWith(color: AppCustomColor.textBrand)),
                    ],
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Mặt coach: một vòng tròn màu thương hiệu với cuốn sách mở.
class CoachAvatar extends StatelessWidget {
  final double size;

  const CoachAvatar({super.key, this.size = 36});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size.w,
      height: size.w,
      decoration: const BoxDecoration(color: AppCustomColor.brandPrimary700, shape: BoxShape.circle),
      child: Icon(Icons.auto_stories_rounded, size: (size * 0.5).w, color: AppCustomColor.textWhite),
    );
  }
}

class _CoachLoading extends StatelessWidget {
  const _CoachLoading();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            width: 28.w,
            height: 28.w,
            child: const CircularProgressIndicator(strokeWidth: 2.5, color: AppCustomColor.brandPrimary),
          ),
          SizedBox(height: 12.h),
          AppText(context.l10n.coach.loading, style: AppStyle.text13.copyWith(color: AppCustomColor.textTertiary)),
        ],
      ),
    );
  }
}

/// Câu cho người đọc ứng với một lý do hỏng.
String coachFailureMessage(BuildContext context, CoachFailure failure) {
  final l10n = context.l10n.coach;

  return switch (failure) {
    CoachFailure.paused => l10n.errorPaused,
    CoachFailure.quotaReached => l10n.errorQuota,
    CoachFailure.unavailable => l10n.errorUnavailable,
    CoachFailure.network => l10n.errorNetwork,
    CoachFailure.notFound => l10n.errorNotFound,
    CoachFailure.invalid => l10n.errorInvalid,
    CoachFailure.unknown => l10n.errorUnknown,
  };
}

/// Không mở được cuộc trò chuyện. Coach tạm nghỉ thì chỉ có lời giải thích —
/// bấm thử lại lúc này chỉ nhận đúng câu trả lời đó lần nữa.
class _CoachOpenFailure extends StatelessWidget {
  final CoachFailure failure;
  final VoidCallback onRetry;

  const _CoachOpenFailure({required this.failure, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n.coach;
    final paused = failure == CoachFailure.paused;

    return Center(
      child: Padding(
        padding: EdgeInsets.symmetric(horizontal: 32.w),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              paused ? Icons.bedtime_outlined : (failure == CoachFailure.network ? Icons.wifi_off_rounded : Icons.cloud_off_rounded),
              size: 40.w,
              color: AppCustomColor.textTertiary,
            ),
            SizedBox(height: 12.h),
            AppText(
              paused ? l10n.inputHintPaused : l10n.openFailedTitle,
              textAlign: TextAlign.center,
              style: AppStyle.textBold16.copyWith(color: AppCustomColor.textPrimary),
            ),
            SizedBox(height: 6.h),
            AppText(
              coachFailureMessage(context, failure),
              maxLines: 100,
              textAlign: TextAlign.center,
              style: AppStyle.text14.copyWith(color: AppCustomColor.textSecondary, height: 1.45),
            ),
            if (failure.isRetryable) ...[
              SizedBox(height: 16.h),
              CoachRetryButton(onPressed: onRetry),
            ],
          ],
        ),
      ),
    );
  }
}

class CoachRetryButton extends StatelessWidget {
  final VoidCallback onPressed;

  const CoachRetryButton({super.key, required this.onPressed});

  @override
  Widget build(BuildContext context) {
    return OutlinedButton.icon(
      onPressed: () {
        AppHaptic.select();
        onPressed();
      },
      icon: Icon(Icons.refresh_rounded, size: 18.w),
      label: Text(context.l10n.coach.retry),
      style: OutlinedButton.styleFrom(
        foregroundColor: AppCustomColor.brandPrimary700,
        side: const BorderSide(color: AppCustomColor.borderBrand),
        shape: const StadiumBorder(),
        textStyle: AppStyle.textBold14,
        padding: EdgeInsets.symmetric(horizontal: 18.w, vertical: 10.h),
      ),
    );
  }
}
