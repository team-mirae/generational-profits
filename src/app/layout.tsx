import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Shell } from "@/components/Shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Generational Profits", template: "%s · Generational Profits" },
  description: "A web trading client with its own JSON API and MCP server. Built on superpos by Mirae Research.",
  metadataBase: new URL("https://generational-profits.teammirae.com"),
};

export const viewport: Viewport = { themeColor: "#15171a", colorScheme: "dark light" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-sp-theme="dark" data-gp-conv="global" suppressHydrationWarning>
      <body>
        <Suspense>
          <Shell>{children}</Shell>
        </Suspense>
      </body>
    </html>
  );
}
