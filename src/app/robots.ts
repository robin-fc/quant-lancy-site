import { siteUrl } from "@/lib/site-url";
import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", allow: ["/", "/guide", "/markets"], disallow: ["/api/", "/backtest", "/dashboard", "/strategies", "/signals", "/login", "/register", "/*?*"] }, sitemap: `${siteUrl()}/sitemap.xml` }; }
