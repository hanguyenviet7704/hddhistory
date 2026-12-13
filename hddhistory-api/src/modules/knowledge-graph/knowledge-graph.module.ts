import { forwardRef, Module } from '@nestjs/common';

import { ConfigurationProvider } from '@base/config/configuration.provider';
import { LoggerModule } from '@base/logging/logger.module';
import { AuthModule } from 'src/modules/user/src/modules/auth/auth.module';

import { KgServiceClient } from './kg-service.client';
import { KnowledgeGraphAdminController } from './knowledge-graph-admin.controller';
import { KnowledgeGraphAdminService } from './knowledge-graph-admin.service';
import { KnowledgeGraphController } from './knowledge-graph.controller';
import { KnowledgeGraphService } from './knowledge-graph.service';

/**
 * Đồ thị tri thức lịch sử — phía API chỉ còn endpoint + kiểm tra đầu vào.
 *
 * Dữ liệu (Neo4j), bản chụp trong bộ nhớ và mọi logic chạy trên đồ thị nằm ở
 * kg-service (Python, `KG_SERVICE_HOST`). Module khác cần đồ thị (Coach lịch
 * sử, sinh câu hỏi) import module này và gọi qua `KgServiceClient`.
 *
 * Neo4j là nguồn chuẩn: trang admin sửa đồ thị qua `knowledge-graph/admin/*`
 * (kg-service ghi). `uv run kg-seed` chỉ dùng để dựng Neo4j trống;
 * `uv run kg-export` xuất đồ thị ra tệp JSON.
 */
@Module({
  imports: [forwardRef(() => AuthModule), LoggerModule],
  controllers: [KnowledgeGraphController, KnowledgeGraphAdminController],
  providers: [
    ConfigurationProvider,
    KgServiceClient,
    KnowledgeGraphService,
    KnowledgeGraphAdminService,
  ],
  exports: [KgServiceClient, KnowledgeGraphService],
})
export class KnowledgeGraphModule {}
