import { prisma } from "@/lib/prisma";

function normalizePhoneNumber(value: string): string {
  return value.trim().replace(/^whatsapp:/i, "");
}

function inboundBaseDomain(): string | null {
  const base = process.env.SENDGRID_INBOUND_DOMAIN?.trim().toLowerCase();
  return base ? base.replace(/^\.+/, "") : null;
}

export async function findAgencyIdByInboundEmail(to: string): Promise<string | null> {
  const domain = to.trim().split("@")[1]?.toLowerCase();
  if (!domain) {
    return null;
  }
  const config = await prisma.agencyChannelConfig.findFirst({
    where: {
      emailConfig: {
        path: ["inboundDomain"],
        equals: domain
      }
    },
    select: { agencyId: true }
  });
  if (config) {
    return config.agencyId;
  }

  // El fallback por slug solo aplica bajo el dominio de inbound propio (<slug>.<SENDGRID_INBOUND_DOMAIN>).
  // Sin este ancla, cualquier dominio controlado por un tercero resolveria a una agencia por su slug publico.
  const base = inboundBaseDomain();
  if (!base || !domain.endsWith(`.${base}`)) {
    return null;
  }
  const slug = domain.slice(0, -(base.length + 1));
  if (!slug || slug.includes(".")) {
    return null;
  }
  const agency = await prisma.agency.findFirst({
    where: { slug },
    select: { id: true }
  });
  return agency?.id ?? null;
}

export async function findAgencyIdByPhoneNumber(to: string, channel: "sms" | "whatsapp"): Promise<string | null> {
  const normalized = normalizePhoneNumber(to);
  const config = await prisma.agencyChannelConfig.findFirst({
    where: {
      [channel === "sms" ? "smsConfig" : "whatsappConfig"]: {
        path: ["phoneNumber"],
        equals: normalized
      }
    },
    select: { agencyId: true }
  });
  if (config) {
    return config.agencyId;
  }
  // Fallback al numero global: solo tiene sentido con una unica agencia en la instalacion.
  // Con varias, "la mas antigua" recibiria los mensajes de todas, asi que se descarta.
  const fallbackNumber = channel === "sms" ? process.env.TWILIO_PHONE_NUMBER : process.env.TWILIO_WHATSAPP_NUMBER;
  if (fallbackNumber && normalizePhoneNumber(fallbackNumber) === normalized) {
    const agencies = await prisma.agency.findMany({ take: 2, select: { id: true } });
    if (agencies.length === 1) {
      return agencies[0].id;
    }
    console.error(`Numero global ${normalized} recibido con ${agencies.length} agencias: configura el numero por agencia`);
  }
  return null;
}
