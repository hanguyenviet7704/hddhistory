import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isValidObjectId } from 'mongoose';
import { I18nContext, I18nService } from 'nestjs-i18n/dist';

import { RequestService } from '@base/service/request.service';

import {
  CreateHistoryVideoDto,
  GetListHistoryVideoDto,
  UpdateHistoryVideoDto,
  WatchedHistoryVideoDto,
} from './dto/history-video.dto';
import { IHistoryVideoChapter } from './interface/history-video.interface';
import { HistoryVideoWatchRepository } from './repository/history-video-watch.repository';
import { HistoryVideoRepository } from './repository/history-video.repository';
import { HistoryVideo } from './schema/history-video.schema';
import { ContentSource } from '../course-version/content-source.service';
import { LearningItemType } from '../learning-item/enum/learning-item.enum';
import { ExerciseInput } from '../learning-item/interface/learning-item.interface';
import { LessonStatus } from '../lesson/enum/lesson.enum';

/** Xem tới đây coi như đã xem hết (thẻ kết và lời cảm ơn có thể bỏ qua). */
export const WATCHED_PROGRESS = 0.85;
export const MAX_QUIZ_QUESTIONS = 5;

type Doc = Record<string, any>;

export interface IHistoryVideoQuizQuestion {
  keypointId: string;
  question: ExerciseInput;
}

const shuffle = <T>(items: T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }

  return out;
};

/**
 * Câu hỏi sau video: tối đa `max` câu, lần lượt mỗi keypoint một câu (theo thứ
 * chương) rồi mới tới câu thứ hai, để quiz phủ đều cả tập. Trong một keypoint,
 * câu nào ra trước là ngẫu nhiên.
 */
export const pickQuizQuestions = (
  keypointIds: string[],
  byKeypoint: Map<string, ExerciseInput[]>,
  max = MAX_QUIZ_QUESTIONS,
): IHistoryVideoQuizQuestion[] => {
  const pools = keypointIds.map(id => ({
    id,
    left: shuffle(byKeypoint.get(id) ?? []),
  }));
  const out: IHistoryVideoQuizQuestion[] = [];
  while (out.length < max && pools.some(pool => pool.left.length)) {
    for (const pool of pools) {
      if (out.length >= max) break;
      const question = pool.left.shift();
      if (question) out.push({ keypointId: pool.id, question });
    }
  }

  return out;
};

@Injectable()
export class HistoryVideoService {
  constructor(
    private readonly historyVideoRepository: HistoryVideoRepository,
    private readonly historyVideoWatchRepository: HistoryVideoWatchRepository,
    private readonly contentSource: ContentSource,
    private readonly requestService: RequestService,
    private readonly i18n: I18nService,
  ) {}

  private get user() {
    return this.requestService.user;
  }

  private get lang(): string {
    return I18nContext.current()?.lang ?? 'en';
  }

  private notFound(): NotFoundException {
    return new NotFoundException(
      this.i18n.t('error.HISTORY_VIDEO.NOT_FOUND', { lang: this.lang }),
    );
  }

  // ------------------------------------------------------------------ app

  /** GET /history-videos — các tập đã phát hành, kèm cờ đã xem của người dùng. */
  async listPublished() {
    const [videos, watched] = await Promise.all([
      this.historyVideoRepository.findPublished(),
      this.historyVideoWatchRepository.findVideoIds(this.user.id.toString()),
    ]);
    const watchedIds = new Set(watched);

    return videos.map(video => ({
      ...video,
      watched: watchedIds.has(String(video._id)),
    }));
  }

  async getPublished(id: string) {
    if (!isValidObjectId(id)) throw this.notFound();
    const video = await this.historyVideoRepository.findPublishedById(id);
    if (!video) throw this.notFound();

    return video;
  }

  /** Tập gắn với một khoá (để màn khoá học hiện nút "Xem video"). */
  async getPublishedByCourse(courseId: string) {
    return (
      (await this.historyVideoRepository.findPublishedByCourse(courseId)) ??
      null
    );
  }

  /**
   * 3–5 câu hỏi sau video, lấy từ đúng nguồn ôn tập đang dùng: câu của các
   * keypoint trong tập mà admin đã duyệt (`isDailyWarmUp`).
   */
  async getQuiz(id: string) {
    const video = await this.getPublished(id);
    const byKeypoint = await this.approvedQuestionsByKeypoint(
      video.keypointIds,
    );

    return {
      videoId: String(video._id),
      questions: pickQuizQuestions(video.keypointIds, byKeypoint),
    };
  }

  /**
   * Xem hết một tập: ghi nhận. (Trước đây còn đưa các keypoint của tập vào
   * lịch ôn theo keypoint; lịch ôn nay theo từng câu trả lời sai nên xem video
   * không còn đổi lịch ôn.)
   *
   * `progress` là phần video thật sự đã phát (app cộng dồn thời gian phát, tua
   * không tính), nên chỉ nó quyết định.
   */
  async markWatched(id: string, dto: WatchedHistoryVideoDto) {
    const video = await this.getPublished(id);
    if ((dto.progress ?? 0) < WATCHED_PROGRESS) {
      return { watched: false };
    }

    await this.historyVideoWatchRepository.markWatched(
      this.user.id.toString(),
      String(video._id),
    );

    return { watched: true };
  }

  // ---------------------------------------------------------------- admin

  async findAll(dto: GetListHistoryVideoDto) {
    return this.historyVideoRepository.findOption(dto);
  }

  async findOne(id: string) {
    if (!isValidObjectId(id)) throw this.notFound();
    const video = await this.historyVideoRepository.findLeanById(id);
    if (!video) throw this.notFound();

    return video;
  }

  async create(dto: CreateHistoryVideoDto): Promise<HistoryVideo> {
    const taken = await this.historyVideoRepository.exists({
      $or: [{ episode: dto.episode }, { slug: dto.slug }],
    });
    if (taken) {
      throw new ConflictException(
        this.i18n.t('error.HISTORY_VIDEO.EXISTS', { lang: this.lang }),
      );
    }

    return this.historyVideoRepository.create(
      (await this.withCourseLinks(dto)) as Partial<HistoryVideo>,
      this.user,
    );
  }

  async update(id: string, dto: UpdateHistoryVideoDto) {
    const current = await this.findOne(id);
    if (dto.episode !== undefined || dto.slug !== undefined) {
      const taken = await this.historyVideoRepository.exists({
        _id: { $ne: current._id },
        $or: [
          ...(dto.episode !== undefined ? [{ episode: dto.episode }] : []),
          ...(dto.slug !== undefined ? [{ slug: dto.slug }] : []),
        ],
      });
      if (taken) {
        throw new ConflictException(
          this.i18n.t('error.HISTORY_VIDEO.EXISTS', { lang: this.lang }),
        );
      }
    }

    const courseChanged =
      dto.courseId !== undefined && dto.courseId !== current.courseId;
    // Chương mới (nhập lại file) không mang liên kết bài/keypoint: giữ liên kết
    // cũ theo số chương — trừ khi đổi khoá, khi đó liên kết cũ là của khoá khác.
    const linkOf = new Map(
      (current.chapters ?? []).map(chapter => [chapter.index, chapter]),
    );
    const chapters = (dto.chapters ?? current.chapters ?? []).map(chapter =>
      courseChanged
        ? { ...chapter, lessonId: null, keypointId: null }
        : {
            ...chapter,
            lessonId: chapter.lessonId ?? linkOf.get(chapter.index)?.lessonId ?? null,
            keypointId:
              chapter.keypointId ?? linkOf.get(chapter.index)?.keypointId ?? null,
          },
    );
    const merged = await this.withCourseLinks({
      ...dto,
      courseId: dto.courseId !== undefined ? dto.courseId : current.courseId,
      chapters,
      keypointIds:
        dto.keypointIds ?? (courseChanged ? [] : current.keypointIds),
    });
    await this.historyVideoRepository.updateOne(
      { _id: current._id },
      merged as Partial<HistoryVideo>,
      this.user,
    );

    return this.findOne(id);
  }

  async remove(id: string) {
    const video = await this.findOne(id);
    await this.historyVideoWatchRepository.deleteByVideo(String(video._id));

    return this.historyVideoRepository.deleteOne({ _id: video._id });
  }

  // -------------------------------------------------------------- helpers

  /**
   * Gắn khoá → keypoint: chương thứ i là bài thứ i của khoá (mỗi bài một
   * keypoint), đọc ở tag đang phát hành (như app thấy), chỉ bài đã phát hành.
   * Điền `keypointIds` khi admin chưa tự chọn, và điền liên kết cho chương nào
   * còn thiếu.
   */
  private async withCourseLinks<
    T extends {
      courseId?: string | null;
      keypointIds?: string[];
      chapters?: IHistoryVideoChapter[];
    },
  >(dto: T): Promise<T> {
    const needKeypoints = !dto.keypointIds?.length;
    const needChapterLinks = (dto.chapters ?? []).some(
      chapter => !chapter.keypointId,
    );
    if (!dto.courseId || (!needKeypoints && !needChapterLinks)) return dto;

    // Không truyền header của admin (luôn xin bản nháp): liên kết phải khớp
    // bản app đang đọc.
    const versionId = await this.contentSource.versionForCourse(
      dto.courseId,
      undefined,
    );
    const lessons = (
      await this.contentSource.getLessonsByCourse(dto.courseId, versionId)
    )
      .filter(
        (lesson: Doc) =>
          String(lesson.courseId ?? dto.courseId) === dto.courseId &&
          (lesson.status ?? LessonStatus.PUBLISHED) === LessonStatus.PUBLISHED,
      )
      .sort((a: Doc, b: Doc) => Number(a.index ?? 0) - Number(b.index ?? 0));

    const links = lessons
      .map((lesson: Doc) => ({
        lessonId: String(lesson._id),
        keypointId: lesson.keypoints?.[0] ? String(lesson.keypoints[0]) : null,
      }))
      .filter(link => link.keypointId);

    const chapters = (dto.chapters ?? []).map((chapter, i) => ({
      ...chapter,
      lessonId: chapter.keypointId
        ? chapter.lessonId ?? null
        : links[i]?.lessonId ?? null,
      keypointId: chapter.keypointId ?? links[i]?.keypointId ?? null,
    }));

    return {
      ...dto,
      keypointIds: needKeypoints
        ? links.map(link => link.keypointId as string)
        : dto.keypointIds,
      chapters,
    };
  }

  private async approvedQuestionsByKeypoint(
    keypointIds: string[],
  ): Promise<Map<string, ExerciseInput[]>> {
    const items =
      await this.contentSource.getLearningItemsByKeypointIdsAcrossVersions(
        keypointIds,
        this.requestService.headers,
      );

    const byKeypoint = new Map<string, ExerciseInput[]>();
    for (const item of items as Doc[]) {
      if (String(item.type ?? '').toLowerCase() !== LearningItemType.EXERCISE) {
        continue;
      }
      const keypointId = String(item.keypointId ?? '');
      if (!keypointId) continue;
      const questions = ((item.questions ?? []) as Doc[]).filter(
        question => question?.isDailyWarmUp,
      ) as ExerciseInput[];
      if (!questions.length) continue;
      byKeypoint.set(keypointId, [
        ...(byKeypoint.get(keypointId) ?? []),
        ...questions,
      ]);
    }

    return byKeypoint;
  }
}
