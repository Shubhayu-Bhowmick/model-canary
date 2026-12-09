import type { MetadataRoute } from "next";

const SITE = "https://model-canary.vercel.app";

const ROUTES = [
  "",
  "/dashboard",
  "/docs",
  "/docs/corpus",
  "/docs/determinism",
  "/docs/scoring",
  "/docs/judge",
  "/docs/drift-detection",
  "/docs/parameters",
  "/docs/limitations",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((path) => ({
    url: `${SITE}${path}`,
    lastModified: new Date(),
    changeFrequency: path === "/dashboard" ? "hourly" : "weekly",
    priority: path === "" ? 1 : path === "/dashboard" ? 0.9 : 0.7,
  }));
}
