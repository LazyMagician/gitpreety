import "./globals.css";

export const metadata = {
  title: "Git Preety Skins · animated themes for your GitHub profile README",
  description: "Animated, data-driven themes for your GitHub profile README. Pick a theme, enter your username, paste one snippet.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
