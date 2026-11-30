part of '../../coach.dart';

/// Admin có đang bật coach không.
@lazySingleton
class GetCoachStatusUseCase {
  final ICoachRepository _repository;

  GetCoachStatusUseCase(this._repository);

  TaskEither<AppException, bool> call() => _repository.getStatus();
}
