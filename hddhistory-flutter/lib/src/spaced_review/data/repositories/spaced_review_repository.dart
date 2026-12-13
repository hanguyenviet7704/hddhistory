part of '../../spaced_review.dart';

@LazySingleton(as: ISpacedReviewRepository)
class SpacedReviewRepository with RestfulRequestHandlerMixin implements ISpacedReviewRepository {
  final SpacedReviewApi _api;

  SpacedReviewRepository(this._api);

  @override
  TaskEither<AppException, SpacedReviewTodayEntity> getToday() {
    return callApiWithTransform<SpacedReviewTodayModel, SpacedReviewTodayEntity>(
      apiCall: () => _api.getToday(),
      transform: (model) => model.toEntity(),
      defaultValue: const SpacedReviewTodayEntity(),
      // A Home card that fails to load just stays hidden — no toast.
      enableErrorMessages: false,
    );
  }

  @override
  TaskEither<AppException, Unit> submitAnswers(List<SpacedReviewResultEntity> results) {
    return callApiCustom<void>(
      apiCall: () => _api.submitAnswers(_resultsBody(results)),
      enableErrorMessages: false,
    ).map((_) => unit);
  }

  @override
  TaskEither<AppException, Unit> recordPracticeAnswers(List<SpacedReviewResultEntity> results) {
    return callApiCustom<void>(
      apiCall: () => _api.recordPracticeAnswers(_resultsBody(results)),
      // Background bookkeeping for a quiz the reader is still playing — a
      // failure must never surface as a toast.
      enableErrorMessages: false,
    ).map((_) => unit);
  }

  Map<String, dynamic> _resultsBody(List<SpacedReviewResultEntity> results) => {
    'results': [
      for (final result in results)
        {
          'questionKey': result.questionKey,
          'correct': result.correct,
          if (result.responseTimeMs != null) 'responseTimeMs': result.responseTimeMs,
        },
    ],
  };
}
