import {
  CsvParseError,
  parseImportCsv,
  tokenizeCsv,
} from "@/lib/csvImport";

describe("tokenizeCsv", () => {
  it("strips a BOM and splits simple rows", () => {
    expect(tokenizeCsv("﻿a,b,c\nd,e,f")).toEqual([
      ["a", "b", "c"],
      ["d", "e", "f"],
    ]);
  });

  it("handles quoted fields with embedded commas, quotes and newlines", () => {
    const text = '"a,b","say ""hi""","line1\nline2"';
    expect(tokenizeCsv(text)).toEqual([["a,b", 'say "hi"', "line1\nline2"]]);
  });

  it("tolerates CRLF and trailing-space padding after a closing quote", () => {
    const text = '"x","y" \r\n"z","w" \r\n';
    expect(tokenizeCsv(text)).toEqual([
      ["x", "y"],
      ["z", "w"],
    ]);
  });

  it("drops fully blank rows", () => {
    expect(tokenizeCsv("a,b\n\n \nc,d\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });
});

// The shape of a typical expense-app export, including the trailing space.
const SAMPLE = [
  '"TIME","TYPE","AMOUNT","CATEGORY","ACCOUNT","NOTES" ',
  '"Apr 05, 2026 6:40 PM","(+) Income","5000.00","Salary","Savings","" ',
  '"Apr 06, 2026 5:13 PM","(-) Expense","120.50","Food","Savings","Pizza" ',
  '"Apr 08, 2026 1:32 PM","(-) Expense","350.00","Electronics","Savings","Cable" ',
].join("\r\n");

describe("parseImportCsv — standard external format", () => {
  const result = parseImportCsv(SAMPLE);

  it("detects the standard format with no errors", () => {
    expect(result.format).toBe("standard");
    expect(result.errors).toHaveLength(0);
    expect(result.rows).toHaveLength(3);
    expect(result.totalDataRows).toBe(3);
  });

  it("maps (+) Income → CREDIT and (-) Expense → DEBIT", () => {
    expect(result.rows[0].type).toBe("CREDIT");
    expect(result.rows[1].type).toBe("DEBIT");
  });

  it("keeps amount as a positive magnitude", () => {
    expect(result.rows[0].amount).toBe(5000);
    expect(result.rows[1].amount).toBe(120.5);
  });

  it("parses the datetime into a local timestamp", () => {
    const d = new Date(result.rows[0].timestamp);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(3); // April (0-based)
    expect(d.getDate()).toBe(5);
    expect(d.getHours()).toBe(18); // 6:40 PM
    expect(d.getMinutes()).toBe(40);
  });

  it("carries category + note, drops the account column", () => {
    expect(result.rows[1].categoryName).toBe("Food");
    expect(result.rows[1].note).toBe("Pizza");
    expect(result.rows[0].note).toBeNull(); // empty NOTES
    expect("account" in result.rows[0]).toBe(false);
  });
});

const APP_BACKUP = [
  "date,time,type,amount,signed_amount,category,tags,note,profile,account,excluded,transaction_id",
  "2026-06-25,14:30,DEBIT,420.00,-420.00,Food,lunch; work,Cafe,Personal,HDFC ••1234,no,tx_1",
  "2026-06-26,09:00,CREDIT,5000.00,5000.00,Uncategorized,,Salary,Personal,,yes,tx_2",
].join("\n");

describe("parseImportCsv — app backup round-trip", () => {
  const result = parseImportCsv(APP_BACKUP);

  it("detects the app format", () => {
    expect(result.format).toBe("app");
    expect(result.rows).toHaveLength(2);
  });

  it("combines the date + time columns", () => {
    const d = new Date(result.rows[0].timestamp);
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(5); // June
    expect(d.getDate()).toBe(25);
    expect(d.getHours()).toBe(14);
    expect(d.getMinutes()).toBe(30);
  });

  it("splits tags, reads excluded, captures the source id, nulls Uncategorized", () => {
    expect(result.rows[0].tagNames).toEqual(["lunch", "work"]);
    expect(result.rows[0].excluded).toBe(false);
    expect(result.rows[0].sourceId).toBe("tx_1");
    expect(result.rows[1].excluded).toBe(true);
    expect(result.rows[1].categoryName).toBeNull(); // "Uncategorized" → no category
    expect(result.rows[1].tagNames).toEqual([]);
  });
});

describe("parseImportCsv — generic header order + signed amount", () => {
  it("locates columns by name regardless of order and derives type from sign", () => {
    const csv = [
      "Description,Amount,Date",
      "Refund,-50.00,2026-01-02",
      "Bonus,1200,2026-01-03",
    ].join("\n");
    const result = parseImportCsv(csv);
    expect(result.rows[0].type).toBe("DEBIT");
    expect(result.rows[0].amount).toBe(50);
    expect(result.rows[0].note).toBe("Refund");
    expect(result.rows[1].type).toBe("CREDIT");
    expect(result.rows[1].amount).toBe(1200);
  });
});

describe("parseImportCsv — per-row errors", () => {
  it("reports bad rows with line numbers but keeps the valid ones", () => {
    const csv = [
      '"TIME","TYPE","AMOUNT","CATEGORY","NOTES"',
      '"Apr 06, 2026 5:13 PM","(-) Expense","95.55","Food","ok"',
      '"not a date","(-) Expense","10.00","Food","bad date"',
      '"Apr 07, 2026 1:00 PM","???","10.00","Food","bad type"',
      '"Apr 08, 2026 1:00 PM","(-) Expense","abc","Food","bad amount"',
    ].join("\n");
    const result = parseImportCsv(csv);
    expect(result.rows).toHaveLength(1);
    expect(result.errors.map((e) => e.line)).toEqual([3, 4, 5]);
    expect(result.totalDataRows).toBe(4);
  });
});

describe("parseImportCsv — structural failures", () => {
  it("throws on an empty file", () => {
    expect(() => parseImportCsv("")).toThrow(CsvParseError);
  });

  it("throws when required columns are missing", () => {
    expect(() => parseImportCsv("foo,bar\n1,2")).toThrow(CsvParseError);
  });
});
