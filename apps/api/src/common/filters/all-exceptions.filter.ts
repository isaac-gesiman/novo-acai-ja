import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';

function labelForStatus(status: number): string {
  const labels: Record<number, string> = {
    400: 'Requisição inválida',
    401: 'Não autenticado',
    403: 'Acesso negado',
    404: 'Recurso não encontrado',
    409: 'Conflito',
    422: 'Dados inválidos',
    429: 'Muitas requisições',
    500: 'Erro interno do servidor',
    503: 'Serviço indisponível',
  };
  return labels[status] ?? 'Erro';
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Não foi possível processar a solicitação.';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const record = body as { message?: string | string[] };
        if (record.message) message = record.message;
      }
      if (status === HttpStatus.TOO_MANY_REQUESTS) {
        const joined = Array.isArray(message) ? message.join(' ') : String(message);
        if (/throttler|too many requests/i.test(joined)) {
          message = 'Muitas requisições. Tente novamente em instantes.';
        }
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'Não foi possível concluir a operação porque o registro já existe.';
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'Recurso não encontrado.';
      }
    }

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.originalUrl} -> ${status}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      error: labelForStatus(status),
      message,
      path: request.originalUrl,
      timestamp: new Date().toISOString(),
    });
  }
}
