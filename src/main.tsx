import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./buttons.css";
import App from "./App";
import "./design-system.css";

// IMPORTANT: charge le client Supabase (et le window.supabase en DEV si tu l'as ajoute)
import "./lib/supabaseClient";
import { initPwa } from "./lib/pwa";
import { startEarlyLoad } from "./lib/earlyLoad";

// Demande tout de suite le code et les donnees de la page ouverte (vitesse, 19/12/2026).
startEarlyLoad();
initPwa();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
