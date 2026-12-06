import localFont from "next/font/local";
import "./globals.css";

const mori = localFont({
  variable: "--font-mori",
  display: "swap",
  src: [
    { path: "./fonts/MoriGothic-ExtraLight.ttf", weight: "200", style: "normal" },
    { path: "./fonts/MoriGothic-Light.ttf", weight: "300", style: "normal" },
    { path: "./fonts/MoriGothic-Normal.ttf", weight: "350", style: "normal" },
    { path: "./fonts/MoriGothic-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/MoriGothic-Medium.ttf", weight: "500", style: "normal" },
    { path: "./fonts/MoriGothic-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "./fonts/MoriGothic-Bold.ttf", weight: "700", style: "normal" },
  ],
});

export const metadata = {
  title: "Git Preety Skins · animated themes for your GitHub profile README",
  description: "Animated, data-driven themes for your GitHub profile README. Pick a theme, enter your username, paste one snippet.",
};

// Sets the site's colour scheme before the first paint, so a dark-mode visitor never sees a white
// flash: the choice saved by the switch in the top bar, else the system setting.
const SCHEME_SCRIPT = `try{var m=localStorage.getItem("gp-site-mode");if(m!=="light"&&m!=="dark")m=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=m}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={mori.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCHEME_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
