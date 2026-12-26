import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { confirmerPaiement, dejaOuvert, ecart, lirePaystack, noterNonPaye } from "../_shared/paiementPaystack.ts";

type VerifyBody = {
  reference?: string | null;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...corsHeaders },
  });
}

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { ok: false, error: "method_not_allowed" });

  const supabaseUrl = clean(Deno.env.get("SUPABASE_URL"));
  const anonKey = clean(Deno.env.get("SUPABASE_ANON_KEY"));
  const serviceKey = clean(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  const paystackSecret = cleanSecret(Deno.env.get("PAYSTACK_SECRET_KEY"));
  const isTestMode = paystackSecret.startsWith("sk_test_");

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json(500, { ok: false, error: "missing_supabase_env" });
  }
  if (!paystackSecret) {
    return json(500, { ok: false, error: "missing_paystack_env" });
  }

  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader) return json(401, { ok: false, error: "missing_auth" });

  let body: VerifyBody = {};
  try {
    body = (await req.json()) as VerifyBody;
  } catch {
    body = {};
  }

  const reference = clean(body.reference);
  if (!reference) return json(400, { ok: false, error: "missing_reference" });

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) return json(401, { ok: false, error: "invalid_user" });
  const userId = userData.user.id;

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const { data: payment, error: payErr } = await admin
    .from("billing_payments")
    .select("id, user_id, plan_id, status, amount_minor, currency, provider_payment_id")
    .eq("provider_code", "paystack")
    .eq("provider_payment_id", reference)
    .maybeSingle();

  if (payErr || !payment) {
    return json(404, { ok: false, error: "payment_not_found" });
  }
  if (payment.user_id !== userId) {
    return json(403, { ok: false, error: "payment_forbidden" });
  }

  const essai = payment.status === "paid_test" || isTestMode;
  const suite = essai ? { test_mode: true } : {};
  try {
    const paye = payment.status === "paid" || payment.status === "paid_test";
    if (paye && (await dejaOuvert(admin, payment.id))) {
      return json(200, { ok: true, status: "already_active", activated: false, ...suite });
    }

    let tx: Record<string, unknown> | null = null;
    if (!paye) {
      const lecture = await lirePaystack(reference, paystackSecret);
      if (!lecture.lu) return json(502, { ok: false, error: "paystack_verify_failed" });
      tx = lecture.tx;
      if (lecture.statut !== "success") {
        // Un montant différent sans argent reçu n'est qu'un paiement non abouti.
        await noterNonPaye(admin, payment, lecture.statut, tx, "paystack_verify");
        return json(200, { ok: false, status: lecture.statut });
      }
      const motif = ecart(payment, tx);
      if (motif) {
        await confirmerPaiement(admin, payment, tx, { chemin: "paystack_verify", test: isTestMode });
        return json(400, { ok: false, error: motif });
      }
    }

    const r = await confirmerPaiement(admin, payment, tx, { chemin: "paystack_verify", test: isTestMode });
    if (r.etat === "ouvert") {
      const status = paye ? (essai ? "paid_test" : "already_paid") : essai ? "paid_test" : "activated";
      return json(200, { ok: true, status, subscription: r.abonnement ?? null, activated: true, ...suite });
    }
    if (r.etat === "deja_ouvert") return json(200, { ok: true, status: "already_active", activated: false, ...suite });
    // Payé chez Paystack, accès pas encore ouvert : jamais un faux succès (24/07/2026).
    await admin.from("billing_events").insert({
      user_id: payment.user_id,
      event_type: "paystack_verify_activation_delayed",
      payload: { reference, payment_id: payment.id, error: r.motif },
    });
    return json(200, { ok: true, status: "paid_activation_pending", activated: false, ...suite });
  } catch (e) {
    console.error("paystack_verify:", e instanceof Error ? e.message : String(e));
    return json(500, { ok: false, error: "verify_failed" });
  }
});
