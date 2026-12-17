import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  StreamableFile,
  UnauthorizedException,
  UseFilters,
} from '@nestjs/common';
import { CaptureScreenshotService } from '../../application/capture-screenshot.service.js';
import { CompleteCaptureService } from '../../application/complete-capture.service.js';
import { GetCaptureArtifactService } from '../../application/get-capture-artifact.service.js';
import { GetCaptureService } from '../../application/get-capture.service.js';
import { InterruptCaptureService } from '../../application/interrupt-capture.service.js';
import { StartCaptureService } from '../../application/start-capture.service.js';
import { StartRecordingService } from '../../application/start-recording.service.js';
import { StopRecordingService } from '../../application/stop-recording.service.js';
import { CaptureExceptionFilter } from '../filters/capture-exception.filter.js';
import { CreateCaptureDto } from '../dtos/create-capture.dto.js';
import { toCaptureResponse, type CaptureResponseDto } from '../dtos/capture-response.dto.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Controller('captures')
@UseFilters(CaptureExceptionFilter)
export class CaptureController {
  constructor(
    private readonly startCapture: StartCaptureService,
    private readonly getCapture: GetCaptureService,
    private readonly getCaptureArtifact: GetCaptureArtifactService,
    private readonly captureScreenshot: CaptureScreenshotService,
    private readonly startRecording: StartRecordingService,
    private readonly stopRecording: StopRecordingService,
    private readonly completeCapture: CompleteCaptureService,
    private readonly interruptCapture: InterruptCaptureService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Headers('x-user-id') userId: string | undefined,
    @Headers('x-user-email') userEmail: string | undefined,
    @Headers('x-user-name') userName: string | undefined,
    @Body() body: CreateCaptureDto,
  ): Promise<CaptureResponseDto> {
    const identity = readIdentity(userId, userEmail, userName);
    const capture = await this.startCapture.execute({
      ...identity,
      url: body.url,
      title: body.title,
      type: body.type,
    });

    return toCaptureResponse(capture);
  }

  @Get(':id')
  async get(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<CaptureResponseDto> {
    const capture = await this.getCapture.execute(readUserId(userId), id);

    return toCaptureResponse(capture);
  }

  @Get(':id/artifact')
  async artifact(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<StreamableFile> {
    const file = await this.getCaptureArtifact.execute(readUserId(userId), id);

    return new StreamableFile(file.bytes, { type: file.mimeType, disposition: 'inline' });
  }

  @Get(':id/artifacts/:name')
  async artifactByName(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Param('name') name: string,
  ): Promise<StreamableFile> {
    const file = await this.getCaptureArtifact.execute(readUserId(userId), id, name);

    return new StreamableFile(file.bytes, { type: file.mimeType, disposition: 'inline' });
  }

  @Post(':id/screenshots')
  @HttpCode(HttpStatus.CREATED)
  async screenshot(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ) {
    return this.captureScreenshot.execute(readUserId(userId), id);
  }

  @Post(':id/recording/start')
  @HttpCode(HttpStatus.OK)
  async recordStart(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<CaptureResponseDto> {
    const capture = await this.startRecording.execute(readUserId(userId), id);

    return toCaptureResponse(capture);
  }

  @Post(':id/recording/stop')
  @HttpCode(HttpStatus.OK)
  async recordStop(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<CaptureResponseDto> {
    const capture = await this.stopRecording.execute(readUserId(userId), id);

    return toCaptureResponse(capture);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  async complete(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<CaptureResponseDto> {
    const capture = await this.completeCapture.execute(readUserId(userId), id);

    return toCaptureResponse(capture);
  }

  @Post(':id/interrupt')
  @HttpCode(HttpStatus.OK)
  async interrupt(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ): Promise<CaptureResponseDto> {
    const capture = await this.interruptCapture.execute(readUserId(userId), id);

    return toCaptureResponse(capture);
  }
}

function readUserId(userId: string | undefined): string {
  const value = userId?.trim();

  if (!value) throw new UnauthorizedException('X-User-Id ausente');

  return value;
}

function readIdentity(
  userId: string | undefined,
  userEmail: string | undefined,
  userName: string | undefined,
): { userId: string; userEmail: string; userName: string } {
  const email = userEmail?.trim();
  const name = userName?.trim();

  if (!email || !EMAIL_PATTERN.test(email)) {
    throw new UnauthorizedException('X-User-Email ausente ou inválido');
  }

  if (!name) throw new UnauthorizedException('X-User-Name ausente');

  return { userId: readUserId(userId), userEmail: email, userName: name };
}
