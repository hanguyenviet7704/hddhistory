import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { I18nContext, I18nService } from 'nestjs-i18n/dist';

import { RequestService } from '@base/service/request.service';
import { SpacedReviewLogContext } from 'src/modules/courses/src/modules/spaced-review/schema/spaced-review-log.schema';
import { SpacedReviewSubmitService } from 'src/modules/courses/src/modules/spaced-review/spaced-review-submit.service';
import { examQuestionKey } from 'src/modules/courses/src/modules/spaced-review/spaced-review.question-key';

import { ExamAnswerDto, StartExamAttemptDto } from './dto/exam-attempt.dto';
import { GetListExamDto } from './dto/get-list-exam.dto';
import { UpsertExamPaperDto } from './dto/upsert-exam-paper.dto';
import {
  ExamAttemptMode,
  ExamAttemptStatus,
  ExamQuestionType,
  ExamStatus,
} from './enum/exam.enum';
import {
  gradePaper,
  IQuestionResult,
  MAX_SCORE,
  toSolutionView,
  toTakeView,
  validateQuestions,
} from './helper/exam-grading.helper';
import { IExamAnswer, IExamPaper } from './interface/exam.interface';
import { ExamAttemptRepository } from './repository/exam-attempt.repository';
import { ExamPaperRepository } from './repository/exam-paper.repository';
import { ExamPaper } from './schema/exam-paper.schema';

@Injectable()
export class ExamService {
  constructor(
    private readonly paperRepository: ExamPaperRepository,
    private readonly attemptRepository: ExamAttemptRepository,
    private readonly requestService: RequestService,
    private readonly i18n: I18nService,
    private readonly spacedReviewSubmitService: SpacedReviewSubmitService,
  ) {}

  private get user() {
    return this.requestService.user;
  }
  private get userId(): string {
    return String(this.requestService.user?.id ?? '');
  }
  private get lang(): string {
    return I18nContext.current()?.lang ?? 'en';
  }
  private t(key: string) {
    return this.i18n.t(`error.EXAM.${key}`, { lang: this.lang }) as string;
  }

  // ---------------------------------------------------------------- student

  /** GET /exams — published papers, without questions. */
  async listPublished() {
    const papers = await this.paperRepository.findPublished();
    return papers.map((p: any) => ({ ...p, id: String(p._id) }));
  }

  /** GET /exams/:id — the paper to take: no answers, no solutions. */
  async getForTaking(id: string) {
    const paper = await this.paperRepository.findPublishedById(id);
    if (!paper) throw new NotFoundException(this.t('NOT_FOUND'));
    return toTakeView(paper as unknown as IExamPaper & { _id: unknown });
  }

  /**
   * POST /exams/:id/attempts — start, or resume the unfinished attempt of the
   * same mode. A timed attempt past its deadline is graded and closed (it shows
   * up in history) and a fresh one starts: resuming it would make the app
   * auto-submit at once and show the answers.
   */
  async start(paperId: string, dto: StartExamAttemptDto) {
    const paper = await this.paperRepository.findPublishedById(paperId);
    if (!paper) throw new NotFoundException(this.t('NOT_FOUND'));

    const mode = dto.mode ?? ExamAttemptMode.EXAM;
    let existing = await this.attemptRepository.findInProgress(
      this.userId,
      paperId,
      mode,
    );
    const deadline =
      existing && this.deadlineOf(existing, paper as unknown as IExamPaper);
    if (deadline && deadline.getTime() <= Date.now()) {
      await this.submit(String(existing._id));
      existing = null;
    }
    const attempt =
      existing ??
      (await this.attemptRepository.create({
        userId: this.userId,
        paperId,
        mode,
        status: ExamAttemptStatus.IN_PROGRESS,
        startedAt: new Date(),
        answers: [],
        maxScore: MAX_SCORE,
      } as any));
    return this.attemptView(attempt, paper as unknown as IExamPaper);
  }

  /** PUT /exams/attempts/:id/answers — autosave while the student works. */
  async saveAnswers(attemptId: string, answers: ExamAnswerDto[]) {
    const saved = await this.attemptRepository.saveAnswers(
      this.userId,
      attemptId,
      answers,
    );
    if (saved) return { saved: true, count: answers.length };
    await this.assertOwned(attemptId);
    throw new ConflictException(this.t('ATTEMPT_CLOSED'));
  }

  /**
   * POST /exams/attempts/:id/submit — grade and store. Idempotent: a retry
   * after a dropped connection returns the stored result instead of failing.
   */
  async submit(attemptId: string, answers?: ExamAnswerDto[]) {
    const attempt = await this.assertOwned(attemptId);
    const paper = await this.paperRepository.findLeanById(attempt.paperId);
    if (!paper) throw new NotFoundException(this.t('NOT_FOUND'));

    if (attempt.status === ExamAttemptStatus.SUBMITTED) {
      return this.resultView(attempt, paper as unknown as IExamPaper);
    }

    const finalAnswers: IExamAnswer[] = answers ?? attempt.answers ?? [];
    const graded = gradePaper(paper as unknown as IExamPaper, finalAnswers);
    const now = Date.now();
    const done = await this.attemptRepository.markSubmitted(
      this.userId,
      attemptId,
      {
        answers: finalAnswers,
        score: graded.score,
        mcqScore: graded.mcqScore,
        trueFalseScore: graded.trueFalseScore,
        wrongOrders: graded.wrongOrders,
        durationSec: Math.round((now - +new Date(attempt.startedAt)) / 1000),
      },
    );
    // Only the request that actually closed the attempt feeds the review
    // schedule, so a retried or concurrent submit never counts twice.
    if (done) {
      await this.scheduleAnsweredMcqs(
        String(attempt.paperId),
        paper as unknown as IExamPaper,
        finalAnswers,
        graded.results,
      );
    }
    // Lost a race with a concurrent submit: return what the winner stored.
    const stored = done ?? (await this.assertOwned(attemptId));
    return this.resultView(stored, paper as unknown as IExamPaper);
  }

  /**
   * Lịch ôn theo câu: mỗi câu TRẮC NGHIỆM đã chọn đáp án được ghi — câu chưa
   * có lịch vào lịch (đúng → Good, sai → Again); câu đã có lịch mà sai tính một
   * lần ôn Again, đúng thì không đổi. Câu bỏ trống và phần đúng/sai không vào
   * lịch. Không bao giờ làm hỏng lần nộp đề.
   */
  private async scheduleAnsweredMcqs(
    paperId: string,
    paper: IExamPaper,
    answers: IExamAnswer[],
    results: IQuestionResult[],
  ): Promise<void> {
    const answered = new Set(answers.filter(a => a?.choice).map(a => a.order));
    const mcqOrders = new Set(
      paper.questions
        .filter(q => q.type === ExamQuestionType.MCQ)
        .map(q => q.order),
    );
    const scored = results.filter(
      r => mcqOrders.has(r.order) && answered.has(r.order),
    );
    if (!scored.length) return;

    await this.spacedReviewSubmitService.recordOutsideAnswers(
      this.userId,
      SpacedReviewLogContext.EXAM,
      scored.map(r => ({
        questionKey: examQuestionKey(paperId, r.order),
        correct: r.correct,
        examPaperId: paperId,
      })),
    );
  }

  /** GET /exams/attempts/:id — progress, or the full result once submitted. */
  async getAttempt(attemptId: string) {
    const attempt = await this.assertOwned(attemptId);
    const paper = await this.paperRepository.findLeanById(attempt.paperId);
    if (!paper) throw new NotFoundException(this.t('NOT_FOUND'));
    return attempt.status === ExamAttemptStatus.SUBMITTED
      ? this.resultView(attempt, paper as unknown as IExamPaper)
      : this.attemptView(attempt, paper as unknown as IExamPaper);
  }

  /** GET /exams/attempts/mine — the student's submitted attempts. */
  async listMine() {
    const rows = await this.attemptRepository.findMine(this.userId);
    return rows.map((r: any) => ({ ...r, id: String(r._id) }));
  }

  // ------------------------------------------------------------------ admin

  async adminList(dto: GetListExamDto) {
    return this.paperRepository.findOption(dto);
  }

  async adminGet(id: string) {
    const paper = await this.paperRepository.findLeanById(id);
    if (!paper) throw new NotFoundException(this.t('NOT_FOUND'));
    return paper;
  }

  async adminCreate(dto: UpsertExamPaperDto) {
    this.assertValid(dto);
    const exists = await this.paperRepository.exists({
      year: dto.year,
      code: dto.code,
    });
    if (exists) throw new ConflictException(this.t('EXISTS'));
    return this.paperRepository.create(this.toDoc(dto), this.user);
  }

  async adminUpdate(id: string, dto: UpsertExamPaperDto) {
    this.assertValid(dto);
    const current = await this.paperRepository.findLeanById(id);
    if (!current) throw new NotFoundException(this.t('NOT_FOUND'));
    const clash = await this.paperRepository.exists({
      year: dto.year,
      code: dto.code,
      _id: { $ne: id },
    });
    if (clash) throw new ConflictException(this.t('EXISTS'));
    await this.paperRepository.updateOne(
      { _id: id },
      this.toDoc(dto),
      this.user,
    );
    return this.paperRepository.findLeanById(id);
  }

  async adminRemove(id: string) {
    const current = await this.paperRepository.findLeanById(id);
    if (!current) throw new NotFoundException(this.t('NOT_FOUND'));
    return this.paperRepository.deleteOne({ _id: id });
  }

  // ---------------------------------------------------------------- helpers

  private assertValid(dto: UpsertExamPaperDto) {
    const problems = validateQuestions(dto.questions as any);
    if (problems.length) {
      throw new BadRequestException({
        message: this.t('INVALID'),
        errors: problems,
      });
    }
  }

  private toDoc(dto: UpsertExamPaperDto): Partial<ExamPaper> {
    const questions = [...dto.questions].sort((a, b) => a.order - b.order);
    return {
      ...dto,
      subject: dto.subject ?? 'history',
      durationMinutes: dto.durationMinutes ?? 50,
      status: dto.status ?? ExamStatus.DRAFT,
      answerVerified: dto.answerVerified ?? false,
      questions: questions as any,
      questionCount: questions.length,
    } as Partial<ExamPaper>;
  }

  private async assertOwned(attemptId: string) {
    const attempt = await this.attemptRepository
      .findOwned(this.userId, attemptId)
      .catch(() => null); // malformed ObjectId
    if (!attempt) {
      // Do not reveal whether the id exists for someone else.
      throw new NotFoundException(this.t('ATTEMPT_NOT_FOUND'));
    }
    if (String(attempt.userId) !== this.userId) {
      throw new ForbiddenException();
    }
    return attempt;
  }

  /** Instant a timed attempt ends; null for practice, which has no clock. */
  private deadlineOf(attempt: any, paper: IExamPaper): Date | null {
    if (attempt.mode !== ExamAttemptMode.EXAM) return null;
    return new Date(
      new Date(attempt.startedAt).getTime() + paper.durationMinutes * 60_000,
    );
  }

  private attemptView(attempt: any, paper: IExamPaper) {
    const startedAt = new Date(attempt.startedAt);
    return {
      attemptId: String(attempt._id),
      paperId: String(attempt.paperId),
      mode: attempt.mode,
      status: attempt.status,
      startedAt,
      // Server clock is the authority: the client counts down to this instant.
      deadline: this.deadlineOf(attempt, paper),
      answers: attempt.answers ?? [],
    };
  }

  private resultView(attempt: any, paper: IExamPaper) {
    const answers: IExamAnswer[] = attempt.answers ?? [];
    const graded = gradePaper(paper, answers);
    return {
      attemptId: String(attempt._id),
      paperId: String(attempt.paperId),
      status: ExamAttemptStatus.SUBMITTED,
      title: paper.title,
      code: paper.code,
      score: attempt.score ?? graded.score,
      maxScore: attempt.maxScore ?? MAX_SCORE,
      mcqScore: attempt.mcqScore ?? graded.mcqScore,
      trueFalseScore: attempt.trueFalseScore ?? graded.trueFalseScore,
      durationSec: attempt.durationSec ?? null,
      submittedAt: attempt.submittedAt ?? null,
      wrongOrders: attempt.wrongOrders ?? graded.wrongOrders,
      // Say plainly when the key/explanations are not yet teacher-approved.
      answerVerified: paper.answerVerified,
      explanationStatus: paper.explanationStatus,
      questions: toSolutionView(paper, answers, graded.results),
    };
  }
}
