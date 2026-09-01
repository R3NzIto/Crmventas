import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiErrorResponse, getAgencyContext } from "@/lib/api";
import { createTaskSchema } from "@/modules/crm/contact-activity.schemas";
import { ContactNotFoundError, contactActivityService } from "@/modules/crm/contact-activity.service";

interface ContactTasksRouteContext {
  params: { id: string };
}

export async function GET(request: NextRequest, context: ContactTasksRouteContext) {
  try {
    const agencyContext = await getAgencyContext(request);
    if (!agencyContext) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const tasks = await contactActivityService.listTasks(context.params.id, agencyContext.agencyId);
    return NextResponse.json({ data: tasks });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest, context: ContactTasksRouteContext) {
  try {
    const agencyContext = await getAgencyContext(request);
    if (!agencyContext) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const input = createTaskSchema.parse(await request.json());
    const task = await contactActivityService.createTask(context.params.id, agencyContext.agencyId, input);
    return NextResponse.json({ data: task }, { status: 201 });
  } catch (error) {
    if (error instanceof ContactNotFoundError) {
      return apiErrorResponse(new ApiError(error.message, 404));
    }
    return apiErrorResponse(error, "Bad request");
  }
}
