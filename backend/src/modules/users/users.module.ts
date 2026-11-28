import { Module } from "@nestjs/common";
import { AccountController, AccountDeletionService } from "./account-deletion.js";
import { UsersController } from "./users.controller.js";
import { UsersService } from "./users.service.js";

@Module({ controllers: [UsersController, AccountController], providers: [UsersService, AccountDeletionService], exports: [UsersService] })
export class UsersModule {}
