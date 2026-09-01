import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { contact: { findFirst: vi.fn() } }
}));

import { prisma } from "@/lib/prisma";
import { getContactDetail } from "@/services/contact-detail.service";

function contactFixture() {
  return {
    id: "contact-1",
    agencyId: "agency-1",
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    phone: "+15550123",
    tags: ["vip"],
    source: "Form",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    notes: [
      { id: "note-1", body: "Pidió propuesta", createdAt: new Date("2026-03-01T10:00:00.000Z"), author: { email: "vendedor@demo.local" } }
    ],
    deals: [
      { id: "deal-1", title: "Plan anual", value: 5000, status: "open", stage: { name: "Calificado" } },
      { id: "deal-2", title: "Piloto", value: 500, status: "won", stage: { name: "Ganado" } }
    ],
    formSubmissions: [
      { id: "sub-1", submittedAt: new Date("2026-02-01T09:00:00.000Z"), form: { name: "Captura de leads" } }
    ],
    leadQualifications: [
      { id: "lead-1", createdAt: new Date("2026-04-01T08:00:00.000Z"), leadScore: 88, recommendedAction: "Llamar hoy", intent: "pricing" }
    ],
    conversations: [
      {
        channel: "email",
        messages: [
          { id: "msg-1", direction: "inbound", content: "Hola, quiero precios", sentAt: new Date("2026-05-01T12:00:00.000Z") }
        ]
      }
    ]
  };
}

describe("contact detail service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("looks the contact up scoped by agency", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue(contactFixture() as never);

    await getContactDetail("contact-1", "agency-1");

    expect(prisma.contact.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "contact-1", agencyId: "agency-1" } })
    );
  });

  it("returns null for a contact of another agency", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue(null);

    expect(await getContactDetail("contact-ajeno", "agency-1")).toBeNull();
  });

  it("merges every source into one timeline sorted newest first", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue(contactFixture() as never);

    const detail = await getContactDetail("contact-1", "agency-1");

    expect(detail?.timeline.map((entry) => entry.kind)).toEqual(["message", "lead", "note", "form", "deal", "deal"]);
    const times = detail?.timeline.map((entry) => entry.at.getTime()) ?? [];
    expect([...times]).toEqual([...times].sort((a, b) => b - a));
  });

  it("only counts open deals in the pipeline value", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue(contactFixture() as never);

    const detail = await getContactDetail("contact-1", "agency-1");

    // El deal ganado de 500 no suma: la ficha muestra lo que sigue en juego.
    expect(detail?.openDealsValue).toBe(5000);
    expect(detail?.dealCount).toBe(2);
  });
});
