import type { MetadataRoute } from "next";

const origin = "https://saltlightchurch.vercel.app";
const paths = ["/", "/about", "/visit", "/worship", "/ministries", "/missions", "/get-involved", "/events", "/contact", "/give"];

export default function sitemap(): MetadataRoute.Sitemap {
  return paths.map((path) => ({ url: origin + path, changeFrequency: "monthly", priority: path === "/" ? 1 : 0.6 }));
}
