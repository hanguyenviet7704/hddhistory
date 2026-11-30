import 'package:flutter_test/flutter_test.dart';
import 'package:hddhistory/hddhistory.dart';

QuestionEntity _q(int id, {bool? correct}) => QuestionEntity(
  id: id,
  result: correct == null ? const ExerciseResultEntity() : ExerciseResultEntity(exerciseId: 'ex', passed: correct),
);

LearningItemEntity _exercise(List<QuestionEntity> questions, {bool replay = false}) =>
    LearningItemEntity(id: 'e', type: LearningItemType.exercise, mainQuestions: questions, isPlayingSubQuestions: replay);

const _theory = LearningItemEntity(id: 't', type: LearningItemType.theory);

void main() {
  test('keypoint without exercise stays passed after theory', () {
    expect(resolveKeypointPassed([_theory]), isTrue);
  });

  test('3 of 5 correct (60%) passes', () {
    final qs = [for (var i = 0; i < 5; i++) _q(i, correct: i < 3)];
    expect(resolveKeypointPassed([_theory, _exercise(qs)]), isTrue);
  });

  test('2 of 5 correct (40%) fails', () {
    final qs = [for (var i = 0; i < 5; i++) _q(i, correct: i < 2)];
    expect(resolveKeypointPassed([_theory, _exercise(qs)]), isFalse);
  });

  test('unanswered questions count as wrong (theory only, exercise skipped)', () {
    final qs = [for (var i = 0; i < 5; i++) _q(i)];
    expect(resolveKeypointPassed([_theory, _exercise(qs)]), isFalse);
  });

  test('the wrong-answer replay round does not lift the score', () {
    final first = [for (var i = 0; i < 5; i++) _q(i, correct: i < 2)];
    final replay = [for (var i = 0; i < 3; i++) _q(10 + i, correct: true)];
    expect(resolveKeypointPassed([_theory, _exercise(first), _exercise(replay, replay: true)]), isFalse);
  });
}
