import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSession } from "./useSession";
import PageLoader from "../components/ui/PageLoader";

export default function ProtectedRoute({
  children,
  publicRoot,
}: {
  children: ReactNode;
  /** Page montree a un visiteur sans compte sur la racine "/", a la place d'une redirection. */
  publicRoot?: ReactNode;
}) {
  const { session, loading } = useSession();
  const location = useLocation();

  if (loading) return <PageLoader />;

  if (!session) {
    // Un visiteur qui arrive sur la racine du site decouvre JobRadar : il faut
    // lui montrer ce que le produit fait avant de lui demander un compte.
    // Jusqu'ici la racine etant protegee, il atterrissait directement sur le
    // formulaire de connexion, sans une ligne expliquant l'interet du service,
    // pendant que la page vitrine existante (/landing) restait inaccessible.
    //
    // Sur toutes les autres routes protegees, la demande est explicite : le
    // visiteur voulait une page precise, on l'envoie se connecter et on
    // conserve sa destination.
    //
    // SEO (17/12/2026) : la vitrine est servie directement sur "/" (plus de
    // redirection vers /landing, dont la canonical faisait de la racine un doublon).
    if (location.pathname === "/" && publicRoot) return <>{publicRoot}</>;
    const target = "/auth";
    return <Navigate to={target} replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;
  }

  return <>{children}</>;
}
