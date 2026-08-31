import { createHash, timingSafeEqual } from "crypto";
import { getTwilioAuthToken, validateTwilioSignature } from "@/lib/providers/twilio";
import { findAgencyIdByPhoneNumber } from "@/modules/inbox/inbox-routing";
import { inboxProcessingQueuePort, type InboxInboundJob } from "@/modules/inbox/inbox-processing.queue";
import {
  inboundEmailPayloadSchema,
  inboundSmsPayloadSchema,
  inboundWhatsappPayloadSchema,
  type InboundEmailPayload,
  type InboundSmsPayload,
  type InboundWhatsappPayload
} from "@/modules/inbox/inbox.schemas";

export interface InboundWebhookQueuePort {
  add(name: "inbound", data: InboxInboundJob): Promise<unknown>;
}

/**
 * Resuelve el auth token de Twilio de la agencia dueña del numero destino.
 * Se inyecta para poder testear sin tocar la base.
 */
export interface InboundTwilioAuthPort {
  resolveAuthToken(to: string, channel: "sms" | "whatsapp"): Promise<string | null>;
}

export interface InboundWebhookResult {
  received: true;
  enqueued: boolean;
  error?: string;
}

export class InvalidInboundWebhookPayloadError extends Error {
  constructor(message = "Invalid inbound webhook payload") {
    super(message);
  }
}

export class UnauthorizedInboundWebhookError extends Error {
  constructor(message = "Unauthorized inbound webhook") {
    super(message);
  }
}

const defaultTwilioAuth: InboundTwilioAuthPort = {
  async resolveAuthToken(to: string, channel: "sms" | "whatsapp"): Promise<string | null> {
    const agencyId = await findAgencyIdByPhoneNumber(to, channel);
    if (!agencyId) {
      return null;
    }
    return getTwilioAuthToken(agencyId, channel);
  }
};

function safeEquals(actual: string, expected: string): boolean {
  const actualHash = createHash("sha256").update(actual).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(actualHash, expectedHash);
}

function formDataToRecord(formData: FormData): Record<string, string> {
  const params: Record<string, string> = {};
  formData.forEach((value, key) => {
    if (typeof value === "string") {
      params[key] = value;
    }
  });
  return params;
}

function getFormValue(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value : undefined;
}

function shouldValidateTwilioSignature(): boolean {
  return process.env.TWILIO_VALIDATE_SIGNATURE !== "false";
}

export function createInboundWebhookService(
  queue: InboundWebhookQueuePort = inboxProcessingQueuePort,
  twilioAuth: InboundTwilioAuthPort = defaultTwilioAuth
) {
  /**
   * Valida la firma contra el auth token de la agencia dueña del numero destino.
   * Usar el token global rompe a toda agencia con credenciales Twilio propias.
   */
  async function assertValidTwilioRequest(
    to: string,
    channel: "sms" | "whatsapp",
    signature: string | null,
    requestUrl: string,
    params: Record<string, string>
  ): Promise<void> {
    if (!shouldValidateTwilioSignature()) {
      return;
    }
    const authToken = await twilioAuth.resolveAuthToken(to, channel);
    if (!authToken || !validateTwilioSignature(authToken, signature, requestUrl, params)) {
      throw new UnauthorizedInboundWebhookError("Invalid Twilio signature");
    }
  }

  return {
    async handleSms(formData: FormData, requestUrl: string, signature: string | null): Promise<InboundWebhookResult> {
      const params = formDataToRecord(formData);
      await assertValidTwilioRequest(params.To ?? "", "sms", signature, requestUrl, params);

      const payload: InboundSmsPayload = inboundSmsPayloadSchema.parse({
        type: "sms",
        from: params.From,
        to: params.To,
        body: params.Body
      });
      await queue.add("inbound", payload);
      return { received: true, enqueued: true };
    },

    async handleWhatsapp(formData: FormData, requestUrl: string, signature: string | null): Promise<InboundWebhookResult> {
      const params = formDataToRecord(formData);
      await assertValidTwilioRequest(params.To ?? "", "whatsapp", signature, requestUrl, params);

      const payload: InboundWhatsappPayload = inboundWhatsappPayloadSchema.parse({
        type: "whatsapp",
        from: params.From,
        to: params.To,
        body: params.Body,
        mediaUrl: params.MediaUrl0
      });
      await queue.add("inbound", payload);
      return { received: true, enqueued: true };
    },

    /**
     * SendGrid Inbound Parse no firma sus requests: la URL configurada en SendGrid
     * lleva ?token=<SENDGRID_INBOUND_TOKEN> y sin ese secreto el endpoint queda abierto
     * a que cualquiera inyecte conversaciones en cualquier agencia.
     */
    async handleEmail(formData: FormData, token: string | null): Promise<InboundWebhookResult> {
      const expectedToken = process.env.SENDGRID_INBOUND_TOKEN ?? "";
      if (!expectedToken || !token || !safeEquals(token, expectedToken)) {
        throw new UnauthorizedInboundWebhookError("Invalid inbound email webhook token");
      }

      const text = getFormValue(formData, "text");
      const html = getFormValue(formData, "html");
      if (!text && !html) {
        throw new InvalidInboundWebhookPayloadError("Inbound email requires text or html content");
      }

      const payload: InboundEmailPayload = inboundEmailPayloadSchema.parse({
        type: "email",
        from: getFormValue(formData, "from"),
        to: getFormValue(formData, "to"),
        subject: getFormValue(formData, "subject"),
        text,
        html
      });
      await queue.add("inbound", payload);
      return { received: true, enqueued: true };
    }
  };
}

export const inboundWebhookService = createInboundWebhookService();
