import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AccountLockedError,
  DependencyUnavailableError,
  ForbiddenError,
  UnauthorizedError,
} from '../../application/errors/application-errors';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const authStatus =
      exception instanceof UnauthorizedError
        ? 401
        : exception instanceof AccountLockedError ||
            exception instanceof ForbiddenError
          ? 403
          : exception instanceof DependencyUnavailableError
            ? 503
            : undefined;
    if (authStatus !== undefined) {
      const error = exception as
        | UnauthorizedError
        | AccountLockedError
        | ForbiddenError
        | DependencyUnavailableError;
      host
        .switchToHttp()
        .getResponse<Response>()
        .status(authStatus)
        .json({
          error: { code: error.code, message: error.message, details: null },
        });
      return;
    }
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    let code =
      status === 400
        ? 'VALIDATION_ERROR'
        : status === 404
          ? 'NOT_FOUND'
          : status === 401
            ? 'UNAUTHORIZED'
            : status === 403
              ? 'FORBIDDEN'
              : 'HTTP_ERROR';
    let message = 'Request failed';
    let details: Record<string, unknown> | null = null;
    if (status >= 500) {
      code = 'INTERNAL_SERVER_ERROR';
      message = 'Internal server error';
    } else if (exception instanceof HttpException) {
      const body = exception.getResponse();
      if (typeof body === 'string') message = body;
      else {
        const value = body as { message?: unknown };
        if (typeof value.message === 'string') message = value.message;
        else if (Array.isArray(value.message)) {
          message = 'Request validation failed';
          details = {
            messages: value.message.filter(
              (item): item is string => typeof item === 'string',
            ),
          };
        }
      }
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ error: { code, message, details } });
  }
}
