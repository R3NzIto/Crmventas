import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiErrorResponse } from "@/lib/api";
import { checkRateLimit, clientIdentifier } from "@/lib/rate-limit";
import { publicFormSubmissionSchema } from "@/modules/forms/form.schemas";
import { FormSubmissionValidationError, PublicFormNotFoundError, formService } from "@/modules/forms/form.service";

interface PublicFormSubmissionRouteContext {
  params: {
    agencySlug: string;
    formId: string;
  };
}

// Cada envio crea contacto, deal y dispara workflows que mandan emails/SMS reales.
const SUBMISSION_RATE_LIMIT = { key: "public-form", limit: 10, windowSeconds: 600 };

export async function POST(request: NextRequest, context: PublicFormSubmissionRouteContext) {
  try {
    const identifier = `${context.params.formId}:${clientIdentifier(request)}`;
    const rateLimit = await checkRateLimit(SUBMISSION_RATE_LIMIT, identifier);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Demasiados envios, intenta mas tarde" },
        { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } }
      );
    }

    const input = publicFormSubmissionSchema.parse(await request.json());
    const submission = await formService.submitPublicForm(context.params.agencySlug, context.params.formId, input);
    return NextResponse.json({ data: submission }, { status: 201 });
  } catch (error) {
    if (error instanceof PublicFormNotFoundError) {
      return apiErrorResponse(new ApiError(error.message, 404));
    }
    if (error instanceof FormSubmissionValidationError) {
      return apiErrorResponse(new ApiError(error.message, 400));
    }
    return apiErrorResponse(error, "Bad request");
  }
}
