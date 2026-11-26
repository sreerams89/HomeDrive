import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RegisterServiceWorker } from "@/components/register-sw";

export const metadata: Metadata = {
  title: { default: "HomeDrive", template: "%s · HomeDrive" },
  description: "Your private drive, on your own hard disk.",
  applicationName: "HomeDrive",
  appleWebApp: { capable: true, title: "HomeDrive", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fc" },
    { media: "(prefers-color-scheme: dark)", color: "#10131a" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider delay={200}>{children}</TooltipProvider>
          <Toaster position="bottom-center" offset={{ bottom: 24 }} mobileOffset={{ bottom: 88, left: 12, right: 12 }} richColors />
          <RegisterServiceWorker />
        </ThemeProvider>
      </body>
    </html>
  );
}
