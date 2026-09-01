import type { Metadata } from "next";
import { Familjen_Grotesk, Literata } from "next/font/google";
import "./globals.css";

/*
 * Dos familias con trabajos distintos, no una sola para todo:
 * Familjen Grotesk es el chrome de la interfaz (nav, tablas, botones, datos).
 * Literata es la voz del sistema — el texto que la app le "dice" al usuario
 * (las oraciones del dashboard, el timeline de un contacto, las automatizaciones).
 * La letra le indica al usuario quien esta hablando: la maquina o el dato crudo.
 */
const sans = Familjen_Grotesk({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans"
});

const serif = Literata({
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500"],
  style: ["normal", "italic"],
  variable: "--font-serif"
});

export const metadata: Metadata = {
  title: "CRM Ventas",
  description: "Plataforma SaaS de CRM, ventas y automatización"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
