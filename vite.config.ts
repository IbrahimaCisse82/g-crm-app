import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "pwa-icon-192.png", "pwa-icon-512.png", "pwa-maskable-192.png", "pwa-maskable-512.png"],
      manifest: {
        name: "G-CRM — Gestion commerciale",
        short_name: "G-CRM",
        description: "Devis, factures conformes, encaissements Wave, Orange Money et banque, trésorerie et TVA pour les TPE et PME d’Afrique de l’Ouest.",
        theme_color: "#009e7f",
        background_color: "#0a0f0d",
        display: "standalone",
        start_url: "/login",
        scope: "/",
        icons: [
          {
            src: "pwa-icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          // Icônes adaptables Android : fond plein, le « G » reste dans la zone sûre (pas de recadrage)
          { src: "pwa-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        // Captures affichées par Android à l'installation (et reprises par les outils de paquet Google Play)
        screenshots: [
          { src: "screenshots/telephone-1-tableau-de-bord.webp", sizes: "1080x1920", type: "image/webp", form_factor: "narrow", label: "L'accueil : les chiffres du jour et six gros boutons" },
          { src: "screenshots/telephone-2-facture-nouvelle.webp", sizes: "1080x1920", type: "image/webp", form_factor: "narrow", label: "Une facture conforme en deux minutes" },
          { src: "screenshots/telephone-4-tresorerie.webp", sizes: "1080x1920", type: "image/webp", form_factor: "narrow", label: "Votre argent, compte par compte" },
          { src: "screenshots/tablette-1-tableau-de-bord.webp", sizes: "1920x1200", type: "image/webp", form_factor: "wide", label: "Le tableau de bord sur tablette et ordinateur" },
          { src: "screenshots/tablette-3-tresorerie.webp", sizes: "1920x1200", type: "image/webp", form_factor: "wide", label: "Caisse, Mobile Money et comptes bancaires" },
        ],
        id: "/",
        lang: "fr",
        orientation: "any",
        categories: ["business", "finance", "productivity"],
        // Appui long sur l'icône (Android) / clic droit (Windows, Mac) : accès direct
        shortcuts: [
          { name: "Factures", short_name: "Factures", url: "/factures", icons: [{ src: "pwa-icon-192.png", sizes: "192x192" }] },
          { name: "Devis", short_name: "Devis", url: "/devis", icons: [{ src: "pwa-icon-192.png", sizes: "192x192" }] },
          { name: "Clients", short_name: "Clients", url: "/clients", icons: [{ src: "pwa-icon-192.png", sizes: "192x192" }] },
        ],
        // Fenêtre d'application sur ordinateur (Chrome/Edge) : barre de titre intégrée si disponible
        display_override: ["window-controls-overlay", "standalone"],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/~oauth/],
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
