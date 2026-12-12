// Edge Function : génération PDF côté serveur (fallback P0 — cahier des charges §3.10).
// Appelée par le navigateur quand html2canvas/jsPDF échoue ou dépasse 8 s.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.98.0";
import { renderPdf, type PdfData } from "./render.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "content-disposition",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const MAX_BODY = 256 * 1024;
const MAX_LINES = 300;
const TYPES = new Set(["facture", "devis", "recu", "avoir"]);

function validate(d: unknown): d is PdfData {
  if (!d || typeof d !== "object") return false;
  const x = d as Record<string, unknown>;
  return TYPES.has(String(x.type)) && typeof x.numero === "string" && typeof x.date === "string" &&
    typeof x.client === "string" && Array.isArray(x.articles) && x.articles.length <= MAX_LINES &&
    ["montant_ht", "montant_tva", "montant_ttc"].every(k => typeof x[k] === "number" && Number.isFinite(x[k]));
}

/** Le logo n'est chargé que depuis le stockage Supabase du projet (pas d'URL arbitraire). */
async function loadLogo(url: string | null | undefined) {
  const base = Deno.env.get("SUPABASE_URL");
  if (!url || !base || !url.startsWith(`${base}/storage/v1/`)) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > 2 * 1024 * 1024) return null;
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return { bytes, type: "png" as const };
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes, type: "jpg" as const };
    return null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const supabaseUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claims, error: claimsError } = await supabaseUser.auth.getClaims(authHeader.slice(7));
    if (claimsError || !claims?.claims) return json({ error: "Unauthorized" }, 401);
    const userId = claims.claims.sub as string;

    // Export PDF réservé au plan Pro (offre de lancement incluse), même règle que le frontend.
    const { data: plan } = await supabaseUser.rpc("get_user_plan", { _user: userId });
    if (plan !== "pro") return json({ error: "L'export PDF est réservé au plan Pro" }, 403);

    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: "Document trop volumineux" }, 413);
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return json({ error: "JSON invalide" }, 400); }
    if (!validate(data)) return json({ error: "Données du document invalides" }, 400);

    const pdf = await renderPdf(data, await loadLogo(data.entreprise?.logo_url));
    const label = { facture: "Facture", devis: "Devis", recu: "Recu", avoir: "Avoir" }[data.type];
    const filename = `${label}_${data.numero.replace(/[^\w.-]+/g, "-")}.pdf`;

    return new Response(pdf, {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"` },
    });
  } catch (err) {
    console.error("generate-pdf-server", err);
    return json({ error: "Erreur lors de la génération du PDF" }, 500);
  }
});
// redeploy-marker
