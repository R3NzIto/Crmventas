import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api";
import { checkRateLimit, clientIdentifier } from "@/lib/rate-limit";
import { registerAgencySchema } from "@/modules/agency/agency.schemas";
import { agencyService, AgencyConflictError } from "@/modules/agency/agency.service";

const REGISTER_RATE_LIMIT = { key: "register", limit: 5, windowSeconds: 3600 };

export async function POST(request: NextRequest) {
  try {
    const rateLimit = await checkRateLimit(REGISTER_RATE_LIMIT, clientIdentifier(request));
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Demasiados intentos, intenta mas tarde" },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } }
      );
    }

    const input = registerAgencySchema.parse(await request.json());
    const agency = await agencyService.registerAgency(input);
    return NextResponse.json({ data: agency }, { status: 201 });
  } catch (error) {
    if (error instanceof AgencyConflictError) {
      return apiErrorResponse(new ApiError(error.message, 409));
    }
    return apiErrorResponse(error, "Bad request");
  }
}
