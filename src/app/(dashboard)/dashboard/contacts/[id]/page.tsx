import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { ContactDetail } from "@/app/(dashboard)/dashboard/contacts/[id]/contact-detail";
import { authOptions } from "@/lib/auth";
import { getContactDetail } from "@/services/contact-detail.service";

interface ContactDetailRouteContext {
  params: { id: string };
}

export default async function ContactDetailRoute({ params }: ContactDetailRouteContext) {
  const session = await getServerSession(authOptions);
  const agencyId = session?.user.agencyId;
  if (!agencyId) {
    redirect("/login");
  }

  const contact = await getContactDetail(params.id, agencyId);
  if (!contact) {
    notFound();
  }

  return <ContactDetail contact={contact} />;
}
