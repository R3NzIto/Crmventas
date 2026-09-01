import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        surface: {
          DEFAULT: "hsl(var(--surface))",
          bright: "hsl(var(--surface-bright))",
          dim: "hsl(var(--surface-dim))",
          container: "hsl(var(--surface-container))",
          "container-lowest": "hsl(var(--surface-container-lowest))",
          "container-low": "hsl(var(--surface-container-low))",
          "container-high": "hsl(var(--surface-container-high))",
          "container-highest": "hsl(var(--surface-container-highest))"
        },
        outline: {
          DEFAULT: "hsl(var(--outline))",
          variant: "hsl(var(--outline-variant))"
        },
        // Faltaban: el codigo usaba text-on-surface (45 veces) y text-on-background
        // (7 veces), que sin definir no generaban ninguna regla CSS.
        "on-surface": {
          DEFAULT: "hsl(var(--on-surface))",
          variant: "hsl(var(--on-surface-variant))"
        },
        "on-background": "hsl(var(--on-background))",
        success: {
          DEFAULT: "hsl(var(--success))",
          container: "hsl(var(--success-container))",
          "container-foreground": "hsl(var(--success-container-foreground))"
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          container: "hsl(var(--warning-container))",
          "container-foreground": "hsl(var(--warning-container-foreground))"
        },
        info: {
          DEFAULT: "hsl(var(--info))",
          container: "hsl(var(--info-container))",
          "container-foreground": "hsl(var(--info-container-foreground))"
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          container: "hsl(var(--primary-container))",
          "container-foreground": "hsl(var(--primary-container-foreground))",
          fixed: "hsl(var(--primary-fixed))",
          "fixed-dim": "hsl(var(--primary-fixed-dim))",
          "fixed-foreground": "hsl(var(--primary-fixed-foreground))"
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))"
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          container: "hsl(var(--secondary-container))",
          "container-foreground": "hsl(var(--secondary-container-foreground))"
        },
        tertiary: {
          DEFAULT: "hsl(var(--tertiary))",
          container: "hsl(var(--tertiary-container))",
          "container-foreground": "hsl(var(--tertiary-container-foreground))",
          fixed: "hsl(var(--tertiary-fixed))",
          "fixed-dim": "hsl(var(--tertiary-fixed-dim))"
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          container: "hsl(var(--destructive-container))",
          "container-foreground": "hsl(var(--destructive-container-foreground))"
        }
      },
      // Radios escalonados: mas cerrados en elementos internos, mas suaves en
      // contenedores. Antes lg y xl valian los dos 8px, sin escala real.
      borderRadius: {
        sm: "3px",
        DEFAULT: "5px",
        md: "7px",
        lg: "10px",
        xl: "14px",
        "2xl": "20px"
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        DEFAULT: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)"
      },
      spacing: {
        "container-padding": "24px",
        "stack-lg": "24px",
        "stack-md": "16px",
        gutter: "16px",
        "sidebar-width": "240px",
        unit: "4px",
        "stack-xs": "4px",
        "stack-sm": "8px"
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "Segoe UI", "Arial", "sans-serif"],
        // La voz del sistema: oraciones que la interfaz le dice al usuario,
        // nunca datos crudos ni chrome. Ver .voz en globals.css.
        serif: ["var(--font-serif)", "Georgia", "ui-serif", "serif"]
      },
      // Tracking negativo en los tamanios grandes y positivo en las etiquetas
      // chicas: sin eso los titulos se ven flojos y las labels apretadas.
      fontSize: {
        "body-sm": ["13px", { lineHeight: "18px", fontWeight: "400" }],
        "body-md": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "body-lg": ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "label-sm": ["11px", { lineHeight: "14px", letterSpacing: "0.04em", fontWeight: "600" }],
        "label-md": ["12px", { lineHeight: "16px", letterSpacing: "0.01em", fontWeight: "500" }],
        "headline-sm": ["18px", { lineHeight: "25px", letterSpacing: "-0.011em", fontWeight: "600" }],
        "display-md": ["24px", { lineHeight: "30px", letterSpacing: "-0.019em", fontWeight: "600" }],
        "display-lg": ["31px", { lineHeight: "37px", letterSpacing: "-0.023em", fontWeight: "600" }]
      }
    }
  },
  plugins: []
};

export default config;
