part of '../../lesson.dart';

/// Share of a keypoint's exercise questions that must be answered correctly
/// for the keypoint to count as learned (`passed=true`, which is what makes
/// the server schedule it for spaced review). There was no keypoint-level
/// score rule in the app before, so this is a plain 60%.
const double kKeypointPassRatio = 0.6;

/// Whether a finished keypoint is reported as `passed`.
///
/// - No exercise question at all → true (reading the theory is the whole
///   keypoint, exactly as before the exercise came back into the flow).
/// - Otherwise → correct / total ≥ [kKeypointPassRatio], counting only the
///   FIRST attempt (the main exercise items). The wrong-answer replay round
///   (`isPlayingSubQuestions`) does not lift the score, and an unanswered
///   question counts as wrong — so completing without doing the exercise
///   (e.g. background listening) never reports passed.
bool resolveKeypointPassed(List<LearningItemEntity> items) {
  var total = 0;
  var correct = 0;
  for (final item in items) {
    if (item.type != LearningItemType.exercise || item.isPlayingSubQuestions) continue;
    for (final question in item.questions) {
      total++;
      if (question.hasResult && question.result.passed) correct++;
    }
  }
  if (total == 0) return true;
  return correct / total >= kKeypointPassRatio;
}

/// Keypoints this app run already reported as passed. Covers a retry inside
/// the same session, before the server's lesson result is refetched.
final Set<String> _passedKeypointsThisRun = <String>{};

/// The `passed` value actually sent for [keypointId]: a pass is never
/// downgraded. Once a keypoint has passed (on the server, in [previousResults],
/// or earlier in this run), a failed retry still reports `true`, so the
/// progress record keeps the earlier pass. Only the retry's own score is lower.
bool resolveSubmittedPassed({
  required String keypointId,
  required bool attemptPassed,
  List<KeypointResultEntity> previousResults = const [],
}) {
  final alreadyPassed = _passedKeypointsThisRun.contains(keypointId) ||
      previousResults.any((r) => r.keypointId == keypointId && r.passed);
  final passed = attemptPassed || alreadyPassed;
  if (passed && keypointId.isNotEmpty) _passedKeypointsThisRun.add(keypointId);
  return passed;
}

@visibleForTesting
void resetPassedKeypointsThisRun() => _passedKeypointsThisRun.clear();
