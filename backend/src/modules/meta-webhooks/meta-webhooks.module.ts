import { Global, Module } from "@nestjs/common";
import { PrivateRepliesService } from "../private-replies/private-replies.service.js";
import { MetaWebhooksController } from "./meta-webhooks.controller.js";

/** meta-webhooks + private-replies. */
@Global()
@Module({ controllers: [MetaWebhooksController], providers: [PrivateRepliesService], exports: [PrivateRepliesService] })
export class MetaWebhooksModule {}
