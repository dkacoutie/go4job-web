import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import "./ThanksPage.css";

export default function ThanksPage() {
  const [sp] = useSearchParams();

  const data = useMemo(() => {
    const status = sp.get("status") ?? "";
    const reason = sp.get("reason") ?? "";
    const action = sp.get("action") ?? "";

    const isOk = status !== "error";

    let title = "Merci";
    let message = "C'est noté.";

    if (!isOk) {
      title = "Oups";
      message = "Ta réponse n'est pas passée. Touche encore le lien dans l'e-mail.";
    } else if (reason === "already_used") {
      title = "Merci";
      message = "Ta réponse était déjà enregistrée.";
    } else if (action === "up") {
      title = "Merci";
      message = "J'en chercherai d'autres comme celle-là.";
    } else if (action === "down") {
      title = "Merci";
      message = "J'éviterai les offres de ce genre.";
    }

    return { title, message };
  }, [sp]);

  return (
    <div className="thanks-shell">
      <div className="thanks-card">
        <div className="thanks-kicker">Ton avis</div>
        <h1>{data.title}</h1>
        <p className="thanks-message">{data.message}</p>

        <div className="thanks-actions">
          <a className="btn btnGhost" href="/">
            Aller à l'accueil
          </a>
          <a className="btn btnPrimary" href="/auth">
            Se connecter
          </a>
        </div>
      </div>
    </div>
  );
}
