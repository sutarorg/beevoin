import { AdminModule } from "./admin/admin.module.js";
import { TestimonialsModule } from "./testimonials/testimonials.module.js";
import { ExportsModule } from "./exports/exports.module.js";
import { StorageModule } from "./storage/supabase-admin.js";
import { SupportModule } from "./support/support.module.js";
import { BillingModule } from "./billing/billing.module.js";
import { AutomationsModule } from "./automations/automations.module.js";
import { HealthModule } from "./health/health.module.js";
import { MetaWebhooksModule } from "./meta-webhooks/meta-webhooks.module.js";
import { InstagramModule } from "./instagram/instagram.module.js";
import { NotificationsModule } from "./notifications/notifications.module.js";
import { PlansModule } from "./plans/plans.module.js";
import { SubscriptionsModule } from "./subscriptions/subscriptions.module.js";
import { UsersModule } from "./users/users.module.js";

export const FEATURE_MODULES = [HealthModule, PlansModule, SubscriptionsModule, NotificationsModule, InstagramModule, AutomationsModule, MetaWebhooksModule, UsersModule, BillingModule, StorageModule, SupportModule, ExportsModule, TestimonialsModule, AdminModule];
