import "./globals.css";

export const metadata = {
  title: "GitHub Wrap",
  description: "A short visual story of your public GitHub year.",
};

export const viewport = { viewportFit: "cover" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
