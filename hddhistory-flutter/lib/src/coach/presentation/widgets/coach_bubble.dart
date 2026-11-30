part of '../../coach.dart';

/// Kích thước bong bóng coach, logical px (nhân `.w` ở chỗ dùng như phần còn
/// lại của app).
const double kCoachBubbleSize = 56;

/// Khoảng hở giữa mép trên thanh nav nổi và đáy bong bóng. Dùng chung với
/// [coachBubbleClearance] để chỗ bong bóng chiếm và chỗ các trang chừa ra cho
/// nó không bao giờ lệch nhau.
const double kCoachBubbleGap = 12;

/// Khoảng một tab gốc phải chừa dưới hàng CUỐI của nó, cộng thêm
/// `floatingNavBarHeight(context)`, để bong bóng coach không nằm đè lên hàng
/// đó (banner "Có ý tưởng?" của Home là hàng cần nó nhất).
double coachBubbleClearance(BuildContext context) => kCoachBubbleGap.h + kCoachBubbleSize.w + 16.h;

/// Bong bóng coach nổi trên ba tab gốc Home / Khám phá / Thư viện.
///
/// Anh em với [ImportProgressToast] trong Stack của shell, KHÔNG nằm trong
/// chuỗi popup host: nó không bao giờ tự mở, nên không phải xếp hàng sau
/// poster tuần, quà tặng hay streak để giành `AppOpenModalGate`.
///
/// Chỉ hiện khi server nói coach đang bật ([CoachStatusCubit]); nạp trạng thái
/// đó một lần khi shell dựng, và hỏi lại khi lần trước hỏng.
class CoachBubbleHost extends StatefulWidget {
  /// Đáy bong bóng, đã tính cả thanh nav nổi (và chip "Tiếp tục học" nếu có).
  final double bottomInset;

  const CoachBubbleHost({super.key, required this.bottomInset});

  @override
  State<CoachBubbleHost> createState() => _CoachBubbleHostState();
}

class _CoachBubbleHostState extends State<CoachBubbleHost> {
  late final CoachStatusCubit _status = AppDI.injector.get<CoachStatusCubit>();

  /// Tab gần nhất đã hỏi trạng thái. Chặn vòng lặp: gọi từ `build` mà không
  /// chặn thì kết quả emit → rebuild → gọi lại.
  String? _asked;

  /// Chỉ hai tab gốc Home và Khám phá cùng Thư viện. Mọi trang con đẩy lên
  /// trên một tab (kệ lịch sử, bài đã lưu…) và Confession thì không có coach.
  bool _belongsOn(String routeName) =>
      routeName == RouteNamed.home || routeName == RouteNamed.course || routeName == RouteNamed.library;

  void _ensureStatus(String routeName) {
    if (_asked == routeName) return;
    _asked = routeName;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_status.ensureLoaded());
    });
  }

  /// Có phiên đăng nhập (kể cả khách) lần đầu, hoặc đổi người dùng.
  ///
  /// Lúc mở app nguội, lượt hỏi đầu tiên có thể chạy trước khi có token khách
  /// → 401 → `failed`, và chốt [_asked] giữ nó ẩn cho tới khi rời tab rồi quay
  /// lại. Có token rồi thì hỏi lại ngay; [CoachStatusCubit.ensureLoaded] tự bỏ
  /// qua khi đã có câu trả lời dứt khoát, nên không lặp.
  bool _sessionArrived(UserState previous, UserState current) =>
      current.accessToken.isNotEmpty && (previous.accessToken.isEmpty || previous.user.id != current.user.id);

  @override
  Widget build(BuildContext context) {
    return BlocListener<UserCubit, UserState>(
      bloc: AppDI.injector.get<UserCubit>(),
      listenWhen: _sessionArrived,
      listener: (_, _) => unawaited(_status.ensureLoaded()),
      child: _bubble(),
    );
  }

  Widget _bubble() {
    return BlocSelector<PageCubit, PageState, String>(
      selector: (state) => state.currentRouteName,
      builder: (context, routeName) {
        if (!_belongsOn(routeName)) {
          // Rời tab thì xoá chốt, để quay lại là hỏi lại nếu lần trước hỏng.
          _asked = null;

          return const SizedBox.shrink();
        }
        _ensureStatus(routeName);

        return BlocBuilder<CoachStatusCubit, CoachAvailability>(
          bloc: _status,
          builder: (context, availability) {
            // Không có gì cho tới khi server trả lời, để bong bóng không nháy
            // lên rồi biến mất ở frame đầu.
            if (!availability.isEnabled) return const SizedBox.shrink();

            return CoachBubble(
              bottomInset: widget.bottomInset,
              onTap: () => unawaited(showCoachSheet(context, entry: CoachEntry.bubble)),
            );
          },
        );
      },
    );
  }
}

/// Nút tròn nổi mở coach. Phải là con trực tiếp của một [Stack].
class CoachBubble extends StatelessWidget {
  /// Khoảng cách tới đáy màn hình.
  final double bottomInset;
  final VoidCallback onTap;

  const CoachBubble({super.key, required this.bottomInset, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final size = kCoachBubbleSize.w;

    return Positioned(
      right: 18.w,
      bottom: bottomInset,
      child: Semantics(
        button: true,
        label: context.l10n.coach.bubbleSemantics,
        child: Material(
          color: AppCustomColor.brandPrimary700,
          shape: const CircleBorder(),
          elevation: 6,
          shadowColor: AppCustomColor.brandPrimary900.withValues(alpha: 0.4),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: size,
              height: size,
              child: Icon(Icons.auto_stories_rounded, size: 26.w, color: AppCustomColor.textWhite),
            ),
          ),
        ),
      ),
    );
  }
}
