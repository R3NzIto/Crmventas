import type { Note, Prisma, Task } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { CrmCreateNoteInput, CrmCreateTaskInput, CrmUpdateTaskInput } from "@/modules/crm/contact-activity.schemas";

export class ContactNotFoundError extends Error {
  constructor(message = "Contacto no encontrado") {
    super(message);
  }
}

export class TaskNotFoundError extends Error {
  constructor(message = "Tarea no encontrada") {
    super(message);
  }
}

export type NoteWithAuthor = Prisma.NoteGetPayload<{ include: { author: { select: { id: true; email: true } } } }>;
export type TaskWithAssignee = Prisma.TaskGetPayload<{ include: { assignedTo: { select: { id: true; email: true } } } }>;

const noteInclude = { author: { select: { id: true, email: true } } } satisfies Prisma.NoteInclude;
const taskInclude = { assignedTo: { select: { id: true, email: true } } } satisfies Prisma.TaskInclude;

/** Confirma que el contacto pertenece a la agencia antes de colgarle nada. */
async function assertContactInAgency(contactId: string, agencyId: string): Promise<void> {
  const contact = await prisma.contact.findFirst({ where: { id: contactId, agencyId }, select: { id: true } });
  if (!contact) {
    throw new ContactNotFoundError();
  }
}

export function createContactActivityService() {
  return {
    listNotes(contactId: string, agencyId: string): Promise<NoteWithAuthor[]> {
      return prisma.note.findMany({
        where: { contactId, agencyId },
        include: noteInclude,
        orderBy: { createdAt: "desc" }
      });
    },

    async createNote(contactId: string, agencyId: string, authorId: string, input: CrmCreateNoteInput): Promise<NoteWithAuthor> {
      await assertContactInAgency(contactId, agencyId);
      return prisma.note.create({
        data: { contactId, agencyId, authorId, body: input.body },
        include: noteInclude
      });
    },

    async deleteNote(noteId: string, agencyId: string): Promise<Note> {
      const note = await prisma.note.findFirst({ where: { id: noteId, agencyId }, select: { id: true } });
      if (!note) {
        throw new ContactNotFoundError("Nota no encontrada");
      }
      return prisma.note.delete({ where: { id: noteId } });
    },

    listTasks(contactId: string, agencyId: string): Promise<TaskWithAssignee[]> {
      return prisma.task.findMany({
        where: { contactId, agencyId },
        include: taskInclude,
        // Pendientes primero, y dentro de cada grupo lo que vence antes.
        orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }]
      });
    },

    async createTask(contactId: string, agencyId: string, input: CrmCreateTaskInput): Promise<TaskWithAssignee> {
      await assertContactInAgency(contactId, agencyId);

      // Un assignedToId de otra agencia filtraria la tarea fuera del tenant.
      if (input.assignedToId) {
        const assignee = await prisma.user.findFirst({ where: { id: input.assignedToId, agencyId }, select: { id: true } });
        if (!assignee) {
          throw new ContactNotFoundError("Usuario asignado no encontrado");
        }
      }

      return prisma.task.create({
        data: {
          contactId,
          agencyId,
          title: input.title,
          description: input.description,
          dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
          assignedToId: input.assignedToId
        },
        include: taskInclude
      });
    },

    async updateTaskStatus(taskId: string, agencyId: string, input: CrmUpdateTaskInput): Promise<TaskWithAssignee> {
      const task = await prisma.task.findFirst({ where: { id: taskId, agencyId }, select: { id: true } });
      if (!task) {
        throw new TaskNotFoundError();
      }
      return prisma.task.update({
        where: { id: taskId },
        data: {
          status: input.status,
          completedAt: input.status === "done" ? new Date() : null
        },
        include: taskInclude
      });
    }
  };
}

export const contactActivityService = createContactActivityService();
