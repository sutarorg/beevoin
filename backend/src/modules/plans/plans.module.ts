import { Controller, Get, Module } from "@nestjs/common";
import { Public } from "../../common/auth.js";
import { PLAN_IDS, PLANS } from "../../shared/plans.js";

/** GET /v1/billing/plans — the server-side plan configuration (prices in whole rupees). */
@Controller({ path: "billing/plans", version: "1" })
class PlansController {
  @Public()
  @Get()
  list() {
    return PLAN_IDS.map((id) => ({ id, prices: { ...PLANS[id].prices }, currency: "INR" as const, entitlements: { ...PLANS[id].entitlements } }));
  }
}

@Module({ controllers: [PlansController] })
export class PlansModule {}
