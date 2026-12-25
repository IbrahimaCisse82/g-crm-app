"""Captures d'écran de G-CRM avec des données fictives.
# Usage : npm run build && npx vite preview --host 127.0.0.1 --port 4173, puis
#   python3 scripts/captures-modules.py http://127.0.0.1:4173 /tmp/captures
# et conversion en WebP dans public/modules/ (qualité 82).

L'application tourne en local (vite preview) ; toutes les requêtes vers Supabase
sont interceptées et reçoivent les données ci-dessous. Aucune donnée réelle.
"""
import base64, json, os, sys, time, uuid
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4173"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/home/claude/shots/out"
SUPA = "https://c--c8fe67f0-9059-48fc-89ca-7cdb26ae6cc4-prod.lovable.cloud"
REF = "c--c8fe67f0-9059-48fc-89ca-7cdb26ae6cc4-prod"
UID = "00000000-0000-4000-8000-000000000001"
NOW = "2026-12-24T10:00:00Z"

_n = 0
def nid():
    global _n; _n += 1
    return f"00000000-0000-4000-9000-{_n:012d}"

def b64(d): return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
JWT = b64({"alg": "HS256", "typ": "JWT"}) + "." + b64({"sub": UID, "role": "authenticated", "exp": 4102444800, "aud": "authenticated", "email": "demo@exemple.sn"}) + ".sig"
USER = {"id": UID, "aud": "authenticated", "role": "authenticated", "email": "demo@exemple.sn",
        "email_confirmed_at": NOW, "created_at": "2026-03-01T09:00:00Z", "updated_at": NOW,
        "app_metadata": {"provider": "email"}, "user_metadata": {"full_name": "Moussa Ndiaye"}}
SESSION = {"access_token": JWT, "refresh_token": "demo", "token_type": "bearer", "expires_in": 3600 * 24 * 365,
           "expires_at": 4102444800, "user": USER}

base = lambda **kw: {"user_id": UID, "created_at": NOW, "updated_at": NOW, "created_by": UID, "deleted_at": None, **kw}

entreprise = base(id=nid(), nom="Boutique Ndiaye & Fils", activite="mixte", adresse="Rue 10, Médina, Dakar",
    assujetti_tva=True, brs_active=True, tva=18, devise="FCFA", pays="Sénégal", email="contact@exemple.sn",
    telephone="+221 77 000 00 00", ninea="000000000 2G3", rccm="SN-DKR-2026-B-00000", regime_fiscal="Réel",
    slogan="Alimentation · Livraison · Conseil", logo_url=None, signature_path=None,
    modules=["ventes", "relances", "depenses", "achats", "stock", "tresorerie", "rapports"],
    conditions_paiement_defaut="30 jours", penalites_retard_defaut=None)
entreprise.pop("deleted_at"); entreprise.pop("created_by")
profile = {"id": nid(), "user_id": UID, "full_name": "Moussa Ndiaye", "company_name": entreprise["nom"], "phone": None,
           "address": None, "avatar_url": None, "onboarding_completed": True, "account_closed_at": None,
           "deletion_requested_at": None, "created_at": NOW, "updated_at": NOW}

def client(nom, prenom="", ent=None, tel="+221 77 000 00 01", statut="Actif"):
    return base(id=nid(), nom=nom, prenom=prenom, entreprise=ent, telephone=tel, email=None, adresse="Dakar",
                ninea=None, notes=None, statut=statut)
C = [client("Quincaillerie Diop", tel="+221 77 000 00 11"), client("Restaurant Le Baobab", tel="+221 76 000 00 12"),
     client("Cabinet Sow & Associés", tel="+221 78 000 00 13"), client("Épicerie Fall", tel="+221 70 000 00 14"),
     client("Atelier Couture Awa", tel="+221 77 000 00 15"), client("Transport Gueye", tel="+221 76 000 00 16"),
     client("Diallo", "Aminata", tel="+221 77 000 00 17"), client("Boulangerie Sène", tel="+221 78 000 00 18")]

def prod(nom, prix, type_="Produit", unite="pièce", qte=None, mini=None):
    p = base(id=nid(), nom=nom, prix=prix, type=type_, unite=unite, description=None)
    if type_ == "Produit":
        p.update(suivi_stock=True, stock_qte=qte, stock_min=mini)
    else:
        p.update(suivi_stock=False, stock_qte=0, stock_min=0)
    return p
P = [prod("Riz parfumé — sac 25 kg", 15000, unite="sac", qte=42, mini=10),
     prod("Huile végétale — bidon 20 L", 24500, unite="bidon", qte=6, mini=8),
     prod("Sucre en poudre — sac 50 kg", 32000, unite="sac", qte=18, mini=5),
     prod("Lait en poudre — carton", 27500, unite="carton", qte=3, mini=6),
     prod("Café Touba — 1 kg", 4500, unite="kg", qte=64, mini=20),
     prod("Savon de ménage — carton", 9800, unite="carton", qte=25, mini=10),
     prod("Livraison Dakar – Thiès", 35000, "Service", "forfait"),
     prod("Livraison Dakar intra-muros", 5000, "Service", "forfait"),
     prod("Conseil export (prestation)", 50000, "Service", "forfait")]

def lignes(*items):
    return [{"nom": P[i]["nom"], "quantite": q, "prix_unitaire": P[i]["prix"], "tva_pct": 0 if i == 8 else 18} for i, q in items]

def totals(arts, brs=False):
    ht = sum(a["quantite"] * a["prix_unitaire"] for a in arts)
    tva = round(sum(a["quantite"] * a["prix_unitaire"] * a.get("tva_pct", 18) / 100 for a in arts))
    serv = sum(a["quantite"] * a["prix_unitaire"] for a in arts if "prestation" in a["nom"])
    ret = round(serv * 0.05) if brs else 0
    return ht, tva, ht + tva, ret

F = []
def facture(num, ci, date, ech, items, statut, regle_pct=0, brs=False, mode="Wave"):
    arts = lignes(*items); ht, tva, ttc, ret = totals(arts, brs)
    net = ttc - ret
    regle = net if statut == "Payée" else round(net * regle_pct / 100 / 100) * 100
    f = base(id=nid(), numero=num, client_id=C[ci]["id"], date_facture=date, date_echeance=ech, date_livraison=None,
             articles=arts, montant_ht=ht, montant_tva=tva, montant_ttc=ttc, montant_retenue=ret,
             retenue_source_pct=5 if brs else 0, net_a_payer=net, montant_regle=regle, statut=statut,
             mode_paiement=mode, compte_mm=None, conditions_paiement="30 jours", penalites_retard=None, notes=None, avec_tva=True)
    F.append(f); return f
facture("FAC-2026-00042", 1, "2026-12-22", "2027-01-21", [(0, 20), (6, 1), (8, 1)], "Partielle", 45, brs=True)["montant_regle"] = 200000
facture("FAC-2026-00041", 0, "2026-12-20", "2027-01-19", [(1, 6), (2, 4)], "Payée", mode="Orange Money")
facture("FAC-2026-00040", 3, "2026-12-18", "2027-01-17", [(4, 30), (5, 5)], "Payée", mode="Espèce")
facture("FAC-2026-00039", 7, "2026-12-15", "2027-01-14", [(0, 10), (3, 4)], "En attente")
facture("FAC-2026-00038", 4, "2026-12-11", "2026-12-26", [(8, 2)], "En attente", brs=True)
facture("FAC-2026-00037", 2, "2026-12-08", "2026-12-22", [(8, 3), (7, 2)], "Partielle", 30, brs=True, mode="Virement")
facture("FAC-2026-00036", 5, "2026-12-04", "2027-01-03", [(2, 6), (6, 1)], "Payée", mode="Wave")
facture("FAC-2026-00035", 6, "2026-12-02", "2027-01-01", [(5, 3), (4, 10)], "Payée", mode="Wave")
facture("FAC-2026-00031", 0, "2026-11-13", "2026-12-13", [(1, 4)], "En retard")
facture("FAC-2026-00027", 1, "2026-10-29", "2026-11-28", [(4, 6), (5, 3), (7, 1)], "En retard")
facture("FAC-2026-00019", 2, "2026-09-25", "2026-10-25", [(8, 4)], "En retard", brs=True)
facture("FAC-2026-00030", 3, "2026-11-10", "2026-12-10", [(0, 15), (2, 5)], "Payée", mode="Orange Money")
facture("FAC-2026-00025", 7, "2026-10-20", "2026-11-19", [(3, 8), (1, 2)], "Payée", mode="Wave")
facture("FAC-2026-00022", 5, "2026-10-08", "2026-11-07", [(0, 30), (6, 2)], "Payée", mode="Virement")
F[8]["montant_ht"], F[8]["montant_tva"] = 100000, 18000; F[8]["montant_ttc"] = F[8]["net_a_payer"] = 118000
F[9]["net_a_payer"] = F[9]["montant_ttc"]
D = []
for num, ci, date, items, st in [("DEV-2026-00014", 2, "2026-12-21", [(8, 2), (6, 1)], "En attente"),
                                 ("DEV-2026-00013", 1, "2026-12-19", [(0, 40), (1, 8)], "Accepté"),
                                 ("DEV-2026-00012", 6, "2026-12-12", [(5, 10)], "En attente"),
                                 ("DEV-2026-00011", 7, "2026-12-14", [(0, 10), (3, 4)], "Converti"),
                                 ("DEV-2026-00010", 4, "2026-11-30", [(2, 3)], "Expiré")]:
    arts = lignes(*items); ht, tva, ttc, _ = totals(arts)
    D.append(base(id=nid(), numero=num, client_id=C[ci]["id"], date_devis=date, articles=arts, montant_ht=ht,
                  montant_tva=tva, montant_ttc=ttc, statut=st, validite_jours=30, notes=None, avec_tva=True))
R = []
def recu(num, f, montant, date, mode):
    R.append(base(id=nid(), numero=num, client_id=f["client_id"], facture_id=f["id"], montant=montant, date_recu=date,
                  mode_paiement=mode, reference=None, description=f"Règlement {f['numero']}", notes=None))
recu("REC-2026-00118", F[0], F[0]["montant_regle"], "2026-12-23", "Wave")
recu("REC-2026-00117", F[1], F[1]["montant_regle"], "2026-12-20", "Orange Money")
recu("REC-2026-00116", F[2], F[2]["montant_regle"], "2026-12-18", "Espèce")
recu("REC-2026-00115", F[5], F[5]["montant_regle"], "2026-12-12", "Virement")
recu("REC-2026-00114", F[6], F[6]["montant_regle"], "2026-12-05", "Wave")
recu("REC-2026-00113", F[7], F[7]["montant_regle"], "2026-12-02", "Wave")
for r in R: r.pop("deleted_at")
AV = [base(id=nid(), numero="AVO-2026-00003", facture_id=F[1]["id"], client_id=F[1]["client_id"], date_avoir="2026-12-21",
           articles=[{"nom": P[1]["nom"], "quantite": 1, "prix_unitaire": 24500, "tva_pct": 18}], montant_ht=24500,
           montant_tva=4410, montant_ttc=28910, motif="Bidon endommagé à la livraison", notes=None, avec_tva=True)]
AV[0].pop("deleted_at")

J = []
def jr(date, libelle, montant, type_, cat, mode, compte=None, fid=None):
    J.append(base(id=nid(), date_operation=date, libelle=libelle, montant=montant, type=type_, categorie=cat,
                  mode_paiement=mode, compte=compte, facture_id=fid))
for r, f in zip(R, [F[0], F[1], F[2], F[5], F[6], F[7]]):
    jr(r["date_recu"], f"Règlement {f['numero']}", r["montant"], "Recette", "Vente", r["mode_paiement"], fid=f["id"])
jr("2026-12-01", "Loyer boutique — décembre", 250000, "Dépense", "Loyer", "Virement", compte="CBAO SN012 01001 012345678901 23")
jr("2026-12-05", "Salaires — 2 vendeurs", 300000, "Dépense", "Salaires", "Wave")
jr("2026-12-09", "Carburant tricycle de livraison", 42000, "Dépense", "Transport", "Espèce")
jr("2026-12-12", "Facture électricité", 68500, "Dépense", "Autre", "Orange Money")
jr("2026-12-16", "Sacs et étiquettes", 18000, "Dépense", "Fournitures", "Espèce")
jr("2026-12-19", "Publicité radio locale", 35000, "Dépense", "Marketing", "Wave")
jr("2026-12-21", "Recharge crédit téléphone", 10000, "Dépense", "Autre", "Orange Money")
jr("2026-12-23", "Patente — acompte", 75000, "Dépense", "Impôts & Taxes", "Chèque", compte="CBAO SN012 01001 012345678901 23")
jr("2026-12-02", "Apport en caisse", 150000, "Recette", "Autre", "Espèce")
jr("2026-12-01", "Règlement FAC-2026-00022 (virement)", 1137700, "Recette", "Vente", "Virement", compte="CBAO SN012 01001 012345678901 23")
jr("2026-11-28", "Règlement client — virement reçu", 250000, "Recette", "Vente", "Virement", compte="Ecobank SN055 01234 098765432109 87")

CT = [base(id=nid(), operateur="Wave", numero="77 000 00 00", titulaire="Boutique Ndiaye & Fils", solde=185000),
      base(id=nid(), operateur="Orange Money", numero="77 000 00 00", titulaire="Boutique Ndiaye & Fils", solde=96000)]
CT.append(base(id=nid(), operateur="CBAO", numero="SN012 01001 012345678901 23", titulaire="Boutique Ndiaye & Fils", solde=1200000, type_compte="banque"))
CT.append(base(id=nid(), operateur="Ecobank", numero="SN055 01234 098765432109 87", titulaire="Boutique Ndiaye & Fils", solde=300000, type_compte="banque"))
for c in CT: c.pop("created_by")
CAT = [base(id=nid(), nom=n, type=t) for n, t in [("Vente", "Recette"), ("Prestation", "Recette"), ("Autre", "Recette"),
       ("Loyer", "Dépense"), ("Salaires", "Dépense"), ("Transport", "Dépense"), ("Fournitures", "Dépense"),
       ("Marketing", "Dépense"), ("Impôts & Taxes", "Dépense"), ("Autre", "Dépense")]]

FO = [dict(id=nid(), user_id=UID, nom=n, telephone=t, email=None, ninea=None, adresse="Dakar", notes=None, created_at=NOW)
      for n, t in [("Grands Moulins (fictif)", "+221 33 000 00 01"), ("Huilerie du Cap (fictif)", "+221 33 000 00 02"),
                   ("Laiterie Sahel (fictif)", "+221 33 000 00 03"), ("Savonnerie Thiès (fictif)", "+221 33 000 00 04")]]
FA = []
def fa(num, nf, fo, date, ech, items, statut, regle=0):
    arts = lignes(*[(i, q) for i, q in items])
    for a in arts: a["prix_unitaire"] = round(a["prix_unitaire"] * 0.8)
    ht, tva, ttc, _ = totals(arts)
    FA.append(dict(id=nid(), user_id=UID, numero=num, numero_fournisseur=nf, fournisseur_id=FO[fo]["id"], date_facture=date,
                   date_echeance=ech, articles=arts, montant_ht=ht, montant_tva=tva, montant_ttc=ttc,
                   montant_regle=ttc if statut == "Payée" else regle, statut=statut, notes=None, created_at=NOW, deleted_at=None))
fa("ACH-2026-00021", "GM-5512", 0, "2026-12-17", "2027-01-16", [(0, 40), (2, 10)], "À payer")
fa("ACH-2026-00020", "HC-0931", 1, "2026-12-10", "2026-12-31", [(1, 12)], "Partielle", 150000)
fa("ACH-2026-00019", "LS-2207", 2, "2026-12-03", "2026-12-18", [(3, 10)], "Payée")
fa("ACH-2026-00018", "ST-0418", 3, "2026-11-26", "2026-12-26", [(5, 20)], "Payée")
MV = []
def mv(pi, type_, q, motif, ref, date):
    MV.append(dict(id=nid(), user_id=UID, produit_id=P[pi]["id"], type=type_, quantite=q, motif=motif, reference=ref,
                   date_mouvement=date, created_at=date + "T10:00:00Z"))
mv(0, "Sortie", -20, "Vente", "FAC-2026-00042", "2026-12-22")
mv(1, "Sortie", -6, "Vente", "FAC-2026-00041", "2026-12-20")
mv(2, "Sortie", -4, "Vente", "FAC-2026-00041", "2026-12-20")
mv(4, "Sortie", -30, "Vente", "FAC-2026-00040", "2026-12-18")
mv(0, "Entrée", 40, "Achat", "ACH-2026-00021", "2026-12-17")
mv(2, "Entrée", 10, "Achat", "ACH-2026-00021", "2026-12-17")
mv(1, "Entrée", 12, "Achat", "ACH-2026-00020", "2026-12-10")
mv(3, "Inventaire", 3, "Inventaire de fin de mois", None, "2026-11-30")
RL = [dict(id=nid(), user_id=UID, facture_id=F[10]["id"], canal="WhatsApp", note="Promet un virement fin de mois", created_at="2026-12-02T09:00:00Z"),
      dict(id=nid(), user_id=UID, facture_id=F[9]["id"], canal="Appel", note=None, created_at="2026-12-10T11:00:00Z")]
SUB = {"id": nid(), "user_id": UID, "plan": "pro", "status": "active", "amount": 0, "payment_mode": "Promo",
       "payment_reference": None, "starts_at": "2026-03-01T00:00:00Z", "expires_at": "2027-03-31T23:59:59Z",
       "created_at": NOW, "updated_at": NOW}

TABLES = {"profiles": [profile], "entreprises": [entreprise], "clients": C, "factures": F, "devis": D, "recus": R,
          "avoirs": AV, "produits": P, "journal": J, "comptes_tresorerie": CT, "categories": CAT,
          "subscriptions": [SUB], "fournisseurs": FO, "factures_achat": FA, "mouvements_stock": MV, "relances": RL}

def handle(route):
    req = route.request
    u = urlparse(req.url); path = u.path
    hdr = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*",
           "access-control-expose-headers": "*", "content-type": "application/json"}
    if req.method == "OPTIONS":
        return route.fulfill(status=204, headers=hdr)
    body = None
    if path.startswith("/auth/v1/user"):
        body = USER
    elif path.startswith("/auth/v1/token"):
        body = SESSION
    elif path.startswith("/auth/v1/"):
        body = {}
    elif path.startswith("/rest/v1/rpc/"):
        fn = path.rsplit("/", 1)[1]
        body = "pro" if fn == "get_user_plan" else ([] if fn.startswith("list") else None)
    elif path.startswith("/rest/v1/"):
        t = path.split("/")[3]
        rows = TABLES.get(t, [])
        if req.method != "GET":
            body = rows[:1]
        else:
            q = parse_qs(u.query)
            rows = [r for r in rows if not r.get("deleted_at")]
            for k, v in q.items():
                if k in ("select", "order", "limit", "offset"): continue
                val = v[0]
                if val.startswith("eq."): rows = [r for r in rows if str(r.get(k)) == val[3:]]
                elif val == "is.null": rows = [r for r in rows if r.get(k) is None]
            accept = req.headers.get("accept", "")
            if "vnd.pgrst.object" in accept:
                body = rows[0] if rows else None
                if body is None:
                    return route.fulfill(status=406, headers=hdr, body=json.dumps({"code": "PGRST116", "message": "no rows"}))
            else:
                body = rows
            hdr["content-range"] = f"0-{max(len(rows) - 1, 0)}/{len(rows)}"
    elif path.startswith("/storage/v1/"):
        return route.fulfill(status=404, headers=hdr, body="{}")
    else:
        body = {}
    route.fulfill(status=200, headers=hdr, body=json.dumps(body))

# Écran → (route, attente texte, actions)
SHOTS = {
    "tableau-de-bord": ("/", None),
    "factures": ("/factures", "FAC-2026-00042"),
    "devis": ("/devis", "DEV-2026-00014"),
    "facture-detail": ("/factures?voir=" + F[0]["id"], "Net"),
    "tresorerie": ("/caisse", None),
    "journal": ("/journal", None),
    "depenses": ("/depenses", "Loyer"),
    "achats": ("/achats", "ACH-2026-00021"),
    "fournisseurs": ("/fournisseurs", "Grands Moulins"),
    "relances": ("/relances", "FAC-2026-00031"),
    "stock": ("/stock", "Riz"),
    "rapports": ("/rapports", None),
    "devis-nouveau": ("/devis?nouveau=1", "@dialog"),
    "facture-nouvelle": ("/factures?nouveau=1", "@dialog"),
    "encaissement": ("/factures?encaisser=" + F[0]["id"], "Valider le paiement"),
    "recus": ("/recus", "REC-2026-00118"),
}

def remplir(page, lignes, brs=False):
    """Remplit le formulaire ouvert : client puis articles du catalogue (données fictives, jamais enregistrées)."""
    page.set_default_timeout(6000)
    d = page.get_by_role("dialog").first
    d.locator("select").first.select_option(label="Restaurant Le Baobab")
    for i, (texte, qte) in enumerate(lignes):
        if i: d.get_by_role("button", name="Ajouter").first.click()
        cb = d.get_by_role("combobox", name="Désignation").nth(i)
        cb.click(); cb.fill(texte.split()[0])
        page.get_by_role("listbox").get_by_role("option").filter(has_text=texte).first.click()
        if qte != 1:
            d.get_by_role("spinbutton", name="Qté").nth(i).fill(str(qte))
    if brs:
        s = d.locator("select:has(option:text-is('Aucune'))").first
        opts = s.locator("option").all_inner_texts()
        s.select_option(label=next(o for o in opts if "5" in o))
    d.get_by_role("heading").first.click()

PREP = {
    "devis-nouveau": lambda pg: remplir(pg, [("Riz parfumé", 20), ("Livraison Dakar – Thiès", 1), ("Conseil export", 1)]),
    "facture-nouvelle": lambda pg: remplir(pg, [("Riz parfumé", 20), ("Livraison Dakar – Thiès", 1), ("Conseil export", 1)], brs=True),
    "encaissement": lambda pg: pg.get_by_role("dialog").first.get_by_role("heading").first.click(),
    # Sur téléphone, on montre les comptes bancaires (sous les comptes Mobile Money)
    "tresorerie": lambda pg: (pg.mouse.move(195, 500), pg.mouse.wheel(0, 640), pg.mouse.move(2, 60)) if pg.viewport_size["width"] < 500 else None,
}

def run(only=None):
    import os; os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--lang=fr-FR"], env={**os.environ, "LANG": "fr_FR.UTF-8", "LANGUAGE": "fr_FR:fr", "LC_ALL": "fr_FR.UTF-8"})
        for dev, vp, scale, mobile in [("desktop", {"width": 1280, "height": 800}, 1, False), ("mobile", {"width": 390, "height": 844}, 2, True)]:
            ctx = b.new_context(viewport=vp, device_scale_factor=scale, is_mobile=mobile, has_touch=mobile,
                                locale="fr-FR", timezone_id="Africa/Dakar")
            ctx.add_init_script(f"""
              localStorage.setItem('sb-{REF}-auth-token', {json.dumps(json.dumps(SESSION))});
              localStorage.setItem('pwa-install-dismissed', String(Date.now()));
              localStorage.setItem('pwaInstallDismissed', 'true');
            """)
            ctx.route(SUPA + "/**", handle)
            page = ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            for name, (url, wait) in SHOTS.items():
                if only and name not in only: continue
                page.goto(BASE + url)
                try:
                    if wait == "@dialog": page.get_by_role("dialog").first.wait_for(timeout=8000)
                    elif wait: page.get_by_text(wait).filter(visible=True).first.wait_for(timeout=8000)
                    else: page.wait_for_load_state("networkidle", timeout=8000)
                except Exception as e:
                    print("wait failed", dev, name, str(e)[:80])
                if name in PREP:
                    try:
                        PREP[name](page)
                    except Exception as e: print("prep failed", dev, name, str(e)[:160])
                page.wait_for_timeout(900)
                page.screenshot(path=f"{OUT}/{name}-{dev}.png")
                print("ok", dev, name)
            if errs: print("page errors:", errs[:5])
            ctx.close()
        b.close()

if __name__ == "__main__":
    run(sys.argv[3].split(",") if len(sys.argv) > 3 else None)
