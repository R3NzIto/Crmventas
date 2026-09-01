import { NextResponse, type NextRequest } from "next/server";
import { ApiError, apiErrorResponse, getAgencyContext } from "@/lib/api";
import { createNoteSchema } from "@/modules/crm/contact-activity.schemas";
import { ContactNotFoundError, contactActivityService } from "@/modules/crm/contact-activity.service";

interface ContactNotesRouteContext {
  params: { id: string };
}

export async function GET(request: NextRequest, context: ContactNotesRouteContext) {
  try {
    const agencyContext = await getAgencyContext(request);
    if (!agencyContext) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const notes = await contactActivityService.listNotes(context.params.id, agencyContext.agencyId);
    return NextResponse.json({ data: notes });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest, context: ContactNotesRouteContext) {
  try {
    const agencyContext = await getAgencyContext(request);
    if (!agencyContext) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const input = createNoteSchema.parse(await request.json());
    const note = await contactActivityService.createNote(
      context.params.id,
      agencyContext.agencyId,
      agencyContext.userId,
      input
    );
    return NextResponse.json({ data: note }, { status: 201 });
  } catch (error) {
    if (error instanceof ContactNotFoundError) {
      return apiErrorResponse(new ApiError(error.message, 404));
    }
    return apiErrorResponse(error, "Bad request");
  }
}
