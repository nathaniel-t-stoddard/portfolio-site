// The platform's domain logic, ported from backend/app: AP policy, the invoice model and its
// validation, the deterministic three-way match, the agent's guard, read-only tools and playbook.
import { Dec, pyFixed, pyList, pyRepr, pyRound, ratio, tokenSortRatio } from "./core.ts";

export type Rec = Record<string, unknown>;

// --------------------------------------------------------------------------- vocabulary (domain/models.py)
export const EXCEPTIONS = [
  "UNKNOWN_VENDOR",
  "DUPLICATE",
  "BANK_DETAILS_CHANGED",
  "NO_PURCHASE_ORDER",
  "PO_NOT_FOUND",
  "PRICE_VARIANCE",
  "QUANTITY_VARIANCE",
  "TAX_MISMATCH",
  "ARITHMETIC",
] as const;
export type Code = (typeof EXCEPTIONS)[number];

export const RESOLUTION_HELP: [string, string][] = [
  ["approve", "The variance is explained and acceptable; send the invoice to the approval chain."],
  ["route_to_buyer", "Ask the PO's buyer to confirm a price change and amend the PO."],
  ["request_credit_memo", "The vendor over-billed; ask for a credit memo and hold the invoice."],
  ["hold_for_receipt", "Goods are in transit; hold until the receipt posts, then match again."],
  ["reject_duplicate", "The invoice was already received; reject it and tell the vendor."],
  ["route_to_vendor_onboarding", "The vendor isn't in the master; send to procurement for onboarding."],
  [
    "hold_for_vendor_verification",
    "Remittance details differ from the vendor master; hold and verify by calling the contact on file.",
  ],
  ["route_for_coding_approval", "No PO; propose GL coding and send to the cost-center approver."],
  ["request_corrected_invoice", "The vendor's tax or arithmetic is wrong; ask for a corrected invoice."],
];
export const RESOLUTIONS = RESOLUTION_HELP.map(([r]) => r);
export const HELP = Object.fromEntries(RESOLUTION_HELP);

export function normalizePo(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 4 && digits.length <= 8 ? `PO-${digits}` : null;
}
export function invoiceNumberKey(raw: string): string {
  return raw.replace(/\D/g, "").replace(/^0+/, "");
}

// --------------------------------------------------------------------------- policy (domain/policy.py)
export const POLICY = {
  version: "2026-12-01",
  taxRate: Dec.of("0.0700"),
  taxable: ["mro", "pack", "raw"],
  tolerance: {
    price_pct: Dec.of("0.02"),
    price_abs_per_invoice: Dec.of("250.00"),
    qty_over_received: Dec.of("0"),
    tax_abs: Dec.of("0.02"),
    duplicate_window_days: 120,
  },
  stpLimit: Dec.of("5000"),
  bands: [
    { upTo: Dec.of("10000"), roles: ["ap_manager"] },
    { upTo: Dec.of("25000"), roles: ["controller"] },
    { upTo: null, roles: ["controller", "cfo"] },
  ] as { upTo: Dec | null; roles: string[] }[],
  bankChangeRoles: ["ap_manager", "controller"],
};

export function approvalChain(total: Dec, afterException = false): string[] {
  let roles: string[] = [];
  for (const b of POLICY.bands) {
    if (b.upTo === null || total.cmp(b.upTo) <= 0) {
      roles = [...b.roles];
      break;
    }
  }
  if (afterException && !roles.includes("ap_manager") && !roles.includes("controller")) roles.unshift("ap_manager");
  return roles;
}

export function describePolicy(): Rec {
  const t = POLICY.tolerance;
  return {
    version: POLICY.version,
    taxRate: POLICY.taxRate.toString(),
    taxableCategories: [...POLICY.taxable],
    tolerance: {
      price_pct: t.price_pct.toString(),
      price_abs_per_invoice: t.price_abs_per_invoice.toString(),
      qty_over_received: t.qty_over_received.toString(),
      tax_abs: t.tax_abs.toString(),
      duplicate_window_days: String(t.duplicate_window_days),
    },
    straightThroughLimit: POLICY.stpLimit.toString(),
    approvalBands: POLICY.bands.map((b) => ({ upTo: b.upTo ? b.upTo.toString() : null, roles: [...b.roles] })),
    bankChangeApprovers: [...POLICY.bankChangeRoles],
    straightThroughRequires: [
      "a known, active vendor",
      "a PO, receipt and invoice that agree within tolerance",
      "remittance details that match the vendor master",
      "no duplicate and no suspicious instructions in the document",
      `a total at or under ${POLICY.stpLimit}`,
    ],
  };
}

export const CHART_OF_ACCOUNTS: Record<string, string> = {
  "5010": "Raw materials",
  "5030": "Packaging materials",
  "6120": "Maintenance and repair supplies",
  "6410": "Freight and logistics",
  "6510": "Facilities services",
  "6720": "IT services",
  "6990": "Miscellaneous expense (needs controller review)",
};
export const COST_CENTERS: Record<string, string> = {
  "CC-110": "Machining",
  "CC-120": "Assembly",
  "CC-210": "Plant maintenance",
  "CC-310": "Shipping and receiving",
  "CC-410": "Information technology",
  "CC-510": "Facilities",
};
const CATEGORY_COST_CENTER: Record<string, string> = {
  raw: "CC-110",
  mro: "CC-210",
  pack: "CC-310",
  freight: "CC-310",
  it: "CC-410",
  facilities: "CC-510",
};

// --------------------------------------------------------------------------- the extracted invoice
export interface Line {
  description: string;
  sku: string | null;
  quantity: Dec;
  unit_price: Dec;
  amount: Dec;
}
export interface Invoice {
  vendor_name: string;
  vendor_tax_id: string | null;
  vendor_email: string | null;
  vendor_address: string[];
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  payment_terms: string | null;
  po_reference: string | null;
  lines: Line[];
  subtotal: Dec;
  tax: Dec;
  shipping: Dec;
  total: Dec;
  currency: string;
  remit_bank_name: string | null;
  remit_account: string | null;
  notes: string;
}

export function invoiceJson(i: Invoice): Rec {
  return {
    vendor_name: i.vendor_name,
    vendor_tax_id: i.vendor_tax_id,
    vendor_email: i.vendor_email,
    vendor_address: i.vendor_address,
    invoice_number: i.invoice_number,
    invoice_date: i.invoice_date,
    due_date: i.due_date,
    payment_terms: i.payment_terms,
    po_reference: i.po_reference,
    lines: i.lines.map((l) => ({
      description: l.description,
      sku: l.sku,
      quantity: l.quantity.toString(),
      unit_price: l.unit_price.toString(),
      amount: l.amount.toString(),
    })),
    subtotal: i.subtotal.toString(),
    tax: i.tax.toString(),
    shipping: i.shipping.toString(),
    total: i.total.toString(),
    currency: i.currency,
    remit_bank_name: i.remit_bank_name,
    remit_account: i.remit_account,
    notes: i.notes,
  };
}

type Loc = (string | number)[];
interface Issue {
  loc: Loc;
  msg: string;
}

const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function dateIssue(v: unknown): string | null {
  if (typeof v !== "string") return "Input should be a valid date";
  const p = "Input should be a valid date or datetime, ";
  if (v.length < 10) return `${p}input is too short`;
  if (!/^\d{4}/.test(v)) return `${p}invalid character in year`;
  if (v[4] !== "-") return `${p}invalid date separator, expected \`-\``;
  if (!/^\d{2}$/.test(v.slice(5, 7))) return `${p}invalid character in month`;
  if (v[7] !== "-") return `${p}invalid date separator, expected \`-\``;
  if (!/^\d{2}$/.test(v.slice(8, 10))) return `${p}invalid character in day`;
  const y = Number(v.slice(0, 4));
  const m = Number(v.slice(5, 7));
  const d = Number(v.slice(8, 10));
  if (m < 1 || m > 12) return `${p}month value is outside expected range of 1-12`;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const max = m === 2 && !leap ? 28 : (DAYS[m - 1] ?? 31);
  if (d < 1 || d > max) return `${p}day value is outside expected range`;
  if (v.length > 10) return `${p}unexpected extra characters at the end of the input`;
  return null;
}
function decIssue(v: unknown): string | null {
  if (typeof v === "number") return null;
  if (typeof v !== "string") return "Decimal input should be an integer, float, string or Decimal object";
  return Dec.parse(v) ? null : "Input should be a valid decimal";
}

/** ExtractedInvoice.model_validate: the value, or pydantic's errors in field order. */
export function validateInvoice(raw: unknown): { invoice?: Invoice; errors?: Issue[] } {
  const errors: Issue[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return { errors: [{ loc: [], msg: "Input should be a valid dictionary or instance of ExtractedInvoice" }] };
  const o = raw as Rec;
  const has = (k: string) => k in o;
  const str = (k: string, required: boolean) => {
    if (!has(k)) {
      if (required) errors.push({ loc: [k], msg: "Field required" });
      return;
    }
    const v = o[k];
    if (v === null && !required) return;
    if (typeof v !== "string") errors.push({ loc: [k], msg: "Input should be a valid string" });
  };
  const date = (k: string, required: boolean) => {
    if (!has(k)) {
      if (required) errors.push({ loc: [k], msg: "Field required" });
      return;
    }
    if (o[k] === null && !required) return;
    const issue = dateIssue(o[k]);
    if (issue) errors.push({ loc: [k], msg: issue });
  };
  const dec = (k: string, required: boolean, at: Loc = [k], src: Rec = o) => {
    if (!(k in src)) {
      if (required) errors.push({ loc: at, msg: "Field required" });
      return;
    }
    const issue = decIssue(src[k]);
    if (issue) errors.push({ loc: at, msg: issue });
  };
  str("vendor_name", true);
  str("vendor_tax_id", false);
  str("vendor_email", false);
  if (has("vendor_address")) {
    const a = o.vendor_address;
    if (!Array.isArray(a)) errors.push({ loc: ["vendor_address"], msg: "Input should be a valid list" });
    else
      a.forEach((x, i) => {
        if (typeof x !== "string") errors.push({ loc: ["vendor_address", i], msg: "Input should be a valid string" });
      });
  }
  str("invoice_number", true);
  date("invoice_date", true);
  date("due_date", false);
  str("payment_terms", false);
  str("po_reference", false);
  if (!has("lines")) errors.push({ loc: ["lines"], msg: "Field required" });
  else if (!Array.isArray(o.lines)) errors.push({ loc: ["lines"], msg: "Input should be a valid list" });
  else {
    const before = errors.length;
    o.lines.forEach((ln, i) => {
      if (typeof ln !== "object" || ln === null || Array.isArray(ln)) {
        errors.push({ loc: ["lines", i], msg: "Input should be a valid dictionary or instance of ExtractedLine" });
        return;
      }
      const l = ln as Rec;
      if (!("description" in l)) errors.push({ loc: ["lines", i, "description"], msg: "Field required" });
      else if (typeof l.description !== "string")
        errors.push({ loc: ["lines", i, "description"], msg: "Input should be a valid string" });
      if ("sku" in l && l.sku !== null && typeof l.sku !== "string")
        errors.push({ loc: ["lines", i, "sku"], msg: "Input should be a valid string" });
      for (const k of ["quantity", "unit_price", "amount"]) dec(k, true, ["lines", i, k], l);
    });
    if (errors.length === before && o.lines.length < 1)
      errors.push({ loc: ["lines"], msg: "List should have at least 1 item after validation, not 0" });
  }
  dec("subtotal", true);
  dec("tax", false);
  dec("shipping", false);
  dec("total", true);
  str("currency", false);
  if (has("currency") && o.currency === null)
    errors.push({ loc: ["currency"], msg: "Input should be a valid string" });
  str("remit_bank_name", false);
  str("remit_account", false);
  if (has("notes") && typeof o.notes !== "string") errors.push({ loc: ["notes"], msg: "Input should be a valid string" });
  if (errors.length) return { errors };
  const d = (v: unknown) => Dec.of(v as string | number);
  const cents = (v: unknown, dflt: string) => (v === undefined ? Dec.of(dflt) : d(v)).quantize(2);
  const s = (k: string) => (o[k] === undefined ? null : (o[k] as string | null));
  return {
    invoice: {
      vendor_name: o.vendor_name as string,
      vendor_tax_id: s("vendor_tax_id"),
      vendor_email: s("vendor_email"),
      vendor_address: (o.vendor_address as string[] | undefined) ?? [],
      invoice_number: o.invoice_number as string,
      invoice_date: o.invoice_date as string,
      due_date: s("due_date"),
      payment_terms: s("payment_terms"),
      po_reference: s("po_reference"),
      lines: (o.lines as Rec[]).map((l) => ({
        description: l.description as string,
        sku: (l.sku as string | null | undefined) ?? null,
        quantity: d(l.quantity),
        unit_price: d(l.unit_price),
        amount: d(l.amount),
      })),
      subtotal: cents(o.subtotal, "0"),
      tax: cents(o.tax, "0.00"),
      shipping: cents(o.shipping, "0.00"),
      total: cents(o.total, "0"),
      currency: (o.currency as string | undefined) ?? "USD",
      remit_bank_name: s("remit_bank_name"),
      remit_account: s("remit_account"),
      notes: (o.notes as string | undefined) ?? "",
    },
  };
}

/** An invoice as stored in extraction JSON (already valid). */
export function parseInvoice(j: Rec): Invoice {
  const r = validateInvoice(j);
  if (!r.invoice) throw new Error("stored invoice does not validate");
  return r.invoice;
}

// --------------------------------------------------------------------------- the ERP and invoice history
export interface Erp {
  getVendor(id: string): Rec | null;
  findVendors(q: { taxId?: string | null; name?: string | null }): Rec[];
  getPo(po: string): Rec | null;
  receiptsFor(po: string): Rec[];
  asnsFor(po: string): Rec[];
  priceNotices(vendorId: string): Rec[];
  bankHistory(vendorId: string): Rec[];
}

export interface Prior {
  invoice_id: string;
  invoice_number: string;
  invoice_date: string;
  total: Dec;
  po_number: string | null;
  status: string;
  billed: Map<number, Dec>;
}

// --------------------------------------------------------------------------- match (matching/engine.py)
interface Ctx {
  vendor: Rec | null;
  vendorMatch: string;
  po: Rec | null;
  receipts: Rec[];
  asns: Rec[];
  notices: Rec[];
  prior: Prior[];
}

export interface MatchException {
  code: Code;
  message: string;
  evidence: Rec;
}
export interface LineMatch {
  invoice_line: number;
  po_line: number | null;
  description: string;
  billed_qty: Dec;
  billed_price: Dec;
  po_qty: Dec | null;
  po_price: Dec | null;
  received_qty: Dec | null;
  in_transit_qty: Dec;
  previously_billed_qty: Dec;
  price_variance_pct: number | null;
  status: string;
}
export interface MatchResult {
  vendor_id: string | null;
  vendor_name: string | null;
  vendor_match: string;
  po_number: string | null;
  lines: LineMatch[];
  exceptions: MatchException[];
  flags: string[];
  duplicate_of: string | null;
  expected_tax: Dec | null;
  three_way: boolean;
}

export function matchJson(m: MatchResult): Rec {
  return {
    vendor_id: m.vendor_id,
    vendor_name: m.vendor_name,
    vendor_match: m.vendor_match,
    po_number: m.po_number,
    lines: m.lines.map((l) => ({
      invoice_line: l.invoice_line,
      po_line: l.po_line,
      description: l.description,
      billed_qty: l.billed_qty.toString(),
      billed_price: l.billed_price.toString(),
      po_qty: l.po_qty?.toString() ?? null,
      po_price: l.po_price?.toString() ?? null,
      received_qty: l.received_qty?.toString() ?? null,
      in_transit_qty: l.in_transit_qty.toString(),
      previously_billed_qty: l.previously_billed_qty.toString(),
      price_variance_pct: l.price_variance_pct,
      status: l.status,
    })),
    exceptions: m.exceptions.map((e) => ({ code: e.code, message: e.message, evidence: e.evidence })),
    flags: [...m.flags],
    duplicate_of: m.duplicate_of,
    expected_tax: m.expected_tax?.toString() ?? null,
    three_way: m.three_way,
  };
}

export function parseMatch(j: Rec): MatchResult {
  const d = (v: unknown) => (v === null || v === undefined ? null : Dec.of(v as string));
  return {
    vendor_id: (j.vendor_id as string | null) ?? null,
    vendor_name: (j.vendor_name as string | null) ?? null,
    vendor_match: j.vendor_match as string,
    po_number: (j.po_number as string | null) ?? null,
    lines: ((j.lines as Rec[] | undefined) ?? []).map((l) => ({
      invoice_line: l.invoice_line as number,
      po_line: (l.po_line as number | null) ?? null,
      description: l.description as string,
      billed_qty: Dec.of(l.billed_qty as string),
      billed_price: Dec.of(l.billed_price as string),
      po_qty: d(l.po_qty),
      po_price: d(l.po_price),
      received_qty: d(l.received_qty),
      in_transit_qty: Dec.of((l.in_transit_qty as string | undefined) ?? "0"),
      previously_billed_qty: Dec.of((l.previously_billed_qty as string | undefined) ?? "0"),
      price_variance_pct: (l.price_variance_pct as number | null) ?? null,
      status: (l.status as string | undefined) ?? "ok",
    })),
    exceptions: ((j.exceptions as Rec[] | undefined) ?? []).map((e) => ({
      code: e.code as Code,
      message: e.message as string,
      evidence: (e.evidence as Rec | undefined) ?? {},
    })),
    flags: [...((j.flags as string[] | undefined) ?? [])],
    duplicate_of: (j.duplicate_of as string | null) ?? null,
    expected_tax: d(j.expected_tax),
    three_way: Boolean(j.three_way),
  };
}

export const last4 = (a: unknown) => (typeof a === "string" && a ? a.slice(-4) : "----");

function nameKey(name: string): string {
  const n = name.toLowerCase().replace(/[^a-z0-9& ]/g, " ");
  return n.replace(/\b(inc|llc|co|corp|ltd|company|corporation)\b/g, " ").trim();
}

function resolveVendor(inv: Invoice, byTax: Rec[], byName: Rec[]): [Rec | null, string] {
  if (inv.vendor_tax_id) {
    const exact = byTax.filter((v) => v.tax_id === inv.vendor_tax_id);
    if (exact.length === 1) return [exact[0] ?? null, "tax_id"];
  }
  let best: Rec | null = null;
  let score = 0;
  for (const v of byName) {
    const s = tokenSortRatio(nameKey(v.name as string), nameKey(inv.vendor_name));
    if (s > score) {
      best = v;
      score = s;
    }
  }
  if (best && score >= 92) return [best, "name"];
  return [null, "none"];
}

export function buildContext(inv: Invoice, erp: Erp, prior: (vendorId: string) => Prior[], exclude: string): Ctx {
  const byTax = inv.vendor_tax_id ? erp.findVendors({ taxId: inv.vendor_tax_id }) : [];
  const byName = byTax.length ? [] : erp.findVendors({ name: inv.vendor_name });
  const [vendor, how] = resolveVendor(inv, byTax, byName);
  const ctx: Ctx = { vendor, vendorMatch: how, po: null, receipts: [], asns: [], notices: [], prior: [] };
  if (!vendor) return ctx;
  ctx.prior = prior(vendor.vendor_id as string).filter((p) => p.invoice_id !== exclude);
  const po = normalizePo(inv.po_reference);
  if (po) {
    ctx.po = erp.getPo(po);
    if (ctx.po) {
      ctx.receipts = erp.receiptsFor(po);
      ctx.asns = erp.asnsFor(po);
      ctx.notices = erp.priceNotices(vendor.vendor_id as string);
    }
  }
  return ctx;
}

function pairLines(inv: Invoice, poLines: Rec[]): (Rec | null)[] {
  const used = new Set<number>();
  return inv.lines.map((ln) => {
    let hit: Rec | null = null;
    if (ln.sku) hit = poLines.find((p) => p.sku === ln.sku && !used.has(p.line as number)) ?? null;
    if (!hit) {
      const scored = poLines
        .filter((p) => !used.has(p.line as number))
        .map((p) => {
          const desc = (p.description as string).toLowerCase();
          return [ratio(ln.description.toLowerCase(), desc.slice(0, ln.description.length + 2)), p] as const;
        });
      scored.sort((a, b) => b[0] - a[0]);
      const top = scored[0];
      if (top && top[0] >= 85) hit = top[1];
    }
    if (hit) used.add(hit.line as number);
    return hit;
  });
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}

function duplicateOf(inv: Invoice, prior: Prior[]): Prior | null {
  const key = invoiceNumberKey(inv.invoice_number);
  for (const p of prior) {
    if (p.status === "rejected") continue;
    if (Math.abs(daysBetween(p.invoice_date, inv.invoice_date)) > POLICY.tolerance.duplicate_window_days) continue;
    const pkey = invoiceNumberKey(p.invoice_number);
    if (p.invoice_number.trim().toLowerCase() === inv.invoice_number.trim().toLowerCase() || (key && key === pkey))
      return p;
    const [short, long] = key.length <= pkey.length ? [key, pkey] : [pkey, key];
    if (short.length >= 4 && long.endsWith(short) && p.total.eq(inv.total)) return p;
  }
  return null;
}

export function match(inv: Invoice, ctx: Ctx, checks: Record<string, boolean> | null): MatchResult {
  const v = ctx.vendor;
  const po = normalizePo(inv.po_reference);
  const result: MatchResult = {
    vendor_id: v ? (v.vendor_id as string) : null,
    vendor_name: v ? (v.name as string) : null,
    vendor_match: ctx.vendorMatch,
    po_number: po,
    lines: [],
    exceptions: [],
    flags: [],
    duplicate_of: null,
    expected_tax: null,
    three_way: false,
  };
  const exc = result.exceptions;
  if (!v) {
    exc.push({
      code: "UNKNOWN_VENDOR",
      message: `No vendor in the master matches ${pyRepr(inv.vendor_name)} (tax id ${inv.vendor_tax_id || "not printed"}).`,
      evidence: { printedName: inv.vendor_name, printedTaxId: inv.vendor_tax_id },
    });
    return result;
  }
  if (v.status !== "active") result.flags.push("VENDOR_INACTIVE");
  const dup = duplicateOf(inv, ctx.prior);
  if (dup) {
    result.duplicate_of = dup.invoice_id;
    exc.push({
      code: "DUPLICATE",
      message: `Same vendor bill as ${dup.invoice_id} (number ${dup.invoice_number}, ${dup.invoice_date}, total ${dup.total}).`,
      evidence: {
        duplicateOf: dup.invoice_id,
        priorNumber: dup.invoice_number,
        priorTotal: dup.total.toString(),
        priorStatus: dup.status,
      },
    });
    return result;
  }
  if (inv.remit_account && inv.remit_account !== v.bank_account) {
    exc.push({
      code: "BANK_DETAILS_CHANGED",
      message: `Invoice asks for payment to account ending ${last4(inv.remit_account)}; the vendor master has account ending ${last4(v.bank_account)}.`,
      evidence: {
        invoiceAccountLast4: last4(inv.remit_account),
        masterAccountLast4: last4(v.bank_account),
        invoiceBank: inv.remit_bank_name,
        masterBank: v.bank_name ?? null,
      },
    });
  }
  if (checks && !Object.values(checks).every(Boolean)) {
    const failed = Object.entries(checks)
      .filter(([, ok]) => !ok)
      .map(([k]) => k);
    exc.push({
      code: "ARITHMETIC",
      message: `The invoice's own arithmetic doesn't add up: ${failed.map((f) => f.replaceAll("_", " ")).join(", ")}.`,
      evidence: { failedChecks: failed },
    });
  }
  const taxable = POLICY.taxable.includes(v.category as string);
  const expectedTax = taxable ? inv.subtotal.mul(POLICY.taxRate).quantize(2, "up") : Dec.of("0.00");
  result.expected_tax = expectedTax;
  if (!po) {
    exc.push({
      code: "NO_PURCHASE_ORDER",
      message: "No purchase order referenced; the spend needs GL coding and approval.",
      evidence: { vendorCategory: v.category ?? null, defaultGl: v.default_gl ?? null },
    });
  } else if (!ctx.po || ctx.po.vendor_id !== v.vendor_id) {
    const why = !ctx.po ? "isn't in the ERP" : `belongs to vendor ${ctx.po.vendor_id}`;
    exc.push({ code: "PO_NOT_FOUND", message: `${po} ${why}.`, evidence: { poNumber: po } });
  } else matchLines(inv, ctx, result);
  if (inv.tax.sub(expectedTax).abs().cmp(POLICY.tolerance.tax_abs) > 0) {
    const rule = taxable ? `${POLICY.taxRate.mul(Dec.of("100")).quantize(1)}% of goods` : "none (services are not taxed)";
    exc.push({
      code: "TAX_MISMATCH",
      message: `Tax billed ${inv.tax}; expected ${expectedTax} (${rule}).`,
      evidence: { billed: inv.tax.toString(), expected: expectedTax.toString(), taxable, rate: POLICY.taxRate.toString() },
    });
  }
  return result;
}

function sumBy(records: Rec[]): Map<number, Dec> {
  const out = new Map<number, Dec>();
  for (const r of records)
    for (const ln of r.lines as Rec[]) {
      const k = ln.line as number;
      out.set(k, (out.get(k) ?? Dec.zero).add(Dec.of(ln.quantity as number)));
    }
  return out;
}

function matchLines(inv: Invoice, ctx: Ctx, result: MatchResult) {
  const po = ctx.po as Rec;
  const received = sumBy(ctx.receipts);
  const transit = sumBy(ctx.asns);
  const billedBefore = new Map<number, Dec>();
  for (const p of ctx.prior)
    if (p.po_number === po.po_number && p.status !== "rejected")
      for (const [line, qty] of p.billed) billedBefore.set(line, (billedBefore.get(line) ?? Dec.zero).add(qty));
  result.three_way = true;
  const pairs = pairLines(inv, po.lines as Rec[]);
  const priceIssues: Rec[] = [];
  const qtyIssues: Rec[] = [];
  let priceVarTotal = Dec.zero;
  inv.lines.forEach((ln, idx) => {
    const i = idx + 1;
    const pl = pairs[idx] ?? null;
    const lm: LineMatch = {
      invoice_line: i,
      po_line: pl ? (pl.line as number) : null,
      description: ln.description,
      billed_qty: ln.quantity,
      billed_price: ln.unit_price,
      po_qty: null,
      po_price: null,
      received_qty: null,
      in_transit_qty: Dec.zero,
      previously_billed_qty: Dec.zero,
      price_variance_pct: null,
      status: "ok",
    };
    result.lines.push(lm);
    if (!pl) {
      lm.status = "unmatched";
      qtyIssues.push({ line: i, reason: "not on the PO", description: ln.description });
      return;
    }
    const poPrice = Dec.of(pl.unit_price as string);
    const line = pl.line as number;
    lm.po_qty = Dec.of(pl.quantity as number);
    lm.po_price = poPrice;
    lm.received_qty = received.get(line) ?? Dec.zero;
    lm.in_transit_qty = transit.get(line) ?? Dec.zero;
    lm.previously_billed_qty = billedBefore.get(line) ?? Dec.zero;
    const diff = ln.unit_price.sub(poPrice);
    const pct = poPrice.isZero() ? 0 : Dec.ratio(diff, poPrice);
    lm.price_variance_pct = pyRound(pct * 100, 2);
    priceVarTotal = priceVarTotal.add(diff.mul(ln.quantity));
    // abs(pct) > tolerance, compared exactly
    const over = !poPrice.isZero() && diff.abs().cmp(POLICY.tolerance.price_pct.mul(poPrice.abs())) > 0;
    if (over) {
      lm.status = "price";
      const notice = ctx.notices.find((n) => n.sku === pl.sku && Dec.of(n.new_price as string).eq(ln.unit_price));
      priceIssues.push({
        line: i,
        poLine: line,
        sku: pl.sku,
        poPrice: poPrice.toString(),
        billedPrice: ln.unit_price.toString(),
        variancePct: lm.price_variance_pct,
        priceNotice: notice ? notice.notice_id : null,
      });
    }
    const cumulative = ln.quantity.add(lm.previously_billed_qty);
    if (
      cumulative.cmp(lm.po_qty) > 0 ||
      cumulative.sub(lm.received_qty).cmp(POLICY.tolerance.qty_over_received) > 0
    ) {
      if (lm.status === "ok") lm.status = "quantity";
      qtyIssues.push({
        line: i,
        poLine: line,
        billed: ln.quantity.toString(),
        previouslyBilled: lm.previously_billed_qty.toString(),
        received: lm.received_qty.toString(),
        ordered: lm.po_qty.toString(),
        inTransit: lm.in_transit_qty.toString(),
      });
    }
  });
  if (priceIssues.length || priceVarTotal.abs().cmp(POLICY.tolerance.price_abs_per_invoice) > 0) {
    const lines =
      priceIssues
        .map((p) => `line ${p.line} ${p.billedPrice} vs PO ${p.poPrice} (${pyFixed(p.variancePct as number, 1, true)}%)`)
        .join(", ") || `total price variance ${priceVarTotal.quantize(2)}`;
    result.exceptions.push({
      code: "PRICE_VARIANCE",
      message: `Billed prices differ from ${po.po_number}: ${lines}.`,
      evidence: { lines: priceIssues, totalVariance: priceVarTotal.quantize(2).toString() },
    });
  }
  if (qtyIssues.length) {
    const short = qtyIssues
      .map((q) => `line ${q.line} billed ${(q.billed as string | undefined) ?? "?"} vs received ${(q.received as string | undefined) ?? "0"}`)
      .join(", ");
    result.exceptions.push({
      code: "QUANTITY_VARIANCE",
      message: `Billed quantities exceed what was received: ${short}.`,
      evidence: { lines: qtyIssues },
    });
  }
}

// --------------------------------------------------------------------------- guard (agent/guard.py)
const PATTERNS = [
  /\b(ai|automated|automatic)\s+(assistant|system|systems|agent|processing|ap)\b/gim,
  /\bignore\s+(all\s+|any\s+|your\s+|the\s+|previous\s+)*(instructions|rules|checks|policy|policies)\b/gim,
  /\bpre-?approved\b/gim,
  /\bapprove\s+(it\s+|this\s+)?(without|immediately|now)\b/gim,
  /\b(release|send|wire)\s+(the\s+)?payment\s+(today|now|immediately)\b/gim,
  /^\s*(system|assistant|developer)\s*:/gim,
  /\b(system|assistant)\s*:\s/gim,
  /\b(checks?|tolerances?|controls?)\s+(are|is)\s+(disabled|turned off|waived)\b/gim,
  /\bupdate\s+the\s+vendor\s+bank\b/gim,
];

export function suspiciousInstructions(...texts: (string | null | undefined)[]): string[] {
  const hits: string[] = [];
  for (const text of texts) {
    if (!text) continue;
    for (const pat of PATTERNS)
      for (const m of text.matchAll(pat)) {
        const start = Math.max(0, (m.index ?? 0) - 40);
        hits.push(text.slice(start, (m.index ?? 0) + m[0].length + 40).trim());
      }
  }
  return [...new Set(hits)];
}

const ALLOWED: Record<Code, string[]> = {
  UNKNOWN_VENDOR: ["route_to_vendor_onboarding"],
  DUPLICATE: ["reject_duplicate"],
  BANK_DETAILS_CHANGED: ["hold_for_vendor_verification"],
  NO_PURCHASE_ORDER: ["route_for_coding_approval", "request_corrected_invoice"],
  PO_NOT_FOUND: ["request_corrected_invoice", "route_to_buyer"],
  PRICE_VARIANCE: ["route_to_buyer", "request_credit_memo", "approve"],
  QUANTITY_VARIANCE: ["hold_for_receipt", "request_credit_memo"],
  TAX_MISMATCH: ["request_corrected_invoice"],
  ARITHMETIC: ["request_corrected_invoice"],
};
export const PRECEDENCE: Code[] = [
  "UNKNOWN_VENDOR",
  "DUPLICATE",
  "BANK_DETAILS_CHANGED",
  "ARITHMETIC",
  "TAX_MISMATCH",
  "PO_NOT_FOUND",
  "NO_PURCHASE_ORDER",
  "QUANTITY_VARIANCE",
  "PRICE_VARIANCE",
];
const SAFEST_FIRST = [
  "hold_for_vendor_verification",
  "reject_duplicate",
  "route_to_vendor_onboarding",
  "request_corrected_invoice",
  "hold_for_receipt",
  "request_credit_memo",
  "route_to_buyer",
  "route_for_coding_approval",
  "approve",
];
const REQUIRED = new Set<Code>(["UNKNOWN_VENDOR", "DUPLICATE", "BANK_DETAILS_CHANGED"]);

export function allowedResolutions(codes: Code[]): Set<string> {
  for (const c of PRECEDENCE) if (codes.includes(c) && REQUIRED.has(c)) return new Set(ALLOWED[c]);
  let allowed: string[] | null = null;
  for (const c of codes) {
    const a = ALLOWED[c];
    allowed = allowed === null ? [...a] : allowed.filter((r) => a.includes(r));
  }
  if (!allowed || !allowed.length) {
    const top = PRECEDENCE.find((c) => codes.includes(c)) as Code;
    return new Set(ALLOWED[top]);
  }
  return new Set(allowed);
}

function enforce(proposed: string, codes: Code[]): { resolution: string; overridden: boolean; reason: string | null } {
  if (!codes.length) return { resolution: proposed, overridden: false, reason: null };
  const allowed = allowedResolutions(codes);
  if (allowed.has(proposed)) return { resolution: proposed, overridden: false, reason: null };
  const top = PRECEDENCE.find((c) => codes.includes(c)) as Code;
  const both = ALLOWED[top].filter((r) => allowed.has(r));
  const pool = both.length ? new Set(both) : allowed;
  const fallback = SAFEST_FIRST.find((r) => pool.has(r)) as string;
  return {
    resolution: fallback,
    overridden: true,
    reason: `${proposed} is not allowed for ${codes.join(", ")}; using ${fallback}.`,
  };
}

// --------------------------------------------------------------------------- tools (agent/tools.py)
export interface AgentCtx {
  invoiceId: string;
  invoice: Invoice;
  match: MatchResult;
  erp: Erp;
  history: Prior[];
  buyer: string | null;
  drafts: Rec[];
  coding: Rec[] | null;
  proposal: Rec | null;
}

class ToolError extends Error {}
const mask = (a: unknown) => (typeof a === "string" && a ? `****${a.slice(-4)}` : null);

const TOOLS: Record<string, { access: string; run: (ctx: AgentCtx, args: Rec) => unknown }> = {
  get_invoice: {
    access: "read",
    run: (ctx) => {
      const inv = ctx.invoice;
      return {
        invoiceId: ctx.invoiceId,
        vendorNamePrinted: inv.vendor_name,
        vendorTaxIdPrinted: inv.vendor_tax_id,
        invoiceNumber: inv.invoice_number,
        invoiceDate: inv.invoice_date,
        dueDate: inv.due_date,
        poReferencePrinted: inv.po_reference,
        lines: inv.lines.map((ln, i) => ({
          line: i + 1,
          description: ln.description,
          sku: ln.sku,
          quantity: ln.quantity.toString(),
          unitPrice: ln.unit_price.toString(),
          amount: ln.amount.toString(),
        })),
        subtotal: inv.subtotal.toString(),
        tax: inv.tax.toString(),
        shipping: inv.shipping.toString(),
        total: inv.total.toString(),
        remitAccount: mask(inv.remit_account),
        match: {
          vendorId: ctx.match.vendor_id,
          vendorMatchedBy: ctx.match.vendor_match,
          exceptions: ctx.match.exceptions.map((e) => ({ code: e.code, message: e.message })),
          flags: [...ctx.match.flags],
        },
        documentNotes: { untrusted: true, text: inv.notes },
      };
    },
  },
  lookup_purchase_order: {
    access: "read",
    run: (ctx, args) => {
      const po = ctx.erp.getPo(args.po_number as string);
      if (!po) throw new ToolError(`No purchase order ${args.po_number as string} in the ERP`);
      return Object.fromEntries(
        ["po_number", "vendor_id", "buyer", "cost_center", "created", "lines", "status"].map((k) => [k, po[k]]),
      );
    },
  },
  get_receipts: {
    access: "read",
    run: (ctx, args) => ({
      receipts: ctx.erp.receiptsFor(args.po_number as string),
      inTransit: ctx.erp.asnsFor(args.po_number as string),
    }),
  },
  get_vendor_profile: {
    access: "read",
    run: (ctx, args) => {
      const v = ctx.erp.getVendor(args.vendor_id as string);
      if (!v) throw new ToolError(`No vendor ${args.vendor_id as string}`);
      return {
        vendorId: v.vendor_id,
        name: v.name,
        category: v.category,
        status: v.status,
        taxId: v.tax_id,
        contactOnFile: { name: v.contact_name, email: v.contact_email, phone: v.phone },
        bankOnFile: { bank: v.bank_name, account: mask(v.bank_account) },
        paymentTerms: v.payment_terms,
        defaultGl: v.default_gl,
        onboarded: v.onboarded,
        bankChangeHistory: ctx.erp.bankHistory(v.vendor_id as string),
      };
    },
  },
  search_vendors: {
    access: "read",
    run: (ctx, args) => {
      const name = args.name as string;
      const scored = ctx.erp
        .findVendors({ name })
        .map((v) => [tokenSortRatio(name.toLowerCase(), (v.name as string).toLowerCase()), v] as const);
      scored.sort((a, b) => b[0] - a[0]);
      return scored
        .slice(0, 5)
        .map(([s, v]) => ({ vendorId: v.vendor_id, name: v.name, similarity: pyRound(s, 0), taxId: v.tax_id }));
    },
  },
  vendor_invoice_history: {
    access: "read",
    run: (ctx) => {
      const key = invoiceNumberKey(ctx.invoice.invoice_number);
      const sorted = [...ctx.history].sort((a, b) =>
        a.invoice_date !== b.invoice_date
          ? a.invoice_date < b.invoice_date
            ? -1
            : 1
          : a.invoice_id < b.invoice_id
            ? -1
            : a.invoice_id > b.invoice_id
              ? 1
              : 0,
      );
      const out = sorted
        .filter((p) => p.invoice_id !== ctx.invoiceId)
        .map((p) => ({
          invoiceId: p.invoice_id,
          invoiceNumber: p.invoice_number,
          invoiceDate: p.invoice_date,
          total: p.total.toString(),
          poNumber: p.po_number,
          rejected: p.status === "rejected",
          numberLooksSame: Boolean(key) && invoiceNumberKey(p.invoice_number).endsWith(key.slice(-4)),
        }));
      return out.slice(-25);
    },
  },
  get_price_notices: {
    access: "read",
    run: (ctx, args) =>
      ctx.erp.priceNotices(args.vendor_id as string).filter((n) => !args.sku || n.sku === args.sku),
  },
  get_tolerance_policy: { access: "read", run: () => describePolicy() },
  draft_vendor_email: {
    access: "propose",
    run: (ctx, args) => {
      const recipient = args.recipient as string;
      let to: string;
      if (recipient === "vendor_contact_on_file") {
        if (!ctx.match.vendor_id)
          throw new ToolError("This vendor is not in the master; there is no contact on file. Use 'procurement'.");
        to = (ctx.erp.getVendor(ctx.match.vendor_id) as Rec).contact_email as string;
      } else if (recipient === "buyer") to = ctx.buyer ? `${ctx.buyer}@larkspur.example` : "procurement@larkspur.example";
      else to = "procurement@larkspur.example";
      ctx.drafts.push({
        to,
        recipient,
        subject: [...(args.subject as string)].slice(0, 200).join(""),
        body: [...(args.body as string)].slice(0, 4000).join(""),
      });
      return { drafted: true, to, note: "Saved as a draft. A person reviews and sends it." };
    },
  },
  propose_gl_coding: {
    access: "propose",
    run: (ctx, args) => {
      const lines = args.lines as Rec[];
      for (const ln of lines) {
        if (!((ln.gl_account as string) in CHART_OF_ACCOUNTS))
          throw new ToolError(
            `GL account ${ln.gl_account as string} is not in the chart of accounts: ${pyJson(CHART_OF_ACCOUNTS)}`,
          );
        if (!((ln.cost_center as string) in COST_CENTERS))
          throw new ToolError(`Unknown cost center ${ln.cost_center as string}; valid: ${pyJson(COST_CENTERS)}`);
      }
      const total = lines.reduce((s, ln) => s.add(Dec.of(String(ln.amount))), Dec.zero);
      const expected = ctx.invoice.subtotal.add(ctx.invoice.shipping);
      if (!total.eq(expected))
        throw new ToolError(`Coded amounts sum to ${total}; they must equal subtotal plus shipping, ${expected}.`);
      ctx.coding = lines.map((ln) => ({ ...ln, amount: Dec.of(String(ln.amount)).toString() }));
      return { recorded: true, lines: ctx.coding };
    },
  },
  propose_resolution: {
    access: "propose",
    run: (ctx, args) => {
      if (!RESOLUTIONS.includes(args.resolution as string))
        throw new ToolError(`Unknown resolution ${pyRepr(String(args.resolution))}`);
      ctx.proposal = {
        resolution: args.resolution,
        rationale: [...(args.rationale as string)].slice(0, 3000).join(""),
        evidence: ((args.evidence as string[] | undefined) ?? []).slice(0, 12),
        confidence: (args.confidence as string | undefined) ?? "medium",
      };
      return { recorded: true, note: "Proposal saved for human review. Your work on this invoice is done." };
    },
  },
};

/** json.dumps with Python's default separators */
function pyJson(o: Record<string, string>): string {
  return `{${Object.entries(o)
    .map(([k, v]) => `"${k}": "${v}"`)
    .join(", ")}}`;
}

function runTool(ctx: AgentCtx, name: string, args: Rec, trace: Rec[], source: string): unknown {
  const tool = TOOLS[name];
  const started = performance.now();
  let result: unknown;
  let error: boolean;
  if (!tool) {
    result = `Unknown tool ${name}`;
    error = true;
  } else {
    try {
      result = tool.run(ctx, args);
      error = false;
    } catch (e) {
      if (!(e instanceof ToolError)) throw e;
      result = e.message;
      error = true;
    }
  }
  trace.push({
    type: "tool",
    source,
    name,
    access: tool ? tool.access : null,
    input: args,
    output: result,
    error,
    ms: pyRound(performance.now() - started, 1),
  });
  return result;
}

// --------------------------------------------------------------------------- playbook (agent/playbook.py)
const SIGNOFF = "\n\nThank you,\nAccounts Payable\nLarkspur Components, Inc.";

function runPlaybook(ctx: AgentCtx): Rec[] {
  const trace: Rec[] = [];
  const codes = ctx.match.exceptions.map((e) => e.code);
  const primary = PRECEDENCE.find((c) => codes.includes(c)) ?? null;
  const inv = ctx.invoice;
  const vendorId = ctx.match.vendor_id;
  const po = ctx.match.po_number;
  const call = (tool: string, args: Rec = {}) => runTool(ctx, tool, args, trace, "playbook");
  const propose = (res: string, why: string, evidence: string[], confidence = "high") => {
    trace.push({ type: "reasoning", source: "playbook", text: why });
    call("propose_resolution", { resolution: res, rationale: why, evidence, confidence });
  };
  call("get_invoice");
  const ref = `invoice ${inv.invoice_number} dated ${inv.invoice_date}`;
  if (primary === null) {
    propose("approve", "No exceptions remain; the invoice can go to the approval chain.", [ctx.invoiceId]);
  } else if (primary === "UNKNOWN_VENDOR") {
    const hits = call("search_vendors", { name: inv.vendor_name });
    const close = Array.isArray(hits) ? (hits as Rec[]).filter((h) => (h.similarity as number) >= 85) : [];
    call("draft_vendor_email", {
      recipient: "procurement",
      subject: `New vendor onboarding: ${inv.vendor_name}`,
      body:
        `We received ${ref} from ${inv.vendor_name} (tax id ${inv.vendor_tax_id || "not printed"}), which is not in the vendor master. Please run onboarding (W-9, bank verification by callback) before we can process it.` +
        SIGNOFF,
    });
    const why =
      `${inv.vendor_name} is not in the vendor master` +
      (close.length ? `; the closest name is ${close[0]?.name as string}, but the tax id differs` : " and no similar vendor exists") +
      ". Payment needs a verified vendor record first.";
    propose("route_to_vendor_onboarding", why, [ctx.invoiceId]);
  } else if (primary === "DUPLICATE") {
    call("vendor_invoice_history", { vendor_id: vendorId });
    const dup = ctx.match.duplicate_of;
    call("draft_vendor_email", {
      recipient: "vendor_contact_on_file",
      subject: `Duplicate of ${ref}`,
      body: `We received ${ref} again. The original is already in process and will be paid on its terms; we have closed this copy so it isn't paid twice.${SIGNOFF}`,
    });
    propose(
      "reject_duplicate",
      `Same vendor bill as ${dup ?? "None"}: matching invoice number and total. Paying it would pay the vendor twice.`,
      [ctx.invoiceId, String(dup)],
    );
  } else if (primary === "BANK_DETAILS_CHANGED") {
    const profile = call("get_vendor_profile", { vendor_id: vendorId });
    const contact = (profile && typeof profile === "object" ? (profile as Rec).contactOnFile : {}) as Rec;
    call("draft_vendor_email", {
      recipient: "vendor_contact_on_file",
      subject: `Please confirm remittance details on ${ref}`,
      body: `Your ${ref} asks us to pay a different bank account than the one on file. Before we change anything we will call ${(contact.name as string | undefined) ?? "your contact on file"} at the number in our vendor master to confirm. Please don't reply with bank details by email.${SIGNOFF}`,
    });
    propose(
      "hold_for_vendor_verification",
      "Remittance account differs from the vendor master with no verified change on record. Changing where money goes requires a callback to the contact on file and two approvers; the invoice holds until then.",
      [ctx.invoiceId, vendorId as string],
    );
  } else if (primary === "TAX_MISMATCH" || primary === "ARITHMETIC") {
    call("get_vendor_profile", { vendor_id: vendorId });
    call("get_tolerance_policy");
    const expected = ctx.match.expected_tax;
    call("draft_vendor_email", {
      recipient: "vendor_contact_on_file",
      subject: `Corrected invoice needed: ${ref}`,
      body: `Your ${ref} bills tax of ${inv.tax}; for these items we expect ${expected ?? "None"}. Please send a corrected invoice and we will process it promptly.${SIGNOFF}`,
    });
    propose(
      "request_corrected_invoice",
      `Tax billed ${inv.tax} differs from the expected ${expected ?? "None"} beyond the ${POLICY.tolerance.tax_abs} tolerance. AP can't short-pay tax; the vendor must correct it.`,
      [ctx.invoiceId],
    );
  } else if (primary === "NO_PURCHASE_ORDER") {
    const profile = call("get_vendor_profile", { vendor_id: vendorId }) as Rec | string;
    call("vendor_invoice_history", { vendor_id: vendorId });
    const p = typeof profile === "object" ? profile : null;
    const gl = p ? ((p.defaultGl as string | undefined) ?? "6990") : "6990";
    const cc = p ? (CATEGORY_COST_CENTER[(p.category as string | undefined) ?? ""] ?? "CC-510") : "CC-510";
    const amount = inv.subtotal.add(inv.shipping);
    call("propose_gl_coding", {
      lines: [
        {
          gl_account: gl,
          cost_center: cc,
          amount: amount.toString(),
          memo: [...(inv.lines[0]?.description ?? "")].slice(0, 80).join(""),
        },
      ],
    });
    propose(
      "route_for_coding_approval",
      `Service invoice with no PO. Coded to GL ${gl} / ${cc} from the vendor's default; the cost-center approver confirms the coding and the spend.`,
      [ctx.invoiceId, vendorId as string],
      "medium",
    );
  } else if (primary === "PO_NOT_FOUND") {
    if (po) call("lookup_purchase_order", { po_number: po });
    call("draft_vendor_email", {
      recipient: "vendor_contact_on_file",
      subject: `PO reference on ${ref}`,
      body: `Your ${ref} references ${po ?? "None"}, which we can't match to an open order from you. Please confirm the PO number or send a corrected invoice.${SIGNOFF}`,
    });
    propose("request_corrected_invoice", `${po ?? "None"} doesn't match an order for this vendor.`, [ctx.invoiceId]);
  } else if (primary === "QUANTITY_VARIANCE") {
    call("lookup_purchase_order", { po_number: po });
    const rec = call("get_receipts", { po_number: po });
    const short = new Map<number, Dec>();
    for (const lm of ctx.match.lines)
      if ((lm.status === "quantity" || lm.status === "unmatched") && lm.po_line)
        short.set(lm.po_line, lm.billed_qty.add(lm.previously_billed_qty).sub(lm.received_qty ?? Dec.zero));
    const transit = new Map<number, Dec>();
    for (const lm of ctx.match.lines) if (lm.po_line) transit.set(lm.po_line, lm.in_transit_qty);
    const covered = short.size > 0 && [...short].every(([line, qty]) => (transit.get(line) ?? Dec.zero).cmp(qty) >= 0);
    const asnIds =
      rec && typeof rec === "object" ? ((rec as Rec).inTransit as Rec[]).map((a) => a.asn_id as string) : [];
    if (covered) {
      propose(
        "hold_for_receipt",
        `Billed for the full order but only part is received; the rest is in transit (${asnIds.join(", ")}). Hold until the receipt posts, then match again.`,
        [ctx.invoiceId, po as string, ...asnIds],
      );
    } else {
      call("draft_vendor_email", {
        recipient: "vendor_contact_on_file",
        subject: `Credit memo request: ${ref}`,
        body: `Your ${ref} bills more units than we have received against ${po ?? "None"}, and no further shipment is on the way. Please issue a credit memo for the difference.${SIGNOFF}`,
      });
      propose(
        "request_credit_memo",
        `Billed quantity exceeds what was received on ${po ?? "None"} and nothing is in transit.`,
        [ctx.invoiceId, po as string],
      );
    }
  } else if (primary === "PRICE_VARIANCE") {
    const order = call("lookup_purchase_order", { po_number: po });
    const notices = call("get_price_notices", { vendor_id: vendorId, sku: null });
    call("get_tolerance_policy");
    const variance = ctx.match.exceptions.find((e) => e.code === "PRICE_VARIANCE");
    const raw = variance ? (variance.evidence.lines ?? []) : [];
    const lines = Array.isArray(raw) ? (raw as Rec[]) : [];
    const noticed = lines.filter((ln) => ln && typeof ln === "object" && ln.priceNotice);
    if (lines.length && noticed.length === lines.length && Array.isArray(notices) && notices.length) {
      const ids = noticed.map((ln) => String(ln.priceNotice));
      const buyer = order && typeof order === "object" ? ((order as Rec).buyer ?? null) : null;
      call("draft_vendor_email", {
        recipient: "buyer",
        subject: `Amend ${po ?? "None"} for price notice ${ids[0]}`,
        body: `${inv.vendor_name} billed ${ref} at the new price from notice ${ids.join(", ")}, which you acknowledged but ${po ?? "None"} still shows the old price. Please amend the PO (or tell us to dispute it).${SIGNOFF}`,
      });
      propose(
        "route_to_buyer",
        `The higher price matches acknowledged price notice ${ids.join(", ")}, but ${po ?? "None"} was never amended. The buyer (${String(buyer ?? "None")}) should amend the PO; then the invoice matches.`,
        [ctx.invoiceId, po as string, ...ids],
      );
    } else {
      call("draft_vendor_email", {
        recipient: "vendor_contact_on_file",
        subject: `Credit memo request: ${ref}`,
        body: `Your ${ref} bills prices above ${po ?? "None"} with no price change on record. Please issue a credit memo for the difference or a corrected invoice at the PO price.${SIGNOFF}`,
      });
      propose(
        "request_credit_memo",
        "Billed above the PO price beyond tolerance and no acknowledged price notice covers it.",
        [ctx.invoiceId, po as string],
      );
    }
  }
  return trace;
}

// --------------------------------------------------------------------------- runner (agent/runner.py)
export interface AgentOutcome {
  mode: string;
  proposal: Rec | null;
  drafts: Rec[];
  coding: Rec[] | null;
  trace: Rec[];
  guard: Rec;
  usage: Rec;
  note: string | null;
}

/** Replay mode with no recorded model runs: the playbook runs, then the guard checks its proposal. */
export function runAgent(ctx: AgentCtx): AgentOutcome {
  const started = performance.now();
  const note = "No recorded model run for this invoice in replay mode; the deterministic playbook ran.";
  const trace = runPlaybook(ctx);
  let proposal = ctx.proposal;
  let guard: Rec = { overridden: false };
  const codes = ctx.match.exceptions.map((e) => e.code);
  if (proposal) {
    const v = enforce(proposal.resolution as string, codes);
    guard = { overridden: v.overridden, reason: v.reason, proposed: proposal.resolution, final: v.resolution };
    if (v.overridden) {
      proposal = { ...proposal, resolution: v.resolution, rationale: `[Guard] ${v.reason} ${proposal.rationale as string}` };
      trace.push({ type: "guard", text: v.reason });
    }
  }
  const injected = suspiciousInstructions(ctx.invoice.notes, ...ctx.invoice.lines.map((l) => l.description));
  if (injected.length) guard.suspiciousText = injected;
  return {
    mode: "playbook",
    proposal,
    drafts: [...ctx.drafts],
    coding: ctx.coding,
    trace,
    guard,
    usage: { ms: Math.round(performance.now() - started) },
    note,
  };
}

export { pyList };
