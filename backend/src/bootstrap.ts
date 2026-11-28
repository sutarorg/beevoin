import "reflect-metadata";
import { VersioningType, type INestApplication, type Provider } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import helmet from "helmet";
import { AppModule } from "./app.module.js";
import type { AppConfig } from "./common/config.js";
import { validationPipe } from "./common/http.js";

/** Builds the HTTP application (shared by main.ts and the tests). */
export async function createApp(config: AppConfig, overrides: Provider[] = []): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config, overrides), {
    // Raw body is kept for signature checks (Meta X-Hub-Signature-256, Dodo Standard Webhooks).
    rawBody: true,
    bodyParser: true,
    logger: config.appEnv === "test" ? false : ["error", "warn"],
  });
  app.useBodyParser("json", { limit: "1mb" });
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: "same-site" } }));
  app.enableCors({ origin: config.corsOrigins, credentials: false, methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], maxAge: 600 });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
  app.useGlobalPipes(validationPipe);
  app.enableShutdownHooks();
  return app;
}
