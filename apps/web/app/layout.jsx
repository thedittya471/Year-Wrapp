import SiteAnalytics from "../components/SiteAnalytics.jsx";
import "lenis/dist/lenis.css";
import "./globals.css";
import "./tokens.css";
import "./launch.css";

export const metadata = {
  metadataBase: new URL("https://remnance.devclubxnst.com"),
  applicationName: "GitHub Wrap by DevClub",
  authors: [{ name: "DevClub" }],
  title: "GitHub Wrap — 2026",
  description: "A visual story of your GitHub year, from your first commit to your busiest projects.",
  other: { "page-type": "software", "site-kind": "software" },
  openGraph: {
    siteName: "DevClub",
    images: [{ url: "/devclub.png", width: 200, height: 200, alt: "DevClub" }],
    title: "GitHub Wrap 2026",
    description: "A visual story of your GitHub year, from your first commit to your busiest projects.",
  },
};

export const viewport = { viewportFit: "cover" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-type="software">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;700&family=IBM+Plex+Mono:wght@400;600&family=Unbounded:wght@700;800&display=swap"
        />
      </head>
      <body>
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
