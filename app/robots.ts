import type { MetadataRoute } from "next";

// Staff areas are not for search engines. This is a crawler hint, not security: the proxy checks the role cookie.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/org", "/volunteer", "/ngo", "/api"] },
  };
}
