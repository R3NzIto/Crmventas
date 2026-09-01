import OpenAI from "openai";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { leadQualificationResultSchema, type LeadFilters, type LeadQualificationResult } from "@/modules/leads/lead.schemas";
import { workflowEngine } from "@/modules/workflows/workflow.engine";
import { ensureOpenDealForLead } from "@/services/lead-deal.service";

/** Tope de caracteres enviados al modelo por mensaje. */
const MAX_CLASSIFIED_CHARS = 4000;

const leadResponseJsonSchema = {
  name: "lead_qualification",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      isLead: { type: "boolean" },
      leadScore: { type: "integer", minimum: 0, maximum: 100 },
      intent: { type: "string", enum: ["pricing", "demo", "buying_interest", "support", "spam", "follow_up", "other"] },
      urgency: { type: "string", enum: ["low", "medium", "high"] },
      summary: { type: "string" },
      recommendedAction: { type: "string" },
      suggestedTags: {
        type: "array",
        items: { type: "string" }
      }
    },
    required: ["isLead", "leadScore", "intent", "urgency", "summary", "recommendedAction", "suggestedTags"]
  },
  strict: true
} as const;

export type LeadQualificationWithRelations = Prisma.LeadQualificationGetPayload<{
  include: {
    contact: true;
    conversation: true;
    message: true;
  };
}>;

/**
 * Sin OPENAI_API_KEY, no hay forma de generar una oracion libre a partir del
 * contenido: se arma con una plantilla fija por intencion. Sigue siendo una
 * orden concreta ("Respondele a Ada con el precio"), no un texto generico.
 */
function heuristicRecommendedAction(intent: string, name: string | undefined): string {
  const who = name ? `a ${name} ` : "";
  switch (intent) {
    case "pricing":
      return `Respondele ${who}con el precio y las condiciones del plan.`.replace("  ", " ");
    case "demo":
      return `Coordiná ${who}una llamada para la demo que pidió.`.replace("  ", " ");
    case "support":
      return `Derivá ${who}la consulta a soporte, no es una venta.`.replace("  ", " ");
    case "spam":
      return "Descartá este mensaje, no es un lead real.";
    default:
      return `Revisá el mensaje ${name ? `de ${name} ` : ""}y decidí el siguiente paso.`.replace("  ", " ");
  }
}

function heuristicQualification(content: string, contactFirstName?: string): LeadQualificationResult {
  const text = content.toLowerCase();
  const pricing = /\b(price|pricing|cost|quote|budget|how much|plan|package|precio|cotiz|cuanto)\b/i.test(text);
  const demo = /\b(demo|call|meeting|schedule|book|consulta|reunion|llamada)\b/i.test(text);
  const spam = /\b(unsubscribe|crypto|loan|casino|viagra|spam)\b/i.test(text);
  const support = /\b(issue|problem|support|bug|error|help|soporte|problema)\b/i.test(text);
  const urgency = /\b(today|urgent|asap|now|hoy|urgente|ya)\b/i.test(text) ? "high" : pricing || demo ? "medium" : "low";
  const leadScore = spam ? 5 : pricing ? 88 : demo ? 82 : support ? 25 : 45;
  const intent = spam ? "spam" : pricing ? "pricing" : demo ? "demo" : support ? "support" : "other";

  return {
    isLead: leadScore >= 70,
    leadScore,
    intent,
    urgency,
    summary: content.slice(0, 180) || "Inbound message received.",
    recommendedAction: heuristicRecommendedAction(intent, contactFirstName),
    suggestedTags: leadScore >= 70 ? ["ai-lead", intent] : ["ai-reviewed", intent]
  };
}

function extractOutputText(response: { output_text?: string; output?: unknown }): string | null {
  if (typeof response.output_text === "string" && response.output_text.trim()) {
    return response.output_text;
  }
  return null;
}

export function createLeadAiService() {
  return {
    async classifyText(rawContent: string, contactFirstName?: string): Promise<LeadQualificationResult> {
      // Un mensaje entrante lo escribe un tercero: sin recorte, el costo por request no tiene techo.
      const content = rawContent.slice(0, MAX_CLASSIFIED_CHARS);

      if (!process.env.OPENAI_API_KEY) {
        return heuristicQualification(content, contactFirstName);
      }

      const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      const response = await client.responses.create({
        model: process.env.OPENAI_LEAD_MODEL ?? "gpt-4o-mini",
        input: [
          {
            role: "system",
            // recommendedAction se muestra tal cual en la cola del dashboard como
            // la oracion que la app le dice al vendedor. Un texto generico tipo
            // "Review manually" ahi se lee vacio de sentido — tiene que ser una
            // orden concreta que el vendedor pueda ejecutar sin pensar.
            content: [
              "Classify inbound CRM messages for sales lead qualification. Return only structured JSON.",
              "Be conservative: support requests and spam are not sales leads.",
              "",
              "recommendedAction is the single most important field. It is shown verbatim to a",
              "salesperson as the one sentence telling them what to do right now. Rules for it:",
              "- Write it in Spanish (Argentina), imperative mood, one sentence, under 20 words.",
              "- Start with a concrete verb: Respondele, Coordiná, Mandale, Llamá, Revisá — never",
              '  vague verbs like "Review", "Follow up", "Consider", "Evaluate".',
              contactFirstName
                ? `- Naturally include the contact's first name (${contactFirstName}) once, near the start.`
                : "- The contact's name is unknown here; write the sentence without a name.",
              "- Name the concrete next step from the message content itself (what they asked for,",
              "  the specific objection, the deadline they mentioned), not a generic category.",
              '- Bad: "Review manually before sales follow-up." Bad: "Follow up with the lead."',
              contactFirstName
                ? `- Good: "Respondele a ${contactFirstName} con el precio del plan anual que pidió."`
                : '- Good: "Respondele con el precio del plan anual que pidió."'
            ].join("\n")
          },
          {
            role: "user",
            content
          }
        ],
        text: {
          format: {
            type: "json_schema",
            ...leadResponseJsonSchema
          }
        }
      });

      const outputText = extractOutputText(response);
      if (!outputText) {
        return heuristicQualification(content, contactFirstName);
      }
      const parsed = leadQualificationResultSchema.safeParse(JSON.parse(outputText));
      return parsed.success ? parsed.data : heuristicQualification(content, contactFirstName);
    },

    async qualifyMessage(messageId: string): Promise<LeadQualificationWithRelations | null> {
      const message = await prisma.message.findUnique({
        where: { id: messageId },
        include: {
          conversation: {
            include: {
              contact: true
            }
          }
        }
      });
      if (!message || message.direction !== "inbound") {
        return null;
      }

      const result = await this.classifyText(message.content, message.conversation.contact.firstName || undefined);
      const qualification = await prisma.leadQualification.upsert({
        where: { messageId: message.id },
        update: {
          isLead: result.isLead,
          leadScore: result.leadScore,
          intent: result.intent,
          urgency: result.urgency,
          summary: result.summary,
          recommendedAction: result.recommendedAction,
          suggestedTags: result.suggestedTags,
          raw: result
        },
        create: {
          agencyId: message.conversation.agencyId,
          contactId: message.conversation.contactId,
          conversationId: message.conversationId,
          messageId: message.id,
          isLead: result.isLead,
          leadScore: result.leadScore,
          intent: result.intent,
          urgency: result.urgency,
          summary: result.summary,
          recommendedAction: result.recommendedAction,
          suggestedTags: result.suggestedTags,
          raw: result
        },
        include: {
          contact: true,
          conversation: true,
          message: true
        }
      });

      if (result.suggestedTags.length > 0) {
        const currentTags = message.conversation.contact.tags;
        const nextTags = Array.from(new Set([...currentTags, ...result.suggestedTags]));
        if (nextTags.length !== currentTags.length) {
          await prisma.contact.update({
            where: { id: message.conversation.contactId },
            data: { tags: nextTags }
          });
        }
      }

      if (result.isLead) {
        await ensureOpenDealForLead(
          message.conversation.agencyId,
          message.conversation.contactId,
          `Lead IA: ${result.intent}`
        );
        await workflowEngine.handleTrigger({
          type: "lead_qualified",
          agencyId: message.conversation.agencyId,
          contactId: message.conversation.contactId,
          conversationId: message.conversationId,
          channel: message.conversation.channel,
          content: message.content,
          leadScore: result.leadScore,
          intent: result.intent,
          urgency: result.urgency
        });
      }

      return qualification;
    },

    listLeads(agencyId: string, filters: LeadFilters): Promise<LeadQualificationWithRelations[]> {
      return prisma.leadQualification.findMany({
        where: {
          agencyId,
          isLead: filters.isLead,
          leadScore: { gte: filters.minScore },
          ...(filters.intent ? { intent: filters.intent } : {}),
          ...(filters.urgency ? { urgency: filters.urgency } : {}),
          ...(filters.search
            ? {
                OR: [
                  { summary: { contains: filters.search, mode: "insensitive" } },
                  { recommendedAction: { contains: filters.search, mode: "insensitive" } },
                  { contact: { firstName: { contains: filters.search, mode: "insensitive" } } },
                  { contact: { lastName: { contains: filters.search, mode: "insensitive" } } },
                  { message: { content: { contains: filters.search, mode: "insensitive" } } }
                ]
              }
            : {})
        },
        include: {
          contact: true,
          conversation: true,
          message: true
        },
        orderBy: [{ leadScore: "desc" }, { createdAt: "desc" }]
      });
    }
  };
}

export const leadAiService = createLeadAiService();
