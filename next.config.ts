import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: { incomingRequests: { ignore: [/^\/bestaetigen\//, /^\/bestellen\/zugang\//, /^\/anmelden(?:\?|$)/, /^\/instagram\?/] } },
  async headers() {
    return [{
      source: "/:page(anmelden|instagram|verkaeufe|auslieferung|rechnungen|stammkundinnen|kundenverhalten)/:rest*",
      headers: [{ key: "Cache-Control", value: "private, no-store" }],
    }, {
      source: "/",
      headers: [{ key: "Cache-Control", value: "private, no-store" }],
    }, {
      source: "/:path(bestaetigen|bestellen)/:rest*",
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "private, no-store" },
      ],
    }];
  },
  agentRules: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
