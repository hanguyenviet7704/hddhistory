import { ITranslation } from '@utils/interface/common.interface';

import { HistoryVideoStatus } from '../enum/history-video.enum';

/** Một câu phụ đề, tính bằng giây từ đầu video. */
export interface IHistoryVideoCaption {
  start: number;
  end: number;
  text: string;
}

/** Một chương của tập = một bài của khoá (một keypoint). */
export interface IHistoryVideoChapter {
  index: number;
  title: string;
  startSec: number;
  lessonId?: string | null;
  keypointId?: string | null;
}

export interface IHistoryVideo {
  episode: number;
  slug: string;
  title: ITranslation;
  description?: ITranslation;
  periodId?: string | null;
  years?: string | null;
  courseId?: string | null;
  keypointIds: string[];
  entityIds: string[];
  videoUrl?: string | null;
  thumbnailUrl?: string | null;
  durationSec: number;
  chapters: IHistoryVideoChapter[];
  captions: IHistoryVideoCaption[];
  status: HistoryVideoStatus;
}

export interface IHistoryVideoWatch {
  userId: string;
  videoId: string;
  watchedAt: Date;
}
