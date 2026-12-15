import {
  Controller,
  Get,
  Headers,
  HttpException,
  HttpStatus,
  Param,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { AppError } from '../../support/http/app-error.js';
import { Public } from '../../middleware/public.decorator.js';
import { parseByteRange } from '../../support/files/byte-range.js';
import { FileStorage, isStoredKey } from '../../support/files/file-storage.js';
import { SignedUrls } from '../../support/files/signed-urls.js';

const single = (value: unknown) => (typeof value === 'string' ? value : undefined);

/**
 * Downloads by signed link (SRS 3.2). Public because the signature is the authentication: it covers
 * the file and the expiry, and only an answer already given to a logged-in user carries one.
 */
@Controller('files')
export class FilesController {
  constructor(
    private readonly files: FileStorage,
    private readonly signedUrls: SignedUrls,
  ) {}

  /** download=1 saves the file instead of showing it; it changes nothing else. */
  @Public()
  @Get('*key')
  async get(
    @Param('key') segments: string[],
    @Query() query: Record<string, unknown>,
    @Headers('range') rangeHeader: string | undefined,
    @Headers('if-range') ifRange: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    // The segments arrive decoded, so an encoded slash or dot is compared as what it stands for.
    const key = segments.join('/');
    if (segments.some((segment) => segment.includes('/')) || !isStoredKey(key)) {
      throw new AppError('NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    const expires = single(query.expires);
    if (!this.signedUrls.verify(key, expires, single(query.signature))) {
      throw new AppError('FORBIDDEN', HttpStatus.FORBIDDEN);
    }

    const size = await this.files.sizeOf(key);
    // No validator is sent, so an If-Range can never match: the whole file answers it.
    const range = ifRange === undefined ? parseByteRange(rangeHeader, size) : null;
    if (range === 'unsatisfiable') {
      response.setHeader('Content-Range', `bytes */${size}`);
      throw new HttpException('Range not satisfiable', HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE);
    }

    const { stream, headers } = await this.files.openDownload(key, range ?? undefined);
    const secondsLeft = Math.max(0, Math.floor(Number(expires) - Date.now() / 1000));
    response.set({
      ...headers,
      'Accept-Ranges': 'bytes',
      'Cache-Control': `private, max-age=${secondsLeft}`,
    });
    if (range) {
      response.status(HttpStatus.PARTIAL_CONTENT);
      response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    }
    return new StreamableFile(stream, {
      type: headers['Content-Type'],
      length: range ? range.end - range.start + 1 : size,
      disposition: query.download === '1' ? 'attachment' : 'inline',
    });
  }
}
