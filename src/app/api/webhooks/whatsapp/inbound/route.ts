import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api";
import { UnauthorizedInboundWebhookError, inboundWebhookService } from "@/services/inbound-webhook.service";

export async function POST(request: NextRequest) {
  try {
    const result = await inboundWebhookService.handleWhatsapp(
      await request.formData(),
      request.url,
      request.headers.get("X-Twilio-Signature")
    );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedInboundWebhookError) {
      console.error("Twilio WhatsApp inbound webhook rejected", error.message);
      return apiErrorResponse(new ApiError("Forbidden", 403));
    }
    console.error("Twilio WhatsApp inbound webhook enqueue failed", error);
    return apiErrorResponse(new ApiError("Invalid inbound WhatsApp payload", 400));
  }
}
