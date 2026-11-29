import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { HealthResponseDto } from '../dto/responses/health-response.dto';
import { PublicRoute } from '../decorators/auth-metadata';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@Inject('SERVICE_NAME') private readonly serviceName: string) {}

  @Get()
  @PublicRoute()
  @ApiOkResponse({
    type: HealthResponseDto,
    description: 'Process liveness only; does not check the database.',
  })
  getHealth(): HealthResponseDto {
    return { data: { status: 'ok', service: this.serviceName } };
  }
}
