import { ITranslation } from "../../utils/translate";

export type HistoryVideoStatus = "draft" | "published";

export interface IHistoryVideoCaption {
  start: number;
  end: number;
  text: string;
}

export interface IHistoryVideoChapter {
  index: number;
  title: string;
  startSec: number;
  lessonId?: string | null;
  keypointId?: string | null;
}

// One "Dòng chảy lịch sử" episode (hddhistory-api `history_videos`).
export interface IHistoryVideo {
  _id: string;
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
  captions?: IHistoryVideoCaption[];
  status: HistoryVideoStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type HistoryVideoPayload = Partial<
  Omit<IHistoryVideo, "_id" | "createdAt" | "updatedAt">
>;

// What video/tools/export_app.py writes next to each rendered mp4
// (video/episodes/hdd-vid-NN/out/history-video.json).
export type HistoryVideoImport = HistoryVideoPayload & {
  episode: number;
  slug: string;
  courseTitle?: string;
};

export interface HistoryVideoListResponse {
  items: IHistoryVideo[];
  itemsPerPage: number;
  totalPages: number;
  currentPage: number;
}
