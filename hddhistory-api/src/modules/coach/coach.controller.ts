import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '@base/decorator/current-user.decorator';
import { AuthGuard } from '@base/guard/auth.guard';

import { CoachService } from './coach.service';
import {
  AskCoachDto,
  CreateCoachConversationDto,
} from './dto/coach-request.dto';
import {
  CoachConversationViewDto,
  CoachStatusResponseDto,
  CoachTurnViewDto,
} from './dto/coach-response.dto';

/**
 * Coach lịch sử phía người học (design §5b). Lỗi: 400 đầu vào, 403 coach tắt,
 * 404 không phải của bạn, 429 hết lượt hỏi hôm nay, 503 đồ thị chưa truy cập
 * được. Câu trả lời dựng bằng luật trên đồ thị, không gọi LLM.
 */
@ApiTags('COACH')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller({ path: 'coach', version: '1' })
export class CoachController {
  constructor(private readonly coachService: CoachService) {}

  @ApiOperation({ summary: 'Coach có đang bật không (app ẩn bubble khi tắt)' })
  @ApiOkResponse({ type: CoachStatusResponseDto })
  @Get('status')
  getStatus() {
    return this.coachService.getStatus();
  }

  @ApiOperation({
    summary: 'Mở cuộc trò chuyện: tự do, về một thực thể, hoặc về một keypoint',
  })
  @ApiOkResponse({ type: CoachConversationViewDto })
  @Post('conversations')
  createConversation(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateCoachConversationDto,
  ) {
    return this.coachService.createConversation(String(userId), dto);
  }

  @ApiOperation({ summary: 'Đọc lại một cuộc trò chuyện kèm các lượt hỏi' })
  @ApiOkResponse({ type: CoachConversationViewDto })
  @Get('conversations/:id')
  getConversation(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.coachService.getConversation(String(userId), id);
  }

  @ApiOperation({ summary: 'Hỏi một câu; coach trả lời từ đồ thị tri thức' })
  @ApiOkResponse({ type: CoachTurnViewDto })
  @Post('conversations/:id/turns')
  ask(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: AskCoachDto,
  ) {
    return this.coachService.ask(String(userId), id, dto.text);
  }
}
