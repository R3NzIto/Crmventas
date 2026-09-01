"use client";

import { AlertCircle, ArrowRight } from "lucide-react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(event.currentTarget);
    const result = await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirect: false
    });

    setLoading(false);

    if (result?.error) {
      setError("Email o contraseña inválidos.");
      return;
    }

    router.push(searchParams.get("callbackUrl") ?? "/dashboard");
    router.refresh();
  }

  return (
    <div className="w-full max-w-[26rem]">
      <div className="mb-8">
        <h2 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-on-surface">Iniciá sesión</h2>
        <p className="mt-1.5 text-body-md text-secondary">Ingresá al workspace de tu agencia.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            className="h-11"
            defaultValue="demo@crmventas.local"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            className="h-11"
            defaultValue="Demo1234!"
          />
        </div>

        {error ? (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive-container px-3 py-2.5 text-body-sm text-destructive-container-foreground">
            <AlertCircle className="mt-px h-4 w-4 shrink-0" strokeWidth={1.75} />
            {error}
          </p>
        ) : null}

        {/*
          Boton nativo en lugar del Button compartido: necesita alto propio, el
          icono anidado en su circulo y una curva de easing distinta a la del resto.
        */}
        <button
          data-testid="login-submit"
          type="submit"
          disabled={loading}
          className="group flex h-11 w-full items-center justify-between rounded-lg bg-primary pl-4 pr-1.5 text-label-md font-semibold text-primary-foreground shadow-sm transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
        >
          {loading ? "Ingresando..." : "Ingresar"}
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary-foreground/15 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </span>
        </button>
      </form>

      <p className="mt-7 text-body-sm text-secondary">
        ¿No tenés agencia?{" "}
        <Link className="font-semibold text-primary underline-offset-4 hover:underline" href="/register">
          Creá una
        </Link>
      </p>
    </div>
  );
}
