import type { SalesChannel } from "../generated/prisma/client";

export const salesChannelLabel: Record<SalesChannel, string> = {
  WEBSITE: "Website",
  INSTAGRAM: "Instagram",
  EMAIL: "E-Mail",
  FAIR: "Messe",
};
