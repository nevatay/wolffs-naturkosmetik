import type { PrismaClient } from "../generated/prisma/client";
import { berlinCalendarDate, calendarDate, field, integer, type FormState } from "./inventory";

export function discountBasisPoints(discount: string) {
  const [whole, fraction = ""] = discount.split(/[,.]/);
  const parsed = /^\d+(?:[,.]\d{1,2})?$/.test(discount)
    ? integer(whole + fraction.padEnd(2, "0"))
    : undefined;
  return parsed !== undefined && parsed <= 10000 ? parsed : undefined;
}

export function discountedPrice(priceCents: number, discountBps: number) {
  return Math.round(priceCents * (10000 - discountBps) / 10000);
}

export function clearancePrice(priceCents: number, discountBps: number) {
  const price = discountedPrice(priceCents, discountBps);
  return price > 0 && price < priceCents ? price : undefined;
}

export async function saveAgreement(db: PrismaClient, data: FormData): Promise<FormState> {
  const customerId = integer(field(data, "customerId"));
  const minimumQuantity = integer(field(data, "minimumQuantity"));
  const paymentDays = integer(field(data, "paymentDays"));
  const discountBps = discountBasisPoints(field(data, "discount"));
  const validFrom = calendarDate(field(data, "validFrom"));
  const end = field(data, "validThrough");
  const validThrough = calendarDate(end);
  const errors: Record<string, string> = {};

  if (!minimumQuantity) errors.minimumQuantity = "Bitte gib eine ganze Stückzahl ab 1 ein.";
  if (discountBps === undefined) errors.discount = "Bitte gib 0 bis 100 Prozent mit höchstens zwei Nachkommastellen ein.";
  if (paymentDays === undefined) {
    errors.paymentDays = "Bitte gib eine ganze Zahl ab 0 ein.";
  } else if (!Number.isFinite(paymentDeadline(new Date(), "RESELLER", paymentDays)?.getTime())) {
    errors.paymentDays = "Das Zahlungsziel liegt außerhalb des darstellbaren Datumsbereichs.";
  }
  if (!validFrom) errors.validFrom = "Bitte gib ein gültiges Startdatum ein.";
  if (end && (!validThrough || (validFrom && validThrough < validFrom))) {
    errors.validThrough = "Bitte gib ein gültiges Enddatum ab dem Startdatum ein.";
  }
  if (!customerId) errors.form = "Bitte wähle einen Wiederverkäufer aus.";
  if (Object.keys(errors).length) return { errors };

  try {
    await db.customer.update({
      where: { id: customerId!, type: "RESELLER" },
      data: { agreements: { create: {
        minimumQuantity: minimumQuantity!, discountBps: discountBps!, paymentDays: paymentDays!,
        validFrom: validFrom!, validThrough,
      } } },
    });
    return { message: "Vereinbarung gespeichert." };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      if (error.code === "P2002") return { errors: { validFrom: "Für dieses Startdatum gibt es bereits eine Vereinbarung." } };
      if (error.code === "P2025") return { errors: { form: "Bitte wähle einen Wiederverkäufer aus." } };
    }
    throw error;
  }
}

export async function applicableAgreement(
  db: Pick<PrismaClient, "resellerAgreement">,
  customer: { id: number; type: string },
  quantities: ReadonlyMap<number, number>,
  orderedAt: Date,
) {
  if (customer.type !== "RESELLER") return null;
  const day = berlinCalendarDate(orderedAt);
  const agreement = await db.resellerAgreement.findFirst({
    where: { customerId: customer.id, validFrom: { lte: day } },
    orderBy: { validFrom: "desc" },
  });
  const total = [...quantities.values()].reduce((sum, quantity) => sum + quantity, 0);
  return agreement && (!agreement.validThrough || agreement.validThrough >= day) && total >= agreement.minimumQuantity
    ? agreement
    : null;
}

export function positionPrice(priceCents: number, agreement: { discountBps: number } | null, loyalty = false) {
  if (loyalty) return { unitPriceCents: discountedPrice(priceCents, 1000), priceType: "LOYALTY" as const };
  return agreement
    ? { unitPriceCents: discountedPrice(priceCents, agreement.discountBps), priceType: "B2B" as const }
    : { unitPriceCents: priceCents, priceType: "B2C" as const };
}

export function paymentDeadline(confirmedAt: Date, customerType: string, resellerPaymentDays: number | null) {
  const hour = 60 * 60 * 1000;
  if (resellerPaymentDays !== null) return new Date(confirmedAt.getTime() + resellerPaymentDays * 24 * hour);
  return customerType === "PRIVATE" ? new Date(confirmedAt.getTime() + 48 * hour) : null;
}
