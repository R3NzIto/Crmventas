import type { Conversation, ConversationChannel, Message, Prisma } from "@prisma/client";
import { encryptSecret } from "@/lib/encryption";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/providers/sendgrid";
import { sendSMS, sendWhatsApp } from "@/lib/providers/twilio";
import { workflowEngine } from "@/modules/workflows/workflow.engine";
import type { InboxChannelConfigInput, InboxConversationFilters } from "@/modules/inbox/inbox.schemas";
import { ensureOpenDealForLead } from "@/services/lead-deal.service";

export type InboxConversationWithMessages = Prisma.ConversationGetPayload<{
  include: {
    contact: {
      include: {
        deals: {
          include: {
            stage: {
              include: {
                pipeline: {
                  select: {
                    id: true;
                    name: true;
                    agencyId: true;
                  };
                };
              };
            };
          };
        };
      };
    };
    assignedTo: true;
    messages: true;
    leadQualifications: true;
  };
}>;

export interface InboxProviderPort {
  sendEmail(to: string, subject: string, html: string, agencyId: string): Promise<void>;
  sendSMS(to: string, body: string, agencyId: string): Promise<void>;
  sendWhatsApp(to: string, body: string, agencyId: string): Promise<void>;
}

const defaultProviders: InboxProviderPort = {
  sendEmail,
  sendSMS,
  sendWhatsApp
};

export class InboxConversationNotFoundError extends Error {
  constructor() {
    super("Conversacion no encontrada");
  }
}

function buildConversationWhere(agencyId: string, filters: InboxConversationFilters): Prisma.ConversationWhereInput {
  return {
    agencyId,
    ...(filters.channel ? { channel: filters.channel } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.contactId ? { contactId: filters.contactId } : {}),
    ...(filters.assignedUserId ? { assignedToId: filters.assignedUserId } : {}),
    ...(filters.search
      ? {
          OR: [
            { contact: { firstName: { contains: filters.search, mode: "insensitive" } } },
            { contact: { lastName: { contains: filters.search, mode: "insensitive" } } },
            { contact: { email: { contains: filters.search, mode: "insensitive" } } },
            { messages: { some: { content: { contains: filters.search, mode: "insensitive" } } } }
          ]
        }
      : {})
  };
}

function jsonObject(value: Prisma.JsonValue | null | undefined): Prisma.JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return { ...value };
}

/**
 * Conserva lo ya guardado para las claves que el input no trae.
 * El formulario de canales manda los secretos vacios salvo que se reescriban, asi que
 * reemplazar el JSON entero borraba las credenciales del canal en cada guardado.
 */
function mergeChannelConfig(
  current: Prisma.JsonValue | null | undefined,
  next: Record<string, string | undefined> | undefined
): Prisma.InputJsonValue | undefined {
  if (!next) {
    return undefined;
  }
  const merged = jsonObject(current);
  for (const [key, value] of Object.entries(next)) {
    if (value !== undefined) {
      merged[key] = value;
    }
  }
  return merged as Prisma.InputJsonValue;
}

const contactInclude = {
  deals: {
    where: { status: "open" },
    include: {
      stage: {
        include: {
          pipeline: {
            select: {
              id: true,
              name: true,
              agencyId: true
            }
          }
        }
      }
    }
  }
} satisfies Prisma.ContactInclude;

export function createInboxService(providers: InboxProviderPort = defaultProviders) {
  return {
    async getConversations(agencyId: string, filters: InboxConversationFilters): Promise<InboxConversationWithMessages[]> {
      return prisma.conversation.findMany({
        where: buildConversationWhere(agencyId, filters),
        include: {
          contact: {
            include: contactInclude
          },
          assignedTo: true,
          messages: {
            orderBy: { sentAt: "desc" },
            take: 1
          },
          leadQualifications: {
            where: { isLead: true },
            orderBy: { createdAt: "desc" },
            take: 1
          }
        },
        orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize
      });
    },

    async getConversationById(id: string, agencyId: string): Promise<InboxConversationWithMessages> {
      const conversation = await prisma.conversation.findFirst({
        where: { id, agencyId },
        include: {
          contact: {
            include: contactInclude
          },
          assignedTo: true,
          messages: { orderBy: { sentAt: "asc" } },
          leadQualifications: {
            where: { isLead: true },
            orderBy: { createdAt: "desc" },
            take: 1
          }
        }
      });
      if (!conversation) {
        throw new InboxConversationNotFoundError();
      }
      return conversation;
    },

    async sendMessage(conversationId: string, content: string, agencyId: string, userId: string): Promise<Message> {
      const conversation = await prisma.conversation.findFirst({
        where: { id: conversationId, agencyId },
        include: { contact: true }
      });
      if (!conversation) {
        throw new InboxConversationNotFoundError();
      }

      const destination = conversation.channel === "email" ? conversation.contact.email : conversation.contact.phone;
      if (!destination) {
        throw new Error(conversation.channel === "email" ? "El contacto no tiene email" : "El contacto no tiene telefono");
      }

      // Se registra antes de enviar: si el proveedor aceptaba el mensaje y despues fallaba
      // la escritura, quedaba enviado y sin ningun rastro en la conversacion.
      const pending = await prisma.message.create({
        data: {
          conversationId,
          direction: "outbound",
          content,
          status: "pending",
          metadata: { userId }
        }
      });

      try {
        if (conversation.channel === "email") {
          await providers.sendEmail(destination, "Nuevo mensaje", content, agencyId);
        } else if (conversation.channel === "sms") {
          await providers.sendSMS(destination, content, agencyId);
        } else {
          await providers.sendWhatsApp(destination, content, agencyId);
        }
      } catch (error) {
        await prisma.message.update({ where: { id: pending.id }, data: { status: "failed" } });
        throw error;
      }

      const sentAt = new Date();
      const message = await prisma.message.update({
        where: { id: pending.id },
        data: { status: "sent", sentAt }
      });
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: sentAt, status: "OPEN" }
      });
      return message;
    },

    async markAsRead(conversationId: string, agencyId: string): Promise<Conversation> {
      const conversation = await prisma.conversation.findFirst({ where: { id: conversationId, agencyId }, select: { id: true } });
      if (!conversation) {
        throw new InboxConversationNotFoundError();
      }
      await prisma.message.updateMany({
        where: { conversationId, direction: "inbound", readAt: null },
        data: { readAt: new Date() }
      });
      return prisma.conversation.update({
        where: { id: conversationId },
        data: { unreadCount: 0 }
      });
    },

    async closeConversation(id: string, agencyId: string): Promise<Conversation> {
      return this.updateStatus(id, agencyId, "CLOSED");
    },

    async reopenConversation(id: string, agencyId: string): Promise<Conversation> {
      return this.updateStatus(id, agencyId, "OPEN");
    },

    async snoozeConversation(id: string, agencyId: string): Promise<Conversation> {
      return this.updateStatus(id, agencyId, "SNOOZED");
    },

    async updateStatus(id: string, agencyId: string, status: "OPEN" | "CLOSED" | "SNOOZED"): Promise<Conversation> {
      const conversation = await prisma.conversation.findFirst({ where: { id, agencyId }, select: { id: true } });
      if (!conversation) {
        throw new InboxConversationNotFoundError();
      }
      return prisma.conversation.update({ where: { id }, data: { status } });
    },

    async assignConversation(id: string, userId: string, agencyId: string): Promise<Conversation> {
      const conversation = await prisma.conversation.findFirst({ where: { id, agencyId }, select: { id: true } });
      const user = await prisma.user.findFirst({ where: { id: userId, agencyId }, select: { id: true } });
      if (!conversation || !user) {
        throw new InboxConversationNotFoundError();
      }
      return prisma.conversation.update({ where: { id }, data: { assignedToId: userId } });
    },

    async createDealFromConversation(id: string, agencyId: string): Promise<InboxConversationWithMessages> {
      const conversation = await prisma.conversation.findFirst({
        where: { id, agencyId },
        select: {
          id: true,
          contactId: true,
          contact: {
            select: {
              firstName: true,
              lastName: true,
              email: true,
              phone: true
            }
          }
        }
      });
      if (!conversation) {
        throw new InboxConversationNotFoundError();
      }
      const name =
        `${conversation.contact.firstName} ${conversation.contact.lastName}`.trim() ||
        conversation.contact.email ||
        conversation.contact.phone ||
        "Contacto";
      await ensureOpenDealForLead(agencyId, conversation.contactId, `Lead manual: ${name}`);
      return this.getConversationById(id, agencyId);
    },

    async markHotLead(id: string, agencyId: string): Promise<InboxConversationWithMessages> {
      const conversation = await prisma.conversation.findFirst({
        where: { id, agencyId },
        select: {
          contactId: true,
          contact: {
            select: {
              tags: true
            }
          }
        }
      });
      if (!conversation) {
        throw new InboxConversationNotFoundError();
      }
      const nextTags = Array.from(new Set([...conversation.contact.tags, "hot-lead"]));
      if (nextTags.length !== conversation.contact.tags.length) {
        await prisma.contact.update({
          where: { id: conversation.contactId },
          data: { tags: nextTags }
        });
      }
      return this.getConversationById(id, agencyId);
    },

    async upsertInboundMessage(input: {
      agencyId: string;
      channel: ConversationChannel;
      from: string;
      content: string;
      metadata?: Prisma.InputJsonValue;
    }): Promise<Message> {
      const isEmail = input.channel === "email";
      const contactCreate = {
        agencyId: input.agencyId,
        firstName: input.from,
        lastName: "",
        email: isEmail ? input.from : undefined,
        phone: isEmail ? undefined : input.from,
        tags: [],
        customFields: {},
        source: `${input.channel}_inbound`
      };

      // upsert en vez de find-then-create: con dos workers en paralelo, la version anterior
      // creaba contactos y conversaciones duplicados para el mismo remitente.
      const contact = isEmail
        ? await prisma.contact.upsert({
            where: { agencyId_email: { agencyId: input.agencyId, email: input.from } },
            update: {},
            create: contactCreate
          })
        : await prisma.contact.upsert({
            where: { agencyId_phone: { agencyId: input.agencyId, phone: input.from } },
            update: {},
            create: contactCreate
          });

      const conversation = await prisma.conversation.upsert({
        where: {
          agencyId_contactId_channel: {
            agencyId: input.agencyId,
            contactId: contact.id,
            channel: input.channel
          }
        },
        update: {},
        create: {
          agencyId: input.agencyId,
          contactId: contact.id,
          channel: input.channel,
          status: "OPEN",
          unreadCount: 0
        }
      });

      const message = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          direction: "inbound",
          content: input.content,
          status: "received",
          sentAt: new Date(),
          metadata: input.metadata
        }
      });
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          lastMessageAt: message.sentAt,
          unreadCount: { increment: 1 },
          status: "OPEN"
        }
      });
      await workflowEngine.handleTrigger({
        type: "message_received",
        agencyId: input.agencyId,
        contactId: contact.id,
        conversationId: conversation.id,
        channel: input.channel,
        content: input.content
      });
      return message;
    },

    async saveChannelConfig(agencyId: string, input: InboxChannelConfigInput) {
      const existing = await prisma.agencyChannelConfig.findUnique({
        where: { agencyId },
        select: { emailConfig: true, smsConfig: true, whatsappConfig: true }
      });

      const data = {
        emailConfig: mergeChannelConfig(
          existing?.emailConfig,
          input.email && {
            sendgridApiKey: input.email.sendgridApiKey ? encryptSecret(input.email.sendgridApiKey) : undefined,
            inboundDomain: input.email.inboundDomain
          }
        ),
        smsConfig: mergeChannelConfig(
          existing?.smsConfig,
          input.sms && {
            accountSid: input.sms.accountSid ? encryptSecret(input.sms.accountSid) : undefined,
            authToken: input.sms.authToken ? encryptSecret(input.sms.authToken) : undefined,
            phoneNumber: input.sms.phoneNumber
          }
        ),
        whatsappConfig: mergeChannelConfig(
          existing?.whatsappConfig,
          input.whatsapp && {
            accountSid: input.whatsapp.accountSid ? encryptSecret(input.whatsapp.accountSid) : undefined,
            authToken: input.whatsapp.authToken ? encryptSecret(input.whatsapp.authToken) : undefined,
            phoneNumber: input.whatsapp.phoneNumber
          }
        )
      };
      return prisma.agencyChannelConfig.upsert({
        where: { agencyId },
        update: data,
        create: { agencyId, ...data }
      });
    }
  };
}

export const inboxService = createInboxService();
