import type { CSSProperties } from "react";

interface Hsl {
  hue: number;
  saturation: number;
  lightness: number;
}

function hexToHsl(hex: string): Hsl {
  const normalized = hex.replace("#", "");
  const red = parseInt(normalized.slice(0, 2), 16) / 255;
  const green = parseInt(normalized.slice(2, 4), 16) / 255;
  const blue = parseInt(normalized.slice(4, 6), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  let hue = 0;
  let saturation = 0;
  const lightness = (max + min) / 2;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === red) {
      hue = (green - blue) / delta + (green < blue ? 6 : 0);
    } else if (max === green) {
      hue = (blue - red) / delta + 2;
    } else {
      hue = (red - green) / delta + 4;
    }
    hue *= 60;
  }

  return { hue: Math.round(hue), saturation: saturation * 100, lightness: lightness * 100 };
}

function channel(value: number): number {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

/** Luminancia relativa segun WCAG, para decidir si el texto encima va claro u oscuro. */
function relativeLuminance(hex: string): number {
  const normalized = hex.replace("#", "");
  const red = channel(parseInt(normalized.slice(0, 2), 16));
  const green = channel(parseInt(normalized.slice(2, 4), 16));
  const blue = channel(parseInt(normalized.slice(4, 6), 16));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function hsl({ hue, saturation, lightness }: Hsl): string {
  return `${hue} ${Math.round(saturation)}% ${Math.round(lightness)}%`;
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

export function isValidBrandColor(value: string | null | undefined): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

/**
 * Deriva la rampa completa de --primary a partir del color de marca de la agencia.
 *
 * Sobreescribir solo --primary deja el resto de la rampa en los valores por defecto:
 * una agencia con marca azul conserva el --primary-container verde, asi que el hover
 * de sus botones cambia de color. Y --primary-foreground fijo en blanco queda
 * ilegible sobre marcas claras, por eso se elige por luminancia.
 */
export function brandPalette(hex: string): CSSProperties {
  const base = hexToHsl(hex);
  const isLight = relativeLuminance(hex) > 0.45;
  const contrastText = isLight ? `${base.hue} 60% 12%` : "0 0% 100%";

  return {
    "--primary": hsl(base),
    "--primary-foreground": contrastText,
    // El contenedor es el estado hover: se oscurece o aclara segun de donde parta.
    "--primary-container": hsl({ ...base, lightness: clamp(base.lightness + (isLight ? -10 : 8), 8, 92) }),
    "--primary-container-foreground": contrastText,
    "--primary-fixed": hsl({ hue: base.hue, saturation: clamp(base.saturation * 0.55, 0, 70), lightness: 92 }),
    "--primary-fixed-dim": hsl({ hue: base.hue, saturation: clamp(base.saturation * 0.5, 0, 60), lightness: 80 }),
    "--primary-fixed-foreground": `${base.hue} 60% 12%`
  } as CSSProperties;
}
