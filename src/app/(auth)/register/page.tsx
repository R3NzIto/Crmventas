import { Palette, ShieldCheck, Users } from "lucide-react";
import { AuthAside } from "@/app/(auth)/auth-aside";
import { RegisterForm } from "@/app/(auth)/register/register-form";

export default function RegisterPage() {
  return (
    <main className="grid min-h-[100dvh] lg:grid-cols-[1.05fr_1fr]">
      <AuthAside
        eyebrow="Empezá gratis"
        title="Tu agencia, con su propio workspace."
        description="Cada agencia opera aislada: sus datos, su equipo, su marca y sus integraciones."
        features={[
          { icon: ShieldCheck, label: "Datos aislados", detail: "Multi-tenant real, sin cruces entre agencias." },
          { icon: Palette, label: "Marca propia", detail: "Tu logo y tu color en todo el panel." },
          { icon: Users, label: "Tu equipo", detail: "Sumá vendedores con roles y permisos." }
        ]}
      />

      <div className="flex items-center justify-center px-6 py-16 sm:px-10">
        <RegisterForm />
      </div>
    </main>
  );
}
