import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contact: { findFirst: vi.fn() },
    user: { findFirst: vi.fn() },
    note: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), delete: vi.fn() },
    task: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() }
  }
}));

import { prisma } from "@/lib/prisma";
import { ContactNotFoundError, TaskNotFoundError, createContactActivityService } from "@/modules/crm/contact-activity.service";

const service = createContactActivityService();

describe("contact activity service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("scopes note listing by contact and agency", async () => {
    vi.mocked(prisma.note.findMany).mockResolvedValue([]);

    await service.listNotes("contact-1", "agency-1");

    expect(prisma.note.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { contactId: "contact-1", agencyId: "agency-1" } })
    );
  });

  it("refuses to attach a note to a contact of another agency", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue(null);

    await expect(service.createNote("contact-de-otra", "agency-1", "user-1", { body: "Hola" })).rejects.toBeInstanceOf(
      ContactNotFoundError
    );
    expect(prisma.note.create).not.toHaveBeenCalled();
  });

  it("stores the author with the note", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue({ id: "contact-1" } as never);
    vi.mocked(prisma.note.create).mockResolvedValue({ id: "note-1" } as never);

    await service.createNote("contact-1", "agency-1", "user-1", { body: "Llamado hecho" });

    expect(prisma.note.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { contactId: "contact-1", agencyId: "agency-1", authorId: "user-1", body: "Llamado hecho" }
      })
    );
  });

  it("refuses to assign a task to a user of another agency", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue({ id: "contact-1" } as never);
    vi.mocked(prisma.user.findFirst).mockResolvedValue(null);

    // Sin esta guarda, un assignedToId ajeno filtraria la tarea fuera del tenant.
    await expect(
      service.createTask("contact-1", "agency-1", { title: "Llamar", assignedToId: "user-de-otra-agencia" })
    ).rejects.toBeInstanceOf(ContactNotFoundError);
    expect(prisma.task.create).not.toHaveBeenCalled();
  });

  it("creates a task with a parsed due date", async () => {
    vi.mocked(prisma.contact.findFirst).mockResolvedValue({ id: "contact-1" } as never);
    vi.mocked(prisma.task.create).mockResolvedValue({ id: "task-1" } as never);

    await service.createTask("contact-1", "agency-1", { title: "Llamar", dueAt: "2026-09-05T15:00:00.000Z" });

    const args = vi.mocked(prisma.task.create).mock.calls[0][0];
    expect(args.data.dueAt).toEqual(new Date("2026-09-05T15:00:00.000Z"));
  });

  it("stamps completedAt when a task is closed and clears it when reopened", async () => {
    vi.mocked(prisma.task.findFirst).mockResolvedValue({ id: "task-1" } as never);
    vi.mocked(prisma.task.update).mockResolvedValue({ id: "task-1" } as never);

    await service.updateTaskStatus("task-1", "agency-1", { status: "done" });
    expect(vi.mocked(prisma.task.update).mock.calls[0][0].data.completedAt).toBeInstanceOf(Date);

    await service.updateTaskStatus("task-1", "agency-1", { status: "pending" });
    expect(vi.mocked(prisma.task.update).mock.calls[1][0].data.completedAt).toBeNull();
  });

  it("refuses to update a task of another agency", async () => {
    vi.mocked(prisma.task.findFirst).mockResolvedValue(null);

    await expect(service.updateTaskStatus("task-ajena", "agency-1", { status: "done" })).rejects.toBeInstanceOf(TaskNotFoundError);
    expect(prisma.task.update).not.toHaveBeenCalled();
  });
});
