import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useSession } from "../../lib/useSession";
import { attachShareRefToNewAccount, captureShareRefFromLocation } from "../../lib/jobShare";

// Note le lien de partage (?par=) a l'arrivee, puis le range dans le compte
// une fois la personne inscrite. N'affiche rien.
export default function ShareReferralCapture() {
  const location = useLocation();
  const { session } = useSession();

  useEffect(() => {
    captureShareRefFromLocation(location.search, location.pathname);
  }, [location.search, location.pathname]);

  const user = session?.user ?? null;
  useEffect(() => {
    if (!user) return;
    void attachShareRefToNewAccount(user);
  }, [user]);

  return null;
}
