import { Controller, Get, Param, Query } from '@nestjs/common';
import { OptionalAuth } from '../../common/decorators/optional-auth.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import {
  HashtagSuggestQueryDto,
  HashtagTrendingQueryDto,
} from './dto/hashtag-query.dto';
import { HashtagsService } from './hashtags.service';

@Controller('hashtags')
export class HashtagsController {
  constructor(private readonly hashtagsService: HashtagsService) {}

  @Get('trending')
  @OptionalAuth()
  @ResponseMessage('Lấy danh sách chủ đề nổi bật thành công')
  async getTrending(@Query() query: HashtagTrendingQueryDto) {
    return this.hashtagsService.getTrendingHashtags(query.limit);
  }

  @Get('suggest')
  @OptionalAuth()
  @ResponseMessage('Lấy gợi ý hashtag thành công')
  async suggest(@Query() query: HashtagSuggestQueryDto) {
    return this.hashtagsService.suggestHashtags(query.q, query.limit);
  }

  @Get(':tag')
  @OptionalAuth()
  @ResponseMessage('Lấy thông tin hashtag thành công')
  async getDetail(@Param('tag') tag: string) {
    return this.hashtagsService.getHashtagDetail(tag);
  }
}
