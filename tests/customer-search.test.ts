import assert from "node:assert/strict";
import { test } from "node:test";
import { searchCustomers } from "../lib/customer-search";

function customer(id: number, name: string, contactHandle: string | null = null) {
  return { id, name, email: `test-${id}@example.test`, contactHandle, type: "PRIVATE" as const };
}

test("Kundensuche findet Namen mit Umlauten, Ersatzschreibweisen und gemischter Großschreibung", () => {
  const customers = [customer(1, "Grüne Ecke"), customer(2, "Änne Groß"), customer(3, "Ölhandel")];
  for (const [query, expected] of [
    ["gRÜNE eCKE", 1], ["Gruene Ecke", 1], ["Gru\u0308ne", 1], [" AENNE GROSS ", 2], ["oel", 3],
  ] as const) {
    assert.deepEqual(searchCustomers(customers, query, 1).entries.map(({ id }) => id), [expected]);
  }
  assert.equal(searchCustomers(customers, "Gruene Ecke", 1).entries[0].name, "Grüne Ecke");
  assert.equal(searchCustomers(customers, "unbekannt", 3).total, 0);
});

test("Kundensuche markiert gleiche Instagram-Handles auch außerhalb der Trefferliste", () => {
  const customers = [
    customer(1, "Anna", "Ecke.Test"),
    { ...customer(2, "Berta", "ecke.test"), type: "RESELLER" as const },
    customer(3, "Caro", "anderer.handle"),
  ];
  for (const query of ["@ECKE.TEST", "ecke.test"]) {
    const { entries } = searchCustomers(customers, query, 1);
    assert.deepEqual(entries.map(({ id, type, duplicateHandle }) => ({ id, type, duplicateHandle })), [
      { id: 1, type: "PRIVATE", duplicateHandle: true }, { id: 2, type: "RESELLER", duplicateHandle: true },
    ]);
  }
  const { entries } = searchCustomers(customers, "TEST-2@EXAMPLE.TEST", 1);
  assert.deepEqual(entries.map(({ id, email, duplicateHandle }) => ({ id, email, duplicateHandle })), [
    { id: 2, email: "test-2@example.test", duplicateHandle: true },
  ]);
  assert.equal(searchCustomers(customers, "anderer", 1).entries[0].duplicateHandle, false);
});

test("Trefferseiten zeigen über 30 gleichnamige Einträge vollständig und eindeutig sortiert", () => {
  const customers = Array.from({ length: 65 }, (_, index) => customer(65 - index, "Gleicher Name"));
  const results = [1, 2, 3].map((page) => searchCustomers(customers, "gleicher name", page));
  assert.deepEqual(results.map(({ entries }) => entries.length), [30, 30, 5]);
  assert.deepEqual(results.map(({ page, pageCount, total }) => [page, pageCount, total]), [[1, 3, 65], [2, 3, 65], [3, 3, 65]]);
  assert.deepEqual(results.flatMap(({ entries }) => entries.map(({ id }) => id)), Array.from({ length: 65 }, (_, index) => index + 1));
  assert.equal(searchCustomers(customers, "Gleicher Name", 99).page, 3);
  assert.equal(searchCustomers(customers, "Gleicher Name", 0).page, 1);
  assert.equal(searchCustomers(customers.slice(0, 30), "", 1).pageCount, 1);
});
