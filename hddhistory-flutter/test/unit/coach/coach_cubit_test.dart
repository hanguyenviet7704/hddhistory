import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:fpdart/fpdart.dart';
import 'package:hddhistory/hddhistory.dart';

const _ngoQuyen = CoachEntityRef(id: 'ngo_quyen', type: KgEntityType.figure, name: 'Ngô Quyền');

CoachConversation _conversation(String id, {List<CoachTurn> turns = const []}) => CoachConversation(
  id: id,
  context: const CoachContext(kind: CoachContextKind.entity, title: 'Ngô Quyền', entities: [_ngoQuyen]),
  suggestions: const ['Ngô Quyền là ai?'],
  turns: turns,
);

CoachTurn _turn(String id, String question, {CoachTurnStatus status = CoachTurnStatus.answered}) => CoachTurn(
  id: id,
  question: question,
  answer: 'Ngô Quyền đánh bại quân Nam Hán trên sông Bạch Đằng [1].',
  status: status,
  facts: const [CoachFact(n: 1, text: 'Ngô Quyền lãnh đạo Trận Bạch Đằng năm 938', sources: ['Đại Việt sử ký toàn thư'])],
  followUps: const [CoachEntityRef(id: 'tran_bach_dang_938', type: KgEntityType.event, name: 'Trận Bạch Đằng năm 938')],
  suggestions: const ['Trận Bạch Đằng năm 938 diễn ra thế nào?'],
);

AppException _failure(CoachFailure failure) => AppException.server(failure.code);

/// Trả lời theo kịch bản: mỗi lời gọi lấy phần tử kế tiếp của hàng đợi tương ứng.
class _ScriptedCoachRepository implements ICoachRepository {
  final List<Either<AppException, CoachConversation>> starts = [];
  final List<Either<AppException, CoachConversation>> gets = [];
  final List<Either<AppException, CoachTurn>> asks = [];

  final List<({String? entityId, String? keypointId})> startCalls = [];
  final List<String> getCalls = [];
  final List<({String conversationId, String text})> askCalls = [];

  @override
  TaskEither<AppException, bool> getStatus() => TaskEither.right(true);

  @override
  TaskEither<AppException, CoachConversation> startConversation({String? entityId, String? keypointId}) {
    startCalls.add((entityId: entityId, keypointId: keypointId));
    return TaskEither.fromEither(starts.removeAt(0));
  }

  @override
  TaskEither<AppException, CoachConversation> getConversation(String id) {
    getCalls.add(id);
    return TaskEither.fromEither(gets.removeAt(0));
  }

  @override
  TaskEither<AppException, CoachTurn> ask({required String conversationId, required String text}) {
    askCalls.add((conversationId: conversationId, text: text));
    return TaskEither.fromEither(asks.removeAt(0));
  }
}

void main() {
  late _ScriptedCoachRepository repository;
  late CoachConversationMemory memory;

  CoachCubit buildCubit() => CoachCubit(
    StartCoachConversationUseCase(repository),
    GetCoachConversationUseCase(repository),
    AskCoachUseCase(repository),
    memory,
  );

  setUp(() {
    repository = _ScriptedCoachRepository();
    memory = CoachConversationMemory();
  });

  group('CoachCubit.open', () {
    test('mở cuộc mới khi chưa có gì để nối lại, và nhớ id của nó', () async {
      repository.starts.add(Right(_conversation('c1')));
      final cubit = buildCubit();

      await cubit.open(entityId: 'ngo_quyen');

      expect(cubit.state.status, CoachLoadStatus.ready);
      expect(cubit.state.conversation?.id, 'c1');
      expect(cubit.state.currentSuggestions, ['Ngô Quyền là ai?']);
      expect(repository.startCalls.single.entityId, 'ngo_quyen');
      expect(memory.recall(CoachConversationMemory.keyFor(entityId: 'ngo_quyen')), 'c1');
      await cubit.close();
    });

    test('nối lại cuộc gần nhất của cùng bối cảnh bằng GET, không mở cuộc mới', () async {
      memory.remember(CoachConversationMemory.keyFor(entityId: 'ngo_quyen'), 'c1');
      repository.gets.add(Right(_conversation('c1', turns: [_turn('t1', 'Ngô Quyền là ai?')])));
      final cubit = buildCubit();

      await cubit.open(entityId: 'ngo_quyen');

      expect(repository.getCalls, ['c1']);
      expect(repository.startCalls, isEmpty);
      expect(cubit.state.turns.single.id, 't1');
      await cubit.close();
    });

    test('cuộc cũ không nạp được thì im lặng mở cuộc mới', () async {
      memory.remember(CoachConversationMemory.keyFor(), 'gone');
      repository.gets.add(Left(_failure(CoachFailure.notFound)));
      repository.starts.add(Right(_conversation('c2')));
      final cubit = buildCubit();

      await cubit.open();

      expect(cubit.state.status, CoachLoadStatus.ready);
      expect(cubit.state.conversation?.id, 'c2');
      expect(cubit.state.openError, isNull);
      await cubit.close();
    });

    test('coach tạm nghỉ (403) khi mở → failure, không cho thử lại', () async {
      repository.starts.add(Left(_failure(CoachFailure.paused)));
      final cubit = buildCubit();

      await cubit.open();

      expect(cubit.state.status, CoachLoadStatus.failure);
      expect(cubit.state.openError, CoachFailure.paused);
      expect(cubit.state.openError!.isRetryable, isFalse);
      await cubit.close();
    });
  });

  group('CoachCubit.ask', () {
    test('thêm lượt vào cuối, xoá câu đang chờ, gửi câu đã trim', () async {
      repository.starts.add(Right(_conversation('c1')));
      repository.asks.add(Right(_turn('t1', 'Ngô Quyền là ai?')));
      final cubit = buildCubit();
      await cubit.open(entityId: 'ngo_quyen');

      await cubit.ask('  Ngô Quyền là ai?  ');

      expect(repository.askCalls.single.text, 'Ngô Quyền là ai?');
      expect(cubit.state.turns.single.id, 't1');
      expect(cubit.state.pendingQuestion, isNull);
      expect(cubit.state.sending, isFalse);
      expect(cubit.state.currentFollowUps.single.id, 'tran_bach_dang_938');
      expect(cubit.state.currentSuggestions, ['Trận Bạch Đằng năm 938 diễn ra thế nào?']);
      await cubit.close();
    });

    test('câu rỗng không gửi đi', () async {
      repository.starts.add(Right(_conversation('c1')));
      final cubit = buildCubit();
      await cubit.open();

      await cubit.ask('   ');

      expect(repository.askCalls, isEmpty);
      await cubit.close();
    });

    test('hết lượt hôm nay (429) → khoá composer, giữ câu, không có thử lại', () async {
      repository.starts.add(Right(_conversation('c1')));
      repository.asks.add(Left(_failure(CoachFailure.quotaReached)));
      final cubit = buildCubit();
      await cubit.open();

      await cubit.ask('Nhà Lý dời đô về đâu?');

      expect(cubit.state.askError, CoachFailure.quotaReached);
      expect(cubit.state.isBlocked, isTrue);
      expect(cubit.state.canAsk, isFalse);
      expect(cubit.state.canRetryAsk, isFalse);
      expect(cubit.state.pendingQuestion, 'Nhà Lý dời đô về đâu?');

      // Đã khoá thì câu tiếp theo cũng không đi.
      await cubit.ask('Câu khác');
      expect(repository.askCalls, hasLength(1));
      await cubit.close();
    });

    test('mất mạng → thử lại gửi đúng câu cũ', () async {
      repository.starts.add(Right(_conversation('c1')));
      repository.asks
        ..add(Left(_failure(CoachFailure.network)))
        ..add(Right(_turn('t1', 'Nhà Lý dời đô về đâu?')));
      final cubit = buildCubit();
      await cubit.open();

      await cubit.ask('Nhà Lý dời đô về đâu?');
      expect(cubit.state.canRetryAsk, isTrue);

      await cubit.retryAsk();

      expect(repository.askCalls.map((c) => c.text), ['Nhà Lý dời đô về đâu?', 'Nhà Lý dời đô về đâu?']);
      expect(cubit.state.askError, isNull);
      expect(cubit.state.turns.single.id, 't1');
      await cubit.close();
    });

    test('cuộc trò chuyện mất trên server (404) → thử lại mở cuộc mới rồi hỏi lại', () async {
      repository.starts
        ..add(Right(_conversation('c1')))
        ..add(Right(_conversation('c2')));
      repository.asks
        ..add(Left(_failure(CoachFailure.notFound)))
        ..add(Right(_turn('t1', 'Ngô Quyền là ai?')));
      final cubit = buildCubit();
      await cubit.open(entityId: 'ngo_quyen');

      await cubit.ask('Ngô Quyền là ai?');
      await cubit.retryAsk();

      expect(repository.startCalls, hasLength(2));
      expect(repository.askCalls.last.conversationId, 'c2');
      expect(cubit.state.conversation?.id, 'c2');
      expect(cubit.state.turns.single.id, 't1');
      await cubit.close();
    });

    test('chip hỏi tiếp gửi câu đã dựng sẵn', () async {
      repository.starts.add(Right(_conversation('c1')));
      repository.asks.add(Right(_turn('t1', 'Kể cho mình về Ngô Quyền', status: CoachTurnStatus.noData)));
      final cubit = buildCubit();
      await cubit.open();

      await cubit.askAboutEntity(_ngoQuyen, question: 'Kể cho mình về Ngô Quyền');

      expect(repository.askCalls.single.text, 'Kể cho mình về Ngô Quyền');
      expect(cubit.state.turns.single.status, CoachTurnStatus.noData);
      await cubit.close();
    });
  });

  group('AskCoachUseCase', () {
    test('chặn câu quá 500 ký tự trước khi gọi mạng', () async {
      final result = await AskCoachUseCase(repository)(conversationId: 'c1', text: 'a' * (kCoachQuestionMaxLength + 1)).run();

      expect(result.getLeft().toNullable()?.message, CoachFailure.invalid.code);
      expect(repository.askCalls, isEmpty);
    });
  });

  group('coachFailureOf', () {
    AppException dio(int? status, {DioExceptionType type = DioExceptionType.badResponse}) {
      final options = RequestOptions(path: '/api/v1/coach/conversations/c1/turns');
      return AppException.fromDioException(
        DioException(
          requestOptions: options,
          type: type,
          response: status == null ? null : Response<dynamic>(requestOptions: options, statusCode: status),
        ),
      );
    }

    test('đổi mã HTTP của hợp đồng thành lý do hỏng', () {
      expect(coachFailureOf(dio(400)), CoachFailure.invalid);
      expect(coachFailureOf(dio(403)), CoachFailure.paused);
      expect(coachFailureOf(dio(404)), CoachFailure.notFound);
      expect(coachFailureOf(dio(429)), CoachFailure.quotaReached);
      expect(coachFailureOf(dio(503)), CoachFailure.unavailable);
      expect(coachFailureOf(dio(500)), CoachFailure.unknown);
      expect(coachFailureOf(dio(null, type: DioExceptionType.connectionError)), CoachFailure.network);
      expect(coachFailureOf(const AppException.unexpected('boom')), CoachFailure.unknown);
    });

    test('mã lỗi đi một vòng qua message và về đúng chỗ', () {
      for (final failure in CoachFailure.values) {
        expect(CoachFailure.fromMessage(failure.code), failure);
      }
      expect(CoachFailure.fromMessage('Something else'), CoachFailure.unknown);
    });
  });

  group('parseCoachAnswer', () {
    test('tách marker khớp dữ kiện, bỏ khoảng trắng trước marker', () {
      final parts = parseCoachAnswer('Ngô Quyền thắng năm 938 [1]. Ông xưng vương [2].', citable: {1, 2});

      expect(parts, const [
        CoachAnswerPart.text('Ngô Quyền thắng năm 938'),
        CoachAnswerPart.citation(1),
        CoachAnswerPart.text('. Ông xưng vương'),
        CoachAnswerPart.citation(2),
        CoachAnswerPart.text('.'),
      ]);
    });

    test('số không trỏ tới dữ kiện nào thì để nguyên là chữ', () {
      final parts = parseCoachAnswer('Xem [1] và [7].', citable: {1});

      expect(parts, const [
        CoachAnswerPart.text('Xem'),
        CoachAnswerPart.citation(1),
        CoachAnswerPart.text(' và [7].'),
      ]);
    });

    test('hai marker liền nhau không để lại mảnh chữ rỗng', () {
      final parts = parseCoachAnswer('Hai nguồn ghi [1] [2]', citable: {1, 2});

      expect(parts, const [
        CoachAnswerPart.text('Hai nguồn ghi'),
        CoachAnswerPart.citation(1),
        CoachAnswerPart.citation(2),
      ]);
    });
  });

  group('CoachConversationModel', () {
    test('giải mã đúng hình dạng hợp đồng §5b, loại lạ rơi về mặc định', () {
      final conversation = CoachConversationModel.fromJson({
        'id': 'c1',
        'context': {
          'kind': 'entity',
          'title': ' Ngô Quyền ',
          'entities': [
            {'id': 'ngo_quyen', 'type': 'figure', 'name': 'Ngô Quyền'},
          ],
        },
        'suggestions': ['Ngô Quyền là ai?', '  '],
        'turns': [
          {
            'id': 't1',
            'question': 'Ngô Quyền là ai?',
            'answer': 'Ngô Quyền lãnh đạo Trận Bạch Đằng [1].',
            'status': 'no_data',
            'facts': [
              {'n': 1, 'text': 'Ngô Quyền lãnh đạo Trận Bạch Đằng năm 938', 'sources': ['Đại Việt sử ký toàn thư']},
            ],
            'entities': [
              {'id': 'ngo_quyen', 'type': 'figure', 'name': 'Ngô Quyền'},
            ],
            'followUps': [
              {'id': 'x', 'type': 'dynasty', 'name': 'Loại mới'},
              {'id': '', 'type': 'event', 'name': 'Không id'},
            ],
            'suggestions': <String>[],
            'createdAt': '2026-09-30T03:00:00.000Z',
          },
          {'id': 't2', 'question': 'q', 'answer': 'a', 'status': 'brand_new_status'},
        ],
        'createdAt': '2026-09-30T02:59:00.000Z',
      }).toEntity();

      expect(conversation.context.kind, CoachContextKind.entity);
      expect(conversation.context.title, 'Ngô Quyền');
      expect(conversation.suggestions, ['Ngô Quyền là ai?']);
      final turn = conversation.turns.first;
      expect(turn.status, CoachTurnStatus.noData);
      expect(turn.facts.single.sources, ['Đại Việt sử ký toàn thư']);
      expect(turn.followUps.single.type, KgEntityType.unknown);
      expect(turn.createdAt, isNotNull);
      expect(conversation.turns.last.status, CoachTurnStatus.answered);
    });
  });

  group('coachShortName', () {
    test('bỏ phần trong ngoặc', () {
      expect(coachShortName('Trần Hưng Đạo (Trần Quốc Tuấn)'), 'Trần Hưng Đạo');
      expect(coachShortName('Nhà Lý'), 'Nhà Lý');
    });
  });
}
