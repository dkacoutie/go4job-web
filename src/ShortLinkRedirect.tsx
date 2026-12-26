import { Navigate, useParams } from "react-router-dom";

/**
 * Adresses courtes de nos publications : /f/auchan ouvre les offres « auchan »,
 * /f/alerte-comptable ouvre l'alerte « comptable ». La lettre dit d'où vient le
 * visiteur (f page Facebook, g groupe, w WhatsApp, l LinkedIn) et sert à compter.
 */
export default function ShortLinkRedirect({ lieu }: { lieu: "f" | "g" | "w" | "l" }) {
  const { mots = "" } = useParams();
  const slug = mots
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const alerte = slug === "alerte" || slug.startsWith("alerte-");
  const recherche = (alerte ? slug.slice(7) : slug).replace(/-/g, " ").trim();
  const params = new URLSearchParams();
  if (recherche) params.set("q", recherche);
  params.set("utm_source", `${lieu}-${slug || "accueil"}`.slice(0, 24));
  return <Navigate to={`${alerte ? "/alerte" : "/offres"}?${params.toString()}`} replace />;
}
