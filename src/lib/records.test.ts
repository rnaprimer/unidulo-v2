import { describe, expect, it } from "vitest";
import {
  BUYER_REQUEST_STATUS,
  KINDS,
  buyerQuoteState,
  PAGE_SIZE,
  alertEmail,
  alertText,
  isKind,
  isOverdue,
  isOwner,
  isStatus,
  isUuid,
  nextActionSchema,
  noteSchema,
  pageCount,
  pageRange,
  parsePage,
  MAX_PAISE,
  formatRupees,
  isOrderOverdue,
  isStage,
  margin,
  parseRupees,
  quoteSchema,
  stageChangeSchema,
  type ManufacturerRow,
  type RfqRow,
} from "./records";

// Made-up records, shaped like rows read from the database.
const common = {
  id: "11111111-2222-4333-8444-555555555555",
  status: "new",
  contact_name: "Asha Example",
  email: "asha@example.com",
  phone: "9000000001",
  next_action: "",
  next_action_due: null,
  notified_at: null,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
};
const rfq: RfqRow = {
  ...common,
  reference: "RFQ-26-9001",
  packaging_type: "mailer_box",
  intended_use: "Made-up candles",
  length: 200,
  width: 150,
  height: 80,
  unit: "mm",
  dimension_basis: "internal",
  material: "corrugated_3ply",
  print_colours: "one",
  finishing: ["matte_lamination", "foil"],
  quantity: 500,
  delivery_city: "Testville",
  delivery_state: "Odisha",
  required_by: null,
  notes: "",
  company: "",
};
const manufacturer: ManufacturerRow = {
  ...common,
  status: "applied",
  reference: "MFR-26-9001",
  company_name: "Made-up Boxes Pvt",
  city: "Testpur",
  state: "Odisha",
  products: ["mailer_box", "rigid_box"],
  minimum_order: "",
  capabilities: "Flexo, 3 ply",
};

describe("isOwner", () => {
  const owner = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  it("lets the configured owner in", () => {
    expect(isOwner(owner, owner)).toBe(true);
    expect(isOwner(owner, ` ${owner}\n`)).toBe(true);
  });
  it("refuses any other signed-in user", () => {
    expect(isOwner("99999999-bbbb-4ccc-8ddd-eeeeeeeeeeee", owner)).toBe(false);
  });
  it("refuses everyone when no owner is configured, rather than letting everyone in", () => {
    expect(isOwner(owner, undefined)).toBe(false);
    expect(isOwner(owner, "")).toBe(false);
    expect(isOwner(undefined, undefined)).toBe(false);
    expect(isOwner("", "")).toBe(false);
  });
  it("refuses a missing user", () => {
    expect(isOwner(undefined, owner)).toBe(false);
  });
});

describe("statuses", () => {
  it("match the values the database allows", () => {
    expect(KINDS.rfq.statuses).toEqual(["new", "reviewing", "quoted", "closed"]);
    expect(KINDS.manufacturer.statuses).toEqual(["applied", "reviewing", "approved", "rejected"]);
  });
  it("accepts only a status that belongs to that kind of record", () => {
    expect(isStatus("rfq", "quoted")).toBe(true);
    expect(isStatus("manufacturer", "approved")).toBe(true);
    expect(isStatus("rfq", "approved")).toBe(false);
    expect(isStatus("manufacturer", "quoted")).toBe(false);
    expect(isStatus("rfq", "won")).toBe(false);
    expect(isStatus("rfq", "")).toBe(false);
    expect(isStatus("rfq", undefined)).toBe(false);
    expect(isStatus("rfq", ["new"])).toBe(false);
  });
});

describe("isKind and isUuid", () => {
  it("accept only the two record kinds", () => {
    expect(isKind("rfq")).toBe(true);
    expect(isKind("manufacturer")).toBe(true);
    expect(isKind("rfqs")).toBe(false);
    expect(isKind("notes")).toBe(false);
    expect(isKind(undefined)).toBe(false);
  });
  it("accept only a well-formed id", () => {
    expect(isUuid(common.id)).toBe(true);
    expect(isUuid("1")).toBe(false);
    expect(isUuid(`${common.id}' or '1'='1`)).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
});

describe("paging", () => {
  it("reads the page number and falls back to 1 for anything odd", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-2")).toBe(1);
    expect(parsePage("abc")).toBe(1);
    expect(parsePage("2.5")).toBe(1);
    expect(parsePage("99999999999")).toBe(1);
  });
  it("works out which rows a page holds", () => {
    expect(pageRange(1)).toEqual({ from: 0, to: PAGE_SIZE - 1 });
    expect(pageRange(3)).toEqual({ from: 2 * PAGE_SIZE, to: 3 * PAGE_SIZE - 1 });
  });
  it("counts pages, with at least one even when there are no rows", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(PAGE_SIZE)).toBe(1);
    expect(pageCount(PAGE_SIZE + 1)).toBe(2);
  });
});

describe("isOverdue", () => {
  const today = "2026-11-12";
  it("is overdue when the due date is before today", () => {
    expect(isOverdue("rfq", "new", "2026-11-11", today)).toBe(true);
  });
  it("is not overdue on the due date itself or later", () => {
    expect(isOverdue("rfq", "new", "2026-11-12", today)).toBe(false);
    expect(isOverdue("rfq", "new", "2026-11-13", today)).toBe(false);
  });
  it("is never overdue without a due date", () => {
    expect(isOverdue("rfq", "new", null, today)).toBe(false);
  });
  it("is never overdue once the record is finished", () => {
    expect(isOverdue("rfq", "closed", "2026-01-01", today)).toBe(false);
    expect(isOverdue("manufacturer", "rejected", "2026-01-01", today)).toBe(false);
  });
  it("can still be overdue for an approved manufacturer", () => {
    expect(isOverdue("manufacturer", "approved", "2026-01-01", today)).toBe(true);
  });
});

describe("next action and note rules", () => {
  it("accepts a short action with a date, or both empty to clear it", () => {
    expect(nextActionSchema.safeParse({ nextAction: " Call back ", due: "2026-12-01" }).data).toEqual({
      nextAction: "Call back",
      due: "2026-12-01",
    });
    expect(nextActionSchema.safeParse({ nextAction: "", due: "" }).success).toBe(true);
  });
  it("rejects an action over 200 characters or a malformed date", () => {
    expect(nextActionSchema.safeParse({ nextAction: "x".repeat(201), due: "" }).success).toBe(false);
    expect(nextActionSchema.safeParse({ nextAction: "ok", due: "tomorrow" }).success).toBe(false);
  });
  it("rejects an empty or oversized note and trims a good one", () => {
    expect(noteSchema.safeParse("   ").success).toBe(false);
    expect(noteSchema.safeParse("x".repeat(4001)).success).toBe(false);
    expect(noteSchema.safeParse("  Spoke to buyer  ").data).toBe("Spoke to buyer");
  });
});

describe("alertEmail", () => {
  it("builds the RFQ alert from the saved row", () => {
    const { subject, lines } = alertEmail("rfq", rfq);
    expect(subject).toBe("New RFQ RFQ-26-9001: 500 x Mailer box");
    const text = alertText(lines);
    expect(text).toContain("Reference: RFQ-26-9001");
    expect(text).toContain("Size: 200 x 150 x 80 mm (internal)");
    expect(text).toContain("Material: Corrugated board, 3 ply");
    expect(text).toContain("Finishing: Matte lamination, Foil stamping");
    expect(text).toContain("Deliver to: Testville, Odisha");
    expect(text).toContain("Email: asha@example.com");
  });
  it("leaves out fields the customer left empty", () => {
    const text = alertText(alertEmail("rfq", { ...rfq, finishing: [] }).lines);
    expect(text).not.toContain("Required by");
    expect(text).not.toContain("Notes");
    expect(text).not.toContain("Company");
    expect(text).not.toContain("Finishing");
  });
  it("builds the manufacturer alert from the saved row", () => {
    const { subject, lines } = alertEmail("manufacturer", manufacturer);
    expect(subject).toBe("New manufacturer application MFR-26-9001: Made-up Boxes Pvt");
    const text = alertText(lines);
    expect(text).toContain("Makes: Mailer box, Rigid gift box");
    expect(text).toContain("Location: Testpur, Odisha");
    expect(text).not.toContain("Minimum order");
  });
  it("never includes console-only fields such as the next action", () => {
    const text = alertText(
      alertEmail("rfq", { ...rfq, next_action: "SECRET-NEXT-ACTION", next_action_due: "2026-12-01" }).lines,
    );
    expect(text).not.toContain("SECRET-NEXT-ACTION");
    expect(text).not.toContain("2026-12-01");
  });
});

describe("quotes and orders", () => {
  it("reads rupee amounts as whole paise", () => {
    expect(parseRupees("48000")).toBe(4_800_000);
    expect(parseRupees("48,000")).toBe(4_800_000);
    expect(parseRupees("₹ 1,25,000.5")).toBe(12_500_050);
    expect(parseRupees("Rs. 99.99")).toBe(9_999);
    expect(parseRupees("0.01")).toBe(1);
  });

  it("refuses amounts that aren't sensible", () => {
    for (const bad of ["", "0", "0.00", "-5", "12.345", "abc", "1e5", "10000000000", "1 000"]) {
      expect(parseRupees(bad), bad).toBeNull();
    }
    expect(parseRupees("1000000000")).toBe(MAX_PAISE);
  });

  it("shows paise as rupees the Indian way", () => {
    expect(formatRupees(4_800_000)).toBe("₹48,000");
    expect(formatRupees(12_500_050)).toBe("₹1,25,000.5");
  });

  it("works out the margin", () => {
    expect(margin(4_800_000, 4_000_000)).toEqual({ paise: 800_000, percent: 16.7 });
    expect(margin(4_000_000, 4_200_000).paise).toBe(-200_000);
  });

  it("knows the stages and which ones are finished", () => {
    expect(isStage("in_production")).toBe(true);
    expect(isStage("shipped")).toBe(false);
    expect(isStage("toString")).toBe(false);
    expect(isOrderOverdue("in_production", "2026-12-01", "2026-12-25")).toBe(true);
    expect(isOrderOverdue("delivered", "2026-12-01", "2026-12-25")).toBe(false);
    expect(isOrderOverdue("in_production", "2026-12-25", "2026-12-25")).toBe(false);
    expect(isOrderOverdue("in_production", null, "2026-12-25")).toBe(false);
  });

  it("checks a quote as typed", () => {
    const ok = { amount: "48,000", leadTimeDays: "14", validUntil: "2027-01-15", note: "" };
    expect(quoteSchema.safeParse(ok).success).toBe(true);
    expect(quoteSchema.safeParse({ ...ok, leadTimeDays: "" }).success).toBe(true);
    expect(quoteSchema.safeParse({ ...ok, amount: "0" }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...ok, leadTimeDays: "400" }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...ok, validUntil: "15/01/2027" }).success).toBe(false);
    expect(quoteSchema.safeParse({ ...ok, note: "x".repeat(1001) }).success).toBe(false);
  });

  it("checks a stage change", () => {
    expect(stageChangeSchema.safeParse({ stage: "dispatched", note: "" }).success).toBe(true);
    expect(stageChangeSchema.safeParse({ stage: "lost", note: "" }).success).toBe(false);
  });
});

describe("accounts (phase 3)", () => {
  it("cleans up a sign-in email and refuses bad ones", async () => {
    const { signInEmailSchema } = await import("./records");
    expect(signInEmailSchema.parse("  Asha@Example.COM ")).toBe("asha@example.com");
    expect(signInEmailSchema.safeParse("not an email").success).toBe(false);
    expect(signInEmailSchema.safeParse(`${"a".repeat(195)}@x.com`).success).toBe(false);
  });

  it("accepts a six-digit code, forgiving spaces", async () => {
    const { signInCodeSchema } = await import("./records");
    expect(signInCodeSchema.parse("123 456")).toBe("123456");
    expect(signInCodeSchema.safeParse("12345").success).toBe(false);
    expect(signInCodeSchema.safeParse("12345a").success).toBe(false);
  });

  it("only accepts session tokens of the shape the server hands out", async () => {
    const { isSessionToken } = await import("./records");
    expect(isSessionToken("A".repeat(43))).toBe(true);
    expect(isSessionToken("A".repeat(42))).toBe(false);
    expect(isSessionToken("A".repeat(42) + "=")).toBe(false);
    expect(isSessionToken(undefined)).toBe(false);
  });

  it("writes an invite that tells them where to sign in, with no sign-in link in it", async () => {
    const { inviteEmail } = await import("./records");
    const email = inviteEmail({ name: "Asha", email: "asha@example.com", company: "Example Foods", siteUrl: "https://www.unidulo.com" });
    expect(email.subject).toBe("You can now sign in to Unidulo");
    expect(email.text).toContain("https://www.unidulo.com/account/login");
    expect(email.text).toContain("Example Foods");
    expect(email.text).not.toContain("verify");
  });

  it("writes a sign-in email with the link and the code", async () => {
    const { signInEmail } = await import("./records");
    const email = signInEmail({ name: "Asha", link: "https://www.unidulo.com/account/verify?token=abc", code: "123456" });
    expect(email.text).toContain("https://www.unidulo.com/account/verify?token=abc");
    expect(email.text).toContain("123456");
  });

  it("knows the two kinds of company", async () => {
    const { isCompanyKind } = await import("./records");
    expect(isCompanyKind("buyer")).toBe(true);
    expect(isCompanyKind("manufacturer")).toBe(true);
    expect(isCompanyKind("toString")).toBe(false);
  });
});

describe("what a buyer sees", () => {
  it("shows an open quote as open until its date passes, then as expired", () => {
    expect(buyerQuoteState("open", null, "2026-12-28")).toBe("Open");
    expect(buyerQuoteState("open", "2026-12-28", "2026-12-28")).toBe("Open");
    expect(buyerQuoteState("open", "2026-12-27", "2026-12-28")).toBe("Expired");
  });

  it("shows accepted and declined quotes as they are, whatever the date", () => {
    expect(buyerQuoteState("accepted", "2020-01-01", "2026-12-28")).toBe("Accepted");
    expect(buyerQuoteState("declined", null, "2026-12-28")).toBe("Declined");
  });

  it("has words for every quote request status", () => {
    for (const status of KINDS.rfq.statuses) expect(BUYER_REQUEST_STATUS[status]).toBeTruthy();
  });
});
