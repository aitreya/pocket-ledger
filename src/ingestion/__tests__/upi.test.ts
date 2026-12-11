/// <reference types="jest" />
import { classifyUpiId, isAggregatorVpa, splitVpa } from "@/ingestion/upiClassifier";
import {
  enrichParsed,
  extractUpiId,
  normalizeMerchantName,
} from "@/ingestion/rules/normalize";
import { bestMerchantMatch } from "@/ingestion/routeMatch";
import { EMPTY_PARSED } from "@/ingestion/rules/types";
import type { MerchantRoute, RouteMatchType, RouteSource } from "@/types";

describe("classifyUpiId", () => {
  it("treats a 10-digit phone prefix as a personal P2P transfer", () => {
    expect(classifyUpiId("9876543210@ybl")).toBe("PERSONAL");
    expect(classifyUpiId("919876543210@paytm")).toBe("PERSONAL");
  });

  it("recognizes known business VPAs (incl. suffixed stems)", () => {
    expect(classifyUpiId("swiggy@icici")).toBe("BUSINESS");
    expect(classifyUpiId("amazonpay@apl")).toBe("BUSINESS");
    expect(classifyUpiId("ubertrip@hdfcbank")).toBe("BUSINESS");
  });

  it("detects utility and government keywords", () => {
    expect(classifyUpiId("bescom.electricity@paytm")).toBe("UTILITY");
    expect(classifyUpiId("incometax@sbi")).toBe("GOVERNMENT");
  });

  it("treats Google Pay personal handles as personal", () => {
    expect(classifyUpiId("rahul.verma@okaxis")).toBe("PERSONAL");
    expect(classifyUpiId("someone@oksbi")).toBe("PERSONAL");
  });

  it("returns UNKNOWN for unrecognized handles and malformed input", () => {
    expect(classifyUpiId("randomshop@ybl")).toBe("UNKNOWN");
    expect(classifyUpiId("notavpa")).toBe("UNKNOWN");
  });

  it("splits a VPA into lowercased prefix/provider", () => {
    expect(splitVpa("Swiggy@ICICI")).toEqual({ prefix: "swiggy", provider: "icici" });
  });
});

describe("isAggregatorVpa", () => {
  it("flags QR / payment-gateway handles", () => {
    expect(isAggregatorVpa("paytmqr2810050501011o3p1u8a9b@paytm")).toBe(true);
    expect(isAggregatorVpa("bharatpe09988@yesbankltd")).toBe(true);
    expect(isAggregatorVpa("merchant.razorpay@icici")).toBe(true);
    expect(isAggregatorVpa("xyz@ptys")).toBe(true);
  });

  it("does not flag stable merchant or personal VPAs", () => {
    expect(isAggregatorVpa("swiggy@icici")).toBe(false);
    expect(isAggregatorVpa("9876543210@ybl")).toBe(false);
    expect(isAggregatorVpa("rahul@okaxis")).toBe(false);
  });
});

describe("extractUpiId", () => {
  it("pulls a VPA out of a transaction body", () => {
    expect(extractUpiId("Sent Rs.420 to VPA swiggy@icici (UPI 123)")).toBe(
      "swiggy@icici"
    );
    expect(
      extractUpiId("credited from VPA anilk1990@okicici (UPI 512345678913)")
    ).toBe("anilk1990@okicici");
  });

  it("ignores email-style domains and bodies without a VPA", () => {
    expect(extractUpiId("contact help@swiggy.com for support")).toBeNull();
    expect(extractUpiId("Rs. 308 sent to Ramesh Gupta (UPI Ref: 1)")).toBeNull();
  });

  it("never returns a masked VPA (HDFC email H5/H6)", () => {
    expect(extractUpiId("towards VPA ******1234@upi (JOHN DOE) on 14-11-26.")).toBeNull();
    expect(extractUpiId("Sender: JANE DOE (VPA: ********edoe@okhdfcbank)")).toBeNull();
    expect(extractUpiId("to XXXXXX1234@ybl")).toBeNull();
    expect(extractUpiId("to ••••1234@ybl")).toBeNull();
  });

  it("skips a masked VPA but still finds a real one later in the text", () => {
    expect(extractUpiId("from ****1234@upi to swiggy@icici")).toBe("swiggy@icici");
  });

  it("keeps ordinary VPAs that merely contain an x", () => {
    expect(extractUpiId("paid to xyzstore@okaxis")).toBe("xyzstore@okaxis");
    expect(extractUpiId("paid to alex.x@ybl")).toBe("alex.x@ybl");
  });

  it("ignores slice's support address", () => {
    expect(extractUpiId("drop an email to help@slice.bank.in")).toBeNull();
  });
});

describe("normalizeMerchantName", () => {
  it("reduces messy merchant strings to a routing token", () => {
    expect(normalizeMerchantName("SWIGGY TECHNOLOGIES PVT LTD*ORDER123")).toBe("SWIGGY");
    expect(normalizeMerchantName("UBER* TRIP BV AMSTERDAM")).toBe("UBER");
    expect(normalizeMerchantName("AMAZON SELLER SERVICES 4521")).toBe("AMAZON");
  });

  it("keeps short pure-letter names and handles empties", () => {
    expect(normalizeMerchantName("ZOMATO")).toBe("ZOMATO");
    expect(normalizeMerchantName(null)).toBeNull();
    expect(normalizeMerchantName("   ")).toBeNull();
  });

  it("preserves known multi-word brands instead of collapsing to one word", () => {
    expect(normalizeMerchantName("BIG BAZAAR MUMBAI 0123")).toBe("BIG BAZAAR");
    expect(normalizeMerchantName("RELIANCE FRESH")).toBe("RELIANCE FRESH");
    expect(normalizeMerchantName("RELIANCE DIGITAL STORE")).toBe("RELIANCE DIGITAL");
    expect(normalizeMerchantName("VISHAL MEGA MART KORAMANGALA")).toBe("VISHAL MEGA MART");
  });

  it("canonicalizes brand spelling variants", () => {
    expect(normalizeMerchantName("BIGBAZAAR")).toBe("BIG BAZAAR");
    expect(normalizeMerchantName("D MART AVENUE")).toBe("DMART");
    expect(normalizeMerchantName("DMART")).toBe("DMART");
  });

  it("drops a leading THE and keeps two tokens after a generic lead", () => {
    expect(normalizeMerchantName("THE LEELA PALACE")).toBe("LEELA");
    expect(normalizeMerchantName("SRI KRISHNA STORES")).toBe("SRI KRISHNA");
  });
});

describe("enrichParsed", () => {
  it("fills upiId, upiClass and merchantNorm from the body + merchant", () => {
    const core = { ...EMPTY_PARSED, merchant: "SWIGGY ORDER 12", amount: 420 };
    const out = enrichParsed(core, "Sent Rs.420 to swiggy@icici");
    expect(out.upiId).toBe("swiggy@icici");
    expect(out.upiClass).toBe("BUSINESS");
    expect(out.merchantNorm).toBe("SWIGGY");
    expect(out.amount).toBe(420); // core fields preserved
  });
});

// --- merchant route hierarchy (pure scorer) --------------------------------

let seq = 0;
function route(p: Partial<MerchantRoute> & { pattern: string; matchType: RouteMatchType; source: RouteSource }): MerchantRoute {
  return {
    id: `r${seq++}`,
    upiId: null,
    displayName: null,
    categoryId: p.categoryId ?? p.pattern,
    tagIds: [],
    upiClass: null,
    priority: p.source === "LEARNED" ? 1000 : 50,
    hitCount: 0,
    lastSeen: null,
    enabled: true,
    note: null,
    createdFrom: null,
    ...p,
  };
}

describe("bestMerchantMatch", () => {
  it("prefers EXACT over CONTAINS even when CONTAINS is learned", () => {
    const routes = [
      route({ pattern: "SWIGGY", matchType: "CONTAINS", source: "LEARNED", categoryId: "contains" }),
      route({ pattern: "SWIGGY", matchType: "EXACT", source: "SEED", categoryId: "exact" }),
    ];
    expect(bestMerchantMatch(routes, "SWIGGY", "SWIGGY")?.categoryId).toBe("exact");
  });

  it("prefers LEARNED over SEED within the same match type", () => {
    const routes = [
      route({ pattern: "ZOMATO", matchType: "CONTAINS", source: "SEED", categoryId: "seed" }),
      route({ pattern: "ZOMATO", matchType: "CONTAINS", source: "LEARNED", categoryId: "learned" }),
    ];
    expect(bestMerchantMatch(routes, "ZOMATO", "ZOMATO ORDER 99")?.categoryId).toBe("learned");
  });

  it("breaks ties on hit_count", () => {
    const routes = [
      route({ pattern: "UBER", matchType: "CONTAINS", source: "SEED", hitCount: 2, categoryId: "low" }),
      route({ pattern: "UBER", matchType: "CONTAINS", source: "SEED", hitCount: 80, categoryId: "high" }),
    ];
    expect(bestMerchantMatch(routes, "UBER", "UBER TRIP")?.categoryId).toBe("high");
  });

  it("supports regex routes and skips disabled / UPI-keyed routes", () => {
    const routes = [
      route({ pattern: "AMAZON\\.?IN", matchType: "REGEX", source: "SEED", categoryId: "regex" }),
      route({ pattern: "SWIGGY", matchType: "CONTAINS", source: "LEARNED", enabled: false, categoryId: "off" }),
      route({ pattern: "swiggy@icici", matchType: "EXACT", source: "SEED", upiId: "swiggy@icici", categoryId: "upi" }),
    ];
    expect(bestMerchantMatch(routes, "AMAZONIN", "AMAZON.IN PURCHASE")?.categoryId).toBe("regex");
    expect(bestMerchantMatch(routes, "SWIGGY", "SWIGGY")).toBeNull();
  });

  it("returns null when nothing matches", () => {
    const routes = [route({ pattern: "SWIGGY", matchType: "CONTAINS", source: "SEED" })];
    expect(bestMerchantMatch(routes, "TATACLIQ", "TATA CLIQ")).toBeNull();
  });
});
