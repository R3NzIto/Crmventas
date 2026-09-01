import { BarChart3, Inbox, Workflow } from "lucide-react";
import { Suspense } from "react";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { AuthAside } from "@/app/(auth)/auth-aside";

export default function LoginPage() {
  return (
    // 100dvh y no 100vh: en Safari iOS la barra de direcciones hace saltar el layout.
    <main className="grid min-h-[100dvh] lg:grid-cols-[1.05fr_1fr]">
      <AuthAside
        eyebrow="Plataforma para agencias"
        title="Todo el ciclo de venta en un solo lugar."
        description="CRM, inbox unificado, formularios y automatizaciones. Sin saltar entre diez herramientas."
        features={[
          { icon: Inbox, label: "Inbox unificado", detail: "Email, SMS y WhatsApp en una sola bandeja." },
          { icon: Workflow, label: "Automatizaciones", detail: "Disparadas por formularios, etapas o mensajes." },
          { icon: BarChart3, label: "Pipelines", detail: "Oportunidades que avanzan solas con tus reglas." }
        ]}
      />

      <div className="flex items-center justify-center px-6 py-16 sm:px-10">
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
