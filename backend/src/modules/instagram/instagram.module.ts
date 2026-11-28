import { Global, Module } from "@nestjs/common";
import { InstagramController } from "./instagram.controller.js";
import { InstagramService } from "./instagram.service.js";
import { MetaClient } from "./meta-client.js";

/** instagram + meta-oauth: Business Login for Instagram, accounts, media, token lifecycle. */
@Global()
@Module({ controllers: [InstagramController], providers: [InstagramService, MetaClient], exports: [InstagramService, MetaClient] })
export class InstagramModule {}
