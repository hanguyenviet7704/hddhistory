import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AuthGuard } from '@base/guard/auth.guard';

import {
  GenerateQuestionsDto,
  ImportGeneratedQuestionsDto,
  ListGeneratedQuestionsDto,
  RejectGeneratedQuestionDto,
  UpdateGeneratedQuestionDto,
} from './dto/generated-question.dto';
import { GeneratedQuestionGenerateService } from './generated-question-generate.service';
import { GeneratedQuestionService } from './generated-question.service';

/**
 * Trang admin "Câu hỏi sinh tự động": sinh từ đường đi trên đồ thị tri thức,
 * giáo viên sửa / duyệt / từ chối.
 *
 * AuthGuard-only, không @Roles(ADMIN) — cùng lý do đã ghi ở
 * `coach-admin.controller.ts` (tài khoản admin thật mang `role: USER`).
 */
@ApiTags('COURSES-GENERATED-QUESTIONS')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'generated-questions', version: '1' })
export class GeneratedQuestionController {
  constructor(
    private readonly service: GeneratedQuestionService,
    private readonly generateService: GeneratedQuestionGenerateService,
  ) {}

  @Post('generate')
  @ApiOperation({ summary: 'Sinh câu hỏi nháp từ đường đi trên đồ thị' })
  generate(@Body() dto: GenerateQuestionsDto) {
    return this.generateService.generate(dto);
  }

  @Post('paths')
  @ApiOperation({
    summary:
      'Xuất đường đi + prompt (không gọi LLM) cho bộ sinh ngoài; gửi kèm seed để nhập lại',
  })
  exportPaths(@Body() dto: GenerateQuestionsDto) {
    return this.generateService.exportPaths(dto);
  }

  @Post('import')
  @ApiOperation({
    summary:
      'Nhập câu do bộ sinh ngoài soạn: tính lại đường đi theo seed, kiểm tra luật, lưu nháp',
  })
  importDrafts(@Body() dto: ImportGeneratedQuestionsDto) {
    return this.generateService.importDrafts(dto);
  }

  @Get('')
  list(@Query() dto: ListGeneratedQuestionsDto) {
    return this.service.list(dto);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.service.get(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa câu hỏi; câu quay về nháp' })
  update(@Param('id') id: string, @Body() dto: UpdateGeneratedQuestionDto) {
    return this.service.update(id, dto);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Duyệt và đăng thành câu hỏi ôn của keypoint' })
  approve(@Param('id') id: string) {
    return this.service.approve(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: RejectGeneratedQuestionDto) {
    return this.service.reject(id, dto);
  }
}
