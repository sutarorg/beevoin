import { createApp } from "./bootstrap.js";
import { loadConfig } from "./common/config.js";
import { log } from "./common/logger.js";

// Vercel (zero-config NestJS) detects this entry point and runs the app as one Function on Fluid compute.
const config = loadConfig();
const app = await createApp(config);
await app.listen(config.port, "0.0.0.0");
log.info("api.started", { port: config.port, environment: config.appEnv });
