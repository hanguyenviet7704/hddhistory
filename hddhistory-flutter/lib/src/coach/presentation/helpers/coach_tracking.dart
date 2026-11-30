part of '../../coach.dart';

/// Coach được mở từ đâu — giá trị tham số `entry` của `coach_open`.
abstract final class CoachEntry {
  static const String bubble = 'bubble';
  static const String entity = 'entity';
  static const String keypoint = 'keypoint';
  static const String deeplink = 'deeplink';
}

/// Câu hỏi đến từ đâu — giá trị tham số `source` của `coach_ask`.
enum CoachAskSource {
  typed('typed'),
  suggestion('suggestion'),
  followUp('follow_up'),
  retry('retry');

  const CoachAskSource(this.raw);

  final String raw;
}

/// Analytics cho coach lịch sử.
///
/// Cùng shape phát-rồi-quên với [StudyThemeTracking]: không bao giờ ném, không
/// bao giờ chặn UI, nên tracking hỏng không làm gãy cuộc trò chuyện.
///
/// **Không bao giờ gửi chữ người dùng gõ.** Câu hỏi ở lại trên server (admin
/// đọc được ở nhật ký coach); ra Firebase chỉ có lựa chọn dạng scalar.
class CoachTracking {
  const CoachTracking._();

  static void track(String eventName, {Map<String, dynamic>? parameters}) {
    final eventParameters = <String, dynamic>{...?parameters}..removeWhere((_, value) => value == null);
    try {
      final trackingService = AppService.instance.appTrackingService;
      unawaited(
        trackingService.trackEvent(eventName, parameters: eventParameters.isEmpty ? null : eventParameters).catchError((_) {}),
      );
    } catch (_) {
      return;
    }
  }

  static void open({required String entry, required CoachContextKind context}) {
    track(TrackingKey.coachOpen, parameters: {'entry': entry, 'context': context.name});
  }

  static void ask({required CoachTurnStatus status, required CoachAskSource source}) {
    track(TrackingKey.coachAsk, parameters: {'status': status.raw, 'source': source.raw});
  }

  static void askFailed({required CoachFailure failure, required CoachAskSource source}) {
    track(TrackingKey.coachAsk, parameters: {'status': 'error', 'reason': failure.name, 'source': source.raw});
  }

  static void followUpTap(CoachEntityRef entity) {
    track(TrackingKey.coachFollowUpTap, parameters: {'entity_id': entity.id, 'entity_type': entity.type.name});
  }
}
