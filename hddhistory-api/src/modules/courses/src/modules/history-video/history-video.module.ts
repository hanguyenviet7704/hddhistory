import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AuthModule } from 'src/modules/user/src/modules/auth/auth.module';

import { HistoryVideoController } from './history-video.controller';
import { HistoryVideoService } from './history-video.service';
import { HistoryVideoWatchRepository } from './repository/history-video-watch.repository';
import { HistoryVideoRepository } from './repository/history-video.repository';
import {
  HistoryVideoWatch,
  HistoryVideoWatchSchema,
} from './schema/history-video-watch.schema';
import {
  HistoryVideo,
  HistoryVideoSchema,
} from './schema/history-video.schema';
import { CourseVersionModule } from '../course-version/course-version.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: HistoryVideo.name, schema: HistoryVideoSchema },
      { name: HistoryVideoWatch.name, schema: HistoryVideoWatchSchema },
    ]),
    // ContentSource: bài/keypoint/câu hỏi đọc theo tag đang phát hành.
    forwardRef(() => CourseVersionModule),
    // AuthGuard resolves its dependencies in this module's context.
    forwardRef(() => AuthModule),
  ],
  controllers: [HistoryVideoController],
  providers: [
    HistoryVideoService,
    HistoryVideoRepository,
    HistoryVideoWatchRepository,
  ],
})
export class HistoryVideoModule {}
