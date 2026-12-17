import { Module } from '@nestjs/common';

import { UserProgressModule } from './user-progress/user-progress.module';
import { UserStreakModule } from './user-streak/user-streak.module';
import { UserVideoLessonActivityModule } from './user-video-lesson-activity/user-video-lesson-activity.module';

@Module({
  imports: [
    UserProgressModule,
    UserStreakModule,
    UserVideoLessonActivityModule,
  ],
})
export class ProgressModule {}
