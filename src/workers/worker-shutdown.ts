import type { Worker } from "bullmq";

/**
 * Cierra el worker al recibir la senal de terminacion para que el job en curso
 * termine antes de que el proceso muera. Sin esto, cada deploy corta ejecuciones
 * a la mitad y deja la WorkflowExecution colgada en "running".
 */
export function registerWorkerShutdown(worker: Worker): void {
  let closing = false;

  async function shutdown(signal: NodeJS.Signals): Promise<void> {
    if (closing) {
      return;
    }
    closing = true;
    console.info(`${signal} recibido, cerrando worker ${worker.name}`);
    try {
      await worker.close();
    } catch (error) {
      console.error(`Fallo el cierre del worker ${worker.name}`, error);
    }
  }

  process.once("SIGTERM", (signal) => void shutdown(signal));
  process.once("SIGINT", (signal) => void shutdown(signal));
}
