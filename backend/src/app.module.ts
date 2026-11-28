import { DynamicModule, Module, type Provider } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { AuthGuard, JWT_KEY_SOURCE, supabaseKeySource } from "./common/auth.js";
import { CommonModule } from "./common/common.module.js";
import { APP_CONFIG, type AppConfig } from "./common/config.js";
import { HTTP_FETCH } from "./common/http-client.js";
import { ApiExceptionFilter, EnvelopeInterceptor } from "./common/http.js";
import { FEATURE_MODULES } from "./modules/index.js";

@Module({})
export class AppModule {
  /** `overrides` lets tests replace transport-level providers (JWKS, fetch). Production passes none. */
  static forRoot(config: AppConfig, overrides: Provider[] = []): DynamicModule {
    const base: Provider[] = [
      { provide: APP_CONFIG, useValue: config },
      { provide: HTTP_FETCH, useValue: ((input: string, init?: RequestInit) => fetch(input, init)) },
      { provide: JWT_KEY_SOURCE, useFactory: () => supabaseKeySource(config) },
    ];
    return {
      module: AppModule,
      global: true,
      imports: [CommonModule, ...FEATURE_MODULES],
      providers: [
        ...base,
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
        { provide: APP_FILTER, useClass: ApiExceptionFilter },
        ...overrides,
      ],
      exports: [APP_CONFIG, HTTP_FETCH, JWT_KEY_SOURCE],
    };
  }
}
