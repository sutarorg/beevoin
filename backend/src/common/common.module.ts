import { Global, MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { AuditService } from "./audit.js";
import { TokenVerifier } from "./auth.js";
import { correlationIdFrom, requestContext } from "./context.js";
import { Db } from "./db.js";
import { Idempotency } from "./idempotency.js";
import { log } from "./logger.js";
import { RateLimiter } from "./rate-limit.js";

/** Correlation ID + request log. The ID is echoed in `X-Correlation-Id` and in every error body. */
export function correlationMiddleware(req: Request, res: Response, next: NextFunction) {
  const correlationId = correlationIdFrom(req.headers["x-correlation-id"]);
  res.setHeader("X-Correlation-Id", correlationId);
  requestContext.run({ correlationId, startedAt: Date.now() }, () => {
    res.on("finish", () => {
      log.info("request", { method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - (requestContext.getStore()?.startedAt ?? Date.now()) });
    });
    next();
  });
}

@Global()
@Module({
  providers: [
    Db,
    AuditService,
    RateLimiter,
    Idempotency,
    TokenVerifier,
  ],
  exports: [Db, AuditService, RateLimiter, Idempotency, TokenVerifier],
})
export class CommonModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(correlationMiddleware).forRoutes("*path");
  }
}
