import { useState } from "react";
import { extractTextFromFile } from "../../lib/extractFileText";
import { telecharger } from "../dossierExport";
import { Champ, Pied, Volet } from "./champs.tsx";
import { ETUDE_VIDE, EXP_VIDE, lireBrut, type Dossier, type Profil } from "./dossier.ts";
import { IA_OUVERTE } from "./ouverture.ts";

// Etape 1 : ce qu'il a deja fait et ce qu'il veut faire.
export default function VueProfil({ d, profil, suite, effacer, remplacer, connecte }: { d: Dossier; profil: (p: Partial<Profil>) => void; suite: () => void; effacer: () => Promise<boolean>; remplacer: (d: Dossier) => void; connecte: boolean }) {
  const p = d.profil;
  const [lecture, setLecture] = useState("");
  const [sur, setSur] = useState(false);
  const [etat, setEtat] = useState("");
  const reprendre = async (i: HTMLInputElement) => {
    const f = i.files?.[0];
    i.value = "";
    if (!f) return;
    let lu: Dossier | null = null;
    try {
      lu = lireBrut(JSON.parse(await f.text()));
    } catch {
      // message ci-dessous
    }
    if (!lu) return setEtat("Ce fichier n'est pas une sauvegarde CapCarrière. Ton dossier n'a pas changé.");
    remplacer(lu);
    setEtat("Ta sauvegarde est reprise.");
  };
  const etu = (i: number, x: Partial<(typeof p.etu)[0]>) => profil({ etu: p.etu.map((e, k) => (k === i ? { ...e, ...x } : e)) });
  const exp = (i: number, x: Partial<(typeof p.exp)[0]>) => profil({ exp: p.exp.map((e, k) => (k === i ? { ...e, ...x } : e)) });
  const lireCv = async (f: File | undefined) => {
    if (!f) return;
    setLecture("Lecture de ton CV sur ton appareil…");
    try {
      const t = (await extractTextFromFile(f)).trim();
      if (t.length < 80) return setLecture("Ce fichier ne contient pas de texte lisible. C'est sans doute une photo : copie plutôt le texte, ou remplis les parties au-dessus.");
      profil({ ancien: t.slice(0, 12000) });
      setLecture("Ton CV est lu. Relis le texte et enlève ce que tu ne veux pas transmettre.");
    } catch {
      setLecture("Ce fichier n'a pas pu être lu. Essaie un PDF ou un Word, ou colle le texte.");
    }
  };
  return (
    <>
      <h1>{d.candidatures.length ? "Ton dossier est ouvert" : "Ton profil"}</h1>
      <p>Complète une partie à la fois. Écris simplement, la mise en forme vient à la fin.</p>
      <div style={{ marginTop: 24 }}>
        <Volet titre="Toi" aide="Nom, ville, téléphone, e-mail" ouvert={!p.nom}>
          <div className="card">
            <div className="two">
              <Champ id="p-nom" label="Nom et prénom" valeur={p.nom} onChange={(nom) => profil({ nom })} auto="name" />
              <Champ id="p-ville" label="Ville et pays" valeur={p.ville} onChange={(ville) => profil({ ville })} auto="address-level2" />
            </div>
            <div className="two">
              <Champ id="p-tel" label="Téléphone" valeur={p.tel} onChange={(tel) => profil({ tel })} type="tel" auto="tel" />
              <Champ id="p-mail" label="E-mail" valeur={p.mail} onChange={(mail) => profil({ mail })} type="email" auto="email" />
            </div>
            <p className="small">{IA_OUVERTE ? "Ces quatre lignes sont retirées avant l'envoi à l'IA, puis remises en haut de tes documents." : "Ces quatre lignes s'affichent en haut de ton CV."}</p>
          </div>
        </Volet>
        <Volet titre="Tes études" aide="Diplôme, établissement, résultats" ouvert={!!p.nom && !p.etu[0].eta}>
          {p.etu.map((e, i) => (
            <div className="card" key={i}>
              <Champ id={`p-dip${i}`} label="Diplôme ou année en cours" valeur={e.dip} onChange={(dip) => etu(i, { dip })} />
              <div className="two">
                <Champ id={`p-eta${i}`} label="Établissement" valeur={e.eta} onChange={(eta) => etu(i, { eta })} />
                <Champ id={`p-an${i}`} label="Années" aide="Exemple : 2024 – 2027" valeur={e.an} onChange={(an) => etu(i, { an })} />
              </div>
              <Champ id={`p-res${i}`} label="Résultats et matières fortes" aide="Moyenne, mention ou rang, si tu veux les montrer" valeur={e.res} onChange={(res) => etu(i, { res })} long />
              {p.etu.length > 1 ? (
                <button type="button" className="btn s line" onClick={() => profil({ etu: p.etu.filter((_, k) => k !== i) })}>
                  Retirer
                </button>
              ) : null}
            </div>
          ))}
          <button type="button" className="add" onClick={() => profil({ etu: [...p.etu, ETUDE_VIDE] })}>
            Ajouter un diplôme
          </button>
        </Volet>
        <Volet titre="Tes stages et activités" aide="Le plus utile : ce que tu as fait, avec des nombres" ouvert={!!p.nom && !!p.etu[0].eta}>
          {p.exp.map((e, i) => (
            <div className="card" key={i}>
              <Champ id={`p-poste${i}`} label="Ton rôle" valeur={e.poste} onChange={(poste) => exp(i, { poste })} />
              <div className="two">
                <Champ id={`p-org${i}`} label="Structure et ville" valeur={e.org} onChange={(org) => exp(i, { org })} />
                <Champ id={`p-dat${i}`} label="Dates" valeur={e.dat} onChange={(dat) => exp(i, { dat })} />
              </div>
              <Champ id={`p-fait${i}`} label="Ce que tu as fait" aide="Une idée par ligne : combien de personnes, de pages, de jours ?" valeur={e.fait} onChange={(fait) => exp(i, { fait })} long />
              {p.exp.length > 1 ? (
                <button type="button" className="btn s line" onClick={() => profil({ exp: p.exp.filter((_, k) => k !== i) })}>
                  Retirer
                </button>
              ) : null}
            </div>
          ))}
          <button type="button" className="add" onClick={() => profil({ exp: [...p.exp, EXP_VIDE] })}>
            Ajouter un stage, un emploi ou un projet
          </button>
        </Volet>
        <Volet titre="Ce que tu veux faire" aide="Ton projet, tes compétences, tes langues">
          <div className="card">
            <Champ id="p-apres" label="Après tes études" aide="Quel métier, et où ? Une ou deux phrases suffisent." valeur={p.apres} onChange={(apres) => profil({ apres })} long />
            <Champ id="p-profil" label="Toi en deux phrases" aide="Ce que tu étudies et ce que tu veux apprendre" valeur={p.profil} onChange={(x) => profil({ profil: x })} long />
            <Champ id="p-comp" label="Compétences" aide="Une par ligne. Exemple : Données : Excel, R" valeur={p.comp} onChange={(comp) => profil({ comp })} long />
            <Champ id="p-lang" label="Langues" aide="Une par ligne. Exemple : Anglais : niveau B2" valeur={p.lang} onChange={(lang) => profil({ lang })} long />
          </div>
        </Volet>
        {IA_OUVERTE ? <Volet titre="Tu as déjà un CV ?" aide="Il est lu sur ton appareil et sert de point de départ">
          <div className="card">
            <span className="btn s line fichier">
              Choisir mon CV, en PDF ou en Word
              <input type="file" accept=".pdf,.docx" aria-label="Choisir mon CV, en PDF ou en Word" onChange={(e) => void lireCv(e.target.files?.[0])} />
            </span>
            {lecture ? <p role="status">{lecture}</p> : null}
            <Champ id="p-ancien" label="Texte de ton ancien CV" aide="Enlève ton adresse, ta date de naissance et tes numéros de pièces d'identité : ce texte est transmis à l'IA quand tu demandes un document." valeur={p.ancien} onChange={(ancien) => profil({ ancien })} long />
          </div>
        </Volet> : null}
      </div>
      <Pied suite={suite} texte={d.candidatures.length ? "Voir mes formations" : "Choisir mes formations"} />
      <div className="grp">
        <h2>Ton dossier est à toi</h2>
        <p className="small">
          Tes textes et ton CV restent sur cet appareil.{connecte ? " La liste de tes écoles, de tes pièces et de tes dates est aussi gardée dans ton compte." : ""} Une sauvegarde te permet de tout reprendre sur un autre téléphone.
        </p>
        <div className="acts haut">
          <button type="button" className="btn s line" onClick={() => telecharger(new Blob([JSON.stringify(d)], { type: "application/json" }), "dossier-capcarriere.json")}>
            Télécharger ma sauvegarde
          </button>
          <span className="btn s line fichier">
            Reprendre une sauvegarde
            <input type="file" accept=".json,application/json" aria-label="Reprendre une sauvegarde" onChange={(e) => void reprendre(e.target)} />
          </span>
          {sur ? null : (
            <button type="button" className="lien" onClick={() => setSur(true)}>
              Effacer mes données
            </button>
          )}
        </div>
        {sur ? (
          <div className="better haut">
            <b>Tout effacer, textes compris&nbsp;?</b>
            <p>Cela ne se récupère pas. {IA_OUVERTE ? "Ton compte et ton pack restent ouverts." : "Ton compte reste ouvert."}</p>
            <div className="acts haut">
              <button
                type="button"
                className="btn s line"
                onClick={async () => {
                  const ok = await effacer();
                  setSur(false);
                  setEtat(ok ? "Tes données sont effacées." : "Ton appareil est vidé, mais ton compte n'a pas répondu. Reconnecte-toi puis recommence.");
                }}
              >
                Oui, tout effacer
              </button>
              <button type="button" className="btn s" onClick={() => setSur(false)}>
                Garder
              </button>
            </div>
          </div>
        ) : null}
        {etat ? (
          <p className="info" role="status">
            {etat}
          </p>
        ) : null}
      </div>
    </>
  );
}
