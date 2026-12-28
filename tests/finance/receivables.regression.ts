// node --import tsx --test tests/finance/receivables.regression.ts
import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Account } from "@/domain/account";
import { transactionTitle } from "@/components/activity/activity-format";
import { resolveMerchantForSave } from "@/services/capture/save-capture.service";
import { getActiveReceivables } from "@/services/finance/receivable-breakdown.service";
import { listByAccountId } from "@/repositories/transaction-header.repository";

function account(id: string, balance: string, currency = "SGD"): Account {
  return {
    id,
    account_name: id,
    currency,
    current_balance: balance,
    opening_balance: "0",
    account_type: "LoanToOthers",
    status: "Active",
    notes: null,
    display_order: null,
    created_at: "",
    updated_at: "",
  };
}

function transfer(
  merchant: string | null,
  amount: number,
  id = "sg",
  currency = "SGD"
) {
  return {
    merchant,
    currency,
    transaction_type: "TRANSFER",
    original_amount: Math.abs(amount),
    sgd_total_amount: currency === "SGD" ? Math.abs(amount) : 1,
    source_account_id: amount < 0 ? id : "bank",
    target_account_id: amount < 0 ? "bank" : id,
  };
}

function fixture() {
  const rows = [
    transfer("Sam Lee", -15),
    transfer("Pat", 20),
    transfer(" sam  LEE ", 60),
    transfer("Jo", 10),
    transfer("Jo", -10),
    transfer(null, 3),
    { ...transfer("Correction", -2), transaction_type: "ADJUSTMENT" },
    transfer("Ari", -4),
    transfer("Sam Lee", 75, "in", "INR"),
  ];
  return createClient("https://fixture.invalid", "synthetic", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (url, init) => {
        const p = new URL(String(url)).searchParams;
        assert.equal(init?.method, "GET");
        assert.match(p.get("order") ?? "", /id\.asc$/);
        const or = p.get("or");
        if (or?.includes("eq.failed"))
          return Response.json({ message: "unavailable" }, { status: 400 });
        const matches = rows.filter(
          (r) =>
            or?.includes("source_account_id.eq." + r.source_account_id) ||
            or?.includes("target_account_id.eq." + r.target_account_id)
        );
        const offset = Number(p.get("offset"));
        const page = matches.slice(
          offset,
          offset + Math.min(2, Number(p.get("limit")))
        );
        return Response.json(page, {
          headers: {
            "Content-Range": `${offset}-${offset + page.length - 1}/${matches.length}`,
          },
        });
      },
    },
  });
}

test("dashboard nets repayments across pages and separates currencies, credits and unnamed balances", async () => {
  const accounts = [
    account("sg", "62"),
    account("in", "75", "INR"),
    { ...account("bank", "100"), account_type: "Savings" },
    { ...account("old", "20"), status: "Archived" },
  ];
  const result = await getActiveReceivables(fixture(), accounts);
  assert.deepEqual(
    result.map((r) => r.id),
    ["sg", "in"]
  );
  assert.deepEqual(result[0].breakdown, {
    currency: "SGD",
    currentBalance: 62,
    byPerson: [
      { person: "Sam Lee", amount: 45 },
      { person: "Pat", amount: 20 },
      { person: "Ari", amount: -4 },
    ],
    unassigned: 1,
  });
  assert.deepEqual(result[1].breakdown, {
    currency: "INR",
    currentBalance: 75,
    byPerson: [{ person: "Sam Lee", amount: 75 }],
    unassigned: 0,
  });
});

test("history failure is distinct from an empty account and recent previews remain capped", async () => {
  const result = await getActiveReceivables(fixture(), [
    account("failed", "10"),
    account("empty", "0"),
  ]);
  assert.equal(result[0].breakdown, null);
  assert.deepEqual(result[1].breakdown?.byPerson, []);
  assert.equal(
    (await listByAccountId(fixture(), "sg", { limit: 3 })).length,
    3
  );
});

test("lending and repayment preserve the name while ordinary internal transfers clear it", () => {
  for (const [source, destination] of [
    ["Savings", "LoanToOthers"],
    ["LoanToOthers", "Savings"],
  ]) {
    const merchant = resolveMerchantForSave(
      "TRANSFER",
      " Sam Lee ",
      "target",
      destination,
      source
    );
    assert.equal(merchant, "Sam Lee");
    assert.equal(
      transactionTitle({
        merchant,
        transactionType: "TRANSFER",
        sourceAccountName: "A",
        destinationAccountName: "B",
        sourceAccountType: source,
        destinationAccountType: destination,
      }),
      "Sam Lee"
    );
  }
  assert.equal(
    resolveMerchantForSave(
      "TRANSFER",
      "Sam Lee",
      "target",
      "Savings",
      "Savings"
    ),
    ""
  );
});
