import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Mode démo des aperçus Netlify (jamais actif en production, voir demoMode.ts).
import "./lib/demoMode";
import "./index.css";
import "./buttons.css";
import App from "./App";
import "./design-system.css";

// IMPORTANT: charge le client Supabase (et le window.supabase en DEV si tu l'as ajoute)
import "./lib/supabaseClient";
import { initPwa } from "./lib/pwa";

initPwa();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
