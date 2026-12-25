import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initialiserAppNative } from "./lib/native";

createRoot(document.getElementById("root")!).render(<App />);

// Application iPhone / iPad : barre d'état et écran de lancement (sans effet sur le site)
void initialiserAppNative();

// Champs numériques : un « 0 » (ou tout montant) de départ est sélectionné au toucher,
// pour que la saisie le remplace au lieu de donner « 015000 ».
document.addEventListener('focusin', (e) => {
  const el = e.target as HTMLInputElement | null;
  if (el && el.tagName === 'INPUT' && el.type === 'number') {
    requestAnimationFrame(() => { try { el.select(); } catch { /* navigateur sans sélection sur ce type */ } });
  }
});
