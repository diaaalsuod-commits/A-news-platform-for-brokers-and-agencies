import { Module } from '@nestjs/common';
import { FilesController } from './files.controller.js';
import { FileStorage } from './file-storage.js';
import { SignedUrls } from './signed-urls.js';

@Module({
  controllers: [FilesController],
  providers: [FileStorage, SignedUrls],
  exports: [FileStorage, SignedUrls],
})
export class FilesModule {}
