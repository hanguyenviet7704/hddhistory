import { Injectable } from '@nestjs/common';

import { RequestService } from '@base/service/request.service';
import { ExamPaperRepository } from 'src/modules/exam/repository/exam-paper.repository';

import {
  ISpacedReviewQuestion,
  ISpacedReviewTodayResponse,
} from './interface/spaced-review.interface';
import { SpacedReviewQuestionRepository } from './repository/spaced-review-question.repository';
import { SpacedReviewQuestion } from './schema/spaced-review-question.schema';
import { SpacedReviewConfigService } from './spaced-review-config.service';
import {
  choiceQuestionsByExerciseId,
  examMcqAsExercise,
  examMcqAt,
} from './spaced-review.question-content';
import {
  parseQuestionKey,
  SpacedReviewQuestionSource,
} from './spaced-review.question-key';
import { addDays, MISSING_CONTENT_PARK_DAYS } from './spaced-review.schedule';
import {
  DUE_WINDOW,
  MAX_QUESTIONS_PER_SESSION,
  SECONDS_PER_QUESTION,
} from './spaced-review.session';
import { ContentSource } from '../course-version/content-source.service';

type Doc = Record<string, any>;

@Injectable()
export class SpacedReviewService {
  constructor(
    private readonly questionRepository: SpacedReviewQuestionRepository,
    private readonly examPaperRepository: ExamPaperRepository,
    private readonly contentSource: ContentSource,
    private readonly requestService: RequestService,
    private readonly configService: SpacedReviewConfigService,
  ) {}

  private get userId(): string {
    return this.requestService.user.id.toString();
  }

  /**
   * Quy tắc 4: phiên hôm nay = các câu đến hạn sớm nhất, tối đa 10 câu. Câu
   * đến hạn mà nội dung không còn bị gác (lùi hạn, giữ trạng thái — xem
   * `MISSING_CONTENT_PARK_DAYS`) và không vào phiên.
   */
  async getToday(): Promise<ISpacedReviewTodayResponse> {
    const userId = this.userId;
    // Nạp lại config (≤10 s cache) để đồng hồ test đổi trên admin có hiệu lực.
    await this.configService.current();
    const now = new Date();

    const due = await this.questionRepository.findDue(userId, now, DUE_WINDOW);
    if (!due.length) {
      return {
        dueCount: 0,
        questions: [],
        estimatedSeconds: 0,
        nextDueAt: await this.questionRepository.findNextDueAt(userId),
      };
    }

    const resolved = await this.resolveQuestions(due);

    const missing = due
      .filter(row => !resolved.has(row.questionKey))
      .map(row => row.questionKey);
    await this.questionRepository.park(
      userId,
      missing,
      addDays(now, MISSING_CONTENT_PARK_DAYS),
      now,
    );

    // `due` đã xếp hạn sớm nhất trước.
    const questions = due
      .map(row => resolved.get(row.questionKey))
      .filter((q): q is ISpacedReviewQuestion => !!q)
      .slice(0, MAX_QUESTIONS_PER_SESSION);

    return {
      // Đếm SAU khi đã gác các câu không còn nội dung, nên chúng không có ở đây.
      dueCount: await this.questionRepository.countDue(userId, now),
      questions,
      estimatedSeconds: questions.length * SECONDS_PER_QUESTION,
      nextDueAt: null,
    };
  }

  /** Nội dung hiện tại của các câu; câu không còn thì không có trong map. */
  private async resolveQuestions(
    rows: SpacedReviewQuestion[],
  ): Promise<Map<string, ISpacedReviewQuestion>> {
    const out = new Map<string, ISpacedReviewQuestion>();
    const lessonRows: { row: SpacedReviewQuestion; exerciseId: string }[] = [];
    const examRows: {
      row: SpacedReviewQuestion;
      paperId: string;
      order: number;
    }[] = [];

    for (const row of rows) {
      const parsed = parseQuestionKey(row.questionKey);
      if (parsed?.source === SpacedReviewQuestionSource.LESSON) {
        lessonRows.push({ row, exerciseId: parsed.exerciseId });
      } else if (parsed?.source === SpacedReviewQuestionSource.EXAM) {
        examRows.push({ row, paperId: parsed.paperId, order: parsed.order });
      }
    }

    await this.resolveLessonQuestions(lessonRows, out);
    await this.resolveExamQuestions(examRows, out);

    return out;
  }

  /**
   * Câu bài học: đọc các learning item của keypoint (theo tag đang phát hành
   * của khoá) rồi tìm câu theo `exerciseId`.
   */
  private async resolveLessonQuestions(
    rows: { row: SpacedReviewQuestion; exerciseId: string }[],
    out: Map<string, ISpacedReviewQuestion>,
  ): Promise<void> {
    const keypointIds = [
      ...new Set(rows.map(({ row }) => row.keypointId).filter(Boolean)),
    ] as string[];
    if (!keypointIds.length) return;

    const [items, briefs] = await Promise.all([
      this.contentSource.getLearningItemsByKeypointIdsAcrossVersions(
        keypointIds,
        this.requestService.headers,
      ),
      this.contentSource.getKeypointBriefsAcrossVersions(
        keypointIds,
        this.requestService.headers,
      ),
    ]);
    const byExerciseId = choiceQuestionsByExerciseId(items);
    const titles = new Map(
      briefs.map((brief: Doc) => [String(brief._id), brief.title ?? {}]),
    );

    for (const { row, exerciseId } of rows) {
      const question = byExerciseId.get(exerciseId);
      if (!question) continue;
      out.set(row.questionKey, {
        questionKey: row.questionKey,
        source: SpacedReviewQuestionSource.LESSON,
        keypointId: row.keypointId ?? '',
        lessonId: row.lessonId ?? '',
        courseId: row.courseId ?? '',
        examPaperId: '',
        title: titles.get(String(row.keypointId)) ?? {},
        dueAt: row.dueAt,
        question,
      });
    }
  }

  /** Câu luyện đề: đọc đề theo id, lấy câu trắc nghiệm theo số thứ tự. */
  private async resolveExamQuestions(
    rows: { row: SpacedReviewQuestion; paperId: string; order: number }[],
    out: Map<string, ISpacedReviewQuestion>,
  ): Promise<void> {
    if (!rows.length) return;

    const papers = await this.examPaperRepository.findQuestionsByIds([
      ...new Set(rows.map(({ paperId }) => paperId)),
    ]);
    const byId = new Map(papers.map(paper => [String(paper._id), paper]));

    for (const { row, paperId, order } of rows) {
      const paper = byId.get(paperId);
      const question = examMcqAt(paper, order);
      if (!paper || !question) continue;
      out.set(row.questionKey, {
        questionKey: row.questionKey,
        source: SpacedReviewQuestionSource.EXAM,
        keypointId: '',
        lessonId: '',
        courseId: '',
        examPaperId: paperId,
        title: { vi: paper.title ?? '' },
        dueAt: row.dueAt,
        question: examMcqAsExercise(question, row.questionKey),
      });
    }
  }
}
