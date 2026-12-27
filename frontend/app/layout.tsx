import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "ResumeForge", description: "Build and maintain professional resumes." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
