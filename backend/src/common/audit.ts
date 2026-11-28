import { Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { currentCorrelationId } from "./context.js";
import { Db, type Tx } from "./db.js";
import { redact } from "./logger.js";

export type AuditTargetType = "customer" | "subscription" | "instagram_account" | "automation" | "integration" | "testimonial" | "admin" | "payment" | "export" | "account";

export interface AuditInput {
  actor: { type: "admin" | "system" | "customer"; id?: string | null; email?: string | null; name?: string | null };
  action: string;
  target: { type: AuditTargetType; id: string; label?: string | null };
  subjectUserId?: string | null;
  result: "success" | "failure" | "denied";
  reason?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
  changes?: { field: string; before: string | null; after: string | null }[];
}

/** Append-only audit trail (the table rejects UPDATE/DELETE). Metadata is redacted before it is stored. */
@Injectable()
export class AuditService {
  constructor(private readonly db: Db) {}

  async record(input: AuditInput, tx?: Tx): Promise<string> {
    const client = tx ?? this.db.system;
    const row = await client.auditLog.create({
      data: {
        actorType: input.actor.type,
        actorId: input.actor.id ?? null,
        actorEmail: input.actor.email ?? null,
        actorName: input.actor.name ?? null,
        action: input.action,
        targetType: input.target.type,
        targetId: input.target.id,
        targetLabel: input.target.label ?? null,
        subjectUserId: input.subjectUserId ?? null,
        result: input.result,
        reason: input.reason ?? null,
        correlationId: currentCorrelationId(),
        metadata: (redact(input.metadata ?? {}) ?? {}) as Prisma.InputJsonValue,
        changes: (input.changes ?? []) as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    return row.id;
  }
}
