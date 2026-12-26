import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { confirmerPaiement, noterNonPaye } from "../_shared/paiementPaystack.ts";

function clean(v: string | null | undefined) {
  return (v ?? "").trim();
}

function cleanSecret(value: string | undefined | null): string {
  let v = (value ?? "").trim();
  v = v.replace(/^['"]|['"]$/g, "");
  if (v.toLowerCase().startsWith("bearer ")) {
    v = v.slice(7).trim();
  }
  return v;
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha512Hex(secret: string, payload: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function paystackAmount(amountMinor: number, currency: string) {
  const upper = (currency || "").toUpperCase();
  if (upper === "XOF" || upper === "XAF") return amountMinor * 100;
  return amountMinor;
}

// ---------------------------------------------------------------------------
// PORTEFEUILLE MULTI-PRODUITS : routage par préfixe de référence (01/09/2026).
// Paystack n'accepte qu'une URL de webhook par compte; plusieurs produits de
// Global Dreams & Co. partagent ce compte, donc cette fonction sert de routeur.
// Chaque produit préfixe ses références et cette table dit où transmettre.
// "biz_" et "une_" (JobRadar « À la une ») sont traités localement plus bas.
// ---------------------------------------------------------------------------

const PRODUCT_WEBHOOKS: Record<string, string> = {
  maestro_: "https://maestro-ebon-seven.vercel.app/api/paystack/webhook",
  // Nexora : abonnements payés par carte (19/12/2026). Nexora vérifie la signature et relit le paiement chez Paystack.
  nex_: "https://nexorabid.app/api/billing/webhook",
};

async function forwardToProductWebhook(
  targetUrl: string,
  rawBody: string,
  signature: string,
  reference: string,
) {
  try {
    const res = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-paystack-signature": signature,
      },
      body: rawBody,
    });
    if (!res.ok) {
      console.error("paystack_webhook: forward failed", { targetUrl, reference, status: res.status });
    }
  } catch (err) {
    console.error("paystack_webhook: forward error", { targetUrl, reference, error: String(err) });
  }
  // Toujours "ok" pour ces préfixes : chaque produit a son propre filet (vérification au retour).
  return new Response("ok", { status: 200 });
}

// ---------------------------------------------------------------------------
// JOBRADAR « À LA UNE » (références "une_", ouvert le 19/12/2026) : l'offre
// d'un recruteur passe à la une 7 jours. La RPC vérifie montant et devise,
// prolonge une mise à la une déjà active et ignore un deuxième passage.
// ---------------------------------------------------------------------------

async function handleALaUnePayment(
  admin: ReturnType<typeof createClient>,
  event: string,
  data: any,
  reference: string,
) {
  const paystackStatus = (data?.status || "").toString().toLowerCase();
  if (event !== "charge.success" || paystackStatus !== "success") {
    return new Response("ok", { status: 200 });
  }
  const { data: res, error } = await admin.rpc("jobradar_activer_a_la_une", {
    p_reference: reference,
    p_montant: typeof data?.amount === "number" ? data.amount : -1,
    p_devise: (data?.currency || "").toString(),
  });
  if (error) {
    console.error("paystack_webhook[une]: activation failed", error.message);
    await admin.from("jobradar_health_events").insert({
      level: "critical",
      code: "paystack_a_la_une_activation_failed",
      details: { reference, error: error.message },
    });
    return new Response("activate_failed", { status: 500 });
  }
  console.log("paystack_webhook[une]:", { reference, res });
  return new Response("ok", { status: 200 });
}

// ---------------------------------------------------------------------------
// BUSINESS (guides numeriques) - branche ajoutee pour router les paiements
// dont la reference commence par "biz_", sans toucher au chemin JobRadar
// existant plus bas (billing_payments / activate_pass_from_payment).
// ---------------------------------------------------------------------------

async function generateAccessToken(): Promise<{ raw: string; hash: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(raw));
  const hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return { raw, hash };
}

async function handleBusinessPayment(
  admin: ReturnType<typeof createClient>,
  event: string,
  data: any,
  reference: string,
) {
  const { data: order, error: orderErr } = await admin
    .from("biz_orders")
    .select("id, customer_id, product_id, amount, currency, status")
    .eq("reference", reference)
    .maybeSingle();

  if (orderErr || !order) {
    console.warn("paystack_webhook[biz]: order not found", reference);
    return new Response("ok", { status: 200 });
  }

  // JR-0063 (07/08/2026) : re-verifie qu'un entitlement existe deja avant
  // de traiter ce paiement comme termine, pas seulement le statut. Avant ce
  // correctif, un webhook retente apres un statut "paid" mais un insert
  // d'entitlement en echec ne retentait jamais la creation d'entitlement.
  if (order.status === "paid") {
    const { data: existingEnt } = await admin
      .from("biz_entitlements")
      .select("id")
      .eq("order_id", order.id)
      .maybeSingle();
    if (existingEnt?.id) {
      return new Response("ok", { status: 200 });
    }
    // Paiement deja marque paye mais entitlement manquant : on retente sa
    // creation plutot que de court-circuiter silencieusement.
    const { data: product } = await admin
      .from("biz_products")
      .select("current_version")
      .eq("id", order.product_id)
      .maybeSingle();

    const { hash: accessTokenHash } = await generateAccessToken();
    const { error: entErr } = await admin.from("biz_entitlements").insert({
      order_id: order.id,
      customer_id: order.customer_id,
      product_id: order.product_id,
      product_version_at_purchase: product?.current_version ?? "v1",
      access_token_hash: accessTokenHash,
      status: "active",
    });
    if (entErr) {
      console.error("paystack_webhook[biz]: entitlement retry insert failed", entErr.message);
      return new Response("entitlement_failed", { status: 500 });
    }
    console.log("paystack_webhook[biz]: entitlement created on retry", { reference });
    return new Response("ok", { status: 200 });
  }

  const paystackStatus = (data?.status || "").toString().toLowerCase();
  const amount = typeof data?.amount === "number" ? data.amount : null;
  const currency = (data?.currency || "").toString();
  const expectedAmount = paystackAmount(order.amount, order.currency);

  if (amount !== null && amount !== expectedAmount) {
    await admin.from("biz_orders").update({ status: "failed" }).eq("id", order.id);
    return new Response("amount_mismatch", { status: 200 });
  }
  if (currency && currency.toUpperCase() !== order.currency.toUpperCase()) {
    await admin.from("biz_orders").update({ status: "failed" }).eq("id", order.id);
    return new Response("currency_mismatch", { status: 200 });
  }
  if (event !== "charge.success" || paystackStatus !== "success") {
    await admin.from("biz_orders").update({ status: "failed" }).eq("id", order.id);
    return new Response("ok", { status: 200 });
  }

  const paidAt = data?.paid_at ?? new Date().toISOString();
  await admin
    .from("biz_orders")
    .update({
      status: "paid",
      paid_at: paidAt,
      paystack_transaction_id: data?.id ? String(data.id) : null,
    })
    .eq("id", order.id);

  const { data: product } = await admin
    .from("biz_products")
    .select("current_version")
    .eq("id", order.product_id)
    .maybeSingle();

  const { hash: accessTokenHash } = await generateAccessToken();

  const { error: entErr } = await admin.from("biz_entitlements").insert({
    order_id: order.id,
    customer_id: order.customer_id,
    product_id: order.product_id,
    product_version_at_purchase: product?.current_version ?? "v1",
    access_token_hash: accessTokenHash,
    status: "active",
  });

  if (entErr) {
    console.error("paystack_webhook[biz]: entitlement insert failed", entErr.message);
    return new Response("entitlement_failed", { status: 500 });
  }

  // Prochaine etape (pas encore construite) : envoyer l'email de livraison
  // avec accessTokenRaw. Pour l'instant, l'entitlement existe en base mais
  // aucun email n'est envoye automatiquement.
  console.log("paystack_webhook[biz]: entitlement created", { reference });

  return new Response("ok", { status: 200 });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method_not_allowed", { status: 405 });

  const supabaseUrl = clean(Deno.env.get("SUPABASE_URL"));
  const serviceKey = clean(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  const paystackSecret = cleanSecret(Deno.env.get("PAYSTACK_SECRET_KEY"));
  const webhookUrl = clean(Deno.env.get("PAYSTACK_WEBHOOK_URL"));
  const isTestMode = paystackSecret.startsWith("sk_test_");

  if (!supabaseUrl || !serviceKey || !paystackSecret) {
    return new Response("server_misconfigured", { status: 500 });
  }
  if (!webhookUrl) {
    console.warn("paystack_webhook: missing PAYSTACK_WEBHOOK_URL");
  }

  const signature = clean(req.headers.get("x-paystack-signature"));
  const rawBody = await req.text();

  if (!signature) {
    return new Response("missing_signature", { status: 400 });
  }

  const expected = await hmacSha512Hex(paystackSecret, rawBody);
  if (!timingSafeEqual(signature, expected)) {
    console.warn("paystack_webhook: invalid signature");
    return new Response("invalid_signature", { status: 400 });
  }

  let payload: any = {};
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("invalid_json", { status: 400 });
  }

  const event = payload?.event || "";
  const data = payload?.data || {};
  const reference = data?.reference || "";

  if (!reference) {
    return new Response("no_reference", { status: 200 });
  }

  for (const [prefix, targetUrl] of Object.entries(PRODUCT_WEBHOOKS)) {
    if (reference.startsWith(prefix)) {
      return await forwardToProductWebhook(targetUrl, rawBody, signature, reference);
    }
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  if (reference.startsWith("une_")) {
    return await handleALaUnePayment(admin, event, data, reference);
  }

  if (reference.startsWith("biz_")) {
    return await handleBusinessPayment(admin, event, data, reference);
  }

  const { data: payment, error: payErr } = await admin
    .from("billing_payments")
    .select("id, user_id, plan_id, status, amount_minor, currency")
    .eq("provider_code", "paystack")
    .eq("provider_payment_id", reference)
    .maybeSingle();

  if (payErr || !payment) {
    console.warn("paystack_webhook: payment not found", reference);
    await admin.from("billing_events").insert({
      event_type: "paystack_webhook_unknown_reference",
      payload: { reference, event },
    });
    return new Response("ok", { status: 200 });
  }

  const paystackStatus = (data?.status || "").toString().toLowerCase();

  if (event !== "charge.success" || paystackStatus !== "success") {
    // Seulement sur un paiement encore ouvert : un refus tardif n'efface ni un paiement ni un abandon.
    if (["pending", "ongoing"].includes(payment.status)) {
      await noterNonPaye(admin, payment, paystackStatus, data, "paystack_webhook");
    }
    await admin.from("billing_events").insert({
      event_type: "paystack_webhook_ignored",
      payload: { reference, event, status: paystackStatus },
    });
    return new Response("ok", { status: 200 });
  }

  // Confirmation signée par Paystack : elle ouvre l'accès une seule fois, même après « abandonné ».
  // Une erreur rend 500 : Paystack renvoie alors le même message plus tard (JR-0063, JR-0065).
  let r;
  try {
    r = await confirmerPaiement(admin, payment, data, { chemin: "paystack_webhook", test: isTestMode });
  } catch (e) {
    console.error("paystack_webhook: confirmation interrompue", e instanceof Error ? e.message : String(e));
    return new Response("activate_failed", { status: 500 });
  }
  if (r.etat === "ouverture_en_echec") {
    console.error("paystack_webhook: ouverture refusée", r.motif);
    return new Response("activate_failed", { status: 500 });
  }
  if (r.etat === "ecart") return new Response(r.motif, { status: 200 });
  if (r.etat === "ouvert") {
    await admin.from("billing_events").insert({
      event_type: isTestMode ? "paystack_webhook_paid_test" : "paystack_webhook_paid",
      payload: { reference, event },
    });
  }
  return new Response("ok", { status: 200 });
});
