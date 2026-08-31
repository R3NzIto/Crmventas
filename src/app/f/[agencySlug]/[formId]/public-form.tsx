"use client";

import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormFieldInput } from "@/modules/forms/form.schemas";

interface PublicFormProps {
  agencyName: string;
  agencySlug: string;
  formId: string;
  formName: string;
  fields: FormFieldInput[];
}

function inputType(type: FormFieldInput["type"]): string {
  if (type === "email") {
    return "email";
  }
  if (type === "phone") {
    return "tel";
  }
  return "text";
}

function initialValue(field: FormFieldInput): string | boolean {
  return field.type === "checkbox" ? false : "";
}

function fieldValue(formData: FormData, field: FormFieldInput): unknown {
  if (field.type === "checkbox") {
    return formData.get(field.id) === "on";
  }
  return String(formData.get(field.id) ?? "").trim();
}

const controlClass =
  "w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 text-body-md text-on-surface outline-none transition-colors duration-200 placeholder:text-secondary focus:border-primary focus:ring-2 focus:ring-primary/20";

export function PublicForm({ agencyName, agencySlug, formId, formName, fields }: PublicFormProps) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const defaultValues = useMemo(() => {
    return Object.fromEntries(fields.map((field) => [field.id, initialValue(field)]));
  }, [fields]);

  async function submitForm(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setStatus("sending");
    setError(null);

    const formData = new FormData(event.currentTarget);
    const data = Object.fromEntries(fields.map((field) => [field.id, fieldValue(formData, field)]));

    const response = await fetch(`/api/public/forms/${agencySlug}/${formId}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data })
    });

    if (!response.ok) {
      const payload = (await response.json()) as { error?: string };
      setError(payload.error ?? "No se pudo enviar el formulario");
      setStatus("error");
      return;
    }

    setStatus("sent");
    setResetKey((current) => current + 1);
  }

  if (status === "sent") {
    return (
      <div className="w-full max-w-lg text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-fixed">
          <CheckCircle2 className="h-7 w-7 text-primary" strokeWidth={1.75} />
        </span>
        <h1 data-testid="public-form-success" className="mt-6 text-[1.75rem] font-semibold tracking-[-0.02em] text-on-surface">
          Formulario enviado
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-body-md leading-relaxed text-secondary">
          Gracias. El equipo de {agencyName} recibió tu consulta y va a contactarte a la brevedad.
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="mt-8 inline-flex h-10 items-center rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-label-md font-semibold text-on-surface transition-colors duration-200 hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Enviar otra respuesta
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl">
      <div className="mb-8">
        <p className="inline-flex rounded-full bg-primary-fixed px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-fixed-foreground">
          {agencyName}
        </p>
        <h1 className="mt-4 text-[clamp(1.75rem,3.5vw,2.5rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-on-surface">{formName}</h1>
        <p className="mt-3 text-body-lg leading-relaxed text-secondary">Completá tus datos y te contactamos a la brevedad.</p>
      </div>

      {/*
        Doble bisel: la caja exterior enmarca al formulario para que no quede
        apoyado plano sobre el fondo.
      */}
      <div className="rounded-2xl bg-surface-container p-1.5 shadow-md ring-1 ring-inset ring-outline-variant/60">
        <form
          key={resetKey}
          onSubmit={(event) => void submitForm(event)}
          className="space-y-5 rounded-[calc(1rem-0.375rem)] bg-surface-container-lowest p-6 sm:p-7"
        >
          {fields.map((field) => (
            <div key={field.id} className="space-y-2">
              {field.type === "checkbox" ? (
                <label className="flex items-start gap-2.5 text-body-md text-on-surface">
                  <input
                    name={field.id}
                    type="checkbox"
                    required={field.required}
                    defaultChecked={Boolean(defaultValues[field.id])}
                    className="mt-0.5 h-4 w-4 rounded border-outline-variant accent-[hsl(var(--primary))]"
                  />
                  <span>
                    {field.label}
                    {field.required ? <span className="text-destructive"> *</span> : null}
                  </span>
                </label>
              ) : (
                <>
                  <Label htmlFor={field.id}>
                    {field.label}
                    {field.required ? <span className="text-destructive"> *</span> : null}
                  </Label>
                  {field.type === "textarea" ? (
                    <textarea id={field.id} name={field.id} required={field.required} rows={4} className={`${controlClass} min-h-28 py-2.5`} />
                  ) : field.type === "select" ? (
                    <select id={field.id} name={field.id} required={field.required} className={`${controlClass} h-11`}>
                      <option value="">Seleccionar</option>
                      {field.options.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input id={field.id} name={field.id} required={field.required} type={inputType(field.type)} className="h-11" />
                  )}
                </>
              )}
            </div>
          ))}

          {error ? (
            <p role="alert" className="rounded-lg bg-destructive-container px-3 py-2.5 text-body-sm text-destructive-container-foreground">
              {error}
            </p>
          ) : null}

          <button
            data-testid="public-form-submit"
            type="submit"
            disabled={status === "sending"}
            className="group flex h-11 w-full items-center justify-between rounded-lg bg-primary pl-4 pr-1.5 text-label-md font-semibold text-primary-foreground shadow-sm transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
          >
            {status === "sending" ? "Enviando..." : "Enviar formulario"}
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary-foreground/15 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </span>
          </button>
        </form>
      </div>

      <p className="mt-6 text-center text-body-sm text-secondary">
        Tus datos se envían directamente a {agencyName}.
      </p>
    </div>
  );
}
