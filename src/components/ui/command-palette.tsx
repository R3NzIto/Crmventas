"use client";

import { BarChart3, FileText, Inbox, Search, Sparkles, Users, Workflow, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface ContactHit {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  keywords: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: BarChart3, keywords: "resumen metricas inicio" },
  { label: "Contactos", href: "/dashboard/contacts", icon: Users, keywords: "crm clientes leads personas" },
  { label: "Leads IA", href: "/dashboard/leads", icon: Sparkles, keywords: "calificacion score inteligencia" },
  { label: "Pipelines", href: "/dashboard/pipelines", icon: BarChart3, keywords: "oportunidades deals tablero kanban" },
  { label: "Inbox", href: "/dashboard/inbox", icon: Inbox, keywords: "mensajes conversaciones email sms whatsapp" },
  { label: "Automatizaciones", href: "/dashboard/workflows", icon: Workflow, keywords: "workflows triggers reglas" },
  { label: "Formularios", href: "/dashboard/forms", icon: FileText, keywords: "captura leads publico" },
  { label: "Configuración", href: "/dashboard/settings", icon: Workflow, keywords: "ajustes agencia usuarios canales" }
];

function contactName(contact: ContactHit): string {
  return `${contact.firstName} ${contact.lastName}`.trim() || contact.email || "Contacto";
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [contacts, setContacts] = useState<ContactHit[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else {
      setQuery("");
      setContacts([]);
      setActiveIndex(0);
    }
  }, [open]);

  // Busqueda de contactos con debounce: el palette se escribe rapido y no
  // conviene disparar una request por tecla.
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setContacts([]);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/contacts?search=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        if (!response.ok) {
          return;
        }
        const payload = (await response.json()) as { data: ContactHit[] };
        setContacts(payload.data.slice(0, 5));
      } catch {
        // Abortada o red caida: el palette sigue sirviendo para navegar.
      }
    }, 220);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query]);

  const filteredNav = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      return NAV_ITEMS;
    }
    return NAV_ITEMS.filter((item) => `${item.label} ${item.keywords}`.toLowerCase().includes(term));
  }, [query]);

  const results = useMemo(
    () => [
      ...filteredNav.map((item) => ({ kind: "nav" as const, key: item.href, label: item.label, icon: item.icon, href: item.href })),
      ...contacts.map((contact) => ({
        kind: "contact" as const,
        key: contact.id,
        label: contactName(contact),
        hint: contact.email ?? undefined,
        icon: Users,
        href: "/dashboard/contacts"
      }))
    ],
    [filteredNav, contacts]
  );

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router]
  );

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % Math.max(results.length, 1));
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + Math.max(results.length, 1)) % Math.max(results.length, 1));
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const target = results[activeIndex];
      if (target) {
        go(target.href);
      }
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-9 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest pl-3 pr-2 text-body-sm text-secondary transition-colors duration-200 hover:bg-surface-container-low md:flex"
      >
        <Search className="h-4 w-4" strokeWidth={1.75} />
        <span>Buscar</span>
        <kbd className="ml-2 rounded border border-outline-variant bg-surface-container px-1.5 py-0.5 text-label-sm font-medium text-secondary">⌘K</kbd>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh]">
          <button
            type="button"
            aria-label="Cerrar buscador"
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default bg-surface-dim/70 backdrop-blur-sm"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Buscador rápido"
            className="relative w-full max-w-xl overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-lg"
          >
            <div className="flex items-center gap-3 border-b border-outline-variant px-4">
              <Search className="h-4 w-4 shrink-0 text-secondary" strokeWidth={1.75} />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Buscar contactos o ir a una sección..."
                className="h-12 w-full bg-transparent text-body-md text-on-surface outline-none placeholder:text-secondary"
              />
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {results.length === 0 ? (
                <p className="px-3 py-6 text-center text-body-sm text-secondary">Sin resultados para &ldquo;{query}&rdquo;.</p>
              ) : (
                results.map((result, index) => {
                  const Icon = result.icon;
                  return (
                    <button
                      key={`${result.kind}-${result.key}`}
                      type="button"
                      onClick={() => go(result.href)}
                      onMouseEnter={() => setActiveIndex(index)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150",
                        index === activeIndex ? "bg-surface-container" : "hover:bg-surface-container-low"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-secondary" strokeWidth={1.75} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body-sm font-medium text-on-surface">{result.label}</span>
                        {"hint" in result && result.hint ? (
                          <span className="block truncate text-label-sm text-secondary">{result.hint}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-label-sm text-secondary">
                        {result.kind === "contact" ? "Contacto" : "Ir a"}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center gap-4 border-t border-outline-variant px-4 py-2 text-label-sm text-secondary">
              <span>↑↓ navegar</span>
              <span>↵ abrir</span>
              <span>esc cerrar</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
