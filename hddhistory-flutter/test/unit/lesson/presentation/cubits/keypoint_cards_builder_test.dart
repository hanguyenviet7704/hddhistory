import 'package:flutter_test/flutter_test.dart';
import 'package:hddhistory/hddhistory.dart';

// `documents` is List<DocumentEntity>; `questions` is an extension getter over
// `mainQuestions`, so an exercise fixture passes mainQuestions. Both entities
// default every field, so an id is all a fixture needs.
LearningItemEntity _theory(String id, int docs) => LearningItemEntity(
  id: id,
  type: LearningItemType.theory,
  documents: List.generate(docs, (i) => DocumentEntity(id: i)),
);

LearningItemEntity _exercise(String id, int questions) => LearningItemEntity(
  id: id,
  type: LearningItemType.exercise,
  mainQuestions: List.generate(questions, (i) => QuestionEntity(id: i)),
);

LearningItemEntity _video(String id, int docs) => LearningItemEntity(
  id: id,
  type: LearningItemType.video,
  documents: List.generate(docs, (i) => DocumentEntity(id: i)),
);

void main() {
  const builder = KeypointCardsBuilder();

  test('builds only as far as the live position, plus the done card', () {
    final built = builder.build(
      items: [_theory('t1', 3), _exercise('e1', 2)],
      currentLearningItemIndex: 0,
      liveIndexInCurrentItem: 1,
    );

    // Cards 0..1 of the 3 theory docs, then the synthetic done card.
    expect(built.cards.length, 3);
    expect(built.cards[0].isTheory, isTrue);
    expect(built.cards[1].documentIndex, 1);
    expect(built.cards.last.isDone, isTrue);
    expect(built.liveCardIndex, 1);
    expect(built.doneCardIndex, 2);
  });

  test('clip numbering counts every document of a dubbed item, revealed or not', () {
    final built = builder.build(
      items: [_theory('t1', 3), _theory('t2', 2)],
      currentLearningItemIndex: 1,
      liveIndexInCurrentItem: 0,
    );

    // t1 contributes clips 0..2 even though t2 is only revealed to its first doc.
    expect(built.cardToClip[0], 0);
    expect(built.cardToClip[2], 2);
    expect(built.cardToClip[3], 3);
  });

  test('video items contribute cards but claim no clips', () {
    final built = builder.build(
      items: [_video('v1', 2), _theory('t1', 1)],
      currentLearningItemIndex: 1,
      liveIndexInCurrentItem: 0,
    );

    expect(built.cardToClip.containsKey(0), isFalse);
    expect(built.cardToClip.containsKey(1), isFalse);
    expect(built.cardToClip[2], 0);
  });

  test('exercise items come after the theory as silent quiz cards', () {
    // Exercise back in the flow (2026-11-29): e1's two questions are quiz
    // cards between t1 and t2. Their dubbed clips still occupy slots 1..2 in
    // the backend numbering, but the quiz cards carry no clip and are not
    // narratable.
    final built = builder.build(
      items: [_theory('t1', 1), _exercise('e1', 2), _theory('t2', 1)],
      currentLearningItemIndex: 2,
      liveIndexInCurrentItem: 0,
    );

    expect(built.cards.length, 5); // t1 d0, e1 q0, e1 q1, t2 d0, done
    expect(built.cards[1].isQuiz, isTrue);
    expect(built.cards[2].isQuiz, isTrue);
    expect(built.cards[2].learningItemId, 'e1');
    expect(built.cardToClip[0], 0);
    expect(built.cardToClip.containsKey(1), isFalse);
    expect(built.cardToClip.containsKey(2), isFalse);
    expect(built.cardToClip[3], 3); // t2 d0 sits past e1's two question clips
    expect(built.narratableClips, {0, 3});
  });

  test('live on the exercise stops at the live question, before the done card', () {
    final built = builder.build(
      items: [_theory('t1', 2), _exercise('e1', 3)],
      currentLearningItemIndex: 1,
      liveIndexInCurrentItem: 1,
    );

    expect(built.cards.length, 5); // t1 d0, t1 d1, e1 q0, e1 q1, done
    expect(built.liveCardIndex, 3);
    expect(built.cards[3].isQuiz, isTrue);
  });

  test('extends past the live edge until the narrated clip has a card', () {
    final built = builder.build(
      items: [_theory('t1', 2), _exercise('e1', 2), _theory('t2', 2)],
      currentLearningItemIndex: 2,
      liveIndexInCurrentItem: 0,
      // Live edge is t2's first document (card 2, clip 4 — e1's question clips
      // hold slots 2..3). The voice is on clip 5, one card past the edge.
      revealToClipIndex: 5,
    );

    // Cards: t1 d0, t1 d1, e1 q0, e1 q1, t2 d0 (live, clip 4), t2 d1 (clip 5).
    expect(built.liveCardIndex, 4);
    expect(built.revealCardIndex, 5);
    expect(built.cards[5].isTheory, isTrue);
    expect(built.cards[5].learningItemId, 't2');
    expect(built.cardToClip[5], 5);
    // The done card still comes last.
    expect(built.cards.last.isDone, isTrue);
  });

  test('stops as soon as the narrated clip is covered, never further', () {
    final built = builder.build(
      items: [_theory('t1', 1), _theory('t2', 4)],
      currentLearningItemIndex: 0,
      liveIndexInCurrentItem: 0,
      revealToClipIndex: 2,
    );

    // t1 doc 0 (clip 0) is live; t2 docs 0..1 are clips 1..2. Clip 2 is card 2,
    // so t2's remaining two documents must NOT be built.
    expect(built.revealCardIndex, 2);
    expect(built.cards.length, 4); // 3 real cards + done
  });

  test('reveal bound never shortens the list and is ignored when unreachable', () {
    final built = builder.build(
      items: [_theory('t1', 2)],
      currentLearningItemIndex: 0,
      liveIndexInCurrentItem: 1,
      revealToClipIndex: 99,
    );

    expect(built.cards.length, 3); // 2 docs + done
    expect(built.revealCardIndex, built.liveCardIndex);
  });

  test('no reveal bound builds exactly what it built before', () {
    final withNone = builder.build(
      items: [_theory('t1', 3), _exercise('e1', 2)],
      currentLearningItemIndex: 0,
      liveIndexInCurrentItem: 1,
    );

    expect(withNone.cards.length, 3);
    expect(withNone.revealCardIndex, withNone.liveCardIndex);
  });

  test('reveal by card identity builds out to that card (merged mode)', () {
    final built = builder.build(
      items: [_theory('A', 2), _theory('B', 2)],
      currentLearningItemIndex: 0,
      liveIndexInCurrentItem: 0,
      revealToCard: (learningItemId: 'B', documentIndex: 1),
    );

    // A d0..d1, B d0..d1 (revealed), then done.
    expect(built.cards.length, 5);
    expect(built.revealCardIndex, 3);
    expect(built.liveCardIndex, 0);
    expect(built.cards[3].learningItemId, 'B');
    expect(built.cards[3].documentIndex, 1);
  });
}
