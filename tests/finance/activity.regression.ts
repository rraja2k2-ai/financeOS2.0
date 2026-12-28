// Run with node --import tsx --test tests/finance/activity.regression.ts
import { listByHeaderIds } from "@/repositories/transaction-item.repository";
import { searchLineItems } from "@/components/activity/FilteredLineItemList";
import { resolvePeriodRange } from "@/lib/period";
import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { getActivity } from "@/services/finance/activity.service";
import { getTransaction } from "@/services/transaction.service";

const headers = [
  { id: "a", currency: "SGD", transaction_date: "2026-08-01" },
  { id: "b", currency: "SGD", transaction_date: "2026-12-10" },
];
function item(id: string, header_id: string, item_description: string) {
  return {
    id,
    header_id,
    item_description,
    item_total: "2",
    qty: "1",
    unit_price: "2",
  };
}
const items = [
  item("1", "a", "Tea"),
  item("2", "a", "Rice"),
  item("3", "b", "Pear"),
  item("4", "b", "Tea"),
];

// Exercise the real query builder against a synthetic PostgREST response capped at two rows.
function fixture(extraHeaders: typeof headers = [], failOffset = -1) {
  return createClient("https://fixture.invalid", "synthetic", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const p = url.searchParams;
        const h = new Headers(init?.headers);
        const offset = Number(p.get("offset"));
        if (offset === failOffset)
          return Response.json({ message: "page failed" }, { status: 400 });
        const filter = p.get("header_id");
        if (filter) assert.ok(filter.split(",").length <= 100);
        const rows = url.pathname.endsWith("/transaction_headers")
          ? [...headers, ...extraHeaders].filter((r) =>
              p.has("id")
                ? p.get("id") === "eq." + r.id
                : r.transaction_date >= p.get("transaction_date")!.slice(4) &&
                  r.transaction_date <= p.getAll("transaction_date")[1].slice(4)
            )
          : items.filter(
              (r) =>
                filter === "eq." + r.header_id ||
                filter?.slice(4, -1).split(",").includes(r.header_id)
            );
        if (h.get("accept")?.includes("object")) return Response.json(rows[0]);
        if (p.has("offset")) assert.match(p.get("order") ?? "", /\bid\.asc/);
        const page = rows.slice(
          offset,
          offset + Math.min(2, Number(p.get("limit") ?? 2))
        );
        const total = h.get("prefer")?.includes("count=exact")
          ? rows.length
          : "*";
        return Response.json(page, {
          headers: {
            "Content-Range": `${offset}-${offset + page.length - 1}/${total}`,
          },
        });
      },
    },
  });
}

test("the current card contains both detail items after older items fill the first response", async () => {
  const db = fixture();
  const detail = await getTransaction(db, "b");
  assert.equal(detail?.items.length, 2);
  const cards = await getActivity(db, "2026-01-01", "2026-12-31");
  assert.deepEqual(
    cards[0].items.map((i) => i.id),
    detail.items.map((i) => i.id)
  );
});

test("later headers survive pagination and a genuinely empty receipt stays empty", async () => {
  const cards = await getActivity(
    fixture([{ id: "c", currency: "SGD", transaction_date: "2026-12-31" }]),
    "2026-01-01",
    "2026-12-31"
  );
  assert.deepEqual(
    cards.map((t) => [t.id, t.items.length]),
    [
      ["c", 0],
      ["b", 2],
      ["a", 2],
    ]
  );
});

test("later page errors cannot masquerade as empty receipts", async () => {
  await assert.rejects(
    getActivity(fixture([], 2), "2026-01-01", "2026-12-31"),
    { message: "page failed" }
  );
});

test("search includes this month's unique item and both occurrences over six months", async (t) => {
  const cards = await getActivity(fixture(), "2026-01-01", "2026-12-31");
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 28, 12) });
  function search(period: "this-month" | "last6", query: string) {
    const { start, end } = resolvePeriodRange(period);
    const group = cards.filter(
      (c) =>
        c.transactionDate >= start &&
        c.transactionDate <= end &&
        c.currencyGroup === "SGD"
    );
    return searchLineItems(group, query).map((i) => i.txnId);
  }
  assert.deepEqual(search("this-month", " PEar "), ["b"]);
  assert.deepEqual(search("this-month", "tea"), ["b"]);
  assert.deepEqual(search("last6", "tea"), ["b", "a"]);
  assert.deepEqual(search("this-month", "rice"), []);
});

test("large header filters are split and repeated IDs do not duplicate items", async () => {
  const ids = [
    "a",
    ...Array.from({ length: 99 }, (_, i) => String(i)),
    "b",
    "a",
  ];
  const rows = await listByHeaderIds(fixture(), ids);
  assert.deepEqual(
    rows.map((r) => r.id),
    ["1", "2", "3", "4"]
  );
});
