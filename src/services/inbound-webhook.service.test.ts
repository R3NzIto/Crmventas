import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createInboundWebhookService,
  InvalidInboundWebhookPayloadError,
  UnauthorizedInboundWebhookError,
  type InboundTwilioAuthPort
} from "@/services/inbound-webhook.service";

vi.mock("@/lib/providers/twilio", () => ({
  validateTwilioSignature: vi.fn(),
  getTwilioAuthToken: vi.fn()
}));

vi.mock("@/modules/inbox/inbox-routing", () => ({
  findAgencyIdByPhoneNumber: vi.fn()
}));

import { validateTwilioSignature } from "@/lib/providers/twilio";

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

function twilioAuth(token: string | null): InboundTwilioAuthPort {
  return { resolveAuthToken: vi.fn().mockResolvedValue(token) };
}

describe("inbound webhook service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_VALIDATE_SIGNATURE;
    delete process.env.SENDGRID_INBOUND_TOKEN;
  });

  it("enqueues a valid SMS payload when signature validation is disabled", async () => {
    process.env.TWILIO_VALIDATE_SIGNATURE = "false";
    const queue = { add: vi.fn().mockResolvedValue({ id: "job-1" }) };
    const service = createInboundWebhookService(queue);

    const result = await service.handleSms(
      formData({ From: "+155501", To: "+155502", Body: "Necesito precio" }),
      "https://example.com/webhook",
      null
    );

    expect(result).toEqual({ received: true, enqueued: true });
    expect(queue.add).toHaveBeenCalledWith("inbound", {
      type: "sms",
      from: "+155501",
      to: "+155502",
      body: "Necesito precio"
    });
  });

  it("rejects Twilio payloads with invalid signatures", async () => {
    vi.mocked(validateTwilioSignature).mockReturnValue(false);
    const queue = { add: vi.fn() };
    const service = createInboundWebhookService(queue, twilioAuth("agency-token"));

    await expect(
      service.handleWhatsapp(
        formData({ From: "whatsapp:+155501", To: "whatsapp:+155502", Body: "Hola" }),
        "https://example.com/webhook",
        "bad-signature"
      )
    ).rejects.toBeInstanceOf(UnauthorizedInboundWebhookError);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("validates the signature with the auth token of the agency that owns the number", async () => {
    vi.mocked(validateTwilioSignature).mockReturnValue(true);
    const auth = twilioAuth("agency-token");
    const queue = { add: vi.fn().mockResolvedValue({ id: "job-1" }) };
    const service = createInboundWebhookService(queue, auth);

    await service.handleSms(
      formData({ From: "+155501", To: "+155502", Body: "Necesito precio" }),
      "https://example.com/webhook",
      "good-signature"
    );

    expect(auth.resolveAuthToken).toHaveBeenCalledWith("+155502", "sms");
    expect(validateTwilioSignature).toHaveBeenCalledWith(
      "agency-token",
      "good-signature",
      "https://example.com/webhook",
      expect.objectContaining({ To: "+155502" })
    );
    expect(queue.add).toHaveBeenCalled();
  });

  it("rejects Twilio payloads when the destination number maps to no agency", async () => {
    const queue = { add: vi.fn() };
    const service = createInboundWebhookService(queue, twilioAuth(null));

    await expect(
      service.handleSms(formData({ From: "+155501", To: "+155502", Body: "Necesito precio" }), "https://example.com/webhook", null)
    ).rejects.toBeInstanceOf(UnauthorizedInboundWebhookError);
    expect(validateTwilioSignature).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("rejects incomplete SMS payloads", async () => {
    process.env.TWILIO_VALIDATE_SIGNATURE = "false";
    const service = createInboundWebhookService({ add: vi.fn() });

    await expect(service.handleSms(formData({ From: "+155501", To: "+155502" }), "https://example.com/webhook", null)).rejects.toThrow();
  });

  it("enqueues email payloads with text content when the webhook token matches", async () => {
    process.env.SENDGRID_INBOUND_TOKEN = "inbound-secret";
    const queue = { add: vi.fn().mockResolvedValue({ id: "job-1" }) };
    const service = createInboundWebhookService(queue);

    await service.handleEmail(
      formData({
        from: "lead@example.com",
        to: "ventas@demo.test",
        subject: "Demo",
        text: "Quiero una demo"
      }),
      "inbound-secret"
    );

    expect(queue.add).toHaveBeenCalledWith("inbound", {
      type: "email",
      from: "lead@example.com",
      to: "ventas@demo.test",
      subject: "Demo",
      text: "Quiero una demo",
      html: undefined
    });
  });

  it("rejects inbound email with a wrong webhook token", async () => {
    process.env.SENDGRID_INBOUND_TOKEN = "inbound-secret";
    const queue = { add: vi.fn() };
    const service = createInboundWebhookService(queue);

    await expect(
      service.handleEmail(formData({ from: "lead@example.com", to: "ventas@demo.test", text: "Hola" }), "wrong-token")
    ).rejects.toBeInstanceOf(UnauthorizedInboundWebhookError);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("rejects inbound email when no webhook token is configured", async () => {
    const queue = { add: vi.fn() };
    const service = createInboundWebhookService(queue);

    await expect(
      service.handleEmail(formData({ from: "lead@example.com", to: "ventas@demo.test", text: "Hola" }), null)
    ).rejects.toBeInstanceOf(UnauthorizedInboundWebhookError);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("rejects email payloads without text or html content", async () => {
    process.env.SENDGRID_INBOUND_TOKEN = "inbound-secret";
    const service = createInboundWebhookService({ add: vi.fn() });

    await expect(
      service.handleEmail(formData({ from: "lead@example.com", to: "ventas@demo.test" }), "inbound-secret")
    ).rejects.toThrow(InvalidInboundWebhookPayloadError);
  });
});
