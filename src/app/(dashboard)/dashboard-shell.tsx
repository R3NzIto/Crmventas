"use client";

import { AppWindow, Bell, Building2, LogOut, Plus } from "lucide-react";
import { signOut } from "next-auth/react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { DashboardNav } from "@/app/(dashboard)/dashboard-nav";
import { CommandPalette } from "@/components/ui/command-palette";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { brandPalette, isValidBrandColor } from "@/lib/brand";

interface MeResponse {
  data: {
    id: string;
    email: string;
    role: string;
    agency: {
      name: string;
      slug: string;
      logo: string | null;
      primaryColor: string | null;
      plan: string;
    };
  };
}

export function DashboardShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const [me, setMe] = useState<MeResponse["data"] | null>(null);

  useEffect(() => {
    async function loadMe(): Promise<void> {
      const response = await fetch("/api/me");
      if (!response.ok) {
        return;
      }
      const payload = (await response.json()) as MeResponse;
      setMe(payload.data);
    }
    void loadMe();
  }, []);

  const style = useMemo(() => {
    const primaryColor = me?.agency.primaryColor;
    if (!isValidBrandColor(primaryColor)) {
      return undefined;
    }
    return brandPalette(primaryColor);
  }, [me]);

  return (
    <div className="min-h-screen bg-background text-on-surface" style={style}>
      <aside className="fixed left-0 top-0 z-50 flex h-full w-sidebar-width flex-col border-r border-outline-variant bg-surface-container-lowest py-stack-lg">
        <div className="mb-stack-lg flex items-center gap-3 px-container-padding">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-body-lg font-semibold leading-tight tracking-[-0.01em] text-on-surface">{me?.agency.name ?? "CRM Ventas"}</p>
            <p className="truncate text-label-sm uppercase tracking-wider text-secondary">{me?.agency.plan ?? "Workspace de agencia"}</p>
          </div>
        </div>
        <DashboardNav />
        <div className="mx-3 mt-auto space-y-2 border-t border-outline-variant pt-stack-md">
          <div className="rounded-lg bg-surface-container-low px-3 py-2">
            <p className="truncate text-label-md text-on-surface">{me?.email ?? "Cargando usuario..."}</p>
            <p className="text-label-sm uppercase text-secondary">{me?.role ?? ""}</p>
          </div>
          <Button variant="ghost" className="w-full justify-start text-secondary hover:bg-surface-container-low hover:text-on-surface" onClick={() => void signOut({ callbackUrl: "/login" })}>
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </Button>
        </div>
      </aside>

      <header className="fixed right-0 top-0 z-40 flex h-16 w-[calc(100%-240px)] items-center justify-between border-b border-outline-variant bg-surface px-gutter">
        <div className="min-w-0">
          <p className="truncate text-label-md font-semibold text-on-surface">Workspace comercial</p>
          <p className="truncate text-label-sm text-secondary">CRM, inbox, formularios y automatizaciones</p>
        </div>
        <div className="flex items-center gap-stack-sm">
          <CommandPalette />
          <ThemeToggle />
          <Button variant="ghost" className="h-9 w-9 px-0 text-secondary hover:bg-surface-container-low hover:text-primary" aria-label="Notificaciones">
            <Bell className="h-4 w-4" />
          </Button>
          <Button variant="ghost" className="h-9 w-9 px-0 text-secondary hover:bg-surface-container-low hover:text-primary" aria-label="Aplicaciones">
            <AppWindow className="h-4 w-4" />
          </Button>
          <Button className="rounded bg-primary px-4 text-label-md text-primary-foreground hover:bg-primary-container">
            <Plus className="h-4 w-4" />
            Nuevo registro
          </Button>
          <div className="ml-1 flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant bg-tertiary-fixed text-label-md font-semibold text-tertiary">
            {me?.email?.slice(0, 1).toUpperCase() ?? "U"}
          </div>
        </div>
      </header>

      <main className="ml-sidebar-width mt-16 min-h-[calc(100vh-64px)] min-w-0 bg-background">{children}</main>
    </div>
  );
}
