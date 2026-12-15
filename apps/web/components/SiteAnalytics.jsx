"use client";

import { Analytics } from "@vercel/analytics/next";

// Party invite codes live in the query string, so only the path is reported.
const stripQuery = (event) => ({ ...event, url: event.url.split(/[?#]/)[0] });

export default function SiteAnalytics() {
  return <Analytics beforeSend={stripQuery} />;
}
