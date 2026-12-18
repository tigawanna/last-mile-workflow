import "server-only";

import { ApiError } from "@/lib/api-auth";
import type { Json } from "@/lib/database.types";
import type { InboundMessage, PaymentInsert } from "@/lib/supabase";
import type { AdminClient } from "@/lib/supabase-admin";

import { loadMessageMedia } from "./media";
import {
  extractWithModel,
  loadModelSettings,
  modelReady,
  type ModelInput,
} from "./model-extraction";
import {
  looksLikeMpesa,
  MAX_MESSAGE_CHARS,
  parseMpesaPaybills,
  type MpesaPaybillConfirmation,
} from "./mpesa";
import { sendUnreadableNotice } from "./unreadable-reply";
import type { InboundWhatsAppMessage } from "./whatsapp";

export type ProcessingStatus = "pending" | "processed" | "duplicate" | "ignored" | "failed";

export type ProcessingResult = {
  messageId: string;
  status: ProcessingStatus;
  paymentId: string | null;
  error: string | null;
};

/** How long a processing claim holds before another run may take the message over. */
const PROCESSING_LEASE_MS = 5 * 60 * 1000;

type Tenant = {
  id: string;
  full_name: string | null;
  property_name: string | null;
  unit: string | null;
};

/**
 * Persist webhook messages. Meta redelivers on timeouts and non-200 responses, so the
 * insert ignores message ids we already have. Returns ids of newly stored rows only.
 */
export async function storeWhatsAppMessages(
  admin: AdminClient,
  messages: InboundWhatsAppMessage[],
): Promise<string[]> {
  if (messages.length === 0) return [];

  const { data, error } = await admin
    .from("inbound_messages")
    .upsert(
      messages.map((message) => ({
        channel: "whatsapp",
        provider_message_id: message.providerMessageId,
        business_phone_number_id: message.businessPhoneNumberId,
        from_phone: message.fromPhone,
        from_name: message.fromName,
        message_type: message.messageType,
        body: message.body,
        media_id: message.mediaId,
        is_forwarded: message.isForwarded,
        received_at: message.receivedAt,
        raw: message.raw,
      })),
      { onConflict: "provider_message_id", ignoreDuplicates: true },
    )
    .select("id");

  if (error) throw new Error(`Could not store inbound messages: ${error.message}`);
  return (data ?? []).map((row) => row.id);
}

/**
 * Find the tenant for a sender number, or create an unnamed placeholder so the payment
 * can still be captured. A reviewer names or re-assigns it later.
 */
export async function findOrCreateTenant(
  admin: AdminClient,
  phone: string,
  whatsappName: string | null,
): Promise<Tenant> {
  const columns = "id, full_name, property_name, unit";
  const { data: matches, error } = await admin
    .from("tenants")
    .select(columns)
    .or(`phone_e164.eq.${phone},alternate_phones.cs.{${phone}}`);
  if (error) throw new Error(`Tenant lookup failed: ${error.message}`);

  // A named tenant that lists this number as an alternate beats an unnamed placeholder.
  const named = matches?.find((tenant) => tenant.full_name);
  if (named) return named;
  if (matches?.[0]) return matches[0];

  const { error: insertError } = await admin
    .from("tenants")
    .upsert(
      { phone_e164: phone, whatsapp_name: whatsappName, source: "whatsapp_auto" },
      { onConflict: "phone_e164", ignoreDuplicates: true },
    );
  if (insertError) throw new Error(`Could not create tenant: ${insertError.message}`);

  const { data: created, error: reloadError } = await admin
    .from("tenants")
    .select(columns)
    .eq("phone_e164", phone)
    .single();
  if (reloadError) throw new Error(`Could not load tenant: ${reloadError.message}`);
  return created;
}

function firstOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

/** Why a message ended as `failed`: we read it and it was malformed, or something broke. */
/**
 * Why a message ended as `failed`: it looks like M-Pesa but is malformed (`unreadable`),
 * something broke on our side (`error`), or it is not something to ask the tenant to
 * resend, such as an overlong message (`needs_person`).
 */
type FailureCause = "unreadable" | "error" | "needs_person";

/** WhatsApp types that are never a payment proof: stored and marked ignored, no follow-up. */
const NON_PAYMENT_MEDIA = new Set(["audio", "sticker", "video"]);

async function escalate(admin: AdminClient, messageId: string): Promise<void> {
  const { error } = await admin
    .from("inbound_messages")
    .update({ escalated_at: new Date().toISOString() })
    .eq("id", messageId)
    .is("escalated_at", null);
  if (error) throw new Error(error.message);
}

/**
 * What to do after a WhatsApp message ended as `failed`:
 * - an image or document we could not read goes straight to a person. Asking the tenant
 *   to resend will not help when the problem is on our side (model off, download failed,
 *   unsupported file);
 * - a text message that looks like M-Pesa but is malformed gets the resend template once
 *   per run (since the sender's last captured message), if auto-reply is enabled. Another
 *   malformed text in the same run is flagged for a person instead of replying again;
 * - a text that is not worth a resend request (`cause: "needs_person"`, e.g. overlong)
 *   is flagged for a person straight away;
 * - a text message that failed because something broke (`cause: "error"`) gets no reply.
 *   It stays `failed` in the capture log for a retry.
 * Runs only for real WhatsApp deliveries; staff capturing a message by hand are not
 * answered automatically.
 */
async function handleFailure(
  admin: AdminClient,
  message: InboundMessage,
  tenantId: string | null,
  cause: FailureCause,
): Promise<void> {
  if (message.channel !== "whatsapp") return;

  try {
    if (message.message_type !== "text" || cause === "needs_person") {
      await escalate(admin, message.id);
      return;
    }
    if (cause !== "unreadable" || !tenantId) return;

    const { data: lastSuccess } = await admin
      .from("inbound_messages")
      .select("created_at")
      .eq("tenant_id", tenantId)
      .in("processing_status", ["processed", "duplicate"])
      .lt("created_at", message.created_at)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Only malformed texts count towards the run: an image failure was already escalated
    // and never answered. `created_at` is distinct per row (clock_timestamp() default),
    // so a message from the same webhook batch counts as earlier.
    let failedQuery = admin
      .from("inbound_messages")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("channel", "whatsapp")
      .eq("message_type", "text")
      .eq("processing_status", "failed")
      .neq("id", message.id)
      .lt("created_at", message.created_at);
    if (lastSuccess?.created_at) {
      failedQuery = failedQuery.gt("created_at", lastSuccess.created_at);
    }
    const { count: earlierFailures, error: countError } = await failedQuery;
    if (countError) throw new Error(countError.message);

    if ((earlierFailures ?? 0) > 0) {
      await escalate(admin, message.id);
      return;
    }

    if (message.failure_notice_sent_at) return;

    const { data: settings, error: settingsError } = await admin
      .from("workspace_settings")
      .select("unreadable_reply_enabled")
      .single();
    if (settingsError) throw new Error(settingsError.message);
    if (!settings.unreadable_reply_enabled) return;

    const { data: tenant, error: tenantError } = await admin
      .from("tenants")
      .select("*")
      .eq("id", tenantId)
      .maybeSingle();
    if (tenantError) throw new Error(tenantError.message);

    await sendUnreadableNotice(admin, message, tenant, null);
  } catch (error) {
    // A failed follow-up must not change the capture result.
    console.error(`Failure follow-up failed for ${message.id}`, error);
  }
}

/**
 * Turn one stored message into a payment candidate. Safe to call repeatedly: a message
 * that already produced a payment (or was a duplicate) is left alone.
 */
export async function processInboundMessage(
  admin: AdminClient,
  messageId: string,
): Promise<ProcessingResult> {
  const { data: loaded, error: loadError } = await admin
    .from("inbound_messages")
    .select("*")
    .eq("id", messageId)
    .single();
  if (loadError || !loaded) {
    throw new Error(`Inbound message not found: ${loadError?.message ?? messageId}`);
  }
  const message = loaded;

  if (message.processing_status === "processed" || message.processing_status === "duplicate") {
    return {
      messageId,
      status: message.processing_status,
      paymentId: message.payment_id,
      error: null,
    };
  }

  // Claim the message so the webhook's after() run and a staff retry cannot process it at
  // the same time. The update is one statement, so of two concurrent claims only one
  // matches. A claim older than the lease belongs to a run that died and can be taken over.
  const now = new Date();
  const leaseExpired = new Date(now.getTime() - PROCESSING_LEASE_MS).toISOString();
  const { data: claimed, error: claimError } = await admin
    .from("inbound_messages")
    .update({
      processing_started_at: now.toISOString(),
      attempts: message.attempts + 1,
      last_attempt_at: now.toISOString(),
    })
    .eq("id", messageId)
    .in("processing_status", ["pending", "failed", "ignored"])
    .or(`processing_started_at.is.null,processing_started_at.lt."${leaseExpired}"`)
    .select("id")
    .maybeSingle();
  if (claimError) throw new Error(`Could not claim inbound message: ${claimError.message}`);
  if (!claimed) {
    throw new ApiError(409, "This message is already being processed. Try again in a minute.");
  }

  async function finish(
    status: ProcessingStatus,
    fields: {
      error?: string | null;
      paymentId?: string | null;
      tenantId?: string | null;
      cause?: FailureCause;
    } = {},
  ): Promise<ProcessingResult> {
    const { error } = await admin
      .from("inbound_messages")
      .update({
        processing_status: status,
        processing_error: fields.error ?? null,
        payment_id: fields.paymentId ?? null,
        tenant_id: fields.tenantId ?? message.tenant_id,
        processing_started_at: null,
      })
      .eq("id", messageId);
    if (error) throw new Error(`Could not update inbound message: ${error.message}`);
    if (status === "failed") {
      await handleFailure(
        admin,
        message,
        fields.tenantId ?? message.tenant_id,
        fields.cause ?? "unreadable",
      );
    }
    return { messageId, status, paymentId: fields.paymentId ?? null, error: fields.error ?? null };
  }

  let tenantId: string | null = message.tenant_id;
  try {
    const tenant = await findOrCreateTenant(admin, message.from_phone, message.from_name);
    tenantId = tenant.id;
    const body = message.body?.trim() ?? "";
    const isImage = message.message_type === "image" && Boolean(message.media_id);

    async function record(candidate: PaymentCandidate): Promise<ProcessingResult> {
      const outcome = await insertCapturedPayment(admin, message, tenant, candidate);
      if (outcome.duplicateOf !== undefined) {
        return finish("duplicate", {
          tenantId: tenant.id,
          paymentId: outcome.duplicateOf,
          error: `M-Pesa code ${candidate.transactionCode} was already captured.`,
        });
      }
      return finish("processed", { tenantId: tenant.id, paymentId: outcome.paymentId });
    }

    if (body.length > MAX_MESSAGE_CHARS) {
      return await finish("failed", {
        tenantId: tenant.id,
        cause: "needs_person",
        error: `Message is ${body.length.toLocaleString("en-KE")} characters; anything over ${MAX_MESSAGE_CHARS.toLocaleString("en-KE")} is not read automatically. Read it and capture any payment by hand.`,
      });
    }

    function regexCandidate(parsed: MpesaPaybillConfirmation): PaymentCandidate {
      return {
        transactionCode: parsed.transactionCode,
        amount: parsed.amount,
        paymentDate: parsed.paymentDate,
        paymentMethod: "m_pesa_paybill",
        extracted: parsed,
        extractionMethod: "regex",
        // Unknown senders need a reviewer to identify them before anything else.
        status: tenant.full_name ? "received" : "needs_review",
        mediaPath: null,
      };
    }

    const found = body
      ? parseMpesaPaybills(body)
      : { confirmations: 0, unreadable: 0, payments: [] };
    if (found.confirmations > 1) {
      return await recordSeveral(found);
    }
    const [single] = found.payments;
    if (single) return await record(regexCandidate(single));

    /**
     * Several confirmations pasted into one message: each becomes its own payment. The
     * message links to the first new one; every payment links back to the message. Any
     * that did not parse are left for a person, who is flagged.
     */
    async function recordSeveral(
      several: ReturnType<typeof parseMpesaPaybills>,
    ): Promise<ProcessingResult> {
      if (several.payments.length === 0) {
        return finish("failed", {
          tenantId: tenant.id,
          cause: "needs_person",
          error: `Holds ${several.confirmations} M-Pesa confirmations and none match the paybill format. Capture them by hand.`,
        });
      }

      const created: string[] = [];
      const alreadyCaptured: string[] = [];
      let firstDuplicateOf: string | null = null;
      for (const parsed of several.payments) {
        const outcome = await insertCapturedPayment(admin, message, tenant, regexCandidate(parsed));
        if (outcome.duplicateOf === undefined) {
          created.push(outcome.paymentId);
        } else {
          alreadyCaptured.push(parsed.transactionCode);
          firstDuplicateOf ??= outcome.duplicateOf;
        }
      }

      const notes = [
        `${several.confirmations} M-Pesa confirmations in one message: ${created.length} captured`,
      ];
      if (alreadyCaptured.length > 0) {
        notes.push(`${alreadyCaptured.join(", ")} already captured`);
      }
      if (several.unreadable > 0) {
        notes.push(`${several.unreadable} could not be read; capture by hand`);
      }
      const [firstCreated] = created;
      const result = firstCreated
        ? await finish("processed", {
            tenantId: tenant.id,
            paymentId: firstCreated,
            error: `${notes.join("; ")}.`,
          })
        : await finish("duplicate", {
            tenantId: tenant.id,
            paymentId: firstDuplicateOf,
            error: `${notes.join("; ")}.`,
          });

      if (several.unreadable > 0 && message.channel === "whatsapp") {
        try {
          await escalate(admin, message.id);
        } catch (error) {
          // The payments are captured; a failed flag must not turn that into a failure.
          console.error(`Could not flag ${message.id} for a person`, error);
        }
      }
      return result;
    }

    if (!body && NON_PAYMENT_MEDIA.has(message.message_type)) {
      return await finish("ignored", {
        tenantId: tenant.id,
        error: `${message.message_type} with no text: not a payment proof.`,
      });
    }

    if (!body && message.media_id && !isImage) {
      return await finish("failed", {
        tenantId: tenant.id,
        error: `${message.message_type} with no text: open WhatsApp and capture it by hand.`,
      });
    }

    const needsModel = isImage || looksLikeMpesa(body);
    if (!needsModel) {
      return await finish("ignored", {
        tenantId: tenant.id,
        error: body
          ? "Not a payment message."
          : `Unsupported message type: ${message.message_type}`,
      });
    }

    const settings = await loadModelSettings(admin);
    if (!modelReady(settings)) {
      return await finish("failed", {
        tenantId: tenant.id,
        error: isImage
          ? "Screenshot with no text. Turn on model reading in Settings, or capture it by hand."
          : "Looks like an M-Pesa message but does not match the paybill format.",
      });
    }

    let modelInput: ModelInput;
    let mediaPath: string | null = null;
    if (isImage) {
      const media = await loadMessageMedia(admin, message);
      if (!media) {
        return await finish("failed", {
          tenantId: tenant.id,
          error: "The attachment is not an image the model can read.",
        });
      }
      mediaPath = media.path;
      modelInput = {
        kind: "image",
        bytes: media.bytes,
        mimeType: media.mimeType,
        caption: body || null,
      };
    } else {
      modelInput = { kind: "text", text: body };
    }

    const read = await extractWithModel(
      admin,
      settings.modelId,
      modelInput,
      message.id,
      new Date(message.received_at),
    );
    if (read.outcome === "not_payment") {
      return await finish("ignored", { tenantId: tenant.id, error: read.reason });
    }
    if (read.outcome === "invalid") {
      return await finish("failed", {
        tenantId: tenant.id,
        error: read.reason,
        cause: read.callFailed ? "error" : "unreadable",
      });
    }

    return await record({
      transactionCode: read.fields.transactionCode,
      amount: read.fields.amount,
      paymentDate: read.fields.paymentDate,
      paymentMethod: read.fields.format === "paybill" ? "m_pesa_paybill" : "m_pesa_confirmation",
      extracted: { ...read.fields, model: read.modelId, input: modelInput.kind },
      extractionMethod: "model",
      // A model reading always gets a person's eyes, even for a known sender.
      status: "needs_review",
      mediaPath,
    });
  } catch (error) {
    return finish("failed", {
      tenantId,
      cause: "error",
      error: error instanceof Error ? error.message : "Unexpected processing error.",
    });
  }
}

type PaymentCandidate = {
  transactionCode: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentInsert["payment_method"];
  extracted: Json;
  extractionMethod: "regex" | "model";
  status: "received" | "needs_review";
  mediaPath: string | null;
};

/**
 * Creates the payment unless its M-Pesa code is already captured under any method.
 * Returns the existing payment's id as `duplicateOf` (null when a concurrent delivery
 * won the insert race and the id is not known).
 */
async function insertCapturedPayment(
  admin: AdminClient,
  message: InboundMessage,
  tenant: Tenant,
  candidate: PaymentCandidate,
): Promise<{ paymentId: string; duplicateOf?: undefined } | { duplicateOf: string | null }> {
  const { data: existing, error: existingError } = await admin
    .from("payments")
    .select("id")
    .ilike("transaction_reference", candidate.transactionCode)
    .limit(1)
    .maybeSingle();
  if (existingError) throw new Error(`Duplicate check failed: ${existingError.message}`);
  if (existing) return { duplicateOf: existing.id };

  const { data: payment, error: insertError } = await admin
    .from("payments")
    .insert({
      tenant_id: tenant.id,
      tenant_name: tenant.full_name ?? message.from_name ?? message.from_phone,
      tenant_phone: message.from_phone,
      property_name: tenant.property_name,
      unit: tenant.unit,
      amount: candidate.amount,
      currency: "KES",
      payment_method: candidate.paymentMethod,
      transaction_reference: candidate.transactionCode,
      payment_date: candidate.paymentDate,
      rent_period: firstOfMonth(candidate.paymentDate),
      status: candidate.status,
      inbound_message_id: message.id,
      extracted: candidate.extracted,
      extraction_method: candidate.extractionMethod,
      original_media_path: candidate.mediaPath,
      created_by: message.captured_by,
    })
    .select("id")
    .single();

  if (insertError) {
    // Unique (method, reference) index: another delivery of the same code won the race.
    if (insertError.code === "23505") return { duplicateOf: null };
    throw new Error(`Could not create payment: ${insertError.message}`);
  }
  return { paymentId: payment.id };
}

export type ManualPaymentInput = {
  amount: number;
  transactionReference: string | null;
  paymentDate: string;
  paymentMethod: PaymentInsert["payment_method"];
};

/**
 * A person typed the payment in from a message the parser could not read. Creates the
 * payment (it still goes to the review queue), links it to the message and marks the
 * message captured. A message that already has a payment is refused.
 */
export async function capturePaymentManually(
  admin: AdminClient,
  messageId: string,
  input: ManualPaymentInput,
  userId: string,
): Promise<ProcessingResult> {
  const { data: message, error: loadError } = await admin
    .from("inbound_messages")
    .select("*")
    .eq("id", messageId)
    .single();
  if (loadError || !message) {
    throw new Error(`Inbound message not found: ${loadError?.message ?? messageId}`);
  }
  // A message flagged for a person may hold more payments than were captured (several
  // confirmations, one unreadable), so staff can still add the missing one.
  if (message.payment_id && !message.escalated_at) {
    throw new ApiError(409, "This message already has a payment. Open that instead.");
  }

  const tenant = await findOrCreateTenant(admin, message.from_phone, message.from_name);
  const reference = input.transactionReference?.trim().toUpperCase() || null;

  if (reference) {
    const { data: existing, error: existingError } = await admin
      .from("payments")
      .select("id")
      .ilike("transaction_reference", reference)
      .limit(1)
      .maybeSingle();
    if (existingError) throw new Error(`Duplicate check failed: ${existingError.message}`);
    if (existing) {
      throw new ApiError(409, `A payment with code ${reference} already exists.`);
    }
  }

  const { data: payment, error: insertError } = await admin
    .from("payments")
    .insert({
      tenant_id: tenant.id,
      tenant_name: tenant.full_name ?? message.from_name ?? message.from_phone,
      tenant_phone: message.from_phone,
      property_name: tenant.property_name,
      unit: tenant.unit,
      amount: input.amount,
      currency: "KES",
      payment_method: input.paymentMethod,
      transaction_reference: reference,
      payment_date: input.paymentDate,
      rent_period: firstOfMonth(input.paymentDate),
      status: tenant.full_name ? "received" : "needs_review",
      inbound_message_id: message.id,
      // `extracted` stays empty: the parser read nothing; these values came from a person.
      extraction_method: "manual",
      created_by: userId,
    })
    .select("id")
    .single();
  if (insertError) {
    if (insertError.code === "23505") {
      throw new ApiError(409, `A payment with code ${reference} already exists.`);
    }
    throw new Error(`Could not create payment: ${insertError.message}`);
  }

  const { error: updateError } = await admin
    .from("inbound_messages")
    .update({
      processing_status: "processed",
      processing_error: message.payment_id ? message.processing_error : null,
      payment_id: message.payment_id ?? payment.id,
      tenant_id: tenant.id,
      captured_by: userId,
    })
    .eq("id", messageId);
  if (updateError) throw new Error(`Could not update inbound message: ${updateError.message}`);

  return { messageId, status: "processed", paymentId: payment.id, error: null };
}
