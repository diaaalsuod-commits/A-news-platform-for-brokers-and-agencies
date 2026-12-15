import { Module } from '@nestjs/common';
import { FilesController } from '../controllers/files/files.controller.js';
import { FileStorage } from '../support/files/file-storage.js';
import { SignedUrls } from '../support/files/signed-urls.js';

@Module({
  controllers: [FilesController],
  providers: [FileStorage, SignedUrls],
  exports: [FileStorage, SignedUrls],
})
export class FilesModule {}
