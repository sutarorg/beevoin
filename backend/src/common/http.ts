import {
  ArgumentsHost,
  BadRequestException,
  CallHandler,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
  ValidationError,
  ValidationPipe,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { map, type Observable } from "rxjs";
import { currentCorrelationId } from "./context.js";
import { ApiError } from "./errors.js";
import { log } from "./logger.js";

/** Marks a handler whose return value is written as-is (webhooks, file downloads). */
export const RAW_RESPONSE = "beevo:raw-response";

/** Wraps every JSON result as `{ data }`. */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const raw = Reflect.getMetadata(RAW_RESPONSE, ctx.getHandler()) === true;
    return raw ? next.handle() : next.handle().pipe(map((data: unknown) => ({ data: data ?? null })));
  }
}

function flatten(errors: ValidationError[], prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of errors) {
    const path = prefix ? `${prefix}.${e.property}` : e.property;
    const first = e.constraints ? Object.values(e.constraints)[0] : undefined;
    if (first) out[path] = first;
    if (e.children?.length) Object.assign(out, flatten(e.children, path));
  }
  return out;
}

/** Strict DTO validation: unknown fields are rejected, values are transformed to their declared types. */
export const validationPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: false },
  validationError: { target: false, value: false },
  exceptionFactory: (errors) => new ApiError(422, "validation", "Please fix the highlighted fields.", flatten(errors)),
});

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const req = host.switchToHttp().getRequest<Request>();
    const correlationId = currentCorrelationId();
    let status = 500;
    let body: { message: string; code: string; fieldErrors?: Record<string, string>; details: Record<string, unknown> };

    if (exception instanceof ApiError) {
      status = exception.status;
      body = { message: exception.message, code: exception.code, fieldErrors: exception.fieldErrors, details: { ...exception.details, correlationId } };
      if (status === 429 && typeof exception.details?.retryAfterSec === "number") res.setHeader("Retry-After", String(exception.details.retryAfterSec));
    } else if (exception instanceof PayloadTooLargeException) {
      status = 413;
      body = { message: "That upload is too large.", code: "payload_too_large", details: { correlationId } };
    } else if (exception instanceof BadRequestException) {
      status = 400;
      body = { message: "The request couldn’t be read.", code: "validation", details: { correlationId } };
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const code = status === 404 ? "not_found" : status === 401 ? "unauthorized" : status === 403 ? "forbidden" : "internal";
      body = { message: status === 404 ? "Not found." : "The request couldn’t be completed.", code, details: { correlationId } };
    } else {
      body = { message: "Something went wrong on our side. Nothing was charged or sent twice. Please try again.", code: "internal", details: { correlationId } };
    }
    if (status >= 500) log.error("request.failed", { method: req.method, path: req.path, status, error: exception instanceof Error ? exception : String(exception) });
    else log.info("request.rejected", { method: req.method, path: req.path, status, code: body.code });
    if (!res.headersSent) res.status(status).json(body);
  }
}
