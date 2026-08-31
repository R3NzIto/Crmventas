import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api";
import { UnauthorizedInboundWebhookError, inboundWebhookService } from "@/services/inbound-webhook.service";

export async function POST(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token");
    const result = await inboundWebhookService.handleEmail(await request.formData(), token);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof UnauthorizedInboundWebhookError) {
      console.error("SendGrid inbound webhook rejected", error.message);
      return apiErrorResponse(new ApiError("Forbidden", 403));
    }
    console.error("SendGrid inbound webhook enqueue failed", error);
    return apiErrorResponse(new ApiError("Invalid inbound email payload", 400));
  }
}
