import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { UploadModule } from '../upload/upload.module';
import { CatalogueController } from './catalogue/catalogue.controller';
import { CatalogueService } from './catalogue/catalogue.service';

@Module({
  imports: [UploadModule],
  controllers: [ProductsController, CatalogueController],
  providers: [ProductsService, CatalogueService],
  exports: [ProductsService],
})
export class ProductsModule {}
