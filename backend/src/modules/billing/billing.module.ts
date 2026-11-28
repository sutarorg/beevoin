import { Global, Module } from "@nestjs/common";
import { BillingController } from "./billing.controller.js";
import { BillingService } from "./billing.service.js";
import { DodoClient } from "./dodo-client.js";
import { DodoWebhooksController } from "./dodo-webhooks.controller.js";

@Global()
@Module({ controllers: [BillingController, DodoWebhooksController], providers: [DodoClient, BillingService], exports: [BillingService, DodoClient] })
export class BillingModule {}
