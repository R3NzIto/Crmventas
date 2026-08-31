import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

/*
 * La familia se declaraba como "Inter" en el config y en el CSS, pero nunca se
 * cargaba: sin next/font ni <link>, el navegador caia al font del sistema.
 * Plus Jakarta Sans tiene mas caracter que Inter y se sostiene bien a 13-14px,
 * que es donde vive una tabla de CRM.
 */
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans"
});

export const metadata: Metadata = {
  title: "CRM Ventas",
  description: "Plataforma SaaS de CRM, ventas y automatización"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
