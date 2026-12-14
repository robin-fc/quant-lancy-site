import { siteUrl } from "@/lib/site-url";
import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap { const origin = siteUrl(); return ["", "/guide", "/markets"].map(path => ({ url: `${origin}${path}` })); }
