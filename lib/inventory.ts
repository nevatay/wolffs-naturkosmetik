import type { PrismaClient } from "../generated/prisma/client";

export type FormState = {
  errors?: Record<string, string>;
  message?: string;
  values?: Record<string, FormDataEntryValue>;
};

export function field(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function integer(value: string) {
  const number = Number(value);
  return /^\d+$/.test(value) && number <= 2_147_483_647 ? number : undefined;
}

export function calendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? date
    : undefined;
}

export async function createProduct(db: PrismaClient, data: FormData): Promise<FormState> {
  return saveProductData(db, data);
}

export async function updateProduct(db: PrismaClient, data: FormData): Promise<FormState> {
  const id = integer(field(data, "productId"));
  if (!id) return { errors: { form: "Dieses Produkt wurde nicht gefunden." } };
  return saveProductData(db, data, id);
}

async function saveProductData(db: PrismaClient, data: FormData, id?: number): Promise<FormState> {
  const name = field(data, "name");
  const allergenInfo = field(data, "allergenInfo");
  const allergenStatus = field(data, "allergenStatus");
  const price = field(data, "price");
  const [euros, cents = ""] = price.split(/[,.]/);
  const priceCents = /^\d+(?:[,.]\d{1,2})?$/.test(price)
    ? integer(euros + cents.padEnd(2, "0"))
    : undefined;
  const minimumStock = integer(field(data, "minimumStock"));
  const errors: Record<string, string> = {};

  if (!name) errors.name = "Bitte gib einen Produktnamen ein.";
  if (priceCents === undefined) errors.price = "Bitte gib einen gültigen Preis in Euro ein.";
  if (minimumStock === undefined) errors.minimumStock = "Bitte gib eine ganze Zahl ab 0 ein.";
  if (allergenStatus !== "UNREVIEWED" && allergenStatus !== "NONE" && allergenStatus !== "NOTICE") {
    errors.allergenStatus = "Bitte gib den Prüfstatus an.";
    return { errors };
  }
  if (allergenStatus === "NOTICE" && !allergenInfo) errors.allergenInfo = "Bitte gib den Allergenhinweis ein.";
  if (allergenStatus !== "NOTICE" && allergenInfo) errors.allergenInfo = "Leere den Hinweis oder wähle „Geprüft – mit Allergenhinweis“.";

  if (Object.keys(errors).length || priceCents === undefined || minimumStock === undefined) return { errors };

  const product = { name, priceCents, allergenInfo, allergenStatus, minimumStock } as const;
  if (!id) {
    await db.product.create({ data: product });
    return { message: "Produkt angelegt." };
  }

  const requiresRemovalConfirmation = !allergenInfo && data.get("confirmAllergenRemoval") !== "yes";
  return db.$transaction(async (tx): Promise<FormState> => {
    const [updated] = await tx.product.updateManyAndReturn({
      where: {
        id,
        ...(requiresRemovalConfirmation ? { allergenInfo: "" } : {}),
        NOT: product,
      },
      data: product,
    });
    const saved = updated ?? await tx.product.findUnique({ where: { id } });
    if (!saved) return { errors: { form: "Dieses Produkt wurde nicht gefunden." } };
    if (!updated && requiresRemovalConfirmation && saved.allergenInfo) {
      return { errors: { confirmAllergenRemoval: "Bitte bestätige das Entfernen des vorhandenen Hinweises." } };
    }

    return {
      message: updated ? "Produkt gespeichert." : "Keine Änderungen vorhanden.",
      values: {
        name: saved.name,
        price: (saved.priceCents / 100).toFixed(2).replace(".", ","),
        minimumStock: String(saved.minimumStock),
        allergenStatus: saved.allergenStatus,
        allergenInfo: saved.allergenInfo,
      },
    };
  });
}

const berlinDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" });

export function berlinCalendarDate(now: Date) {
  return calendarDate(berlinDate.format(now))!;
}

export function clearanceQuantity(batch: { clearanceCandidate: boolean; availableQuantity: number }, availableStock: number) {
  return batch.clearanceCandidate ? Math.min(batch.availableQuantity, availableStock) : 0;
}

export async function bookBatch(db: PrismaClient, data: FormData): Promise<FormState> {
  const productId = integer(field(data, "productId"));
  const producedQuantity = integer(field(data, "producedQuantity"));
  const manufacturedOn = calendarDate(field(data, "manufacturedOn"));
  const bestBefore = calendarDate(field(data, "bestBefore"));
  const today = berlinDate.format(new Date());
  const errors: Record<string, string> = {};

  if (!productId) errors.productId = "Bitte wähle ein Produkt.";
  if (!producedQuantity) errors.producedQuantity = "Bitte gib eine ganze Stückzahl ab 1 ein.";
  if (!manufacturedOn || field(data, "manufacturedOn") > today) {
    errors.manufacturedOn = "Bitte gib ein gültiges Herstellungsdatum bis heute ein.";
  }
  if (!bestBefore || (manufacturedOn && bestBefore < manufacturedOn)) {
    errors.bestBefore = "Das Mindesthaltbarkeitsdatum darf nicht vor der Herstellung liegen.";
  }

  if (!productId || !producedQuantity || !manufacturedOn || !bestBefore || Object.keys(errors).length) {
    return { errors };
  }

  const product = await db.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) return { errors: { productId: "Dieses Produkt wurde nicht gefunden." } };

  await db.batch.create({
    data: { productId, producedQuantity, availableQuantity: producedQuantity, manufacturedOn, bestBefore },
  });
  return { message: "Charge eingebucht. Der Bestand wurde aktualisiert." };
}

export function reservedQuantity(position: { quantity: number; openQuantity: number; deliveredQuantity: number }) {
  return position.quantity - position.openQuantity - position.deliveredQuantity;
}

export async function getInventory(db: Pick<PrismaClient, "product">, productIds?: number[], now = new Date()) {
  const cutoff = berlinCalendarDate(now);
  const products = await db.product.findMany({
    where: productIds ? { id: { in: productIds } } : undefined,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    include: {
      batches: { orderBy: [{ bestBefore: "asc" }, { id: "asc" }] },
      positions: {
        where: { order: { status: "CONFIRMED" } },
        orderBy: [{ order: { confirmedAt: "asc" } }, { orderId: "asc" }],
        select: { id: true, quantity: true, openQuantity: true, deliveredQuantity: true },
      },
    },
  });
  return products.map(({ positions, ...product }) => {
    const batches = product.batches.map((batch) => {
      const daysRemaining = (batch.bestBefore.getTime() - cutoff.getTime()) / 86_400_000;
      return { ...batch, daysRemaining, expired: daysRemaining < 0, clearanceCandidate: daysRemaining >= 0 && daysRemaining < 30 };
    });
    const deliverableStock = batches.reduce((total, batch) => total + (batch.expired ? 0 : batch.availableQuantity), 0);
    let availableStock = deliverableStock;
    let openDemand = 0;
    const reservations = new Map<number, number>();
    for (const position of positions) {
      // Preserve existing claims in confirmation order when expiry reduces stock.
      const reserved = Math.min(availableStock, reservedQuantity(position));
      reservations.set(position.id, reserved);
      availableStock -= reserved;
      openDemand += position.quantity - position.deliveredQuantity - reserved;
    }
    return { ...product, batches, availableStock, reservedStock: deliverableStock - availableStock, openDemand, reservations };
  });
}
