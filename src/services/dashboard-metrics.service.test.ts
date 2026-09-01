import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { getDashboardMetrics } from "@/services/dashboard-metrics.service";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    deal: {
      findMany: vi.fn()
    },
    conversation: {
      count: vi.fn(),
      findMany: vi.fn()
    },
    task: {
      findMany: vi.fn()
    }
  }
}));

function conversationFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: "conversation-1",
    channel: "email",
    unreadCount: 0,
    lastMessageAt: new Date("2026-06-04T12:00:00.000Z"),
    contact: {
      id: "contact-1",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      phone: null,
      deals: []
    },
    leadQualifications: [],
    ...overrides
  };
}

describe("dashboard metrics service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // deal.findMany se usa dos veces (open y won): por defecto ambas vacias.
    vi.mocked(prisma.deal.findMany).mockResolvedValue([]);
    vi.mocked(prisma.conversation.count).mockResolvedValue(0);
    vi.mocked(prisma.conversation.findMany).mockResolvedValue([]);
    vi.mocked(prisma.task.findMany).mockResolvedValue([]);
  });

  it("scopes every query by agencyId", async () => {
    await getDashboardMetrics("agency-1");

    expect(prisma.conversation.count).toHaveBeenCalledWith({
      where: { agencyId: "agency-1", status: { not: "CLOSED" } }
    });
    expect(prisma.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { agencyId: "agency-1", status: "pending" } })
    );
  });

  it("uses the AI recommendation as the queue sentence when the conversation is qualified", async () => {
    vi.mocked(prisma.conversation.findMany).mockResolvedValue([
      conversationFixture({
        unreadCount: 1,
        leadQualifications: [{ leadScore: 88, recommendedAction: "Respondele a Ada con el detalle del paquete." }]
      })
    ] as unknown as Awaited<ReturnType<typeof prisma.conversation.findMany>>);

    const metrics = await getDashboardMetrics("agency-1");

    expect(metrics.queue[0]).toMatchObject({
      contactName: "Ada Lovelace",
      score: 88,
      sentence: "Respondele a Ada con el detalle del paquete."
    });
  });

  it("falls back to a template sentence when there is no AI qualification yet", async () => {
    vi.mocked(prisma.conversation.findMany).mockResolvedValue([
      conversationFixture({ unreadCount: 2, leadQualifications: [] })
    ] as unknown as Awaited<ReturnType<typeof prisma.conversation.findMany>>);

    const metrics = await getDashboardMetrics("agency-1");

    expect(metrics.queue[0].score).toBeNull();
    expect(metrics.queue[0].sentence).toBe("Revisá el mensaje de Ada Lovelace.");
    expect(metrics.queue[0].detail).toContain("2 sin leer");
  });

  it("orders the queue by score, unqualified conversations last", async () => {
    vi.mocked(prisma.conversation.findMany).mockResolvedValue([
      conversationFixture({ id: "c-low", leadQualifications: [{ leadScore: 40, recommendedAction: "Revisar" }] }),
      conversationFixture({ id: "c-none", leadQualifications: [] }),
      conversationFixture({ id: "c-high", leadQualifications: [{ leadScore: 90, recommendedAction: "Responder ya" }] })
    ] as unknown as Awaited<ReturnType<typeof prisma.conversation.findMany>>);

    const metrics = await getDashboardMetrics("agency-1");

    expect(metrics.queue.map((item) => item.id)).toEqual(["c-high", "c-low", "c-none"]);
  });

  it("sums only the contact's open deals into openDealValue", async () => {
    vi.mocked(prisma.conversation.findMany).mockResolvedValue([
      conversationFixture({
        contact: {
          id: "contact-1",
          firstName: "Ada",
          lastName: "Lovelace",
          email: "ada@example.com",
          phone: null,
          deals: [{ value: 1000 }, { value: 500 }]
        }
      })
    ] as unknown as Awaited<ReturnType<typeof prisma.conversation.findMany>>);

    const metrics = await getDashboardMetrics("agency-1");

    expect(metrics.queue[0].openDealValue).toBe(1500);
  });

  it("caps the visible queue and keeps the total open count separate", async () => {
    const many = Array.from({ length: 10 }, (_, i) => conversationFixture({ id: `c-${i}` }));
    vi.mocked(prisma.conversation.findMany).mockResolvedValue(many as unknown as Awaited<ReturnType<typeof prisma.conversation.findMany>>);
    vi.mocked(prisma.conversation.count).mockResolvedValue(47);

    const metrics = await getDashboardMetrics("agency-1");

    expect(metrics.queue).toHaveLength(4);
    expect(metrics.summary.openConversationCount).toBe(47);
  });

  it("computes pipeline value only from open deals", async () => {
    vi.mocked(prisma.deal.findMany).mockImplementation(((args: { where: { status: string } }) => {
      if (args.where.status === "open") {
        return Promise.resolve([{ value: 4200 }, { value: 1800 }]);
      }
      return Promise.resolve([]);
    }) as unknown as typeof prisma.deal.findMany);

    const metrics = await getDashboardMetrics("agency-1");

    expect(metrics.summary.pipelineValue).toBe(6000);
    expect(metrics.summary.openDealCount).toBe(2);
  });

  it("averages close time in days from won deals with a close date", async () => {
    vi.mocked(prisma.deal.findMany).mockImplementation(((args: { where: { status: string } }) => {
      if (args.where.status === "won") {
        return Promise.resolve([
          { createdAt: new Date("2026-01-01T00:00:00.000Z"), closeDate: new Date("2026-01-11T00:00:00.000Z") },
          { createdAt: new Date("2026-02-01T00:00:00.000Z"), closeDate: new Date("2026-02-05T00:00:00.000Z") }
        ]);
      }
      return Promise.resolve([]);
    }) as unknown as typeof prisma.deal.findMany);

    const metrics = await getDashboardMetrics("agency-1");

    // (10 dias + 4 dias) / 2 = 7
    expect(metrics.summary.avgCloseDays).toBe(7);
  });

  it("returns null avgCloseDays instead of fabricating a number when there are no won deals", async () => {
    const metrics = await getDashboardMetrics("agency-1");

    expect(metrics.summary.avgCloseDays).toBeNull();
  });
});
