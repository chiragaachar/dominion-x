import "@fontsource-variable/inter/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./theme.css";
import "./workspace.css";
import "./terminal.css";
import "./studio.css";
import "./lab.css";
import "./mobile.css";
import "./chartTools.css";
import { connection } from "next/server";
export const metadata = {
  title: "Dominion X · ICT Dominions",
  description: "Private market analysis workspace",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/mark.svg", apple: "/icon-192.png" },
  robots: { index: false, follow: false },
};
export const viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
