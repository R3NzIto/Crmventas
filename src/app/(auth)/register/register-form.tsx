"use client";

import { AlertCircle, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function RegisterForm() {
  const router = useRouter();
  const [agencyName, setAgencyName] = useState("");
  const [agencySlug, setAgencySlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function updateAgencyName(value: string): void {
    setAgencyName(value);
    setAgencySlug((current) => current || slugify(value));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const formData = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agencyName,
        agencySlug,
        name: String(formData.get("name") ?? ""),
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? "")
      })
    });
    setSaving(false);

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      setError(payload.error ?? "No se pudo registrar la agencia");
      return;
    }

    router.push("/login");
  }

  return (
    <div className="w-full max-w-[28rem]">
      <div className="mb-8">
        <h2 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-on-surface">Crear agencia</h2>
        <p className="mt-1.5 text-body-md text-secondary">Inicia un nuevo workspace multi-tenant.</p>
      </div>

      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="agencyName">Nombre de la agencia</Label>
          <Input id="agencyName" className="h-11" value={agencyName} onChange={(event) => updateAgencyName(event.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="agencySlug">Slug</Label>
          <Input id="agencySlug" className="h-11" value={agencySlug} onChange={(event) => setAgencySlug(slugify(event.target.value))} required />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="name">Tu nombre</Label>
        <Input id="name" name="name" className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" required className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input id="password" name="password" type="password" minLength={8} required className="h-11" />
      </div>
      {error ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive-container px-3 py-2.5 text-body-sm text-destructive-container-foreground">
          <AlertCircle className="mt-px h-4 w-4 shrink-0" strokeWidth={1.75} />
          {error}
        </p>
      ) : null}

      <button
        data-testid="register-submit"
        type="submit"
        disabled={saving}
        className="group flex h-11 w-full items-center justify-between rounded-lg bg-primary pl-4 pr-1.5 text-label-md font-semibold text-primary-foreground shadow-sm transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
      >
        {saving ? "Creando..." : "Crear agencia"}
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary-foreground/15 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
          <ArrowRight className="h-4 w-4" strokeWidth={2} />
        </span>
      </button>
      </form>

      <p className="mt-7 text-body-sm text-secondary">
        ¿Ya tenés una cuenta?{" "}
        <Link className="font-semibold text-primary underline-offset-4 hover:underline" href="/login">
          Ingresar
        </Link>
      </p>
    </div>
  );
}
