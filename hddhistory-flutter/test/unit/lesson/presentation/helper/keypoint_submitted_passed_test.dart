import 'package:flutter_test/flutter_test.dart';
import 'package:hddhistory/hddhistory.dart';

void main() {
  setUp(resetPassedKeypointsThisRun);

  test('first failed attempt reports not passed', () {
    expect(resolveSubmittedPassed(keypointId: 'k1', attemptPassed: false), isFalse);
  });

  test('a pass on the server is never downgraded by a failed retry', () {
    final previous = [const KeypointResultEntity(keypointId: 'k1', passed: true)];
    expect(resolveSubmittedPassed(keypointId: 'k1', attemptPassed: false, previousResults: previous), isTrue);
  });

  test('a pass earlier in this run is never downgraded', () {
    expect(resolveSubmittedPassed(keypointId: 'k1', attemptPassed: true), isTrue);
    expect(resolveSubmittedPassed(keypointId: 'k1', attemptPassed: false), isTrue);
  });

  test('a failed earlier result does not count as passed; other keypoints are unaffected', () {
    final previous = [
      const KeypointResultEntity(keypointId: 'k1', passed: false),
      const KeypointResultEntity(keypointId: 'k2', passed: true),
    ];
    expect(resolveSubmittedPassed(keypointId: 'k1', attemptPassed: false, previousResults: previous), isFalse);
    expect(resolveSubmittedPassed(keypointId: 'k1', attemptPassed: true, previousResults: previous), isTrue);
  });
}
