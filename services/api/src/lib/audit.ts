import type { FastifyRequest } from 'fastify';
import type { Db } from '../db/index.js';
import { auditLog } from '../db/schema.js';

/** Запис в одитния дневник: кой, какво, кога, от къде, преди/след. */
export async function audit(
  db: Db,
  req: FastifyRequest,
  action: string,
  entity: string,
  entityId: string | null,
  before: unknown = null,
  after: unknown = null,
): Promise<void> {
  await db.insert(auditLog).values({
    actorId: req.user?.id ?? null,
    action,
    entity,
    entityId,
    before: before as object | null,
    after: after as object | null,
    ip: req.ip,
  });
}
