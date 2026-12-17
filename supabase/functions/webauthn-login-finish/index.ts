// Vérifie l'empreinte / Face ID puis ouvre une session : on renvoie un jeton de connexion à usage unique
// (lien magique généré côté serveur, jamais envoyé par e-mail) que le client échange contre une session.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { verifyAuthenticationResponse } from "https://esm.sh/@simplewebauthn/server@10.0.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveRpId(origin: unknown): { rpId?: string; origin?: string; error?: string } {
  if (typeof origin !== "string" || !origin) return { error: "Missing fields" };
  const allowed = (Deno.env.get("WEBAUTHN_ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return { error: "Origine non autorisée" };
  try { return { rpId: new URL(origin).hostname, origin }; } catch { return { error: "Origine invalide" }; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const userId = String(body.user_id || "");
    const { response } = body;
    const r = resolveRpId(body.origin);
    if (r.error) return json({ error: r.error }, 400);
    if (!UUID.test(userId) || !response?.id) return json({ error: "Missing fields" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: chal } = await admin.from("webauthn_challenges").select("*")
      .eq("user_id", userId).eq("kind", "authentication").gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!chal) return json({ error: "Challenge expiré ou introuvable" }, 400);

    const { data: cred } = await admin.from("webauthn_credentials").select("*")
      .eq("user_id", userId).eq("credential_id", response.id).maybeSingle();
    if (!cred) return json({ error: "Vérification échouée" }, 401);

    const publicKey = Uint8Array.from(atob(cred.public_key), (c) => c.charCodeAt(0));
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: chal.challenge,
      expectedOrigin: r.origin!,
      expectedRPID: r.rpId!,
      authenticator: { credentialID: cred.credential_id, credentialPublicKey: publicKey, counter: Number(cred.counter),
        transports: cred.transports ? cred.transports.split(",") : undefined },
      credential: { id: cred.credential_id, publicKey, counter: Number(cred.counter) },
      requireUserVerification: true,
    } as never);
    // Le défi est consommé dans tous les cas (pas de rejeu)
    await admin.from("webauthn_challenges").delete().eq("id", chal.id);
    if (!verification.verified) return json({ error: "Vérification échouée" }, 401);

    await admin.from("webauthn_credentials")
      .update({ counter: verification.authenticationInfo.newCounter, last_used_at: new Date().toISOString() })
      .eq("id", cred.id);

    const { data: u, error: uErr } = await admin.auth.admin.getUserById(userId);
    if (uErr || !u?.user?.email) return json({ error: "Compte introuvable" }, 404);
    const { data: link, error: lErr } = await admin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
    if (lErr || !link?.properties?.hashed_token) return json({ error: "Connexion impossible" }, 500);

    return json({ token_hash: link.properties.hashed_token, email: u.user.email });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
