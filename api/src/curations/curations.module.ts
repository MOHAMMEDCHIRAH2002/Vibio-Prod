import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/guards/admin.guard';
import {
  CreateCurationDto,
  ReorderCurationsDto,
  UpdateCurationDto,
} from './curations.dto';
import { curationKind, CurationsService } from './curations.service';

@Controller('curations/:kind')
export class CurationsController {
  constructor(private groups: CurationsService) {}
  @Get() list(@Param('kind') kind: string) {
    return this.groups.list(curationKind(kind));
  }
  @Get(':slug') detail(
    @Param('kind') kind: string,
    @Param('slug') slug: string,
  ) {
    return this.groups.publicDetail(curationKind(kind), slug);
  }
}
@Controller('admin/curations/:kind')
@UseGuards(AdminGuard)
export class AdminCurationsController {
  constructor(private groups: CurationsService) {}
  @Get() list(@Param('kind') kind: string) {
    return this.groups.list(curationKind(kind), true);
  }
  @Get(':id') detail(@Param('kind') kind: string, @Param('id') id: string) {
    return this.groups.detail(curationKind(kind), id);
  }
  @Post() create(@Param('kind') kind: string, @Body() dto: CreateCurationDto) {
    return this.groups.save(curationKind(kind), dto);
  }
  @Patch('reorder') reorder(
    @Param('kind') kind: string,
    @Body() dto: ReorderCurationsDto,
  ) {
    return this.groups.reorder(curationKind(kind), dto.ids);
  }
  @Patch(':id') update(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() dto: UpdateCurationDto,
  ) {
    return this.groups.save(curationKind(kind), dto, id);
  }
  @Delete(':id') remove(@Param('kind') kind: string, @Param('id') id: string) {
    return this.groups.remove(curationKind(kind), id);
  }
}
@Module({
  controllers: [CurationsController, AdminCurationsController],
  providers: [CurationsService],
})
export class CurationsModule {}
