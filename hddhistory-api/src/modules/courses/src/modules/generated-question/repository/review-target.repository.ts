import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { ITranslation } from '@utils/interface/common.interface';

import { Keypoint } from '../../keypoint/schema/keypoint.schema';
import { LearningItemType } from '../../learning-item/enum/learning-item.enum';
import { LearningItem } from '../../learning-item/schema/learning-item.schema';
import { IKeypointCandidate } from '../interface/generated-question.interface';

/** Tiêu đề item bài tập được tạo khi keypoint chưa có item bài tập nào. */
const GENERATED_FOLDER_TITLE: ITranslation = {
  vi: 'Câu hỏi ôn tập',
  en: 'Review questions',
};

/**
 * Nơi câu sinh tự động được đăng: keypoint (gợi ý theo `entityIds`) và item
 * bài tập (`learning_item`, loại exercise) của keypoint đó — đúng nguồn mà
 * phiên ôn đọc câu hỏi. Repository riêng của module để chỉ ghi đúng những gì
 * việc duyệt cần, không mở rộng repository dùng chung.
 */
@Injectable()
export class ReviewTargetRepository {
  constructor(
    @InjectModel(Keypoint.name) private readonly keypointModel: Model<Keypoint>,
    @InjectModel(LearningItem.name)
    private readonly learningItemModel: Model<LearningItem>,
  ) {}

  async findKeypointsByEntityIds(
    entityIds: string[],
  ): Promise<IKeypointCandidate[]> {
    if (!entityIds.length) return [];
    const rows = await this.keypointModel
      .find({ entityIds: { $in: entityIds } }, { entityIds: 1 })
      .lean<{ _id: unknown; entityIds?: string[] }[]>();
    return rows.map(r => ({ _id: String(r._id), entityIds: r.entityIds ?? [] }));
  }

  async findKeypointBriefs(ids: string[]) {
    const valid = ids.filter(id => Types.ObjectId.isValid(id));
    if (!valid.length) return [];
    const rows = await this.keypointModel
      .find({ _id: { $in: valid } }, { title: 1, entityIds: 1 })
      .lean<{ _id: unknown; title: ITranslation; entityIds?: string[] }[]>();
    return rows.map(r => ({
      _id: String(r._id),
      title: r.title,
      entityIds: r.entityIds ?? [],
    }));
  }

  /** Item đang chứa câu có `exerciseId` này (đã đăng trước đó), nếu có. */
  async findItemWithExercise(exerciseId: string) {
    return this.learningItemModel
      .findOne(
        { type: LearningItemType.EXERCISE, 'questions.exerciseId': exerciseId },
        { _id: 1, keypointId: 1 },
      )
      .lean<{ _id: unknown; keypointId: string }>();
  }

  /** Item bài tập đầu tiên (theo `index`) của keypoint, hoặc tạo mới ở cuối. */
  async findOrCreateExerciseItem(keypointId: string) {
    const existing = await this.learningItemModel
      .findOne(
        { keypointId, type: LearningItemType.EXERCISE },
        { _id: 1, questions: 1 },
      )
      .sort({ index: 1 })
      .lean<{ _id: unknown; questions?: { id?: unknown }[] }>();
    if (existing) return existing;

    const last = await this.learningItemModel
      .findOne({ keypointId }, { index: 1 })
      .sort({ index: -1 })
      .lean<{ index?: number }>();
    const now = new Date();
    const created = await this.learningItemModel.create({
      keypointId,
      type: LearningItemType.EXERCISE,
      title: GENERATED_FOLDER_TITLE,
      description: {},
      questions: [],
      subQuestions: [],
      documents: [],
      isSub: false,
      index: (last?.index ?? -1) + 1,
      createdAt: now,
      updatedAt: now,
    });
    return { _id: created._id, questions: [] };
  }

  /**
   * Thêm câu vào item; điều kiện `$ne` làm cho lần thêm thứ hai cùng
   * `exerciseId` là no-op (an toàn khi duyệt hai lần hoặc song song).
   */
  async pushQuestionOnce(
    itemId: unknown,
    question: { exerciseId: string } & Record<string, unknown>,
  ): Promise<void> {
    await this.learningItemModel.updateOne(
      { _id: itemId, 'questions.exerciseId': { $ne: question.exerciseId } },
      { $push: { questions: question }, $set: { updatedAt: new Date() } },
    );
  }
}
