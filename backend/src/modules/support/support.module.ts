import { Body, Controller, HttpCode, Injectable, Module, Post, Req } from "@nestjs/common";
import { IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from "class-validator";
import { AuditService } from "../../common/audit.js";
import { CurrentUser, Public, type AuthedRequest, type AuthUser } from "../../common/auth.js";
import { reference } from "../../common/crypto.js";
import { Db } from "../../common/db.js";
import { Errors } from "../../common/errors.js";
import { RateLimiter } from "../../common/rate-limit.js";
import type { ContactTopic, SupportCategory } from "../../generated/prisma/client.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { SubscriptionsService } from "../subscriptions/subscriptions.service.js";

/** Limits mirror the web app's src/lib/api/validation.ts (name 2–80, message 20–4000, subject ≤120). */
const CATEGORIES = ["connection", "automation", "delivery", "billing", "account", "other"] as const;
const TOPICS = ["sales", "billing", "account", "privacy", "partnership", "other"] as const;
const clean = (s: string) => s.normalize("NFC").replace(/\u0000/g, "").trim();

class ContactDto {
  @IsString() @Length(2, 80) name: string;
  @IsEmail() @MaxLength(254) email: string;
  @IsIn(TOPICS) topic: ContactTopic;
  @IsString() @Length(20, 4000) message: string;
}
class HelpRequestDto {
  @IsString() @Length(2, 80) name: string;
  @IsEmail() @MaxLength(254) email: string;
  @IsIn(CATEGORIES) category: SupportCategory;
  @IsString() @Length(1, 120) subject: string;
  @IsString() @Length(20, 4000) message: string;
  @IsOptional() @IsString() @Matches(/^@?[A-Za-z0-9._]{1,30}$/) instagramUsername?: string;
}
class TicketDto {
  @IsIn(CATEGORIES) category: SupportCategory;
  @IsString() @Length(4, 120) subject: string;
  @IsString() @Length(20, 4000) message: string;
  @IsOptional() @IsUUID() instagramAccountId: string | null;
}

@Injectable()
export class SupportService {
  constructor(
    private readonly db: Db,
    private readonly notify: NotificationsService,
    private readonly subs: SubscriptionsService,
    private readonly audit: AuditService,
  ) {}

  async contact(d: ContactDto) {
    const ref = reference("BV-C");
    const email = d.email.trim().toLowerCase();
    await this.db.system.contactMessage.create({ data: { reference: ref, name: clean(d.name), email, topic: d.topic, message: clean(d.message) } });
    await this.notify.contactInternal(ref, email, clean(d.name), d.topic, clean(d.message));
    await this.notify.contactReceived(email, ref);
    return { reference: ref };
  }

  async helpRequest(d: HelpRequestDto) {
    const ref = reference("BV-S");
    const email = d.email.trim().toLowerCase();
    // Public form: never linked to an account by email alone (the address isn't verified).
    await this.db.system.supportTicket.create({ data: { reference: ref, name: clean(d.name), email, category: d.category, subject: clean(d.subject), message: clean(d.message), instagramUsername: d.instagramUsername?.replace(/^@/, "") ?? null } });
    await this.notify.supportInternal(ref, email, d.category, clean(d.subject), clean(d.message), false);
    await this.notify.supportReceived(email, null, ref, clean(d.subject));
    return { reference: ref };
  }

  async ticket(user: AuthUser, d: TicketDto) {
    let username: string | null = null;
    if (d.instagramAccountId) {
      const acc = await this.db.asUser(user.id, (tx) => tx.instagramAccount.findFirst({ where: { id: d.instagramAccountId!, userId: user.id }, select: { username: true } }));
      if (!acc) throw Errors.notFound("That Instagram account");
      username = acc.username;
    }
    const { entitlements } = await this.subs.entitlements(user.id);
    const priority = entitlements?.prioritySupport === true;
    const ref = reference("BV-S");
    await this.db.system.supportTicket.create({ data: { reference: ref, userId: user.id, name: user.name, email: user.email, category: d.category, subject: clean(d.subject), message: clean(d.message), instagramAccountId: d.instagramAccountId ?? null, instagramUsername: username, priority } });
    await this.notify.supportInternal(ref, user.email, d.category, clean(d.subject), clean(d.message), priority);
    await this.notify.supportReceived(user.email, user.id, ref, clean(d.subject));
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "support.ticket_created", target: { type: "customer", id: user.id }, subjectUserId: user.id, result: "success", metadata: { reference: ref, priority } });
    return { reference: ref, priority };
  }
}

@Controller({ path: "support", version: "1" })
export class SupportController {
  constructor(
    private readonly svc: SupportService,
    private readonly limiter: RateLimiter,
  ) {}

  @Public()
  @Post("contact")
  @HttpCode(200)
  async contact(@Body() d: ContactDto, @Req() req: AuthedRequest) {
    await this.limiter.consume(`contact_ip:${req.ip}`, 60, 3600);
    await this.limiter.consume(`contact_email:${d.email.trim().toLowerCase()}`, 5, 3600);
    return this.svc.contact(d);
  }

  @Public()
  @Post("requests")
  @HttpCode(200)
  async help(@Body() d: HelpRequestDto, @Req() req: AuthedRequest) {
    await this.limiter.consume(`help_ip:${req.ip}`, 60, 3600);
    await this.limiter.consume(`help_email:${d.email.trim().toLowerCase()}`, 5, 3600);
    return this.svc.helpRequest(d);
  }

  @Post("tickets")
  @HttpCode(200)
  async ticket(@CurrentUser() u: AuthUser, @Body() d: TicketDto) {
    await this.limiter.consume(`ticket:${u.id}`, 10, 3600);
    return this.svc.ticket(u, d);
  }
}

@Module({ controllers: [SupportController], providers: [SupportService] })
export class SupportModule {}
