import { Global, Module } from '@nestjs/common';
import { parseEnv } from '../config/env.schema.js';
import { ENV } from '../config/env.token.js';

@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => parseEnv(process.env) }],
  exports: [ENV],
})
export class ConfigModule {}
