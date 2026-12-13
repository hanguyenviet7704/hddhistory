part of '../../../exam.dart';

@lazySingleton
@RestApi()
abstract class ExamApi {
  @factoryMethod
  factory ExamApi(@Named(DIKey.appDio) Dio dio) = _ExamApi;

  @GET(AppEndpoint.exams)
  Future<BaseResponseList<ExamSummaryModel>> getExams();

  @GET(AppEndpoint.examById)
  Future<BaseResponse<ExamPaperModel>> getExam(@Path('id') String id);

  @POST(AppEndpoint.examStartAttempt)
  Future<BaseResponse<ExamAttemptModel>> startAttempt(@Path('id') String id, @Body() Map<String, dynamic> body);

  @PUT(AppEndpoint.examSaveAnswers)
  Future<void> saveAnswers(@Path('attemptId') String attemptId, @Body() Map<String, dynamic> body);

  @POST(AppEndpoint.examSubmit)
  Future<BaseResponse<ExamResultModel>> submit(@Path('attemptId') String attemptId, @Body() Map<String, dynamic> body);

  @GET(AppEndpoint.examAttemptById)
  Future<BaseResponse<ExamResultModel>> getAttemptResult(@Path('attemptId') String attemptId);

  @GET(AppEndpoint.examAttemptsMine)
  Future<BaseResponseList<ExamHistoryModel>> getMyAttempts();
}
