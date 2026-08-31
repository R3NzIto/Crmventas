import { notFound } from "next/navigation";
import { z } from "zod";
import { brandPalette, isValidBrandColor } from "@/lib/brand";
import { prisma } from "@/lib/prisma";
import { formFieldSchema, type FormFieldInput } from "@/modules/forms/form.schemas";
import { PublicForm } from "@/app/f/[agencySlug]/[formId]/public-form";

interface PublicFormRouteProps {
  params: {
    agencySlug: string;
    formId: string;
  };
}

const fieldsSchema = z.array(formFieldSchema);

export default async function PublicFormRoute({ params }: PublicFormRouteProps) {
  const form = await prisma.form.findFirst({
    where: {
      id: params.formId,
      agency: {
        slug: params.agencySlug
      }
    },
    include: {
      agency: {
        select: {
          name: true,
          slug: true,
          primaryColor: true
        }
      }
    }
  });

  if (!form) {
    notFound();
  }

  const parsedFields = fieldsSchema.safeParse(form.fields);
  if (!parsedFields.success) {
    notFound();
  }

  const fields: FormFieldInput[] = parsedFields.data;

  // La marca de la agencia tiñe toda la rampa, no solo el fondo del boton: asi el
  // foco, los acentos y el texto encima del color mantienen contraste legible.
  const brandStyle = isValidBrandColor(form.agency.primaryColor) ? brandPalette(form.agency.primaryColor) : undefined;

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-surface-container-low px-4 py-14" style={brandStyle}>
      <PublicForm
        agencyName={form.agency.name}
        agencySlug={form.agency.slug}
        formId={form.id}
        formName={form.name}
        fields={fields}
      />
    </main>
  );
}
