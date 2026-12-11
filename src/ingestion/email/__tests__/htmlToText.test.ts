/// <reference types="jest" />
import { emailBodyText, htmlToText } from "@/ingestion/email/htmlToText";
import { senderAddress } from "@/ingestion/email/address";
import { allFixtures, loadFixture } from "./fixtures";

const text = (file: string) => loadFixture(file).text;

describe("htmlToText on every fixture", () => {
  const fixtures = allFixtures();

  it("loads all 26 fixtures", () => {
    expect(fixtures).toHaveLength(26);
  });

  it.each(fixtures.map((f) => [f.file, f.text]))(
    "%s: no markup, CSS, entities or zero-width characters left",
    (_file, t) => {
      expect(t).not.toMatch(/<\/?[a-z!][^>]*>/i);
      expect(t).not.toMatch(/[{};]\s*$/m); // stray CSS rules
      expect(t).not.toMatch(/&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i);
      expect(t).not.toMatch(/[\u200B-\u200D\u2060\uFEFF]/);
      expect(t).not.toMatch(/ {2,}/);
      expect(t.split("\n").every((l) => l === l.trim() && l.length > 0)).toBe(true);
    }
  );
});

describe("htmlToText layout", () => {
  it("puts slice's label/value rows on separate lines", () => {
    expect(text("S1-slice-cc-upi-spend.eml")).toContain(
      "₹250 spent on your slice credit card xx5151 via UPI.\nTransaction date\n08-Dec-26\nTo\nExample Fuel Station\nRRN\n400000000002"
    );
    expect(text("S3-slice-upi-credit.eml")).toContain("\nFrom\nJane Doe\nRRN\n600000000003");
    expect(text("S4-slice-credit.eml")).toContain(
      "\nTransaction Date\n03-Dec-26\nSender Name\nexample lender\nRef No.\n600000000004"
    );
  });

  it("keeps inline markup on one line", () => {
    expect(text("S1-slice-cc-upi-spend.eml")).toContain("\nTeam slice\n");
  });

  it("collapses the space runs in I2 and H7", () => {
    expect(text("I2-icici-cc-reversal.eml")).toContain(
      "the reversal of INR 499.5 has been done on your ICICI Bank Credit Card XX7777 on June 04, 2026."
    );
    expect(text("H7-hdfc-nach-debit.eml")).toContain(
      "Rs.1000.00 has been debited from HDFC Bank Account Number XXXXXXXXXX2222 towards EXAMPLE CLEARING CORP LTD/PO0001 with UMRN HDFC0000000000000007 on 01-Dec-2026."
    );
  });

  it("tolerates I1's unmatched </p> and I1u's stray )", () => {
    expect(text("I1-icici-cc-spend.eml")).toContain(
      "Your ICICI Bank Credit Card XX7777 has been used for a transaction of INR 349.00 on Nov 26, 2026 at 01:02:04. Info: EXAMPLE STORE IN."
    );
    expect(text("I1u-icici-cc-upi-spend.eml")).toContain(
      "Info: UPI-500000000001-Coffee H."
    );
  });

  it("handles I3 with no <body> and Y1's broken href quotes", () => {
    expect(text("I3-icici-cc-payment-received.eml")).toContain(
      "We have received payment of INR 2,000.00 on your ICICI Bank Credit Card account 4000 XXXX XXXX 7777 on 02-Dec-2026."
    );
    expect(text("Y1-yes-cc-spend.eml")).toContain(
      "INR 180.00 has been spent on your YES BANK Credit Card ending with 1212 at UPI_EXAMPLE on 09-12-2026 at 09:33:46 pm."
    );
  });

  it("keeps the Hindi paragraph next to the English one (BoB)", () => {
    const t = text("B1-bob-world-transfer.eml");
    expect(t).toMatch(/[\u0900-\u097F]/);
    expect(t).toContain(
      "Rs. 2500 debited from A/c no. XXXXXXXXXX5555 on 02/12/2026 via bob World and transferred to self-linked/third party within bank A/c no. XXXXXXXXXX6666 with transaction Id 670000000001 - Bank of Baroda."
    );
  });

  it("keeps HDFC's masked VPA and payee intact", () => {
    expect(text("H5-hdfc-upi-debit.eml")).toContain(
      "towards VPA ******1234@upi (JOHN DOE) on 14-11-26."
    );
  });

  it("strips the zero-width non-joiner inside an amount", () => {
    expect(text("S6-slice-atom-transfer.eml")).toContain("transferred ₹1,000 from your Rainy Day atom");
  });
});

describe("htmlToText edge cases", () => {
  it("decodes entities after removing tags, so &lt; never makes a tag", () => {
    expect(htmlToText("<p>A &amp; B &lt;b&gt; &#8377;5&nbsp;off &#x20B9;6</p>")).toBe(
      "A & B <b> ₹5 off ₹6"
    );
  });

  it("drops comments, head, style and script", () => {
    expect(
      htmlToText("<head><title>T</title></head><!-- x --><style>p{}</style><script>a()</script><div>Hi</div>")
    ).toBe("Hi");
  });

  it("turns <br>, </br> and cells into line breaks", () => {
    expect(htmlToText("a<br>b</br>c<table><tr><td>k</td><td>v</td></tr></table>")).toBe(
      "a\nb\nc\nk\nv"
    );
  });

  it("leaves unknown entities alone", () => {
    expect(htmlToText("x &bogus; y")).toBe("x &bogus; y");
  });
});

describe("emailBodyText", () => {
  it("prefers a non-empty text/plain part", () => {
    expect(emailBodyText({ text: "  Rs. 5\r\n\r\n debited ", html: "<p>other</p>" })).toBe("Rs. 5\ndebited");
  });

  it("falls back to the HTML when text/plain is blank or missing", () => {
    expect(emailBodyText({ text: " \n ", html: "<p>Rs. 5</p>" })).toBe("Rs. 5");
    expect(emailBodyText({ html: "<p>Rs. 5</p>" })).toBe("Rs. 5");
    expect(emailBodyText({})).toBe("");
  });
});

describe("senderAddress", () => {
  it.each([
    ["slice <noreply@slice.bank.in>", "noreply@slice.bank.in"],
    ['"HDFC Bank InstaAlerts" <Alerts@HDFCBank.bank.in>', "alerts@hdfcbank.bank.in"],
    ["credit_cards@icici.bank.in", "credit_cards@icici.bank.in"],
    ["alerts@yes.bank.in (YES BANK Alerts)", "alerts@yes.bank.in"],
  ])("%s → %s", (from, addr) => {
    expect(senderAddress(from)).toBe(addr);
  });
});
