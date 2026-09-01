import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    workflowExecution: { findUnique: vi.fn() },
    contact: { findFirst: vi.fn() },
    task: { create: vi.fn() }
  }
}));

vi.mock("@/lib/providers/sendgrid", () => ({
  sendEmail: vi.fn()
}));

vi.mock("@/modules/inbox/inbox.service", () => ({
  inboxService: { sendMessage: vi.fn() }
}));

vi.mock("@/modules/workflows/workflow.queue", () => ({
  workflowQueuePort: { add: vi.fn() },
  workflowRedisConnectionOptions: vi.fn().mockReturnValue({ host: "localhost", port: 6379 })
}));

vi.mock("@/modules/workflows/workflow.repository", () => ({
  workflowRepository: {
    updateExecution: vi.fn(),
    addTag: vi.fn(),
    moveOpenDeal: vi.fn()
  }
}));

import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/providers/sendgrid";
import { inboxService } from "@/modules/inbox/inbox.service";
import { workflowQueuePort } from "@/modules/workflows/workflow.queue";
import { workflowRepository } from "@/modules/workflows/workflow.repository";
import { processWorkflowExecution } from "@/workers/workflow-execution.worker";

const job = {
  executionId: "execution-1",
  workflowId: "workflow-1",
  contactId: "contact-1",
  agencyId: "agency-1"
};

function executionWithSteps(steps: unknown[], log: unknown[] = []) {
  return {
    id: "execution-1",
    workflowId: "workflow-1",
    contactId: "contact-1",
    status: "pending",
    log,
    startedAt: new Date("2026-01-01T00:00:00.000Z"),
    workflow: { id: "workflow-1", agencyId: "agency-1", name: "Demo", trigger: {}, steps, isActive: true }
  } as unknown as Awaited<ReturnType<typeof prisma.workflowExecution.findUnique>>;
}

function lastLog(): Array<{ step: string; status: string; detail?: string }> {
  const calls = vi.mocked(workflowRepository.updateExecution).mock.calls;
  return calls[calls.length - 1][2] as unknown as Array<{ step: string; status: string; detail?: string }>;
}

describe("workflow execution worker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("defers wait_delay to the queue instead of blocking the worker", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps([{ type: "add_tag", tag: "nuevo" }, { type: "wait_delay", delayMs: 3600000 }, { type: "add_tag", tag: "tarde" }])
    );

    await processWorkflowExecution(job);

    expect(workflowQueuePort.add).toHaveBeenCalledWith("run", { ...job, stepIndex: 2 }, { delay: 3600000 });
    // El paso posterior al wait no corre en esta pasada.
    expect(workflowRepository.addTag).toHaveBeenCalledTimes(1);
    expect(workflowRepository.addTag).toHaveBeenCalledWith("agency-1", "contact-1", "nuevo");
  });

  it("caps an oversized wait_delay", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps([{ type: "wait_delay", delayMs: 999999999999 }])
    );

    await processWorkflowExecution(job);

    const maxDelayMs = 7 * 24 * 60 * 60 * 1000;
    expect(workflowQueuePort.add).toHaveBeenCalledWith("run", expect.anything(), { delay: maxDelayMs });
  });

  it("resumes from stepIndex keeping the previous log", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps(
        [{ type: "wait_delay", delayMs: 1000 }, { type: "add_tag", tag: "tarde" }],
        [{ step: "wait_delay", status: "completed", at: "2026-01-01T00:00:00.000Z", label: "Esperar 1 segundos" }]
      )
    );

    await processWorkflowExecution({ ...job, stepIndex: 1 });

    expect(workflowRepository.addTag).toHaveBeenCalledWith("agency-1", "contact-1", "tarde");
    expect(workflowQueuePort.add).not.toHaveBeenCalled();
    expect(lastLog().map((entry) => entry.step)).toEqual(["wait_delay", "add_tag"]);
  });

  it("does not re-run completed steps when BullMQ redelivers the same job", async () => {
    // El job reentregado llega con la data original (stepIndex 0), pero los pasos 0 y 1
    // ya corrieron: repetirlos mandaba el SMS de nuevo a un contacto real.
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps(
        [
          { type: "add_tag", tag: "nuevo" },
          { type: "send_message", conversationId: "conversation-1", message: "Hola" },
          { type: "add_tag", tag: "ultimo" }
        ],
        [
          { index: 0, step: "add_tag", status: "completed", at: "2026-01-01T00:00:00.000Z", label: "Agregar tag" },
          { index: 1, step: "send_message", status: "completed", at: "2026-01-01T00:00:01.000Z", label: "Enviar mensaje" },
          { index: 2, step: "error", status: "failed", at: "2026-01-01T00:00:02.000Z", label: "Error" }
        ]
      )
    );

    await processWorkflowExecution(job);

    expect(inboxService.sendMessage).not.toHaveBeenCalled();
    expect(workflowRepository.addTag).toHaveBeenCalledTimes(1);
    expect(workflowRepository.addTag).toHaveBeenCalledWith("agency-1", "contact-1", "ultimo");
  });

  it("retries the step that failed instead of skipping it", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps(
        [{ type: "add_tag", tag: "nuevo" }, { type: "add_tag", tag: "segundo" }],
        [
          { index: 0, step: "add_tag", status: "completed", at: "2026-01-01T00:00:00.000Z", label: "Agregar tag" },
          { index: 1, step: "error", status: "failed", at: "2026-01-01T00:00:01.000Z", label: "Error" }
        ]
      )
    );

    await processWorkflowExecution(job);

    // Un paso fallido no cuenta como progreso.
    expect(workflowRepository.addTag).toHaveBeenCalledTimes(1);
    expect(workflowRepository.addTag).toHaveBeenCalledWith("agency-1", "contact-1", "segundo");
  });

  it("records the index of the failing step so the retry resumes there", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps([{ type: "add_tag", tag: "nuevo" }, { type: "send_message", conversationId: "c1", message: "Hola" }])
    );
    vi.mocked(inboxService.sendMessage).mockRejectedValue(new Error("Twilio caido"));

    await expect(processWorkflowExecution(job)).rejects.toThrow("Twilio caido");

    const entries = lastLog();
    expect(entries[entries.length - 1]).toMatchObject({ index: 1, step: "error", status: "failed" });
  });

  it("sends the email of a send_email step", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps([{ type: "send_email", subject: "Hola", body: "<p>Contenido</p>" }])
    );
    vi.mocked(prisma.contact.findFirst).mockResolvedValue({ email: "lead@example.com" } as never);

    await processWorkflowExecution(job);

    expect(sendEmail).toHaveBeenCalledWith("lead@example.com", "Hola", "<p>Contenido</p>", "agency-1");
    expect(lastLog()[0]).toMatchObject({ step: "send_email", status: "completed" });
  });

  it("marks send_email as skipped when the contact has no email", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps([{ type: "send_email", subject: "Hola", body: "<p>Contenido</p>" }])
    );
    vi.mocked(prisma.contact.findFirst).mockResolvedValue({ email: null } as never);

    await processWorkflowExecution(job);

    expect(sendEmail).not.toHaveBeenCalled();
    expect(lastLog()[0]).toMatchObject({ step: "send_email", status: "skipped" });
  });

  it("creates a real task for a create_task step", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(
      executionWithSteps([{ type: "create_task", title: "Llamar al lead" }])
    );
    vi.mocked(prisma.task.create).mockResolvedValue({ id: "task-1" } as never);

    await processWorkflowExecution(job);

    expect(prisma.task.create).toHaveBeenCalledWith({
      data: { agencyId: "agency-1", contactId: "contact-1", title: "Llamar al lead", description: undefined }
    });
    expect(lastLog()[0]).toMatchObject({ step: "create_task", status: "completed" });
  });

  it("skips a create_task step that has no title", async () => {
    vi.mocked(prisma.workflowExecution.findUnique).mockResolvedValue(executionWithSteps([{ type: "create_task" }]));

    await processWorkflowExecution(job);

    expect(prisma.task.create).not.toHaveBeenCalled();
    expect(lastLog()[0]).toMatchObject({ step: "create_task", status: "skipped" });
  });
});
