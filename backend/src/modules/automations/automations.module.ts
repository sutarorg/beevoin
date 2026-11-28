import { Global, Module } from "@nestjs/common";
import { AutomationValidationService } from "../automation-validation/validation.service.js";
import { AutomationsController } from "./automations.controller.js";
import { AutomationsService } from "./automations.service.js";

/** automations + automation-validation. */
@Global()
@Module({ controllers: [AutomationsController], providers: [AutomationsService, AutomationValidationService], exports: [AutomationsService, AutomationValidationService] })
export class AutomationsModule {}
