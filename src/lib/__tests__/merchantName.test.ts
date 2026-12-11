/// <reference types="jest" />
import { displayMerchant, isMostlyUpper } from "@/lib/merchantName";

describe("isMostlyUpper", () => {
  it("detects uppercase strings", () => {
    expect(isMostlyUpper("ZOMATO CYBS")).toBe(true);
    expect(isMostlyUpper("7 ELEVEN")).toBe(true);
  });
  it("rejects mixed case, digits-only and empty", () => {
    expect(isMostlyUpper("Anurag bike insurance")).toBe(false);
    expect(isMostlyUpper("12345")).toBe(false);
    expect(isMostlyUpper("")).toBe(false);
  });
});

describe("displayMerchant", () => {
  it("returns empty for empty, null and undefined", () => {
    expect(displayMerchant("")).toBe("");
    expect(displayMerchant(null)).toBe("");
    expect(displayMerchant(undefined)).toBe("");
    expect(displayMerchant("   ")).toBe("");
  });

  it("leaves mixed-case input unchanged apart from whitespace", () => {
    expect(displayMerchant("Anurag bike insurance")).toBe("Anurag bike insurance");
    expect(displayMerchant("  Anurag   bike  insurance ")).toBe("Anurag bike insurance");
    expect(displayMerchant("Rent - Dec.")).toBe("Rent - Dec.");
  });

  it("drops a slash reference and the legal suffix before it", () => {
    expect(displayMerchant("INDIAN CLEARING CORP LTD/PO3808")).toBe("Indian Clearing Corp");
  });
  it("title-cases plain uppercase names", () => {
    expect(displayMerchant("INNOVATIVE RETAIL CO")).toBe("Innovative Retail Co");
    expect(displayMerchant("SHARMA SWEETS CASH COUNTER")).toBe("Sharma Sweets Cash Counter");
    expect(displayMerchant("MS GREEN BOWL")).toBe("Ms Green Bowl");
    expect(displayMerchant("RAVI MEHTA")).toBe("Ravi Mehta");
    expect(displayMerchant("DISTRICT DINING")).toBe("District Dining");
    expect(displayMerchant("COFFEE NOOK")).toBe("Coffee Nook");
  });

  it("strips trailing gateway and legal noise", () => {
    expect(displayMerchant("ZOMATO CYBS")).toBe("Zomato");
    expect(displayMerchant("SWIGGY LIMITED")).toBe("Swiggy");
    expect(displayMerchant("FOO BAR PVT LTD")).toBe("Foo Bar");
    expect(displayMerchant("FOO PAYU RAZORPAY")).toBe("Foo");
    expect(displayMerchant("FOO PRIVATE LIMITED")).toBe("Foo");
    expect(displayMerchant("FOO INDIA")).toBe("Foo");
    expect(displayMerchant("FOO LTD CO")).toBe("Foo");
  });

  it("strips trailing numeric and reference ids", () => {
    expect(displayMerchant("ZOMATO 123456")).toBe("Zomato");
    expect(displayMerchant("SWIGGY Q12345678")).toBe("Swiggy");
    expect(displayMerchant("ZOMATO CYBS 987654")).toBe("Zomato");
  });

  it("keeps CO when not preceded by a legal suffix, and PAYTM when alone", () => {
    expect(displayMerchant("INNOVATIVE RETAIL CO")).toBe("Innovative Retail Co");
    expect(displayMerchant("PAYTM")).toBe("Paytm");
    expect(displayMerchant("UBER PAYTM")).toBe("Uber");
  });

  it("never strips to empty", () => {
    expect(displayMerchant("PVT LTD")).toBe("Pvt Ltd");
    expect(displayMerchant("LIMITED")).toBe("Limited");
    expect(displayMerchant("CYBS")).toBe("Cybs");
  });

  it("keeps known acronyms uppercase", () => {
    expect(displayMerchant("BP HIGHWAY")).toBe("BP Highway");
    expect(displayMerchant("HDFC BANK EMI")).toBe("HDFC Bank EMI");
    expect(displayMerchant("IRCTC UPI")).toBe("IRCTC UPI");
    expect(displayMerchant("IKEA INDIA")).toBe("IKEA");
  });

  it("applies the special-case map", () => {
    expect(displayMerchant("DMART")).toBe("DMart");
    expect(displayMerchant("MCDONALDS")).toBe("McDonald's");
    expect(displayMerchant("BOOKMYSHOW")).toBe("BookMyShow");
  });

  it("handles ampersands, apostrophes, hyphens and domains", () => {
    expect(displayMerchant("COCA-COLA")).toBe("Coca-Cola");
    expect(displayMerchant("DOMINO'S PIZZA")).toBe("Domino's Pizza");
    expect(displayMerchant("TATA & SONS")).toBe("Tata & Sons");
    expect(displayMerchant("H&M")).toBe("H&M");
    expect(displayMerchant("AMAZON.IN")).toBe("Amazon.in");
    expect(displayMerchant("SWIGGY.COM")).toBe("Swiggy.com");
  });

  it("handles numbers, single words, extra spaces and edge punctuation", () => {
    expect(displayMerchant("7 ELEVEN")).toBe("7 Eleven");
    expect(displayMerchant("ZOMATO")).toBe("Zomato");
    expect(displayMerchant("  RAVI    MEHTA  ")).toBe("Ravi Mehta");
    expect(displayMerchant("*ZOMATO CYBS-")).toBe("Zomato");
    expect(displayMerchant("--/COFFEE NOOK./")).toBe("Coffee Nook");
  });
});
