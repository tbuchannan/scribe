import type { Metadata } from "next";
import { Providers } from "./providers";
import { AppNavigation } from "@/components/app-navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scribe — Your next chapter",
  description: "Your private career workspace.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          <AppNavigation />
          <main id="main">
            <header className="topbar">
              <span>Your career, thoughtfully told.</span>
              <span className="local-badge">
                <span />
                Local workspace
              </span>
            </header>
            <div className="page-content">{children}</div>
          </main>
        </Providers>
      </body>
    </html>
  );
}
