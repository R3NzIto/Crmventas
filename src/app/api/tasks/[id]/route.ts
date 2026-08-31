import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiErrorResponse, getAgencyContext } from "@/lib/api";
import { updateTaskSchema } from "@/modules/crm/contact-activity.schemas";
import { TaskNotFoundError, contactActivityService } from "@/modules/crm/contact-activity.service";

interface TaskRouteContext {
  params: { id: string };
}

export async function PATCH(request: NextRequest, context: TaskRouteContext) {
  try {
    const agencyContext = await getAgencyContext(request);
    if (!agencyContext) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const input = updateTaskSchema.parse(await request.json());
    const task = await contactActivityService.updateTaskStatus(context.params.id, agencyContext.agencyId, input);
    return NextResponse.json({ data: task });
  } catch (error) {
    if (error instanceof TaskNotFoundError) {
      return apiErrorResponse(new ApiError(error.message, 404));
    }
    return apiErrorResponse(error, "Bad request");
  }
}
