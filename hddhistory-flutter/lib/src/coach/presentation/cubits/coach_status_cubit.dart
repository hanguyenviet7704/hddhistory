part of '../../coach.dart';

/// Coach có đang mở cửa không, như server nói.
enum CoachAvailability {
  /// Chưa hỏi.
  unknown,
  loading,
  enabled,

  /// Admin đang tắt coach (hoặc một lượt hỏi vừa nhận 403).
  disabled,

  /// Hỏi không được (mạng, server). Lối vào ẩn đi như khi tắt, nhưng lần
  /// [CoachStatusCubit.ensureLoaded] sau sẽ hỏi lại.
  failed,
}

extension CoachAvailabilityX on CoachAvailability {
  bool get isEnabled => this == CoachAvailability.enabled;

  /// Đã có câu trả lời dứt khoát: bật, hoặc không dùng được.
  bool get isSettled => this == CoachAvailability.enabled || this == CoachAvailability.disabled || this == CoachAvailability.failed;
}

/// Công tắc của MỌI lối vào coach — bong bóng, nút trên hồ sơ thực thể, nút
/// sau một bài.
///
/// Singleton, nạp một lần khi vào shell ([ensureLoaded] tự lành: chỉ hỏi khi
/// chưa có câu trả lời, hoặc lần trước hỏng). Hỏng thì coi như tắt: một bong
/// bóng bấm vào chỉ để nhận "không kết nối được" còn tệ hơn không có bong bóng.
@lazySingleton
class CoachStatusCubit extends Cubit<CoachAvailability> with CubitUseCaseHandlerMixin<CoachAvailability> {
  final GetCoachStatusUseCase _getStatus;

  CoachStatusCubit(this._getStatus) : super(CoachAvailability.unknown);

  Future<void> ensureLoaded() async {
    if (state != CoachAvailability.unknown && state != CoachAvailability.failed) return;

    await runUseCase<bool>(
      usecase: _getStatus.call,
      buildLoadingState: () => CoachAvailability.loading,
      onFailure: (_) => emit(CoachAvailability.failed),
      onSuccess: (enabled) => emit(enabled ? CoachAvailability.enabled : CoachAvailability.disabled),
    );
  }

  /// Một lượt hỏi vừa nhận 403: admin tắt coach giữa chừng. Cất lối vào đi
  /// ngay, không đợi lần mở app sau.
  void markPaused() {
    if (state != CoachAvailability.disabled) emit(CoachAvailability.disabled);
  }
}
