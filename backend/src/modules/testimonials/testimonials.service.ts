import { Injectable } from "@nestjs/common";
import { AuditService } from "../../common/audit.js";
import type { AuthUser } from "../../common/auth.js";
import { sha256Hex } from "../../common/crypto.js";
import { Db, type Tx } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { Idempotency } from "../../common/idempotency.js";
import type { EvidenceKind, Prisma, Testimonial as Row, TestimonialEvidence, TestimonialEvent, TestimonialState } from "../../generated/prisma/client.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { SupabaseAdmin } from "../storage/supabase-admin.js";
import { SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { EXT, safeName, sniff, type UploadedFile } from "./files.js";

/** Must equal the web app's src/lib/admin/consent.ts CONSENT_VERSION (parity-tested). */
export const CONSENT_VERSION = "testimonial-consent-v1";
const PORTRAIT_MAX = 2 * 1024 * 1024;
const EVIDENCE_MAX = 5 * 1024 * 1024;

export type TestimonialAction = "request_evidence" | "request_consent" | "approve" | "reject" | "publish" | "unpublish";
type Full = Row & { evidence: TestimonialEvidence[]; events: TestimonialEvent[]; user: { id: string; name: string | null; email: string; createdAt: Date } };
const include = { evidence: { orderBy: { addedAt: "asc" } }, events: { orderBy: { at: "asc" } }, user: { select: { id: true, name: true, email: true, createdAt: true } } } as const;

const contentHash = (t: Pick<Row, "text" | "publicName" | "publicRole">) => sha256Hex(`${t.text}\u0000${t.publicName}\u0000${t.publicRole ?? ""}`);
const clean = (s: string) => s.normalize("NFC").replace(/\u0000/g, "").trim();

function consentOf(t: Row) {
  const status = t.consentGivenAt && !t.consentWithdrawnAt ? ("given" as const) : t.consentWithdrawnAt ? ("withdrawn" as const) : ("missing" as const);
  return { status, version: t.consentVersion, givenAt: t.consentGivenAt?.toISOString() ?? null, withdrawnAt: t.consentWithdrawnAt?.toISOString() ?? null, coversCurrentContent: status === "given" && t.consentContentHash === contentHash(t) };
}

export function publishChecks(t: Row & { evidence: unknown[] }) {
  const c = consentOf(t);
  return [
    { key: "evidence" as const, ok: t.evidence.length > 0, label: "At least one piece of evidence that the customer wrote this" },
    { key: "consent" as const, ok: c.status === "given" && c.coversCurrentContent && c.version === CONSENT_VERSION, label: "Customer consent covers the current wording, name and role" },
    { key: "material_connection" as const, ok: t.materialDeclared, label: "Customer declared whether they received anything" },
    { key: "portrait_rights" as const, ok: !t.portraitPath || t.portraitRights === "granted", label: "Photo rights granted (or no photo)" },
    { key: "approved" as const, ok: t.state === "approved" || t.state === "unpublished" || t.state === "published", label: "Approved by a reviewer" },
  ];
}

const ALLOWED: Record<TestimonialAction, TestimonialState[]> = {
  request_evidence: ["pending_review", "consent_required", "evidence_required"],
  request_consent: ["pending_review", "evidence_required", "approved", "unpublished"],
  approve: ["pending_review", "evidence_required"],
  reject: ["pending_review", "evidence_required", "consent_required", "approved", "unpublished"],
  publish: ["approved", "unpublished"],
  unpublish: ["published"],
};

@Injectable()
export class TestimonialsService {
  constructor(
    private readonly db: Db,
    private readonly storage: SupabaseAdmin,
    private readonly subs: SubscriptionsService,
    private readonly idem: Idempotency,
    private readonly audit: AuditService,
    private readonly notify: NotificationsService,
  ) {}

  private async url(path: string | null): Promise<string | null> {
    if (!path) return null;
    try {
      return await this.storage.signedUrl("evidence", path);
    } catch {
      return null;
    }
  }

  private async load(id: string): Promise<Full> {
    const t = await this.db.system.testimonial.findUnique({ where: { id }, include });
    if (!t) throw Errors.notFound("That testimonial");
    return t;
  }

  // ───────────── DTOs ─────────────

  async customerDto(t: Row) {
    return {
      id: t.id,
      state: t.state,
      source: t.source,
      materialConnection: { declared: t.materialDeclared, received: t.materialReceived, details: t.materialDetails },
      text: t.text,
      publicName: t.publicName,
      publicRole: t.publicRole,
      portrait: { url: await this.url(t.portraitPath), rights: t.portraitRights },
      consent: consentOf(t),
      submittedAt: t.submittedAt.toISOString(),
      publishedAt: t.publishedAt?.toISOString() ?? null,
      customerNote: t.customerNote,
    };
  }

  async adminDto(t: Full) {
    const sub = await this.subs.current(t.userId);
    return {
      id: t.id,
      version: t.version,
      state: t.state,
      source: t.source,
      customer: { id: t.user.id, name: t.user.name, email: t.user.email, plan: sub?.plan ?? null, subscriptionStatus: sub?.status ?? null, customerSince: t.user.createdAt.toISOString() },
      text: t.text,
      publicName: t.publicName,
      publicRole: t.publicRole,
      materialConnection: { declared: t.materialDeclared, received: t.materialReceived, details: t.materialDetails },
      portrait: { url: await this.url(t.portraitPath), rights: t.portraitRights, rightsGrantedAt: t.portraitRightsAt?.toISOString() ?? null },
      consent: consentOf(t),
      evidence: await Promise.all(t.evidence.map(async (e) => ({ id: e.id, kind: e.kind, description: e.description, addedBy: e.addedBy, addedAt: e.addedAt.toISOString(), fileUrl: await this.url(e.filePath), fileName: e.fileName }))),
      review: { reviewer: t.reviewer, reviewedAt: t.reviewedAt?.toISOString() ?? null, notes: t.reviewNotes },
      publishedAt: t.publishedAt?.toISOString() ?? null,
      submittedAt: t.submittedAt.toISOString(),
      history: t.events.map((e) => ({ at: e.at.toISOString(), actor: e.actor, action: e.action, note: e.note })),
      publishChecks: publishChecks(t),
    };
  }

  private async storeFile(prefix: string, file: UploadedFile, max: number, allowed: string[]): Promise<{ path: string; name: string }> {
    if (file.size > max) throw Errors.validation({ file: `Files must be ${Math.round(max / 1024 / 1024)} MB or smaller.` });
    const type = sniff(file.buffer);
    if (!type || !allowed.includes(type)) throw Errors.validation({ file: "Use a PNG, JPEG, WebP or PDF file." });
    const path = `${prefix}.${EXT[type]}`;
    await this.storage.upload("evidence", path, file.buffer, type);
    return { path, name: safeName(file.originalname) };
  }

  // ───────────── Customer side ─────────────

  async mine(userId: string) {
    const rows = await this.db.asUser(userId, (tx) => tx.testimonial.findMany({ where: { userId }, orderBy: { submittedAt: "desc" } }));
    return Promise.all(rows.map((r) => this.customerDto(r)));
  }

  async submit(user: AuthUser, f: { text: string; publicName: string; publicRole: string; materialConnection: string; materialDetails: string; consentVersion: string; consent: string; portraitRights?: string; requestKey: string }, portrait: UploadedFile | undefined) {
    const prior = await this.idem.find<{ id: string }>("testimonial_submit", user.id, f.requestKey);
    if (prior) return this.customerDto(await this.load(prior.id));
    const text = clean(f.text);
    const publicName = clean(f.publicName);
    const publicRole = clean(f.publicRole) || null;
    const fe: Record<string, string> = {};
    if (text.length < 20 || text.length > 600) fe.text = "Write 20–600 characters about your own experience.";
    if (publicName.length < 2 || publicName.length > 60) fe.publicName = "Enter how your name should appear (2–60 characters).";
    if (publicRole && publicRole.length > 80) fe.publicRole = "Keep this under 80 characters.";
    if (f.materialConnection !== "yes" && f.materialConnection !== "no") fe.materialConnection = "Tell us whether you received anything for this feedback.";
    if (f.materialConnection === "yes" && clean(f.materialDetails).length < 3) fe.materialDetails = "Say what you received, so it can be disclosed.";
    if (f.consent !== "given" || f.consentVersion !== CONSENT_VERSION) fe.consent = "Your permission is required before Beevo can review this for publication.";
    if (portrait && f.portraitRights !== "granted") fe.portraitRights = "Confirm this is a real photo of you that you have the right to share.";
    if (Object.keys(fe).length) throw Errors.validation(fe, "Check the highlighted fields.");
    const everSubscribed = await this.db.system.subscription.count({ where: { userId: user.id } });
    if (!everSubscribed) throw new ApiError(403, "plan_required", "Feedback can be shared once you’ve used Beevo on a plan.");

    const id = (await this.db.system.$queryRaw<{ id: string }[]>`select gen_random_uuid() as id`)[0].id;
    const stored = portrait ? await this.storeFile(`portraits/${user.id}/${id}`, portrait, PORTRAIT_MAX, ["image/png", "image/jpeg", "image/webp"]) : null;
    const now = new Date();
    const base = { text, publicName, publicRole };
    const saved = await this.db.tx(async (tx) => {
      await tx.testimonial.create({
        data: {
          id, userId: user.id, state: "pending_review", source: "customer_form", ...base,
          materialDeclared: true, materialReceived: f.materialConnection === "yes", materialDetails: f.materialConnection === "yes" ? clean(f.materialDetails).slice(0, 300) : null,
          portraitPath: stored?.path ?? null, portraitRights: stored ? "granted" : "none", portraitRightsAt: stored ? now : null,
          consentVersion: CONSENT_VERSION, consentGivenAt: now, consentContentHash: contentHash(base),
          evidence: { create: { kind: "customer_account", description: "Submitted by the customer from their own signed-in Beevo dashboard (Settings → Feedback).", addedBy: "system" } },
          events: { create: { actor: "customer", action: "submitted", note: null } },
        },
      });
      await tx.consent.create({ data: { userId: user.id, kind: "testimonial", version: CONSENT_VERSION, subjectId: id } });
      return this.idem.save(tx, "testimonial_submit", user.id, f.requestKey, { id });
    });
    if (!saved) {
      const again = await this.idem.find<{ id: string }>("testimonial_submit", user.id, f.requestKey);
      if (again) return this.customerDto(await this.load(again.id));
    }
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "testimonial.submitted", target: { type: "testimonial", id, label: publicName }, subjectUserId: user.id, result: "success" });
    return this.customerDto(await this.load(id));
  }

  async consent(user: AuthUser, id: string, req: { action: "give" | "withdraw"; requestKey: string; consentVersion?: string; materialConnection?: { received: boolean; details: string | null } }) {
    const t = await this.db.asUser(user.id, (tx) => tx.testimonial.findFirst({ where: { id, userId: user.id } }));
    if (!t) throw Errors.notFound("That testimonial");
    const prior = await this.idem.find<{ id: string }>("testimonial_consent", user.id, req.requestKey);
    if (prior) return this.customerDto(await this.load(id));
    if (req.action === "give") {
      if (req.consentVersion !== CONSENT_VERSION) throw Errors.validation({ consent: "Please review the current consent wording and agree again." });
      const m = req.materialConnection;
      if (!m || (m.received && (!m.details || clean(m.details).length < 3))) throw Errors.validation({ materialConnection: "Tell us whether you received anything, and what." });
      if (t.state === "rejected") throw Errors.conflict("This feedback was declined, so consent can’t be given for it.");
    }
    const now = new Date();
    await this.db.tx(async (tx: Tx) => {
      if (req.action === "give") {
        const nextState: TestimonialState = t.state === "consent_required" ? "pending_review" : t.state;
        await tx.testimonial.update({ where: { id }, data: { consentVersion: CONSENT_VERSION, consentGivenAt: now, consentWithdrawnAt: null, consentContentHash: contentHash(t), materialDeclared: true, materialReceived: req.materialConnection!.received, materialDetails: req.materialConnection!.received ? clean(req.materialConnection!.details ?? "").slice(0, 300) : null, state: nextState, customerNote: null, version: { increment: 1 }, events: { create: { actor: "customer", action: "consent_given", note: null } } } });
        await tx.consent.create({ data: { userId: user.id, kind: "testimonial", version: CONSENT_VERSION, subjectId: id } });
      } else {
        // Withdrawal stops use immediately: a published testimonial is unpublished in the same transaction.
        await tx.testimonial.update({ where: { id }, data: { consentWithdrawnAt: now, state: t.state === "published" ? "unpublished" : t.state, version: { increment: 1 }, events: { create: { actor: "customer", action: "consent_withdrawn", note: t.state === "published" ? "Unpublished automatically" : null } } } });
        await tx.consent.updateMany({ where: { userId: user.id, kind: "testimonial", subjectId: id, withdrawnAt: null }, data: { withdrawnAt: now } });
      }
      await this.idem.save(tx, "testimonial_consent", user.id, req.requestKey, { id });
    });
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: req.action === "give" ? "testimonial.consent_given" : "testimonial.consent_withdrawn", target: { type: "testimonial", id, label: t.publicName }, subjectUserId: user.id, result: "success" });
    return this.customerDto(await this.load(id));
  }

  // ───────────── Admin side ─────────────

  async list(q: { q?: string; state?: TestimonialState; page?: number; pageSize?: number }) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const term = q.q?.trim();
    const where: Prisma.TestimonialWhereInput = {
      ...(q.state ? { state: q.state } : {}),
      ...(term ? { OR: [{ publicName: { contains: term, mode: "insensitive" } }, { text: { contains: term, mode: "insensitive" } }, { user: { email: { contains: term, mode: "insensitive" } } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.db.system.testimonial.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { user: { select: { id: true, name: true, email: true } }, _count: { select: { evidence: true } } } }),
      this.db.system.testimonial.count({ where }),
    ]);
    return {
      items: rows.map((t) => ({ id: t.id, state: t.state, customer: t.user, excerpt: t.text.slice(0, 140), publicName: t.publicName, submittedAt: t.submittedAt.toISOString(), updatedAt: t.updatedAt.toISOString(), evidenceCount: t._count.evidence, consent: consentOf(t).status })),
      page, pageSize, total,
    };
  }

  async get(id: string) {
    return this.adminDto(await this.load(id));
  }

  async intake(admin: AuthUser, f: { customerId: string; text: string; publicName: string; publicRole: string; evidenceKind: string; evidenceDescription: string; requestKey: string }, file: UploadedFile | undefined) {
    const prior = await this.idem.find<{ id: string }>("testimonial_intake", admin.id, f.requestKey);
    if (prior) return this.get(prior.id);
    const fe: Record<string, string> = {};
    const text = clean(f.text);
    if (!/^[0-9a-f-]{36}$/i.test(f.customerId)) fe.customerId = "Enter the customer ID exactly as shown on their customer page.";
    if (text.length < 20 || text.length > 600) fe.text = "Paste the customer’s words exactly (20–600 characters).";
    if (clean(f.publicName).length < 2 || clean(f.publicName).length > 60) fe.publicName = "Enter the name the customer asked to appear (2–60 characters).";
    if (clean(f.publicRole).length > 80) fe.publicRole = "Keep this under 80 characters.";
    if (!["email", "screenshot", "document"].includes(f.evidenceKind)) fe.evidenceKind = "Choose where the feedback came from.";
    if (clean(f.evidenceDescription).length < 10 || clean(f.evidenceDescription).length > 500) fe.evidenceDescription = "Describe the source in 10–500 characters.";
    if (!file) fe.file = "Attach the original email export, screenshot or document.";
    if (Object.keys(fe).length) throw Errors.validation(fe);
    const customer = await this.db.system.profile.findUnique({ where: { id: f.customerId }, select: { id: true, email: true } });
    if (!customer) throw Errors.validation({ customerId: "No customer has that ID." });
    const id = (await this.db.system.$queryRaw<{ id: string }[]>`select gen_random_uuid() as id`)[0].id;
    const stored = await this.storeFile(`evidence/${id}/${Date.now()}`, file!, EVIDENCE_MAX, ["image/png", "image/jpeg", "image/webp", "application/pdf"]);
    await this.db.tx(async (tx) => {
      await tx.testimonial.create({
        data: {
          id, userId: customer.id, state: "consent_required", source: "admin_recorded", text, publicName: clean(f.publicName), publicRole: clean(f.publicRole) || null,
          customerNote: "Beevo recorded feedback you sent us. It won’t be used unless you give permission here.",
          evidence: { create: { kind: f.evidenceKind as EvidenceKind, description: clean(f.evidenceDescription), addedBy: admin.email, filePath: stored.path, fileName: stored.name } },
          events: { create: { actor: admin.email, action: "recorded", note: clean(f.evidenceDescription).slice(0, 200) } },
        },
      });
      await this.idem.save(tx, "testimonial_intake", admin.id, f.requestKey, { id });
    });
    await this.audit.record({ actor: { type: "admin", id: admin.id, email: admin.email, name: admin.name }, action: "testimonial.recorded", target: { type: "testimonial", id, label: clean(f.publicName) }, subjectUserId: customer.id, result: "success", reason: clean(f.evidenceDescription) });
    await this.notify.testimonialActionNeeded(customer.id, id, 1);
    return this.get(id);
  }

  async addEvidence(admin: AuthUser, id: string, f: { kind: string; description: string; version: number; requestKey: string }, file: UploadedFile | undefined) {
    const prior = await this.idem.find<{ id: string }>("testimonial_evidence", admin.id, f.requestKey);
    if (prior) return this.get(id);
    const t = await this.load(id);
    if (t.version !== f.version) throw Errors.versionConflict();
    const kinds = ["customer_account", "screenshot", "document", "email", "note"];
    const description = clean(f.description);
    if (!kinds.includes(f.kind)) throw Errors.validation({ kind: "Choose the evidence type." });
    if (description.length < 10 || description.length > 500) throw Errors.validation({ description: "Describe the evidence in 10–500 characters." });
    if ((f.kind === "screenshot" || f.kind === "document") && !file) throw Errors.validation({ file: "Attach the file for this evidence type." });
    const stored = file ? await this.storeFile(`evidence/${id}/${Date.now()}`, file, EVIDENCE_MAX, ["image/png", "image/jpeg", "image/webp", "application/pdf"]) : null;
    const n = await this.db.tx(async (tx) => {
      const u = await tx.testimonial.updateMany({ where: { id, version: f.version }, data: { version: { increment: 1 } } });
      if (u.count !== 1) return 0;
      await tx.testimonialEvidence.create({ data: { testimonialId: id, kind: f.kind as EvidenceKind, description, addedBy: admin.email, filePath: stored?.path ?? null, fileName: stored?.name ?? null } });
      await tx.testimonialEvent.create({ data: { testimonialId: id, actor: admin.email, action: "evidence_added", note: description.slice(0, 200) } });
      await this.idem.save(tx, "testimonial_evidence", admin.id, f.requestKey, { id });
      return 1;
    });
    if (!n) throw Errors.versionConflict();
    await this.audit.record({ actor: { type: "admin", id: admin.id, email: admin.email, name: admin.name }, action: "testimonial.evidence_added", target: { type: "testimonial", id, label: t.publicName }, subjectUserId: t.userId, result: "success", reason: description, metadata: { kind: f.kind, file: Boolean(stored) } });
    return this.get(id);
  }

  async transition(admin: AuthUser, id: string, r: { action: TestimonialAction; note: string; version: number; requestKey: string }) {
    const prior = await this.idem.find<{ id: string }>("testimonial_transition", admin.id, r.requestKey);
    if (prior) return this.get(id);
    const t = await this.load(id);
    if (t.version !== r.version) throw Errors.versionConflict();
    const note = clean(r.note);
    if (note.length < 10 || note.length > 500) throw Errors.validation({ note: "Explain the decision in 10–500 characters." });
    if (!ALLOWED[r.action].includes(t.state)) throw Errors.conflict(`A testimonial that is ${t.state.replace("_", " ")} can’t be changed that way.`);
    const checks = publishChecks(t);
    const failing = (keys: string[]) => checks.filter((c) => keys.includes(c.key) && !c.ok);
    if (r.action === "approve") {
      const missing = failing(["evidence", "consent", "material_connection", "portrait_rights"]);
      if (missing.length) throw new ApiError(409, "conflict", "This can’t be approved yet.", undefined, { failingChecks: missing.map((c) => c.key) });
    }
    if (r.action === "publish") {
      const missing = checks.filter((c) => !c.ok);
      if (missing.length) throw new ApiError(409, "conflict", "The publish checks haven’t all passed.", undefined, { failingChecks: missing.map((c) => c.key) });
    }
    const next: Record<TestimonialAction, TestimonialState> = { request_evidence: "evidence_required", request_consent: "consent_required", approve: "approved", reject: "rejected", publish: "published", unpublish: "unpublished" };
    const now = new Date();
    const data: Prisma.TestimonialUpdateManyMutationInput = { state: next[r.action], version: { increment: 1 } };
    if (r.action === "request_evidence" || r.action === "request_consent") data.customerNote = note;
    if (r.action === "approve" || r.action === "reject") Object.assign(data, { reviewer: admin.email, reviewedAt: now, reviewNotes: note });
    if (r.action === "publish") data.publishedAt = now;
    const ok = await this.db.tx(async (tx) => {
      const u = await tx.testimonial.updateMany({ where: { id, version: r.version, state: t.state }, data });
      if (u.count !== 1) return false;
      await tx.testimonialEvent.create({ data: { testimonialId: id, actor: admin.email, action: r.action, note } });
      await this.idem.save(tx, "testimonial_transition", admin.id, r.requestKey, { id });
      return true;
    });
    if (!ok) throw Errors.versionConflict();
    await this.audit.record({ actor: { type: "admin", id: admin.id, email: admin.email, name: admin.name }, action: `testimonial.${r.action}`, target: { type: "testimonial", id, label: t.publicName }, subjectUserId: t.userId, result: "success", reason: note, changes: [{ field: "state", before: t.state, after: next[r.action] }] });
    if (r.action === "request_evidence" || r.action === "request_consent") await this.notify.testimonialActionNeeded(t.userId, id, t.version + 1);
    return this.get(id);
  }

  /** Public marketing site: only published testimonials whose consent still covers the exact content. */
  async published() {
    const rows = await this.db.system.testimonial.findMany({ where: { state: "published", consentWithdrawnAt: null }, include: { evidence: { select: { id: true } } }, orderBy: { publishedAt: "desc" }, take: 50 });
    return Promise.all(rows.filter((t) => publishChecks(t).every((c) => c.ok)).map(async (t) => ({ id: t.id, text: t.text, publicName: t.publicName, publicRole: t.publicRole, portraitUrl: t.portraitRights === "granted" ? await this.url(t.portraitPath) : null, materialConnection: t.materialReceived ? t.materialDetails : null, publishedAt: t.publishedAt?.toISOString() ?? null })));
  }
}
