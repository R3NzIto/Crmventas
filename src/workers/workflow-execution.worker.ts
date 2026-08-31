import { Worker } from "bullmq";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/providers/sendgrid";
import { inboxService } from "@/modules/inbox/inbox.service";
import { workflowQueuePort, workflowRedisConnectionOptions } from "@/modules/workflows/workflow.queue";
import { workflowRepository } from "@/modules/workflows/workflow.repository";
import type { WorkflowExecutionJob } from "@/modules/workflows/workflow.queue";
import type { WorkflowStepDefinition } from "@/modules/workflows/workflow.types";
import { registerWorkerShutdown } from "@/workers/worker-shutdown";

/** Tope del wait_delay. Sin limite, un paso mal cargado difiere la ejecucion para siempre. */
const MAX_WAIT_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

type WorkflowExecutionLogEntry = Prisma.InputJsonObject & {
  /** Indice del paso en workflow.steps. Es lo que permite reanudar sin repetir. */
  index: number;
  step: string;
  status: "completed" | "failed" | "skipped";
  at: string;
  label: string;
  detail?: string;
};

function parseLog(stored: Prisma.JsonValue[]): WorkflowExecutionLogEntry[] {
  const entries: WorkflowExecutionLogEntry[] = [];
  for (const entry of stored) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      continue;
    }
    const record: Record<string, unknown> = entry;
    entries.push({
      // Las entradas escritas antes de que se registrara el indice quedan en -1
      // y no cuentan como progreso.
      index: typeof record.index === "number" ? record.index : -1,
      step: String(record.step ?? ""),
      status: record.status === "failed" || record.status === "skipped" ? record.status : "completed",
      at: String(record.at ?? ""),
      label: String(record.label ?? ""),
      ...(typeof record.detail === "string" ? { detail: record.detail } : {})
    });
  }
  return entries;
}

/**
 * Primer paso que todavia no se ejecuto, segun lo ya persistido.
 * Un paso fallido no cuenta como progreso: se reintenta.
 */
function nextStepIndex(entries: WorkflowExecutionLogEntry[]): number {
  let next = 0;
  for (const entry of entries) {
    if (entry.status === "failed") {
      continue;
    }
    next = Math.max(next, entry.index + 1);
  }
  return next;
}

function isWorkflowStep(value: unknown): value is WorkflowStepDefinition {
  if (!value || typeof value !== "object" || !("type" in value)) {
    return false;
  }
  const type = (value as { type: unknown }).type;
  return ["send_email", "add_tag", "move_pipeline_stage", "wait_delay", "create_task", "send_message"].includes(String(type));
}

function describeStep(step: WorkflowStepDefinition): string {
  if (step.type === "add_tag") {
    return `Agregar tag${step.tag ? ` "${step.tag}"` : ""}`;
  }
  if (step.type === "move_pipeline_stage") {
    return `Mover oportunidad a etapa${step.stageId ? ` ${step.stageId}` : ""}`;
  }
  if (step.type === "wait_delay") {
    return `Esperar ${step.delayMs ? Math.round(step.delayMs / 1000) : 0} segundos`;
  }
  if (step.type === "send_message") {
    return "Enviar mensaje";
  }
  if (step.type === "send_email") {
    return "Enviar email";
  }
  if (step.type === "create_task") {
    return `Crear tarea${step.title ? ` "${step.title}"` : ""}`;
  }
  return step.type;
}

export async function processWorkflowExecution(data: WorkflowExecutionJob): Promise<void> {
  const execution = await prisma.workflowExecution.findUnique({
    where: { id: data.executionId },
    include: { workflow: true }
  });
  if (!execution) {
    return;
  }

  const steps = execution.workflow.steps;
  const log = parseLog(execution.log);

  // BullMQ reentrega el mismo job cuando el worker muere o cuando reintenta un fallo,
  // siempre con la data original. Arrancar en data.stepIndex reejecutaba los pasos ya
  // hechos: SMS y emails duplicados a contactos reales. El progreso manda.
  const startIndex = Math.max(data.stepIndex ?? 0, nextStepIndex(log));
  let currentIndex = startIndex;
  await workflowRepository.updateExecution(execution.id, "running", log);

  try {
    for (let index = startIndex; index < steps.length; index += 1) {
      currentIndex = index;
      const rawStep = steps[index];
      if (!isWorkflowStep(rawStep)) {
        continue;
      }

      // wait_delay se difiere en la cola en vez de dormir en proceso: un setTimeout aca
      // ocupa el unico slot del worker y frena las automatizaciones de todos los tenants.
      if (rawStep.type === "wait_delay" && rawStep.delayMs) {
        log.push({
          index,
          step: rawStep.type,
          status: "completed",
          at: new Date().toISOString(),
          label: describeStep(rawStep),
          detail: `Reanuda en ${Math.round(Math.min(rawStep.delayMs, MAX_WAIT_DELAY_MS) / 1000)}s`
        });
        await workflowRepository.updateExecution(execution.id, "running", log);
        await workflowQueuePort.add(
          "run",
          { ...data, stepIndex: index + 1 },
          { delay: Math.min(rawStep.delayMs, MAX_WAIT_DELAY_MS) }
        );
        return;
      }

      if (rawStep.type === "add_tag" && rawStep.tag) {
        await workflowRepository.addTag(data.agencyId, data.contactId, rawStep.tag);
      }
      if (rawStep.type === "move_pipeline_stage" && rawStep.stageId) {
        await workflowRepository.moveOpenDeal(data.agencyId, data.contactId, rawStep.stageId);
      }
      if (rawStep.type === "send_message") {
        const conversationId = rawStep.conversationId ?? data.triggerPayload?.conversationId;
        const message = rawStep.message ?? rawStep.template;
        if (conversationId && message) {
          await inboxService.sendMessage(conversationId, message, data.agencyId, "workflow");
        }
      }
      if (rawStep.type === "send_email") {
        const contact = await prisma.contact.findFirst({
          where: { id: data.contactId, agencyId: data.agencyId },
          select: { email: true }
        });
        const body = rawStep.body ?? rawStep.template ?? rawStep.message;
        if (!contact?.email || !body) {
          log.push({
            index,
            step: rawStep.type,
            status: "skipped",
            at: new Date().toISOString(),
            label: describeStep(rawStep),
            detail: contact?.email ? "El paso no tiene cuerpo de email" : "El contacto no tiene email"
          });
          await workflowRepository.updateExecution(execution.id, "running", log);
          continue;
        }
        await sendEmail(contact.email, rawStep.subject ?? "Mensaje de tu agencia", body, data.agencyId);
      }
      if (rawStep.type === "create_task") {
        const title = rawStep.title ?? rawStep.subject;
        if (!title) {
          log.push({
            index,
            step: rawStep.type,
            status: "skipped",
            at: new Date().toISOString(),
            label: describeStep(rawStep),
            detail: "El paso no tiene titulo de tarea"
          });
          await workflowRepository.updateExecution(execution.id, "running", log);
          continue;
        }
        await prisma.task.create({
          data: {
            agencyId: data.agencyId,
            contactId: data.contactId,
            title,
            description: rawStep.body ?? rawStep.message
          }
        });
      }

      log.push({
        index,
        step: rawStep.type,
        status: "completed",
        at: new Date().toISOString(),
        label: describeStep(rawStep),
        detail: rawStep.tag ?? rawStep.stageId ?? rawStep.message ?? rawStep.subject ?? rawStep.title
      });
      await workflowRepository.updateExecution(execution.id, "running", log);
    }

    await workflowRepository.updateExecution(execution.id, "completed", log);
  } catch (error) {
    // Se registra el indice del paso que fallo, pero como "failed" no cuenta como
    // progreso: el reintento vuelve a arrancar exactamente en ese paso.
    log.push({
      index: currentIndex,
      step: "error",
      status: "failed",
      at: new Date().toISOString(),
      label: "Error al ejecutar automatización",
      detail: error instanceof Error ? error.message : "Fallo desconocido"
    });
    await workflowRepository.updateExecution(execution.id, "failed", log);
    throw error;
  }
}

export function startWorkflowExecutionWorker(): Worker<WorkflowExecutionJob> {
  const worker = new Worker<WorkflowExecutionJob>("workflow-execution", async (job) => processWorkflowExecution(job.data), {
    connection: workflowRedisConnectionOptions(),
    // Sin tope, los jobs terminados quedan en Redis para siempre.
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 }
  });
  registerWorkerShutdown(worker);
  return worker;
}

// Importar el modulo no debe abrir una conexion a Redis: los tests importan processWorkflowExecution.
export const workflowExecutionWorker = process.env.NODE_ENV === "test" ? null : startWorkflowExecutionWorker();
