part of '../../../coach.dart';

/// Bốn endpoint người học của coach lịch sử (spec §5b). Tất cả sau
/// `AuthGuard`, nên dùng Dio chính của app — thứ đã gắn token và tự làm mới.
@lazySingleton
@RestApi()
abstract class CoachApi {
  @factoryMethod
  factory CoachApi(@Named(DIKey.appDio) Dio dio) = _CoachApi;

  /// `{ enabled }` — admin có đang bật coach không. Endpoint duy nhất không
  /// trả 403 khi coach tắt.
  @GET(AppEndpoint.coachStatus)
  Future<BaseResponse<CoachStatusModel>> getStatus();

  /// Mở cuộc trò chuyện mới. [body] mang tối đa MỘT trong `entityId` /
  /// `keypointId`; rỗng là hỏi tự do.
  @POST(AppEndpoint.coachConversations)
  Future<BaseResponse<CoachConversationModel>> startConversation(@Body() Map<String, dynamic> body);

  /// Cuộc trò chuyện kèm mọi lượt đã hỏi.
  @GET(AppEndpoint.coachConversationById)
  Future<BaseResponse<CoachConversationModel>> getConversation(@Path('id') String id);

  /// Hỏi một câu: `{ text }`, đã trim, 1–500 ký tự.
  @POST(AppEndpoint.coachConversationTurns)
  Future<BaseResponse<CoachTurnModel>> ask(@Path('id') String id, @Body() Map<String, dynamic> body);
}
