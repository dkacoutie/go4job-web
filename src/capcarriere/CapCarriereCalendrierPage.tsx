import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { supabase } from "../lib/supabaseClient";
import { CC_CAL_SOURCES, CC_CAL_TYPES, type CcCalType } from "../../supabase/functions/_shared/capcarriere/calendrierSources.ts";
import { aVenir, depuisLaBase, joursRestants, type CcCalEntree, type CcCalLigne, type CcCalLigneSource, type CcCalRapport } from "../../supabase/functions/_shared/capcarriere/calendrier.ts";
import instantane from "./calendrierInstantane.json";

// Calendrier des concours et des bourses. Les dates sont lues sur les pages
// officielles par la collecte automatique (supabase/functions/_shared/capcarriere/calendrier.ts).
// Tant que la table n'existe pas en base, la page affiche la derniere collecte
// enregistree dans calendrierInstantane.json. Une entree dont la date est passee
// disparait d'elle-meme.

type Instantane = { collecteLe: string; entrees: CcCalEntree[]; rapports: CcCalRapport[] };
const BASE = instantane as Instantane;

const box: CSSProperties = { border: "1px solid #d8e0ee", borderRadius: 12, padding: 16, margin: "12px 0", background: "#fff" };
const input: CSSProperties = { padding: 8, borderRadius: 8, border: "1px solid #c5cfe0", font: "inherit", width: "100%" };

function aujourdhui(): string {
  return new Date().toISOString().slice(0, 10);
}

const FORMAT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const FORMAT_SANS_AN = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

function dateLisible(e: CcCalEntree): string {
  if (!e.dateLimite) return "Date pas encore annoncée sur la page officielle";
  const d = new Date(`${e.dateLimite}T00:00:00Z`);
  if (e.dateHabituelle) return `Date habituelle : vers le ${FORMAT_SANS_AN.format(d)} (année pas encore annoncée)`;
  return `Date limite : ${FORMAT.format(d)}`;
}

function delai(e: CcCalEntree, auj: string): string {
  if (!e.dateLimite) return "";
  const j = joursRestants(e.dateLimite, auj);
  if (j === 0) return "dernier jour";
  if (j === 1) return "encore 1 jour";
  return `encore ${j} jours`;
}

async function collecter(sourceId: string): Promise<{ entrees: CcCalEntree[]; rapport: CcCalRapport }> {
  const { data, error } = await supabase.functions.invoke<{ entrees: CcCalEntree[]; rapport: CcCalRapport; error?: string }>("capcarriere_outil", {
    body: { etape: "calendrier", sourceId },
  });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: unknown }).context;
    if (ctx instanceof Response) {
      try {
        const j = (await ctx.json()) as { error?: string; message?: string };
        msg = [j.error, j.message].filter(Boolean).join(" : ") || msg;
      } catch {
        // garde le message d'origine
      }
    }
    throw new Error(msg);
  }
  if (!data || typeof data.error === "string") throw new Error(data?.error ?? "réponse vide");
  return data;
}

export default function CapCarriereCalendrierPage() {
  const auj = aujourdhui();
  const [entrees, setEntrees] = useState<CcCalEntree[]>(BASE.entrees);
  const [rapports, setRapports] = useState<CcCalRapport[]>(BASE.rapports);
  const [collecteLe, setCollecteLe] = useState(BASE.collecteLe);
  const [type, setType] = useState<CcCalType | "">("");
  const [destination, setDestination] = useState("");
  const [age, setAge] = useState("");
  const [texte, setTexte] = useState("");
  const [busy, setBusy] = useState("");

  // La table est mise a jour chaque nuit ; l'instantane du 12/12 sert si elle ne repond pas.
  useEffect(() => {
    let actif = true;
    (async () => {
      const [l, s] = await Promise.all([
        supabase.from("capcarriere_calendrier").select("*"),
        supabase.from("capcarriere_calendrier_sources").select("*"),
      ]);
      if (!actif || l.error || s.error || !l.data?.length) return;
      const r = depuisLaBase(l.data as CcCalLigne[], (s.data ?? []) as CcCalLigneSource[]);
      setEntrees(r.entrees);
      setRapports(r.rapports);
      setCollecteLe(r.collecteLe);
    })();
    return () => {
      actif = false;
    };
  }, []);

  const destinations = useMemo(() => Array.from(new Set(entrees.map((e) => e.destination))).sort((a, b) => a.localeCompare(b, "fr")), [entrees]);
  const liste = aVenir(entrees, auj, { type, destination, age: Number(age) || 0, texte });

  async function toutCollecter() {
    const nouvelles: CcCalEntree[] = [];
    const rep: CcCalRapport[] = [];
    for (const [i, s] of CC_CAL_SOURCES.entries()) {
      setBusy(`Lecture de ${s.nom} (${i + 1} sur ${CC_CAL_SOURCES.length})…`);
      try {
        const r = await collecter(s.id);
        nouvelles.push(...r.entrees);
        rep.push(r.rapport);
      } catch (e) {
        rep.push({ sourceId: s.id, etat: "erreur", entrees: 0, retraits: [], message: String((e as Error).message ?? e) });
      }
      setRapports([...rep]);
    }
    setEntrees(nouvelles);
    setCollecteLe(auj);
    setBusy("");
  }

  const nomSource = (id: string) => CC_CAL_SOURCES.find((s) => s.id === id)?.nom ?? id;

  return (
    <div className="cc-container cc-page" style={{ maxWidth: 960 }}>
      <p className="cc-eyebrow">Aperçu, pas encore en ligne</p>
      <h1>Calendrier des concours et des bourses</h1>
      <p className="cc-lead">
        Concours de la fonction publique ivoirienne, bourses d'études et programmes internationaux, classés par date limite.
        Les dates sont lues automatiquement sur les pages officielles. Avant de candidater, vérifiez toujours sur la page
        officielle : un organisme peut changer une date sans prévenir.
      </p>
      <p style={{ fontSize: 14 }}>
        {collecteLe ? `Dernière lecture des pages officielles : ${FORMAT.format(new Date(`${collecteLe}T00:00:00Z`))}.` : "Aucune lecture des pages officielles pour l'instant."}{" "}
        Les dates passées sont retirées d'elles-mêmes.
      </p>

      <div style={{ ...box, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
        <label>
          <strong>Type</strong>
          <select style={input} value={type} onChange={(e) => setType(e.target.value as CcCalType | "")}>
            <option value="">Tous</option>
            {(Object.keys(CC_CAL_TYPES) as CcCalType[]).map((t) => (
              <option key={t} value={t}>
                {CC_CAL_TYPES[t]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <strong>Destination</strong>
          <select style={input} value={destination} onChange={(e) => setDestination(e.target.value)}>
            <option value="">Toutes</option>
            {destinations.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          <strong>Votre âge</strong>
          <input style={input} inputMode="numeric" placeholder="ex. 28" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 2))} />
        </label>
        <label>
          <strong>Recherche</strong>
          <input style={input} placeholder="ENA, master, Canada…" value={texte} onChange={(e) => setTexte(e.target.value)} />
        </label>
      </div>

      <p>
        <strong>
          {liste.length} résultat{liste.length > 1 ? "s" : ""}
        </strong>
      </p>
      {liste.length === 0 && <p>Aucun concours ni bourse à venir pour ces critères.</p>}
      {liste.map((e) => (
        <article key={e.id} style={box}>
          <p className="cc-eyebrow" style={{ margin: 0 }}>
            {CC_CAL_TYPES[e.type]} · {e.destination}
          </p>
          <h3 style={{ margin: "4px 0" }}>{e.intitule}</h3>
          <p style={{ margin: "4px 0" }}>{e.organisme}</p>
          <p style={{ margin: "8px 0", fontWeight: 700 }}>
            {dateLisible(e)}
            {e.dateLimite && !e.dateHabituelle ? <span style={{ fontWeight: 400 }}> ({delai(e, auj)})</span> : null}
          </p>
          {e.dateTexte && <p style={{ fontSize: 14, margin: "4px 0" }}>Sur la page : « {e.dateTexte} »</p>}
          <ul className="cc-list cc-list--compact">
            {e.ageMax > 0 && <li>Âge : {e.ageMax} ans au plus</li>}
            {e.diplome && <li>Diplôme : {e.diplome}</li>}
            {e.paysEligibles && <li>Qui peut candidater : {e.paysEligibles}</li>}
            {e.financement && <li>Pris en charge : {e.financement}</li>}
          </ul>
          <a className="cc-link" href={e.lien} target="_blank" rel="noopener noreferrer">
            Voir la page officielle
          </a>
        </article>
      ))}

      <section style={{ ...box, background: "#f6f8fc" }}>
        <h2 style={{ marginTop: 0 }}>Collecte (administrateur, aperçu seulement)</h2>
        <p style={{ fontSize: 14 }}>
          Lit les {CC_CAL_SOURCES.length} pages officielles une par une. Une date, un âge ou une condition qui n'est pas écrit sur la page est
          retiré sans relecture humaine.
        </p>
        <button className="cc-btn" disabled={!!busy} onClick={() => void toutCollecter()}>
          Collecter maintenant
        </button>
        {busy && <p><strong>{busy}</strong></p>}
        {rapports.length > 0 && (
          <ul className="cc-list cc-list--compact">
            {rapports.map((r) => (
              <li key={r.sourceId}>
                <strong>{nomSource(r.sourceId)}</strong> : {r.etat === "lu" ? `${r.entrees} entrée${r.entrees > 1 ? "s" : ""}` : r.etat === "illisible" ? "page illisible sans navigateur" : "erreur"}
                {r.message ? ` (${r.message})` : ""}
                {r.retraits.length > 0 ? `, ${r.retraits.length} élément${r.retraits.length > 1 ? "s" : ""} retiré${r.retraits.length > 1 ? "s" : ""} : ${r.retraits.join(" ; ")}` : ""}
              </li>
            ))}
          </ul>
        )}
        {collecteLe && !busy && rapports.length > 0 && (
          <label>
            <strong>Résultat à enregistrer</strong>
            <textarea
              id="cc-cal-json"
              readOnly
              style={{ ...input, minHeight: 120, fontFamily: "monospace", fontSize: 12 }}
              value={JSON.stringify({ collecteLe, entrees, rapports })}
            />
          </label>
        )}
      </section>
    </div>
  );
}
