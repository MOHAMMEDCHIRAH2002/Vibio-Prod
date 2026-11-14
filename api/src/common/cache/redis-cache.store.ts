import { Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Store } from 'cache-manager';
import Redis from 'ioredis';

// cache-manager 5 uses the Store interface, not the Keyv/stores API from v6+.
// Keep cache keys separate from carts, and never flush the shared Redis database.
@Injectable()
export class RedisCacheStore implements Store, OnModuleInit, OnModuleDestroy {
  readonly name = 'redis';
  private readonly logger = new Logger(RedisCacheStore.name);
  private readonly prefix = 'vibio:cache:';
  private readonly client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    lazyConnect: true,
    connectTimeout: 1000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (attempt) => Math.min(attempt * 250, 5000),
  });

  constructor() {
    this.client.on('error', (error: Error) => {
      this.logger.warn(`Redis cache unavailable: ${error.message}`);
    });
  }

  async onModuleInit() {
    // Cached services already fall back to the database if Redis is unavailable.
    await this.client.connect().catch(() => undefined);
  }

  async get<T>(key: string): Promise<T | undefined> {
    const value = await this.client.get(this.prefix + key);
    return value === null ? undefined : JSON.parse(value) as T;
  }

  async set<T>(key: string, value: T, ttl = 60_000): Promise<void> {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) return;
    if (ttl > 0) await this.client.set(this.prefix + key, encoded, 'PX', ttl);
    else await this.client.set(this.prefix + key, encoded);
  }

  async del(key: string): Promise<void> {
    await this.client.del(this.prefix + key);
  }

  async mget(...keys: string[]): Promise<unknown[]> {
    if (!keys.length) return [];
    const values = await this.client.mget(...keys.map(key => this.prefix + key));
    return values.map(value => value === null ? undefined : JSON.parse(value));
  }

  async mset(entries: Array<[string, unknown]>, ttl?: number): Promise<void> {
    await Promise.all(entries.map(([key, value]) => this.set(key, value, ttl)));
  }

  async mdel(...keys: string[]): Promise<void> {
    if (keys.length) await this.client.del(...keys.map(key => this.prefix + key));
  }

  async keys(pattern = '*'): Promise<string[]> {
    const keys: string[] = [];
    let cursor = '0';
    do {
      const page = await this.client.scan(cursor, 'MATCH', this.prefix + pattern, 'COUNT', 100);
      cursor = page[0];
      keys.push(...page[1].map(key => key.slice(this.prefix.length)));
    } while (cursor !== '0');
    return keys;
  }

  async reset(): Promise<void> {
    await this.mdel(...await this.keys());
  }

  async ttl(key: string): Promise<number> {
    return this.client.pttl(this.prefix + key);
  }

  async disconnect(): Promise<void> {
    this.client.disconnect();
  }

  async onModuleDestroy() {
    await this.disconnect();
  }
}

@Module({ providers: [RedisCacheStore], exports: [RedisCacheStore] })
export class RedisCacheModule {}
