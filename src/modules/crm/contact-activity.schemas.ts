import { z } from "zod";

export const createNoteSchema = z.object({
  body: z.string().trim().min(1).max(5000)
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  dueAt: z.string().datetime().optional(),
  assignedToId: z.string().optional()
});

export const updateTaskSchema = z.object({
  status: z.enum(["pending", "done"])
});

export type CrmCreateNoteInput = z.infer<typeof createNoteSchema>;
export type CrmCreateTaskInput = z.infer<typeof createTaskSchema>;
export type CrmUpdateTaskInput = z.infer<typeof updateTaskSchema>;
