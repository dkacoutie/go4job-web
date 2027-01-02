import { useId, useState, type MouseEvent, type ReactNode } from "react";
import CopyContactButton from "../public/CopyContactButton";
import { lienComplet, limitePassee } from "../../lib/applyGuide";
import { formatLongDate } from "../../lib/publicJobFormat";
import type { Candidature } from "./useCandidature";
import "./ApplyBox.css";

// Bloc « Postuler » d'une offre (26/12/2026) : ce que le recruteur demande,
// le choix du poste quand il y en a plusieurs, puis un bouton qui ouvre un
// e-mail déjà rempli (adresse, objet, message). Même bloc sur la fiche
// publique et sur la fiche d'une personne connectée.

const AUTRE = "__autre__";

const ADRESSE = /([^\s<>()«»"',;:]+@[^\s<>()«»"',;:]+\.[a-z]{2,})/i;

function avecAdresses(texte: string, lien: (adresse: string) => string): ReactNode[] {
  return texte.split(ADRESSE).map((m, i) =>
    i % 2 === 1 ? (
      <a key={i} href={lien(m)}>
        {m}
      </a>
    ) : (
      m
    ),
  );
}

type Props = {
  candidature: Candidature;
  /** Lien quand l'annonce ne donne ni e-mail, ni numéro, ni formulaire. */
  hrefSite: string | null;
  label: string;
  /** « Comment postuler », dans l'ordre. */
  etapes: string[];
  onPostuler?: (e: MouseEvent<HTMLAnchorElement>) => void;
  children?: ReactNode;
};

function premiereLettre(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default function ApplyBox({ candidature: c, hrefSite, label, etapes, onPostuler, children }: Props) {
  const base = useId();
  const [autre, setAutre] = useState<Record<number, boolean>>({});
  const [copieOuverte, setCopieOuverte] = useState(false);
  const { guide, direct } = c;
  const mail = direct?.kind === "mail";
  const ecrit = mail || direct?.kind === "whatsapp";
  const limite = guide.limite ? formatLongDate(`${guide.limite}T12:00:00Z`) : null;
  const depassee = limitePassee(guide);
  const href = direct ? c.href : hrefSite;
  if (!href && !direct) return null;

  // Le navigateur de Facebook n'ouvre pas toujours la messagerie : l'e-mail à copier se déplie seul.
  const postuler = (e: MouseEvent<HTMLAnchorElement>) => {
    if (mail) setCopieOuverte(true);
    onPostuler?.(e);
  };

  const demande = guide.aEnvoyer.length > 0 || guide.consignes.length > 0 || Boolean(limite);
  // Une adresse citée dans la consigne ouvre, elle aussi, un e-mail déjà rempli.
  const lienVers = (adresse: string) =>
    lienComplet({ kind: "mail", contact: adresse, href: "", label: "", hint: "" }, c.objet ?? c.objetSimple, c.message);
  const nomDansObjet = guide.champs.some((x) => x.type === "nom");

  const premier = guide.champs.findIndex((ch, i) => !(ch.type === "nom" ? c.nom : c.champs[i])?.trim());
  const manquant = guide.champs[premier];
  const bloque = () => {
    c.signalerManque();
    document.getElementById(manquant?.type === "nom" ? `${base}-nom` : `${base}-${premier}`)?.focus();
  };

  return (
    <div className="jobDetail__apply applyBox" id="postuler">
      <h2 className="jobDetail__applyTitle">Comment postuler</h2>
      <ol className="applyBox__etapes">
        {etapes.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ol>

      {demande && (
        <div className="applyBox__demande">
          <p className="applyBox__sous">Le recruteur demande</p>
          {guide.aEnvoyer.length > 0 && (
            <ul>
              {guide.aEnvoyer.map((l) => (
                <li key={l}>{premiereLettre(l)}</li>
              ))}
            </ul>
          )}
          {guide.consignes.map((l) => (
            <p key={l}>{avecAdresses(l, lienVers)}</p>
          ))}
          {limite && (
            <p className="applyBox__limite">
              {depassee ? "La date limite est passée : " : "Au plus tard le "}
              <strong>{limite}</strong>
            </p>
          )}
        </div>
      )}

      {ecrit &&
        guide.champs.map((champ, i) => {
          if (champ.type === "nom") return null;
          const id = `${base}-${i}`;
          const vide = c.manque && !c.champs[i]?.trim();
          const choix = champ.type === "poste" && guide.postes.length >= 2;
          return (
            <div className="applyBox__champ" key={id}>
              <label htmlFor={id}>{champ.libelle}</label>
              {choix && (
                <select
                  id={id}
                  value={autre[i] ? AUTRE : (c.champs[i] ?? "")}
                  aria-invalid={vide}
                  onChange={(e) => {
                    const v = e.target.value;
                    setAutre((a) => ({ ...a, [i]: v === AUTRE }));
                    c.setChamp(i, v === AUTRE ? "" : v);
                  }}
                >
                  <option value="">Choisis ton poste</option>
                  {guide.postes.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value={AUTRE}>Un autre poste de l'annonce</option>
                </select>
              )}
              {(!choix || autre[i]) && (
                <input
                  id={choix ? `${id}-autre` : id}
                  aria-label={choix ? "Écris le poste" : undefined}
                  placeholder={choix ? "Écris le poste" : undefined}
                  value={c.champs[i] ?? ""}
                  maxLength={80}
                  aria-invalid={vide}
                  onChange={(e) => c.setChamp(i, e.target.value)}
                />
              )}
            </div>
          );
        })}

      {mail && (
        <div className="applyBox__champ">
          <label htmlFor={`${base}-nom`}>
            Ton nom et ton prénom{!nomDansObjet && <span className="applyBox__facultatif"> (pour signer)</span>}
          </label>
          <input
            id={`${base}-nom`}
            value={c.nom}
            autoComplete="name"
            maxLength={80}
            aria-invalid={c.manque && nomDansObjet && !c.nom.trim()}
            onChange={(e) => c.setNom(e.target.value)}
          />
        </div>
      )}

      {c.manque && !href && (
        <p className="applyBox__manque" role="alert">
          {manquant?.type === "poste" ? "Choisis d'abord le poste qui t'intéresse." : `Remplis d'abord : ${(manquant?.libelle ?? "la case ci-dessus").toLowerCase()}.`}
        </p>
      )}

      {href ? (
        <a
          className="btn btnPrimary"
          href={href}
          target={/^https?:/i.test(href) ? "_blank" : undefined}
          rel="noopener noreferrer nofollow"
          onClick={postuler}
        >
          {label}
        </a>
      ) : (
        <button type="button" className="btn btnPrimary" onClick={bloque}>
          {label}
        </button>
      )}
      <span className="applyBox__aide">C'est gratuit. JobRadar n'envoie rien à ta place : c'est toi qui envoies.</span>

      {direct?.contact && !mail && (
        <p className="jobDetail__contact">
          Numéro : <strong>{direct.contact}</strong>
          <CopyContactButton value={direct.contact} />
        </p>
      )}

      {mail && direct?.contact && (
        <>
          <p className="jobDetail__contact">
            Adresse :{" "}
            {href ? (
              <a href={href} onClick={postuler}>
                {direct.contact}
              </a>
            ) : (
              <button type="button" className="applyBox__adresse" onClick={bloque}>
                {direct.contact}
              </button>
            )}
          </p>
          <details className="applyBox__copie" open={copieOuverte} onToggle={(e) => setCopieOuverte(e.currentTarget.open)}>
            <summary>Ça ne marche pas ? Copie l'e-mail ici</summary>
            <dl>
              <dt>
                Adresse <CopyContactButton value={direct.contact} quoi="l'adresse" />
              </dt>
              <dd>{href ? <a href={href}>{direct.contact}</a> : direct.contact}</dd>
              <dt>
                Objet {c.objet && <CopyContactButton value={c.objet} quoi="l'objet" />}
              </dt>
              <dd>{c.objet ?? "Fais d'abord ton choix au-dessus."}</dd>
              <dt>
                Message <CopyContactButton value={c.message} quoi="le message" />
              </dt>
              <dd className="applyBox__message">{c.message}</dd>
            </dl>
          </details>
        </>
      )}
      {children}
    </div>
  );
}
