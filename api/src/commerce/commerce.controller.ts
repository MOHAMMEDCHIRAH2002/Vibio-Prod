import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/guards/admin.guard';
import { CommerceService } from './commerce.service';
import { BrandDto, DeliveryDto, PaymentsDto } from './commerce.dto';

@Controller()
export class CommerceController {
  constructor(private commerce: CommerceService) {}
  @Get('brands') brands() {
    return this.commerce.brands();
  }
  @Post('admin/brands') @UseGuards(AdminGuard) createBrand(
    @Body() body: BrandDto,
  ) {
    return this.commerce.saveBrand(body);
  }
  @Patch('admin/brands/:id') @UseGuards(AdminGuard) editBrand(
    @Param('id') id: string,
    @Body() body: BrandDto,
  ) {
    return this.commerce.saveBrand(body, id);
  }
  @Delete('admin/brands/:id') @UseGuards(AdminGuard) deleteBrand(
    @Param('id') id: string,
  ) {
    return this.commerce.deleteBrand(id);
  }
  @Get('commerce') settings() {
    return this.commerce.settings();
  }
  @Get('admin/commerce') @UseGuards(AdminGuard) adminSettings() {
    return this.commerce.settings(true);
  }
  @Post('admin/commerce/delivery') @UseGuards(AdminGuard) createDelivery(
    @Body() body: DeliveryDto,
  ) {
    return this.commerce.saveDelivery(body);
  }
  @Patch('admin/commerce/delivery/:id') @UseGuards(AdminGuard) updateDelivery(
    @Param('id') id: string,
    @Body() body: DeliveryDto,
  ) {
    return this.commerce.saveDelivery(body, id);
  }
  @Patch('admin/commerce/payments') @UseGuards(AdminGuard) payments(
    @Body() body: PaymentsDto,
  ) {
    return this.commerce.savePayments(body);
  }
}
