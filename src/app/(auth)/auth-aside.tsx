import { Building2, type LucideIcon } from "lucide-react";

interface AuthFeature {
  icon: LucideIcon;
  label: string;
  detail: string;
}

interface AuthAsideProps {
  eyebrow: string;
  title: string;
  description: string;
  features: AuthFeature[];
}

/**
 * Panel editorial de las pantallas publicas de autenticacion.
 * En movil se colapsa a una cabecera compacta: el panel completo empujaria el
 * formulario fuera de la primera pantalla.
 */
export function AuthAside({ eyebrow, title, description, features }: AuthAsideProps) {
  return (
    <aside className="relative isolate flex flex-col justify-between overflow-hidden bg-primary px-6 py-8 text-primary-foreground sm:px-10 lg:py-16">
      {/* Halo suave para que el panel no sea un bloque plano de color. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-60"
        style={{
          backgroundImage:
            "radial-gradient(60rem 40rem at 15% -10%, hsl(var(--primary-container) / 0.9), transparent 60%), radial-gradient(40rem 30rem at 110% 110%, hsl(var(--primary-fixed) / 0.16), transparent 55%)"
        }}
      />

      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-foreground/12 ring-1 ring-inset ring-primary-foreground/20">
          <Building2 className="h-4.5 w-4.5" />
        </span>
        <span className="text-body-md font-semibold tracking-tight">CRM Ventas</span>
      </div>

      <div className="mt-6 max-w-xl lg:my-0">
        <p className="inline-flex rounded-full bg-primary-foreground/10 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.18em] ring-1 ring-inset ring-primary-foreground/15">
          {eyebrow}
        </p>
        <h1 className="mt-4 text-[clamp(1.6rem,4.2vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em] lg:mt-5">{title}</h1>
        {/* La bajada y las features son contexto de venta: en movil solo empujan
            el formulario abajo del fold, asi que se muestran desde lg. */}
        <p className="mt-4 hidden max-w-md text-body-lg leading-relaxed text-primary-foreground/70 lg:block">{description}</p>
      </div>

      <ul className="hidden gap-3 sm:grid-cols-3 lg:grid lg:gap-4">
        {features.map(({ icon: Icon, label, detail }) => (
          <li
            key={label}
            className="rounded-xl bg-primary-foreground/[0.07] p-3.5 ring-1 ring-inset ring-primary-foreground/10 backdrop-blur-[2px]"
          >
            <Icon className="h-4 w-4 opacity-80" strokeWidth={1.5} />
            <p className="mt-2.5 text-body-sm font-semibold">{label}</p>
            <p className="mt-1 text-body-sm leading-snug text-primary-foreground/60">{detail}</p>
          </li>
        ))}
      </ul>
    </aside>
  );
}
