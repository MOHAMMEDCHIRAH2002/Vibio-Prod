import { Module } from '@nestjs/common';
import { ContentModule } from './content/content.module';
import { CurationsModule } from './curations/curations.module';
import { CommerceModule } from './commerce/commerce.module';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { CacheModule } from '@nestjs/cache-manager';
import { RedisCacheModule, RedisCacheStore } from './common/cache/redis-cache.store';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ProductsModule } from './products/products.module';
import { CategoriesModule } from './categories/categories.module';
import { OrdersModule } from './orders/orders.module';
import { CartModule } from './cart/cart.module';
import { WishlistModule } from './wishlist/wishlist.module';
import { ReviewsModule } from './reviews/reviews.module';
import { LoyaltyModule } from './loyalty/loyalty.module';
import { SubmissionsModule } from './submissions/submissions.module';

import { BannersModule } from './banners/banners.module';
import { BlogModule } from './blog/blog.module';
import { UploadModule } from './upload/upload.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StatsModule } from './stats/stats.module';
import { PrismaModule } from './common/prisma/prisma.module';

@Module({
  imports: [
    ContentModule,
    CurationsModule,
    CommerceModule,
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    CacheModule.registerAsync({
      isGlobal: true,
      imports: [RedisCacheModule],
      inject: [RedisCacheStore],
      useFactory: (store: RedisCacheStore) => ({ store, ttl: 60_000 }),
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    ProductsModule,
    CategoriesModule,
    OrdersModule,
    CartModule,
    WishlistModule,
    ReviewsModule,
    LoyaltyModule,
    SubmissionsModule,

    BannersModule,
    BlogModule,
    UploadModule,
    NotificationsModule,
    StatsModule,
  ],
})
export class AppModule {}
