import { Injectable } from "@nestjs/common";
import { Db, type Tx } from "./db.js";

/**
 * Generic idempotency: the first committed result for (scope, actor, key) is stored and returned for
 * every retry with the same key. Saving happens in the same transaction as the change it describes.
 */
@Injectable()
export class Idempotency {
  constructor(private readonly db: Db) {}

  async find<T>(scope: string, actorId: string, key: string): Promise<T | null> {
    const row = await this.db.system.idempotencyKey.findUnique({ where: { scope_actorId_key: { scope, actorId, key } } });
    return row ? (row.result as T) : null;
  }

  /**
   * Stores the result inside the caller's transaction. Returns false when another request already stored a
   * result for this key; the caller must then abort its transaction and return the stored result.
   */
  async save(tx: Tx, scope: string, actorId: string, key: string, result: unknown): Promise<boolean> {
    const json = JSON.stringify(result ?? null);
    const n = await tx.$executeRaw`
      insert into app.idempotency_keys (scope, actor_id, key, result) values (${scope}, ${actorId}, ${key}, ${json}::jsonb)
      on conflict do nothing`;
    return n === 1;
  }
}
