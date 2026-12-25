// The procure-to-pay API, its workflow service and the worker's steps, ported from backend/app
// (api/routes.py, workflow/service.py, workflow/steps.py, workflow/queue.py) and the mock ERP
// (mock_erp/main.py), over in-memory copies of the Postgres tables. The worker runs each request's
// jobs to completion before the next request, as a worker that keeps up would.
import { Dec, HttpError, iso, jsonbText, plain, pyList, pyRound, sha256Hex, textUs, usText } from "./core.ts";
import {
  allowedResolutions,
  approvalChain,
  buildContext,
  CHART_OF_ACCOUNTS,
  type Code,
  COST_CENTERS,
  describePolicy,
  type Erp,
  HELP,
  invoiceJson,
  type MatchResult,
  match,
  matchJson,
  normalizePo,
  parseInvoice,
  parseMatch,
  POLICY,
  type Prior,
  RESOLUTION_HELP,
  RESOLUTIONS,
  type Rec,
  runAgent,
  suspiciousInstructions,
  validateInvoice,
} from "./domain.ts";

export { HttpError };

// --------------------------------------------------------------------------- data
// biome-ignore lint/suspicious/noExplicitAny: rows mirror untyped SQL rows
type Row = Record<string, any>;

export interface Snapshot {
  documents: Row[];
  invoices: Row[];
  jobs: Row[];
  outbox: Row[];
  agent_runs: Row[];
  approvals: Row[];
  audit_log: Row[];
  api_idempotency: Row[];
  sequences: Record<string, { last_value: number; is_called: boolean }>;
  erpLedger: Row[];
  world: Record<string, any>;
}
export interface Statics {
  eval: unknown;
}
export interface Deps {
  /** milliseconds since the epoch: the demo clock */
  now(): number;
}

const PERSONAS: Record<string, { displayName: string; title: string; roles: string[] }> = {
  jellis: { displayName: "Jordan Ellis", title: "AP specialist", roles: ["ap_clerk"] },
  mdiaz: { displayName: "Morgan Diaz", title: "AP manager", roles: ["ap_clerk", "ap_manager"] },
  achen: { displayName: "Avery Chen", title: "Controller", roles: ["controller"] },
  hquinn: { displayName: "Harper Quinn", title: "Chief financial officer", roles: ["cfo"] },
  rkhan: { displayName: "Rina Khan", title: "Buyer, procurement", roles: ["buyer"] },
  sokoro: { displayName: "Sam Okoro", title: "Finance systems admin", roles: ["admin"] },
};
interface User {
  username: string;
  roles: string[];
}
const persona = (u: string) => {
  const p = PERSONAS[u] as (typeof PERSONAS)[string];
  return { username: u, displayName: p.displayName, title: p.title, roles: [...p.roles] };
};

const TRANSITIONS: Record<string, string[]> = {
  received: ["extracting", "needs_entry"],
  extracting: ["matching", "needs_entry", "extracting"],
  needs_entry: ["matching"],
  matching: ["exception", "pending_approval", "approved", "matching"],
  exception: ["pending_approval", "on_hold", "rejected", "matching"],
  pending_approval: ["approved", "rejected", "matching"],
  on_hold: ["matching", "pending_approval", "rejected"],
  approved: ["posting"],
  posting: ["posted", "posting", "failed"],
  posted: [],
  rejected: [],
  failed: ["posting"],
};
const HOLD_REASONS: Record<string, string> = {
  route_to_buyer: "Waiting for the buyer to confirm the price change",
  request_credit_memo: "Waiting for a credit memo from the vendor",
  hold_for_receipt: "Waiting for the in-transit goods to be received",
  route_to_vendor_onboarding: "Waiting for procurement to onboard the vendor",
  hold_for_vendor_verification: "Waiting for two-person verification of new bank details",
  request_corrected_invoice: "Waiting for a corrected invoice from the vendor",
};
const BOARD_COLUMNS: [string, string[]][] = [
  ["inbox", ["received", "extracting", "matching"]],
  ["needs_entry", ["needs_entry"]],
  ["exception", ["exception"]],
  ["pending_approval", ["pending_approval"]],
  ["on_hold", ["on_hold"]],
  ["approved", ["approved", "posting"]],
  ["posted", ["posted"]],
  ["rejected", ["rejected", "failed"]],
];
/** The browser stands in for the worker process. */
const WORKER = "browser";

class Conflict extends Error {}
class Forbidden extends Error {}
class NotFound extends Error {}
class StepError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}
class ErpError extends StepError {}

const forbid = (m: string) => new HttpError(403, { detail: m });
function http(e: unknown): HttpError {
  if (e instanceof Forbidden) return new HttpError(403, { detail: e.message });
  if (e instanceof Conflict) return new HttpError(409, { detail: e.message });
  if (e instanceof NotFound) return new HttpError(404, { detail: "Not found" });
  throw e;
}

// --------------------------------------------------------------------------- the mock ERP
class MockErp implements Erp {
  vendors = new Map<string, Row>();
  pos = new Map<string, Row>();
  ledger: Row[];
  idem = new Map<string, [string, Row]>();
  counter: number;
  constructor(
    readonly world: Record<string, any>,
    ledger: Row[],
  ) {
    for (const v of world.vendors) this.vendors.set(v.vendor_id, v);
    for (const p of world.purchaseOrders) this.pos.set(p.po_number, p);
    this.ledger = ledger;
    this.counter = 900000 + ledger.length;
    for (const doc of ledger) this.idem.set(`ap-invoice:${doc.invoice_id}`, ["", doc]);
  }
  getVendor(id: string) {
    return this.vendors.get(id) ?? null;
  }
  findVendors(q: { taxId?: string | null; name?: string | null }) {
    const all = [...this.vendors.values()];
    return q.taxId ? all.filter((v) => v.tax_id === q.taxId) : all;
  }
  getPo(po: string) {
    return this.pos.get(po) ?? null;
  }
  receiptsFor(po: string) {
    return (this.world.receipts as Row[]).filter((r) => r.po_number === po);
  }
  asnsFor(po: string) {
    const received = new Set((this.world.receipts as Row[]).map((r) => r.asn_id ?? null));
    return (this.world.asns as Row[]).filter((a) => a.po_number === po && !received.has(a.asn_id));
  }
  priceNotices(vendorId: string) {
    return (this.world.priceNotices as Row[]).filter((n) => n.vendor_id === vendorId);
  }
  bankHistory(vendorId: string) {
    return (this.world.bankHistory as Row[]).filter((b) => b.vendor_id === vendorId);
  }
  private write(path: string, key: string, body: Row, run: () => Row): Row {
    const digest = JSON.stringify(sortKeys(body));
    const seen = this.idem.get(key);
    if (seen) {
      if (seen[0] && seen[0] !== digest)
        throw new ErpError(`ERP ${path} rejected the request (409): Idempotency-Key reused with a different request body`, false);
      return { ...seen[1], replayed: true };
    }
    const response = run();
    this.idem.set(key, [digest, response]);
    return response;
  }
  postInvoice(body: Row, key: string, today: string, nowIso: string): Row {
    if (!this.vendors.has(body.vendor_id))
      throw new ErpError(`ERP /ap-invoices rejected the request (422): {"detail":"Unknown vendor"}`, false);
    return this.write("/ap-invoices", key, body, () => {
      this.counter += 1;
      const doc = {
        erp_document: `AP-${this.counter}`,
        ...body,
        status: "open",
        payment_scheduled_for: body.due_date,
        posted_at: nowIso,
      };
      this.ledger.push(doc);
      void today;
      return { erp_document: doc.erp_document, status: "open", payment_scheduled_for: body.due_date };
    });
  }
  changeBank(vendorId: string, body: Row, key: string, today: string): Row {
    const path = `/vendors/${vendorId}/bank-account`;
    const v = this.vendors.get(vendorId);
    if (!v) throw new ErpError(`ERP ${path} rejected the request (404): {"detail":"No such vendor"}`, false);
    if (new Set(body.approved_by).size < 2)
      throw new ErpError(
        `ERP ${path} rejected the request (422): {"detail":"A bank change needs two different approvers"}`,
        false,
      );
    return this.write(path, key, body, () => {
      const old = v.bank_account as string;
      v.bank_name = body.bank_name;
      v.bank_account = body.bank_account;
      (this.world.bankHistory as Row[]).push({
        vendor_id: vendorId,
        changed: today,
        old_account_last4: old.slice(-4),
        new_account_last4: (body.bank_account as string).slice(-4),
        verified_by: body.verified_by,
        approved_by: body.approved_by,
        ticket: body.ticket,
      });
      return { vendor_id: vendorId, bank_account_last4: (body.bank_account as string).slice(-4), status: "changed" };
    });
  }
  postReceipt(body: Row, key: string, today: string): Row {
    if (!this.pos.has(body.po_number))
      throw new ErpError(`ERP /receipts rejected the request (404): {"detail":"No such purchase order"}`, false);
    return this.write("/receipts", key, body, () => {
      const receipts = this.world.receipts as Row[];
      const rc = {
        receipt_id: `GR-${70001 + receipts.length}`,
        po_number: body.po_number,
        received: today,
        lines: body.lines,
        received_by: "receiving",
        asn_id: body.asn_id,
      };
      receipts.push(rc);
      return rc;
    });
  }
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v as Rec)
        .sort()
        .map((k) => [k, sortKeys((v as Rec)[k])]),
    );
  return v;
}

// --------------------------------------------------------------------------- the API
export class P2pApi {
  db: Snapshot;
  erp: MockErp;
  private inv = new Map<string, Row>();
  private seq: Record<string, number> = {};
  private lastUs = 0;
  private txNow = "";

  constructor(
    snapshot: Snapshot,
    readonly statics: Statics,
    readonly deps: Deps,
  ) {
    this.db = snapshot;
    this.erp = new MockErp(snapshot.world, snapshot.erpLedger);
    for (const r of snapshot.invoices) this.inv.set(r.id, r);
    for (const [k, s] of Object.entries(snapshot.sequences)) this.seq[k] = s.is_called ? s.last_value : s.last_value - 1;
    for (const t of ["invoices", "jobs", "outbox", "agent_runs", "approvals", "audit_log", "documents"] as const)
      for (const r of snapshot[t])
        for (const k of ["at", "received_at", "updated_at", "created_at", "decided_at", "posted_at", "sent_at", "finished_at"])
          if (typeof r[k] === "string") this.lastUs = Math.max(this.lastUs, textUs(r[k]));
  }

  /** The latest time in the data, so the demo clock can start after it. */
  latest(): number {
    return Math.ceil(this.lastUs / 1000);
  }

  // ------------------------------------------------------------------ clock and storage
  /** clock_timestamp(): strictly increasing, never behind the demo clock */
  private tick(): string {
    this.lastUs = Math.max(this.lastUs + 211, Math.floor(this.deps.now()) * 1000);
    return usText(this.lastUs);
  }
  /** a new transaction: now() for the rows it writes */
  private begin(): void {
    this.txNow = this.tick();
  }
  private today(): string {
    return usText(this.lastUs).slice(0, 10);
  }
  private next(seq: string): number {
    this.seq[seq] = (this.seq[seq] ?? 0) + 1;
    return this.seq[seq];
  }
  private load(id: string): Row {
    const r = this.inv.get(id);
    if (!r) throw new NotFound(id);
    return r;
  }
  private audit(actor: string, action: string, invoiceId: string | null, details: Rec = {}): void {
    const log = this.db.audit_log;
    const prev = (log.at(-1)?.hash as string | undefined) ?? "genesis";
    const at = this.tick();
    const text = jsonbText(plain(details));
    const hash = sha256Hex(`${prev}|${actor}|${action}|${invoiceId ?? ""}|${text}|${at}`);
    log.push({ id: this.next("audit_log"), at, actor, action, invoice_id: invoiceId, details: text, prev_hash: prev, hash });
  }
  private enqueue(kind: string, invoiceId: string | null, key: string, payload: Rec = {}): boolean {
    const id = this.next("jobs"); // nextval runs even when the key already exists
    if (this.db.jobs.some((j) => j.idempotency_key === key)) return false;
    this.db.jobs.push({
      id,
      kind,
      invoice_id: invoiceId,
      payload: plain(payload),
      status: "queued",
      attempts: 0,
      max_attempts: 5,
      run_after: this.txNow,
      locked_by: null,
      locked_until: null,
      last_error: null,
      idempotency_key: key,
      created_at: this.txNow,
      started_at: null,
      finished_at: null,
    });
    return true;
  }
  private notify(topic: string, invoiceId: string | null, payload: Rec): void {
    this.db.outbox.push({
      id: this.next("outbox"),
      topic,
      invoice_id: invoiceId,
      payload: plain(payload),
      status: "pending",
      attempts: 0,
      available_at: this.txNow,
      last_error: null,
      created_at: this.txNow,
      sent_at: null,
    });
  }

  // ------------------------------------------------------------------ workflow service
  private transition(id: string, to: string, actor: string, action: string, details: Rec = {}, fields: Rec = {}): Rec {
    const r = this.inv.get(id);
    const from = Object.entries(TRANSITIONS)
      .filter(([, t]) => t.includes(to))
      .map(([s]) => s);
    if (!r || !from.includes(r.status)) throw new Conflict(`${id} is ${r ? r.status : "missing"}; cannot move to ${to}`);
    for (const [k, v] of Object.entries(fields)) r[k] = v instanceof Dec ? v.toString() : plain(v);
    r.status = to;
    r.version += 1;
    r.updated_at = this.txNow;
    this.audit(actor, action, id, { to, ...details });
    return { id: r.id, status: r.status, version: r.version };
  }

  private prior(vendorId: string, before: string | null): Prior[] {
    const inFlight = ["received", "extracting", "needs_entry", "matching"];
    return this.db.invoices
      .filter(
        (r) =>
          r.vendor_id === vendorId &&
          r.invoice_number !== null &&
          (before === null || r.received_at < before || !inFlight.includes(r.status)),
      )
      .sort((a, b) => (a.received_at < b.received_at ? -1 : a.received_at > b.received_at ? 1 : 0))
      .map((r) => {
        const billed = new Map<number, Dec>();
        for (const ln of (r.match?.lines ?? []) as Row[])
          if (ln.po_line !== null && ln.po_line !== undefined) billed.set(Number(ln.po_line), Dec.of(ln.billed_qty));
        return {
          invoice_id: r.id,
          invoice_number: r.invoice_number,
          invoice_date: r.invoice_date,
          total: Dec.of(r.total),
          po_number: r.po_number,
          status: r.status,
          billed,
        };
      });
  }

  private createChain(id: string, roles: string[], firstKind = "payment"): void {
    const mine = this.db.approvals.filter((a) => a.invoice_id === id);
    for (const a of mine) if (a.status === "pending" && (a.kind === "payment" || a.kind === "coding")) a.status = "cancelled";
    const base = Math.max(0, ...mine.map((a) => a.step));
    roles.forEach((role, i) => this.addApproval(id, i === 0 ? firstKind : "payment", base + i + 1, role));
  }
  private addApproval(id: string, kind: string, step: number, role: string): void {
    this.db.approvals.push({
      id: this.next("approvals"),
      invoice_id: id,
      kind,
      step,
      required_role: role,
      status: "pending",
      decided_by: null,
      decided_at: null,
      comment: null,
      created_at: this.txNow,
    });
  }
  private maxStep(id: string): number {
    return Math.max(0, ...this.db.approvals.filter((a) => a.invoice_id === id).map((a) => a.step));
  }

  private routeAfterMatch(id: string, m: MatchResult, total: Dec, attemptKey: string, hadException: boolean): string {
    const codes = m.exceptions.map((e) => e.code);
    const common = {
      match: matchJson(m),
      vendor_id: m.vendor_id,
      exceptions: codes,
      flags: [...m.flags],
      po_number: m.po_number,
    };
    if (codes.length) {
      this.transition(id, "exception", "system:matcher", "match.exceptions", { exceptions: codes }, common);
      this.enqueue("agent", id, `agent:${id}:${attemptKey}`);
      return "exception";
    }
    const reasons: string[] = [];
    if (m.flags.length) reasons.push(`flags: ${m.flags.join(", ")}`);
    if (total.cmp(POLICY.stpLimit) > 0) reasons.push(`total ${total} over the straight-through limit ${POLICY.stpLimit}`);
    let ok = !reasons.length;
    if (hadException) {
      ok = false;
      reasons.push("had an exception earlier");
    }
    if (ok) {
      this.transition(
        id,
        "approved",
        "system:stp",
        "invoice.approved",
        { straightThrough: true, policy: POLICY.version },
        { straight_through: true, decided_at: this.tick(), ...common },
      );
      this.enqueue("post", id, `post:${id}`);
      return "approved";
    }
    const roles = approvalChain(total);
    this.transition(id, "pending_approval", "system:router", "approval.routed", { roles, notStraightThrough: reasons }, common);
    this.createChain(id, roles);
    if (m.flags.includes("SUSPICIOUS_INSTRUCTIONS"))
      this.notify("slack", id, {
        channel: "#ap-controls",
        text: `${id} contains text addressed to automated systems. Held for human approval.`,
      });
    return "pending_approval";
  }

  private requestRematch(actor: string, id: string, reason: string): Rec {
    const r = this.load(id);
    // An invoice nobody has keyed in has nothing to match; a queued match job would only fail.
    if (r.status === "needs_entry" || !(r.extraction ?? {}).invoice) throw new Conflict(`${id} has not been keyed in yet; enter it first`);
    const version = r.version;
    const out = this.transition(id, "matching", actor, "invoice.rematch", { reason }, { hold_reason: null });
    for (const a of this.db.approvals) if (a.invoice_id === id && a.status === "pending") a.status = "cancelled";
    this.enqueue("match", id, `match:${id}:v${version + 1}`);
    return out;
  }

  private resolveException(user: User, id: string, resolution: string, comment: string | null, email: Rec | null, coding: Rec[] | null): Rec {
    if (!has(user, "ap_clerk", "ap_manager")) throw new Forbidden("Only AP staff resolve exceptions");
    const inv = this.load(id);
    if (inv.status !== "exception") throw new Conflict(`${id} is ${inv.status}, not awaiting an exception decision`);
    const codes = inv.exceptions as Code[];
    const allowed = allowedResolutions(codes);
    if (!allowed.has(resolution))
      throw new Forbidden(`${resolution} isn't allowed for ${codes.join(", ")}; choose one of ${pyList([...allowed].sort())}`);
    const run = this.latestRun(id);
    const proposed = (run?.proposal?.resolution as string | undefined) ?? null;
    const details = { resolution, agentProposed: proposed, acceptedAgent: proposed === resolution, comment };
    const total = Dec.of(inv.total);
    let out: Rec;
    if (resolution === "approve") {
      const roles = approvalChain(total, true);
      out = this.transition(id, "pending_approval", user.username, "exception.resolved", details, { resolution, hold_reason: null });
      this.createChain(id, roles);
    } else if (resolution === "route_for_coding_approval") {
      if (!coding?.length) throw new Conflict("Coding approval needs GL coding lines");
      const roles = approvalChain(total, true);
      const m = { ...(inv.match ?? {}), coding };
      out = this.transition(id, "pending_approval", user.username, "exception.resolved", { ...details, coding }, { resolution, match: m });
      this.createChain(id, roles, "coding");
    } else if (resolution === "reject_duplicate") {
      out = this.transition(id, "rejected", user.username, "exception.resolved", details, { resolution, decided_at: this.tick() });
    } else {
      out = this.transition(id, "on_hold", user.username, "exception.resolved", details, {
        resolution,
        hold_reason: HOLD_REASONS[resolution],
      });
      if (resolution === "hold_for_vendor_verification") {
        for (const a of this.db.approvals)
          if (a.invoice_id === id && a.kind === "bank_change" && a.status === "pending") a.status = "cancelled";
        const base = this.maxStep(id);
        POLICY.bankChangeRoles.forEach((role, i) => this.addApproval(id, "bank_change", base + i + 1, role));
        this.notify("slack", id, {
          channel: "#ap-controls",
          text: `${id}: remittance change requested by ${inv.vendor_name}. Needs callback verification and two approvers (AP manager, controller).`,
        });
      } else if (resolution === "route_to_buyer") {
        this.addApproval(id, "price_change", this.maxStep(id) + 1, "buyer");
        this.notify("slack", id, {
          channel: "#procurement",
          text: `${id} (${inv.vendor_name}, ${inv.po_number}) was billed at a new price. The buyer needs to confirm it.`,
        });
      } else if (resolution === "route_to_vendor_onboarding") {
        this.notify("slack", id, {
          channel: "#procurement",
          text: `${id}: invoice from ${inv.vendor_name}, which isn't in the vendor master. Please onboard or reject.`,
        });
      }
    }
    if (email) {
      this.notify("email", id, { to: email.to, subject: email.subject, body: email.body, approvedBy: user.username });
      this.audit(user.username, "email.queued", id, { to: email.to, subject: email.subject });
    }
    return out;
  }

  private approveStep(user: User, approvalId: number, approve: boolean, comment: string | null, verification: string | null): Rec {
    const step = this.db.approvals.find((a) => a.id === approvalId);
    if (!step) throw new NotFound(String(approvalId));
    if (step.status !== "pending") throw new Conflict(`Approval ${approvalId} is already ${step.status}`);
    if (!has(user, step.required_role)) throw new Forbidden(`This step needs the ${step.required_role} role`);
    const inv = this.load(step.invoice_id);
    const mine = this.db.approvals.filter((a) => a.invoice_id === step.invoice_id);
    const earlier = mine.filter((a) => a.kind === step.kind && a.step < step.step && a.status === "pending").length;
    if ((step.kind === "payment" || step.kind === "coding") && earlier) throw new Conflict("Earlier approval steps are still pending");
    const already = mine.filter(
      (a) =>
        a.decided_by === user.username &&
        a.status === "approved" &&
        (a.kind === step.kind || (step.kind === "payment" && a.kind === "bank_change")),
    ).length;
    if (already) throw new Forbidden("You already approved a step of this invoice; another person must approve this one");
    if (step.kind === "payment" || step.kind === "coding") {
      const resolver = this.db.audit_log.filter((e) => e.invoice_id === step.invoice_id && e.action === "exception.resolved").at(-1);
      if (resolver?.actor === user.username)
        throw new Forbidden("You resolved this invoice's exception, so someone else must approve its payment");
    }
    if (step.kind === "bank_change" && approve && (!verification || verification.trim().length < 15))
      throw new Conflict("Record how you verified the new bank details (who you called, at which number on file)");
    const status = approve ? "approved" : "rejected";
    Object.assign(step, { status, decided_by: user.username, decided_at: this.txNow, comment: verification || comment });
    this.audit(user.username, `approval.${status}`, step.invoice_id, {
      approvalId,
      kind: step.kind,
      step: step.step,
      role: step.required_role,
      comment,
      verification,
    });
    const pending = mine.filter((a) => a.kind === step.kind && a.status === "pending").length;
    const result: Rec = { approval: approvalId, status, invoice: step.invoice_id };
    if (!approve) {
      for (const a of mine) if (a.status === "pending") a.status = "cancelled";
      if (inv.status === "pending_approval" || inv.status === "on_hold")
        this.transition(step.invoice_id, "rejected", user.username, "invoice.rejected", { step: step.kind, comment }, { decided_at: this.tick() });
      result.invoiceStatus = "rejected";
      return result;
    }
    if (pending) return result;
    if (step.kind === "payment" || step.kind === "coding") {
      this.transition(step.invoice_id, "approved", user.username, "invoice.approved", { chainComplete: true }, { decided_at: this.tick() });
      this.enqueue("post", step.invoice_id, `post:${step.invoice_id}`);
      result.invoiceStatus = "approved";
    } else if (step.kind === "bank_change") {
      const approvers = mine
        .filter((a) => a.kind === "bank_change" && a.status === "approved")
        .sort((a, b) => a.step - b.step)
        .map((a) => a.decided_by);
      this.enqueue("bank_change", step.invoice_id, `bank_change:${step.invoice_id}:${inv.version}`, {
        approvedBy: approvers,
        verification,
      });
      result.invoiceStatus = "bank change queued";
    } else if (step.kind === "price_change") {
      const roles = approvalChain(Dec.of(inv.total), true);
      this.transition(step.invoice_id, "pending_approval", user.username, "price.confirmed", { comment }, { hold_reason: null });
      this.createChain(step.invoice_id, roles);
      result.invoiceStatus = "pending_approval";
    }
    return result;
  }

  private latestRun(id: string): Row | undefined {
    let best: Row | undefined;
    for (const r of this.db.agent_runs) if (r.invoice_id === id && (!best || r.id > best.id)) best = r;
    return best;
  }

  // ------------------------------------------------------------------ the worker
  /** Run every queued job, then relay the outbox. */
  drain(): void {
    for (let guard = 0; guard < 500; guard++) {
      const queued = this.db.jobs
        .filter((j) => j.status === "queued")
        .sort((a, b) => (a.run_after < b.run_after ? -1 : a.run_after > b.run_after ? 1 : a.id - b.id));
      const job = queued[0];
      if (!job) break;
      this.begin();
      Object.assign(job, {
        status: "running",
        locked_by: WORKER,
        attempts: job.attempts + 1,
        locked_until: usText(textUs(this.txNow) + 120e6),
        started_at: job.started_at ?? this.txNow,
      });
      try {
        this.runStep(job);
        this.begin();
        Object.assign(job, { status: "succeeded", finished_at: this.txNow, locked_until: null, last_error: null });
      } catch (e) {
        const retryable = e instanceof StepError ? e.retryable : true;
        const error =
          e instanceof StepError ? e.message : e instanceof Conflict ? `Conflict: ${e.message}` : "AssertionError: ";
        const dead = !retryable || job.attempts >= job.max_attempts;
        this.begin();
        const delay = dead ? 0 : Math.min(300, 2 * 2 ** (job.attempts - 1)) * 0.75;
        Object.assign(job, {
          status: dead ? "dead" : "queued",
          last_error: error.slice(0, 2000),
          locked_by: null,
          locked_until: null,
          run_after: usText(textUs(this.txNow) + delay * 1e6),
          finished_at: dead ? this.txNow : null,
        });
      }
    }
    for (const o of this.db.outbox)
      if (o.status === "pending") {
        this.begin();
        Object.assign(o, { status: "sent", sent_at: this.txNow, attempts: o.attempts + 1, last_error: null });
      }
  }

  private runStep(job: Row): void {
    const id = job.invoice_id as string;
    if (job.kind === "match") this.stepMatch(id);
    else if (job.kind === "agent") this.stepAgent(id);
    else if (job.kind === "post") this.stepPost(id);
    else if (job.kind === "bank_change") this.stepBankChange(job);
    else if (job.kind === "receive") this.stepReceive(job);
    else throw new StepError(`no step for ${job.kind} in the demo`, false);
  }

  private stepMatch(id: string): void {
    this.begin();
    const inv = this.load(id);
    if (inv.status !== "matching") return;
    const ext = inv.extraction ?? {};
    if (!ext.invoice) throw new Error("extraction has no invoice");
    const invoice = parseInvoice(ext.invoice);
    const ctx = buildContext(invoice, this.erp, (v) => this.prior(v, inv.received_at), inv.id);
    const result = match(invoice, ctx, ext.checks ?? null);
    if (suspiciousInstructions(invoice.notes, ...invoice.lines.map((l) => l.description)).length)
      result.flags.push("SUSPICIOUS_INSTRUCTIONS");
    this.begin();
    try {
      this.routeAfterMatch(inv.id, result, invoice.total, String(inv.version), inv.resolution !== null);
    } catch (e) {
      if (!(e instanceof Conflict)) throw e;
    }
  }

  private stepAgent(id: string): void {
    this.begin();
    const inv = this.load(id);
    if (inv.status !== "exception") return;
    const flagged = this.db.audit_log.filter((e) => e.invoice_id === id && e.action === "match.exceptions").map((e) => e.at as string);
    const lastFlag = flagged.length ? flagged.reduce((a, b) => (a > b ? a : b)) : null;
    if (lastFlag && this.db.agent_runs.some((r) => r.invoice_id === id && r.started_at > lastFlag)) return;
    const invoice = parseInvoice(inv.extraction.invoice);
    const m = parseMatch(inv.match);
    const history = inv.vendor_id ? this.prior(inv.vendor_id, inv.received_at) : [];
    const po = m.po_number ? this.erp.getPo(m.po_number) : null;
    const outcome = runAgent({
      invoiceId: inv.id,
      invoice,
      match: m,
      erp: this.erp,
      history,
      buyer: po ? ((po.buyer as string | undefined) ?? null) : null,
      drafts: [],
      coding: null,
      proposal: null,
    });
    this.begin();
    const proposal = { ...(outcome.proposal ?? {}), drafts: outcome.drafts, coding: outcome.coding };
    const resolution = (outcome.proposal?.resolution as string | undefined) ?? null;
    this.db.agent_runs.push({
      id: this.next("agent_runs"),
      invoice_id: inv.id,
      mode: outcome.mode,
      status: outcome.proposal ? "proposed" : "no_proposal",
      resolution,
      proposal: plain(proposal),
      trace: plain(outcome.trace),
      guard: plain(outcome.guard),
      usage: plain({ ...outcome.usage, note: outcome.note }),
      started_at: this.txNow,
      finished_at: this.txNow,
    });
    this.audit(`agent:${outcome.mode}`, "agent.proposed", inv.id, {
      resolution,
      guard: outcome.guard,
      tools: outcome.trace.filter((t) => t.type === "tool").map((t) => t.name),
    });
    this.notify("slack", inv.id, {
      channel: "#ap-team",
      text: `${inv.id} (${inv.vendor_name}): ${(inv.exceptions as string[]).join(", ")}. Suggested: ${resolution ?? "none"}. Needs a decision.`,
    });
  }

  private stepPost(id: string): void {
    this.begin();
    const inv = this.load(id);
    if (inv.status === "posted") return;
    if (inv.status === "approved") this.transition(id, "posting", "system:poster", "posting.started");
    else if (inv.status !== "posting" && inv.status !== "failed") return;
    const approvers = this.db.approvals
      .filter((a) => a.invoice_id === id && (a.kind === "payment" || a.kind === "coding") && a.status === "approved")
      .sort((a, b) => a.step - b.step)
      .map((a) => a.decided_by);
    const body = {
      invoice_id: inv.id,
      vendor_id: inv.vendor_id,
      invoice_number: inv.invoice_number,
      invoice_date: inv.invoice_date,
      due_date: inv.due_date ?? null,
      total: inv.total,
      currency: inv.currency,
      po_number: inv.po_number,
      gl_lines: inv.match?.coding ?? [],
      approved_by: approvers.length ? approvers : ["system:stp"],
    };
    let posted: Row;
    try {
      posted = this.erp.postInvoice(body, `ap-invoice:${inv.id}`, this.today(), `${usText(this.lastUs)}+00:00`);
    } catch (e) {
      if (e instanceof ErpError && !e.retryable) {
        this.begin();
        this.transition(id, "failed", "system:poster", "posting.failed", { error: e.message });
      }
      throw e;
    }
    this.begin();
    this.transition(
      id,
      "posted",
      "system:poster",
      "invoice.posted",
      { erpDocument: posted.erp_document, replayed: posted.replayed ?? false },
      { erp_document: posted.erp_document, posted_at: this.tick() },
    );
    if (!inv.straight_through)
      this.notify("slack", inv.id, {
        channel: "#ap-team",
        text: `${inv.id} posted to the ERP as ${posted.erp_document}; payment scheduled for ${posted.payment_scheduled_for ?? "None"}.`,
      });
  }

  private stepBankChange(job: Row): void {
    this.begin();
    const inv = this.load(job.invoice_id);
    const ext = inv.extraction?.invoice as Rec | undefined;
    if (!inv.vendor_id || !ext?.remit_account) throw new StepError("No vendor or remittance account to change", false);
    const body = {
      bank_name: (ext.remit_bank_name as string | null) || "unknown",
      bank_account: ext.remit_account,
      verified_by: (job.payload.verification as string | null) || "callback to contact on file",
      approved_by: job.payload.approvedBy ?? [],
      ticket: `${inv.id}-bank`,
    };
    this.erp.changeBank(inv.vendor_id, body, job.idempotency_key, this.today());
    this.begin();
    this.audit("system:erp", "vendor.bank_changed", inv.id, {
      vendor: inv.vendor_id,
      newAccountLast4: (ext.remit_account as string).slice(-4),
      approvedBy: body.approved_by,
    });
    this.requestRematch("system:erp", inv.id, "vendor bank details updated after verification");
  }

  private stepReceive(job: Row): void {
    const po = job.payload.po_number as string;
    for (const asn of this.erp.asnsFor(po))
      this.erp.postReceipt({ po_number: po, lines: asn.lines, asn_id: asn.asn_id }, `receipt:${asn.asn_id}`, this.today());
    this.begin();
    this.audit("system:erp", "receipt.posted", job.invoice_id, { po });
    this.requestRematch("system:erp", job.invoice_id, "in-transit goods received");
  }

  // ------------------------------------------------------------------ HTTP
  /** One request: the response body, or an HttpError with the status and body the API returns. */
  request(token: string | null, method: string, rawPath: string, body: unknown, idempotencyKey?: string): unknown {
    const url = new URL(rawPath, "http://api");
    const path = url.pathname;
    const qs = url.searchParams;
    if (path === "/api/auth/personas" && method === "GET") return Object.keys(PERSONAS).map(persona);
    if (path === "/api/auth/token" && method === "POST") {
      const u = (body as Rec | null)?.username;
      if (typeof u !== "string") throw invalid([["body", "username"], u === undefined ? "Field required" : "Input should be a valid string"]);
      if (!(u in PERSONAS)) throw new HttpError(401, { detail: "Unknown persona" });
      return { accessToken: `demo:${u}`, user: persona(u) };
    }
    const username = token?.startsWith("demo:") ? token.slice(5) : null;
    if (!token) throw new HttpError(401, { detail: "Missing bearer token" });
    if (!username || !(username in PERSONAS)) throw new HttpError(401, { detail: "Invalid or expired token" });
    const user: User = { username, roles: (PERSONAS[username] as { roles: string[] }).roles };
    this.begin();
    const out = this.route(user, method, path, qs, body, idempotencyKey);
    if (method === "POST") this.drain();
    return out;
  }

  private route(user: User, method: string, path: string, qs: URLSearchParams, body: unknown, key?: string): unknown {
    let m: RegExpExecArray | null;
    if (method === "GET") {
      if (path === "/api/auth/me") return persona(user.username);
      if (path === "/api/invoices") return this.listInvoices(qs);
      if ((m = /^\/api\/invoices\/([^/]+)$/.exec(path))) return this.getInvoice(decodeURIComponent(m[1] as string));
      if (path === "/api/approvals") return this.myApprovals(user, qs.get("all") === "true");
      if (path === "/api/audit") return this.auditLog(qs);
      if (path === "/api/audit/verify") return this.verify();
      if (path === "/api/policy")
        return {
          ...describePolicy(),
          chartOfAccounts: CHART_OF_ACCOUNTS,
          costCenters: COST_CENTERS,
          resolutions: RESOLUTION_HELP.map(([value, help]) => ({ value, help })),
        };
      if (path === "/api/dashboard") return this.dashboard();
      if (path === "/api/eval") return this.statics.eval;
      if (path === "/api/notifications") return this.notifications(Number(qs.get("limit") ?? 50));
      if (path === "/api/ops/jobs") return this.jobs(qs);
    }
    if (method === "POST") {
      if (path === "/api/invoices") {
        requireRole(user, "ap_clerk", "ap_manager");
        throw new HttpError(403, { detail: "Uploads are off in this demo, which runs in your browser on the seeded invoices" });
      }
      if ((m = /^\/api\/invoices\/([^/]+)\/resolve$/.exec(path))) return this.resolve(user, m[1] as string, body, key);
      if ((m = /^\/api\/invoices\/([^/]+)\/entry$/.exec(path))) return this.manualEntry(user, m[1] as string, body);
      if ((m = /^\/api\/invoices\/([^/]+)\/rematch$/.exec(path))) {
        requireRole(user, "ap_clerk", "ap_manager");
        try {
          return this.requestRematch(user.username, m[1] as string, "requested by AP");
        } catch (e) {
          throw http(e);
        }
      }
      if ((m = /^\/api\/invoices\/([^/]+)\/receive-shipment$/.exec(path))) {
        requireRole(user, "ap_clerk", "ap_manager", "buyer");
        const inv = this.load(m[1] as string);
        if (inv.status !== "on_hold" || !inv.po_number)
          throw new HttpError(409, { detail: "Only a held invoice with a PO can wait for a receipt" });
        this.enqueue("receive", inv.id, `receive:${inv.id}:v${inv.version}`, { po_number: inv.po_number });
        this.audit(user.username, "receipt.requested", inv.id, { po: inv.po_number });
        return { queued: true };
      }
      if ((m = /^\/api\/approvals\/(-?\d+)$/.exec(path))) return this.decide(user, Number(m[1]), body, key);
      if ((m = /^\/api\/ops\/jobs\/(\d+)\/retry$/.exec(path))) {
        requireRole(user, "admin");
        const job = this.db.jobs.find((j) => j.id === Number(m?.[1]));
        if (!job || !["dead", "failed"].includes(job.status))
          throw new HttpError(409, { detail: "Only dead or failed jobs can be retried" });
        Object.assign(job, { status: "queued", attempts: 0, run_after: this.txNow, last_error: null, finished_at: null });
        this.audit(user.username, "job.retried", job.invoice_id, { job: job.id });
        return { id: job.id, status: "queued" };
      }
    }
    throw new HttpError(404, { detail: "Not Found" });
  }

  // ------------------------------------------------------------------ reads
  private summary(r: Row): Rec {
    const pendingStep = this.db.approvals
      .filter((a) => a.invoice_id === r.id && a.status === "pending")
      .sort((a, b) => a.step - b.step)[0];
    const total = r.total === null || Dec.of(r.total).isZero() ? null : r.total;
    return {
      id: r.id,
      status: r.status,
      vendorId: r.vendor_id,
      vendorName: r.vendor_name,
      invoiceNumber: r.invoice_number,
      invoiceDate: r.invoice_date,
      total,
      currency: r.currency,
      poNumber: r.po_number,
      exceptions: [...r.exceptions],
      flags: [...r.flags],
      confidence: r.confidence,
      extractionMethod: r.extraction_method,
      resolution: r.resolution,
      holdReason: r.hold_reason,
      straightThrough: r.straight_through,
      receivedOn: r.received_on,
      receivedAt: iso(r.received_at),
      updatedAt: iso(r.updated_at),
      postedAt: iso(r.posted_at),
      erpDocument: r.erp_document,
      agentResolution: this.latestRun(r.id)?.resolution ?? null,
      pendingRole: pendingStep?.required_role ?? null,
    };
  }

  private listInvoices(qs: URLSearchParams): Rec {
    const statuses = qs.get("status")?.split(",") ?? null;
    const q = qs.get("q")?.toLowerCase() ?? null;
    const limit = limitParam(qs, "limit", 500, 500);
    const rows = this.db.invoices
      .filter((r) => !statuses || statuses.includes(r.status))
      .filter(
        (r) =>
          !q ||
          [r.id, r.vendor_name, r.invoice_number, r.po_number].some((v) => typeof v === "string" && v.toLowerCase().includes(q)),
      )
      .sort((a, b) => (a.received_at < b.received_at ? 1 : a.received_at > b.received_at ? -1 : 0))
      .slice(0, limit);
    const items = rows.map((r) => this.summary(r));
    return {
      items,
      columns: BOARD_COLUMNS.map(([key, statusList]) => ({
        key,
        statuses: statusList,
        count: items.filter((i) => statusList.includes(i.status as string)).length,
      })),
    };
  }

  private getInvoice(id: string): Rec {
    const row = this.inv.get(id);
    if (!row) throw new HttpError(404, { detail: "No such invoice" });
    const runs = this.db.agent_runs
      .filter((r) => r.invoice_id === id)
      .sort((a, b) => b.id - a.id)
      .slice(0, 5);
    const doc = this.db.documents.find((d) => d.id === row.document_id) as Row;
    const codes = row.exceptions as Code[];
    const allowed = codes.length ? [...allowedResolutions(codes)].sort() : [];
    return {
      ...this.summary(row),
      dueDate: row.due_date,
      document: { filename: doc.filename, sizeBytes: doc.size_bytes, hasText: doc.has_text, sha256: doc.sha256 },
      extraction: row.extraction,
      match: row.match,
      agentRuns: runs.map((r) => ({
        id: r.id,
        mode: r.mode,
        status: r.status,
        resolution: r.resolution,
        proposal: r.proposal,
        trace: r.trace,
        guard: r.guard,
        usage: r.usage,
        startedAt: iso(r.started_at),
        finishedAt: iso(r.finished_at),
      })),
      approvals: this.db.approvals
        .filter((a) => a.invoice_id === id)
        .sort((a, b) => a.step - b.step)
        .map(approvalOut),
      events: this.db.audit_log
        .filter((e) => e.invoice_id === id)
        .map((e) => ({ id: e.id, at: iso(e.at), actor: e.actor, action: e.action, details: JSON.parse(e.details) })),
      jobs: this.db.jobs
        .filter((j) => j.invoice_id === id)
        .map((j) => ({
          id: j.id,
          kind: j.kind,
          status: j.status,
          attempts: j.attempts,
          max_attempts: j.max_attempts,
          last_error: j.last_error,
          run_after: iso(j.run_after),
          finished_at: iso(j.finished_at),
        })),
      outbox: this.db.outbox
        .filter((o) => o.invoice_id === id)
        .map((o) => ({
          id: o.id,
          topic: o.topic,
          payload: o.payload,
          status: o.status,
          attempts: o.attempts,
          created_at: iso(o.created_at),
          sent_at: iso(o.sent_at),
        })),
      allowedResolutions: allowed.map((r) => ({ value: r, help: HELP[r] })),
      version: row.version,
    };
  }

  private myApprovals(user: User, all: boolean): Rec[] {
    const pending = this.db.approvals.filter((a) => a.status === "pending");
    return pending
      .filter((a) => all || user.roles.includes(a.required_role))
      .filter((a) => !pending.some((b) => b.invoice_id === a.invoice_id && b.kind === a.kind && b.step < a.step))
      .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id - b.id))
      .map((a) => {
        const i = this.inv.get(a.invoice_id) as Row;
        return {
          ...approvalOut(a),
          vendorName: i.vendor_name,
          total: i.total === null ? "None" : String(i.total),
          invoiceNumber: i.invoice_number,
          exceptions: [...i.exceptions],
          flags: [...i.flags],
          invoiceStatus: i.status,
          resolution: i.resolution,
          holdReason: i.hold_reason,
        };
      });
  }

  private auditLog(qs: URLSearchParams): Rec[] {
    const inv = qs.get("invoice_id");
    const actor = qs.get("actor");
    const before = qs.get("before");
    const limit = limitParam(qs, "limit", 200, 1000);
    const out: Rec[] = [];
    const log = this.db.audit_log;
    for (let i = log.length - 1; i >= 0 && out.length < limit; i--) {
      const r = log[i] as Row;
      if (inv !== null && r.invoice_id !== inv) continue;
      if (actor !== null && r.actor !== actor) continue;
      if (before !== null && !(r.id < Number(before))) continue;
      out.push({
        id: r.id,
        at: iso(r.at),
        actor: r.actor,
        action: r.action,
        invoiceId: r.invoice_id,
        details: JSON.parse(r.details),
        hash: r.hash,
      });
    }
    return out;
  }

  /** Recompute the hash chain, as VERIFY_SQL does. */
  verify(): Rec {
    let broken = 0;
    let firstBreak: number | null = null;
    let prev: string | null = null;
    for (const r of this.db.audit_log) {
      const expectedPrev = prev ?? "genesis";
      const prevBad = r.prev_hash !== expectedPrev;
      const h = sha256Hex(`${r.prev_hash}|${r.actor}|${r.action}|${r.invoice_id ?? ""}|${r.details}|${r.at}`);
      if (prevBad || h !== r.hash) broken += 1;
      if (prevBad && firstBreak === null) firstBreak = r.id;
      prev = r.hash;
    }
    const rows = this.db.audit_log.length;
    return { rows, broken, intact: broken === 0, firstBreak };
  }

  private dashboard(): Rec {
    const inv = this.db.invoices;
    const count = (xs: Row[], key: string) => {
      const out: Record<string, number> = {};
      for (const x of xs) out[x[key]] = (out[x[key]] ?? 0) + 1;
      return out;
    };
    const byStatus = count(inv, "status");
    const sum = (rows: Row[]) => rows.reduce((s, r) => (r.total === null ? s : s.add(Dec.of(r.total))), Dec.zero);
    const posted = inv.filter((r) => r.status === "posted");
    const open = inv.filter((r) => ["exception", "on_hold", "pending_approval"].includes(r.status));
    const stp = inv.filter((r) => r.straight_through).length;
    const groups = new Map<boolean, number[]>();
    for (const r of inv)
      if (r.posted_at) {
        const secs = (textUs(r.posted_at) - textUs(r.received_at)) / 1e6;
        groups.set(r.straight_through, [...(groups.get(r.straight_through) ?? []), secs]);
      }
    const pct = (xs: number[], p: number) => {
      const s = [...xs].sort((a, b) => a - b);
      const pos = p * (s.length - 1);
      const lo = Math.floor(pos);
      const a = s[lo] as number;
      const b = s[Math.min(lo + 1, s.length - 1)] as number;
      return a + (b - a) * (pos - lo);
    };
    const codes: Record<string, number> = {};
    for (const r of inv) for (const c of r.exceptions) codes[c] = (codes[c] ?? 0) + 1;
    const latest = new Map<string, Row>();
    for (const r of this.db.agent_runs) {
      const cur = latest.get(r.invoice_id);
      if (!cur || r.id > cur.id) latest.set(r.invoice_id, r);
    }
    const runs = [...latest.values()];
    const resolved = this.db.audit_log.filter((e) => e.action === "exception.resolved");
    const days = new Map<string, { received: number; posted: number }>();
    for (const r of inv) {
      const d = days.get(r.received_on) ?? { received: 0, posted: 0 };
      d.received += 1;
      if (r.status === "posted") d.posted += 1;
      days.set(r.received_on, d);
    }
    const decided = inv.length - ["received", "extracting", "matching"].reduce((s, k) => s + (byStatus[k] ?? 0), 0);
    return {
      byStatus,
      invoices: inv.length,
      straightThrough: stp,
      stpRate: decided ? pyRound4(stp / decided) : null,
      posted: posted.length,
      postedValue: posted.length ? sum(posted).toString() : "0",
      openValue: open.length ? sum(open).toString() : "0",
      cycleSeconds: [...groups].map(([st, xs]) => ({ straightThrough: st, p50: pct(xs, 0.5), p90: pct(xs, 0.9), count: xs.length })),
      exceptions: Object.entries(codes)
        .sort((a, b) => b[1] - a[1])
        .map(([code, n]) => ({ code, count: n })),
      agent: {
        runs: runs.length,
        llm: runs.filter((r) => r.mode === "llm").length,
        playbook: runs.filter((r) => r.mode === "playbook").length,
        guardOverrides: runs.filter((r) => r.guard?.overridden === true).length,
        decisions: resolved.length,
        acceptedAsProposed: resolved.filter((e) => JSON.parse(e.details).acceptedAgent === true).length,
      },
      jobs: count(this.db.jobs, "status"),
      outbox: count(this.db.outbox, "status"),
      pendingApprovals: count(
        this.db.approvals.filter((a) => a.status === "pending"),
        "required_role",
      ),
      daily: [...days]
        .sort((a, b) => (a[0] < b[0] ? -1 : 1))
        .map(([day, d]) => ({ day, received: d.received, posted: d.posted })),
      llmMode: "replay",
    };
  }

  private notifications(limit: number): Rec[] {
    return [...this.db.outbox]
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map((r) => ({
        id: r.id,
        topic: r.topic,
        invoiceId: r.invoice_id,
        payload: r.payload,
        status: r.status,
        attempts: r.attempts,
        createdAt: iso(r.created_at),
        sentAt: iso(r.sent_at),
      }));
  }

  private jobs(qs: URLSearchParams): Rec[] {
    const s = qs.get("status");
    const limit = limitParam(qs, "limit", 100, 500);
    return [...this.db.jobs]
      .filter((j) => s === null || j.status === s)
      .sort((a, b) => b.id - a.id)
      .slice(0, limit)
      .map((j) => ({
        id: j.id,
        kind: j.kind,
        invoice_id: j.invoice_id,
        status: j.status,
        attempts: j.attempts,
        max_attempts: j.max_attempts,
        last_error: j.last_error,
        run_after: iso(j.run_after),
        locked_by: j.locked_by,
        created_at: iso(j.created_at),
        finished_at: iso(j.finished_at),
      }));
  }

  // ------------------------------------------------------------------ decisions
  private idempotent(key: string | undefined, user: User, payload: Rec): Rec | null {
    if (!key) return null;
    const row = this.db.api_idempotency.find((r) => r.key === key);
    if (!row) return null;
    if (row.actor !== user.username || row.request_hash !== JSON.stringify(sortKeys(payload)))
      throw new HttpError(409, { detail: "Idempotency-Key reused with a different request" });
    return row.response;
  }
  private remember(key: string | undefined, user: User, payload: Rec, response: Rec): void {
    if (key && !this.db.api_idempotency.some((r) => r.key === key))
      this.db.api_idempotency.push({
        key,
        actor: user.username,
        request_hash: JSON.stringify(sortKeys(payload)),
        response: plain(response),
        created_at: this.txNow,
      });
  }

  private resolve(user: User, id: string, raw: unknown, key?: string): Rec {
    const b = (raw ?? {}) as Rec;
    const errors: [Loc, string][] = [];
    if (!("resolution" in b)) errors.push([["body", "resolution"], "Field required"]);
    else if (!RESOLUTIONS.includes(b.resolution as string))
      errors.push([
        ["body", "resolution"],
        `Input should be ${RESOLUTIONS.slice(0, -1)
          .map((r) => `'${r}'`)
          .join(", ")} or '${RESOLUTIONS.at(-1)}'`,
      ]);
    strField(errors, b, "comment", 2000, false);
    let email: Rec | null = null;
    if (b.email !== undefined && b.email !== null) {
      const e = b.email as Rec;
      for (const [k, max] of [
        ["to", 200],
        ["subject", 200],
        ["body", 6000],
      ] as const) {
        if (!(k in e)) errors.push([["body", "email", k], "Field required"]);
        else strField(errors, e, k, max, true, ["body", "email", k]);
      }
      email = e;
    }
    let coding: Rec[] | null = null;
    if (Array.isArray(b.coding) && b.coding.length) {
      coding = (b.coding as Rec[]).map((ln, i) => {
        for (const k of ["gl_account", "cost_center"])
          if (typeof ln[k] !== "string")
            errors.push([["body", "coding", i, k], k in ln ? "Input should be a valid string" : "Field required"]);
        const amount = Dec.parse(ln.amount as string);
        if (!amount) errors.push([["body", "coding", i, "amount"], "amount" in ln ? "Input should be a valid decimal" : "Field required"]);
        return { gl_account: ln.gl_account, cost_center: ln.cost_center, amount: amount?.toString(), memo: (ln.memo as string | undefined) ?? "" };
      });
    }
    if (errors.length) throw invalid(...errors);
    const payload: Rec = {
      path: `resolve/${id}`,
      resolution: b.resolution,
      comment: b.comment ?? null,
      email: email ? { to: email.to, subject: email.subject, body: email.body } : null,
      coding: Array.isArray(b.coding) ? coding ?? [] : null,
    };
    if (coding)
      for (const ln of coding)
        if (!((ln.gl_account as string) in CHART_OF_ACCOUNTS) || !((ln.cost_center as string) in COST_CENTERS))
          throw new HttpError(422, { detail: `Unknown GL account or cost center: ${ln.gl_account as string} / ${ln.cost_center as string}` });
    const seen = this.idempotent(key, user, payload);
    if (seen) return seen;
    if (email) {
      let inv: Row;
      try {
        inv = this.load(id);
      } catch (e) {
        throw http(e);
      }
      const allowedTo = new Set(["procurement@larkspur.example"]);
      for (const d of ((this.latestRun(inv.id)?.proposal?.drafts as Rec[] | undefined) ?? []))
        if (["vendor_contact_on_file", "buyer", "procurement"].includes(d.recipient as string)) allowedTo.add(d.to as string);
      if (!allowedTo.has(email.to as string))
        throw new HttpError(422, {
          detail: `Email can go only to ${[...allowedTo].sort().join(", ")} (the vendor contact on file or internal teams), never to an address printed on the invoice`,
        });
    }
    let out: Rec;
    try {
      out = this.resolveException(user, id, b.resolution as string, (b.comment as string | undefined) ?? null, email, coding);
    } catch (e) {
      throw http(e);
    }
    this.remember(key, user, payload, out);
    return out;
  }

  private decide(user: User, approvalId: number, raw: unknown, key?: string): Rec {
    const b = (raw ?? {}) as Rec;
    const errors: [Loc, string][] = [];
    if (!("decision" in b)) errors.push([["body", "decision"], "Field required"]);
    else if (b.decision !== "approve" && b.decision !== "reject")
      errors.push([["body", "decision"], "Input should be 'approve' or 'reject'"]);
    strField(errors, b, "comment", 2000, false);
    strField(errors, b, "verification", 500, false);
    if (errors.length) throw invalid(...errors);
    const payload = {
      path: `approvals/${approvalId}`,
      decision: b.decision,
      comment: b.comment ?? null,
      verification: b.verification ?? null,
    };
    const seen = this.idempotent(key, user, payload);
    if (seen) return seen;
    let out: Rec;
    try {
      out = this.approveStep(
        user,
        approvalId,
        b.decision === "approve",
        (b.comment as string | undefined) ?? null,
        (b.verification as string | undefined) ?? null,
      );
    } catch (e) {
      throw http(e);
    }
    this.remember(key, user, payload, out);
    return out;
  }

  private manualEntry(user: User, id: string, raw: unknown): Rec {
    requireRole(user, "ap_clerk", "ap_manager");
    const b = (raw ?? {}) as Rec;
    if (typeof b.invoice !== "object" || b.invoice === null || Array.isArray(b.invoice))
      throw invalid([["body", "invoice"], "invoice" in b ? "Input should be a valid dictionary" : "Field required"]);
    const v = validateInvoice(b.invoice);
    if (!v.invoice) throw new HttpError(422, { detail: v.errors });
    const invoice = v.invoice;
    const extraction = {
      method: "manual",
      invoice: invoiceJson(invoice),
      confidence: Object.fromEntries(
        ["vendor_name", "invoice_number", "invoice_date", "lines", "subtotal", "total", "remit_account"].map((k) => [k, 1.0]),
      ),
      overall: 1.0,
      checks: { totals_add_up: invoice.subtotal.add(invoice.tax).add(invoice.shipping).eq(invoice.total) },
      warnings: [],
    };
    let out: Rec;
    try {
      out = this.transition(
        id,
        "matching",
        user.username,
        "extraction.manual_entry",
        { fields: ["all"] },
        {
          extraction,
          extraction_method: "manual",
          confidence: 1.0,
          flags: [],
          vendor_name: invoice.vendor_name,
          invoice_number: invoice.invoice_number,
          invoice_date: invoice.invoice_date,
          due_date: invoice.due_date,
          total: invoice.total.toString(),
          po_number: normalizePo(invoice.po_reference),
        },
      );
    } catch (e) {
      throw http(e);
    }
    this.enqueue("match", id, `match:${id}:v${out.version as number}`);
    return out;
  }
}

// --------------------------------------------------------------------------- helpers
type Loc = (string | number)[];
function invalid(...errors: [Loc, string][]): HttpError {
  return new HttpError(422, { detail: "Request validation failed", errors: errors.map(([loc, msg]) => ({ loc, msg })) });
}
function strField(errors: [Loc, string][], o: Rec, k: string, max: number, required: boolean, loc: Loc = ["body", k]) {
  const v = o[k];
  if (v === undefined || (v === null && !required)) return;
  if (typeof v !== "string") errors.push([loc, "Input should be a valid string"]);
  else if ([...v].length > max) errors.push([loc, `String should have at most ${max} characters`]);
}
function has(user: User, ...roles: string[]): boolean {
  return roles.some((r) => user.roles.includes(r));
}
function requireRole(user: User, ...roles: string[]) {
  if (!has(user, ...roles)) throw forbid(`Requires one of: ${roles.join(", ")}`);
}
function approvalOut(a: Row): Rec {
  return {
    id: a.id,
    invoiceId: a.invoice_id,
    kind: a.kind,
    step: a.step,
    requiredRole: a.required_role,
    status: a.status,
    decidedBy: a.decided_by,
    decidedAt: iso(a.decided_at),
    comment: a.comment,
    createdAt: iso(a.created_at),
  };
}
function limitParam(qs: URLSearchParams, k: string, dflt: number, max: number): number {
  const v = qs.get(k);
  const n = v === null ? dflt : Number(v);
  if (!Number.isInteger(n) || n < 1 || n > max)
    throw invalid([["query", k], n < 1 ? "Input should be greater than or equal to 1" : `Input should be less than or equal to ${max}`]);
  return n;
}
function pyRound4(x: number): number {
  return pyRound(x, 4);
}
