import { Global, Module } from "@nestjs/common";
import { UsageService } from "../usage/usage.service.js";
import { SubscriptionsService } from "./subscriptions.service.js";

/** Subscription state + usage metering (used by billing, automations, replies, admin). */
@Global()
@Module({ providers: [SubscriptionsService, UsageService], exports: [SubscriptionsService, UsageService] })
export class SubscriptionsModule {}
