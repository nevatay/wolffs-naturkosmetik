import type { Customer } from "../generated/prisma/client";

type CustomerResult = Pick<Customer, "id" | "name" | "email" | "type" | "contactHandle">;

const pageSize = 30;
const nameOrder = new Intl.Collator("de-DE");

function fold(value: string) {
  return value.normalize("NFC").toLowerCase();
}

function nameSearchKey(name: string) {
  return fold(name).replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss");
}

export function countCustomerHandles(customers: readonly Pick<Customer, "contactHandle">[]) {
  const counts = new Map<string, number>();
  for (const { contactHandle } of customers) {
    if (!contactHandle) continue;
    const handle = fold(contactHandle);
    counts.set(handle, (counts.get(handle) ?? 0) + 1);
  }
  return counts;
}

export function isSharedHandle(handle: string | null, counts: ReadonlyMap<string, number>) {
  return handle !== null && (counts.get(fold(handle)) ?? 0) > 1;
}

export function searchCustomers<T extends CustomerResult>(customers: readonly T[], query: string, requestedPage: number) {
  const search = fold(query.trim());
  const nameSearch = nameSearchKey(search);
  const handleSearch = search.replace(/^@/, "") || search;
  const handleCounts = countCustomerHandles(customers);
  const matches = customers.filter(({ name, email, contactHandle }) => {
    const handle = contactHandle ? fold(contactHandle) : "";
    return !search || nameSearchKey(name).includes(nameSearch) || fold(email).includes(search)
      || (handle && handle.includes(handleSearch));
  });
  matches.sort((first, second) => nameOrder.compare(first.name, second.name) || first.id - second.id);

  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(pageCount, Math.max(1, requestedPage));
  const start = (page - 1) * pageSize;
  const entries = matches.slice(start, start + pageSize).map((customer) => ({
    ...customer,
    duplicateHandle: isSharedHandle(customer.contactHandle, handleCounts),
  }));
  return { entries, total: matches.length, page, pageCount };
}
