// Connexion biométrique SANS session (écran de reconnexion de l'application installée).
// Le client envoie l'identifiant du dernier compte ouvert sur l'appareil (jamais d'e-mail : pas d'énumération).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { generateAuthenticationOptions } from "https://esm.sh/@simplewebauthn/server@10.0.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveRpId(origin: unknown): { rpId?: string; error?: string } {
  if (typeof origin !== "string" || !origin) return { error: "Missing fields" };
  const allowed = (Deno.env.get("WEBAUTHN_ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return { error: "Origine non autorisée" };
  try { return { rpId: new URL(origin).hostname }; } catch { return { error: "Origine invalide" }; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const userId = String(body.user_id || "");
    const r = resolveRpId(body.origin);
    if (r.error) return json({ error: r.error }, 400);
    if (!UUID.test(userId)) return json({ error: "Compte inconnu sur cet appareil" }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: creds } = await admin.from("webauthn_credentials").select("credential_id, transports").eq("user_id", userId);
    if (!creds || creds.length === 0) return json({ error: "Aucune empreinte enregistrée" }, 404);

    const options = await generateAuthenticationOptions({
      rpID: r.rpId!,
      userVerification: "required",
      allowCredentials: creds.map((c) => ({ id: c.credential_id, transports: c.transports ? (c.transports.split(",") as never) : undefined })),
    });
    await admin.from("webauthn_challenges").delete().eq("user_id", userId).eq("kind", "authentication");
    await admin.from("webauthn_challenges").insert({ user_id: userId, challenge: options.challenge, kind: "authentication" });
    return json({ options });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
