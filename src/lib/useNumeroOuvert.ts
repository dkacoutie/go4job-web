import { useEffect, useState } from "react";

// Le compte par numéro s'ouvre et se ferme dans Supabase (fournisseur Phone), sans nouvelle publication du site : les
// écrans le lisent ici. Tant que la réponse n'est pas là, null ; sans réponse, on ne propose que l'e-mail et Google.
const CLE = "jr_numero_ouvert";
let demande: Promise<boolean> | null = null;

function garde(): boolean | null {
  try {
    const v = sessionStorage.getItem(CLE);
    return v === "1" ? true : v === "0" ? false : null;
  } catch {
    return null;
  }
}

export function lireNumeroOuvert(): Promise<boolean> {
  demande ??= (async () => {
    try {
      const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string },
        signal: AbortSignal.timeout(2500),
      });
      const ouvert = ((await r.json()) as { external?: { phone?: boolean } }).external?.phone === true;
      try {
        sessionStorage.setItem(CLE, ouvert ? "1" : "0");
      } catch {
        // stockage indisponible
      }
      return ouvert;
    } catch {
      demande = null;
      return false;
    }
  })();
  return demande;
}

export function useNumeroOuvert(): boolean | null {
  const [ouvert, setOuvert] = useState<boolean | null>(garde);
  useEffect(() => {
    let la = true;
    void lireNumeroOuvert().then((v) => la && setOuvert(v));
    return () => {
      la = false;
    };
  }, []);
  return ouvert;
}
