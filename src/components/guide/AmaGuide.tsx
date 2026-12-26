import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { GUIDE_NAME, GUIDE_ROLE, GUIDE_AVATAR_URL } from "../../lib/jobradarVoice";
import { fetchPublicJobsInCountry, type PublicJobSearchResult } from "../../lib/publicJobsPreview";
import { getSavedCountry } from "../../lib/publicCountries";
import { formatContract, formatRelativeDate } from "../../lib/publicJobFormat";
import {
  NODES,
  detectIntent,
  isGuideHidden,
  nodeForPath,
  toSearchQuery,
  type GuideReply,
} from "./guideScript";
import { GUIDE_OPEN_EVENT, type GuideOpenDetail } from "./guideEvents";
import "./AmaGuide.css";
import { useSession } from "../../lib/useSession";

// Guide conversationnel scripte (audit du 11/12/2026). Il accompagne la
// visite : message d'accueil adapte a la page, reponses rapides, et une
// recherche d'offres quand la personne ecrit un metier.

type Msg = {
  id: number;
  from: "ama" | "me";
  text: string;
  jobs?: PublicJobSearchResult[];
  moreQuery?: string;
  moreTotal?: number;
};

type Stored = {
  messages: Msg[];
  replies: GuideReply[];
  context: string | null;
};

const STORE_KEY = "jobradar_guide_v1";
const OPEN_KEY = "jobradar_guide_open";
const TEASER_KEY = "jobradar_guide_teaser_seen";
const MAX_MESSAGES = 40;

function readStore(): Stored {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Stored;
      if (Array.isArray(parsed.messages) && Array.isArray(parsed.replies)) return parsed;
    }
  } catch {
    // stockage indisponible : on repart de zero
  }
  return { messages: [], replies: [], context: null };
}

function writeStore(value: Stored) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...value, messages: value.messages.slice(-MAX_MESSAGES) }));
  } catch {
    // ignore
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function typingDelay(text: string): number {
  if (prefersReducedMotion()) return 150;
  return Math.min(1100, 350 + text.length * 6);
}

export default function AmaGuide() {
  const location = useLocation();
  const navigate = useNavigate();
  const initial = useRef<Stored>(readStore());

  const [open, setOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [messages, setMessages] = useState<Msg[]>(initial.current.messages);
  const [replies, setReplies] = useState<GuideReply[]>(initial.current.replies);
  const [context, setContext] = useState<string | null>(initial.current.context);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [teaser, setTeaser] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef<number>(Math.max(0, ...initial.current.messages.map((m) => m.id)) + 1);
  const timers = useRef<number[]>([]);

  const hidden = isGuideHidden(location.pathname);
  const { session } = useSession();
  const pageNode = nodeForPath(location.pathname, Boolean(session));
  // Sur téléphone, le bouton rond cachait la date d'une offre ou le texte de la
  // carte d'alerte (26/12/2026). Sur l'accueil public et les offres, Ama s'ouvre
  // depuis le menu et le bas de page.
  const quiet = pageNode === "welcome" || pageNode === "offers" || pageNode === "job";

  useEffect(() => {
    writeStore({ messages, replies, context });
  }, [messages, replies, context]);

  useEffect(() => {
    try {
      sessionStorage.setItem(OPEN_KEY, open ? "1" : "0");
    } catch {
      // ignore
    }
  }, [open]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing, open]);

  const push = useCallback((msg: Omit<Msg, "id">) => {
    const id = nextId.current++;
    setMessages((prev) => [...prev, { ...msg, id }].slice(-MAX_MESSAGES));
  }, []);

  const say = useCallback(
    (text: string, nextReplies: GuideReply[], extra?: Partial<Msg>) => {
      setTyping(true);
      setReplies([]);
      const t = window.setTimeout(() => {
        setTyping(false);
        push({ from: "ama", text, ...extra });
        setReplies(nextReplies);
      }, typingDelay(text));
      timers.current.push(t);
    },
    [push]
  );

  const sayNode = useCallback(
    (nodeId: string) => {
      const node = NODES[nodeId] ?? NODES.menu;
      say(node.text, node.replies);
    },
    [say]
  );

  const runSearch = useCallback(
    async (raw: string) => {
      const query = toSearchQuery(raw) || raw.trim();
      if (!query) {
        sayNode("menu");
        return;
      }
      setTyping(true);
      setReplies([]);
      try {
        // Ama cherche dans le pays choisi par le visiteur (Cote d'Ivoire par defaut).
        const { jobs, total } = await fetchPublicJobsInCountry(query, 1, getSavedCountry(), 3);
        if (total === 0) {
          say(
            `Je n'ai rien trouvé pour « ${query} » en ce moment. Essaie un mot plus court ou un métier proche. Je peux aussi te prévenir quand une offre sort.`,
            [
              { label: "Me prévenir par e-mail", next: "alerts" },
              { label: "Voir toutes les offres", to: "/offres" },
            ]
          );
          return;
        }
        say(
          total === 1
            ? `J'ai trouvé une offre pour « ${query} » :`
            : `J'ai trouvé ${total.toLocaleString("fr-FR")} offres pour « ${query} ». Les plus récentes :`,
          [
            { label: "Chercher autre chose", next: "askJob" },
            { label: "Recevoir les nouvelles", next: "alerts" },
          ],
          { jobs, moreQuery: query, moreTotal: total }
        );
      } catch {
        say("La recherche ne répond pas pour le moment. Réessaie dans un instant, ou ouvre la page des offres.", [
          { label: "Page des offres", to: "/offres" },
        ]);
      }
    },
    [say, sayNode]
  );

  // Message adapte a la page quand le guide est ouvert (ou a l'ouverture).
  useEffect(() => {
    if (!open || hidden) return;
    if (context === pageNode) return;
    setContext(pageNode);
    sayNode(pageNode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pageNode, hidden]);

  // Ouverture depuis un bouton de la page ("Demander a Ama"...).
  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<GuideOpenDetail>).detail;
      setTeaser(false);
      setOpen(true);
      if (detail?.node) {
        setContext(pageNode);
        sayNode(detail.node);
      }
    };
    window.addEventListener(GUIDE_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(GUIDE_OPEN_EVENT, onOpen);
  }, [pageNode, sayNode]);

  // Petite bulle d'invitation, une seule fois, sur l'accueil et les offres.
  useEffect(() => {
    if (open || hidden) return;
    if (pageNode !== "welcome" && pageNode !== "offers") return;
    let seen = true;
    try {
      seen = localStorage.getItem(TEASER_KEY) === "1";
    } catch {
      seen = true;
    }
    if (seen) return;
    const t = window.setTimeout(() => {
      setTeaser(true);
      try {
        localStorage.setItem(TEASER_KEY, "1");
      } catch {
        // ignore
      }
    }, 6000);
    return () => window.clearTimeout(t);
  }, [open, hidden, pageNode]);

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isSmallScreen = () => typeof window !== "undefined" && window.innerWidth < 640;

  const onReply = (reply: GuideReply) => {
    if (reply.href) {
      push({ from: "me", text: reply.label });
      return; // le lien s'ouvre dans un nouvel onglet
    }
    push({ from: "me", text: reply.label });
    if (reply.to) {
      navigate(reply.to);
      if (isSmallScreen()) setOpen(false);
      return;
    }
    if (reply.search) {
      void runSearch(reply.search);
      return;
    }
    if (reply.next) sayNode(reply.next);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || typing) return;
    setDraft("");
    push({ from: "me", text });
    const intent = detectIntent(text);
    if (intent) sayNode(intent);
    else void runSearch(text);
  };

  const restart = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setTyping(false);
    setMessages([]);
    setReplies([]);
    setContext(pageNode);
    sayNode(pageNode === "app" ? "app" : "welcome");
  };

  if (hidden) return null;

  return (
    <div className={`ama${open ? " ama--open" : ""}${quiet ? " ama--quiet" : ""}`}>
      {open && (
        <section className="ama-panel" role="dialog" aria-label={`${GUIDE_NAME}, ${GUIDE_ROLE}`}>
          <header className="ama-panel__head">
            <span className="ama-avatar" aria-hidden="true">
              <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
            </span>
            <div className="ama-panel__who">
              <strong>{GUIDE_NAME}</strong>
              <small>{GUIDE_ROLE}</small>
            </div>
            <button type="button" className="ama-iconBtn" onClick={restart} title="Recommencer">
              <span aria-hidden="true">↺</span>
              <span className="visually-hidden">Recommencer la conversation</span>
            </button>
            <button type="button" className="ama-iconBtn" onClick={() => setOpen(false)} title="Réduire">
              <span aria-hidden="true">✕</span>
              <span className="visually-hidden">Réduire le guide</span>
            </button>
          </header>

          <div className="ama-panel__list" ref={listRef} aria-live="polite">
            {messages.map((m) => (
              <div key={m.id} className={`ama-msg ama-msg--${m.from}`}>
                <p className="ama-bubble">{m.text}</p>
                {m.jobs && m.jobs.length > 0 && (
                  <div className="ama-jobs">
                    {m.jobs.map((job) => {
                      const contract = formatContract(job.contract_type);
                      const when = formatRelativeDate(job.posted_at);
                      return (
                        <Link
                          key={job.id}
                          to={`/offres/${job.id}`}
                          className="ama-job"
                          onClick={() => {
                            if (isSmallScreen()) setOpen(false);
                          }}
                        >
                          <strong>{job.title ?? "Offre d'emploi"}</strong>
                          <span>
                            {[job.company_name, job.location, contract].filter(Boolean).join(" · ")}
                          </span>
                          {when && <small>{when}</small>}
                        </Link>
                      );
                    })}
                    {m.moreQuery && (m.moreTotal ?? 0) > m.jobs.length && (
                      <Link
                        to={`/offres?q=${encodeURIComponent(m.moreQuery)}&pays=${getSavedCountry().code}`}
                        className="ama-jobs__more"
                        onClick={() => {
                          if (isSmallScreen()) setOpen(false);
                        }}
                      >
                        Voir les {m.moreTotal?.toLocaleString("fr-FR")} offres
                      </Link>
                    )}
                  </div>
                )}
              </div>
            ))}
            {typing && (
              <div className="ama-msg ama-msg--ama">
                <p className="ama-bubble ama-typing" aria-label={`${GUIDE_NAME} écrit`}>
                  <span />
                  <span />
                  <span />
                </p>
              </div>
            )}
          </div>

          {replies.length > 0 && !typing && (
            <div className="ama-replies">
              {replies.map((r) =>
                r.href ? (
                  <a
                    key={r.label}
                    className="ama-reply"
                    href={r.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onReply(r)}
                  >
                    {r.label}
                  </a>
                ) : (
                  <button key={r.label} type="button" className="ama-reply" onClick={() => onReply(r)}>
                    {r.label}
                  </button>
                )
              )}
            </div>
          )}

          <form className="ama-input" onSubmit={onSubmit}>
            <label className="visually-hidden" htmlFor="ama-input">
              Écrire à {GUIDE_NAME}
            </label>
            <input
              id="ama-input"
              ref={inputRef}
              type="text"
              placeholder="Un métier, une question…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              autoComplete="off"
              enterKeyHint="send"
              maxLength={120}
            />
            <button type="submit" className="ama-send" disabled={!draft.trim() || typing}>
              Envoyer
            </button>
          </form>
        </section>
      )}

      {!open && teaser && (
        <div className="ama-teaser" role="status">
          <button type="button" className="ama-teaser__text" onClick={() => {
            setTeaser(false);
            setOpen(true);
          }}>
            Salut, je suis {GUIDE_NAME}. Je peux t'aider à trouver une offre.
          </button>
          <button type="button" className="ama-teaser__close" onClick={() => setTeaser(false)}>
            <span aria-hidden="true">✕</span>
            <span className="visually-hidden">Fermer</span>
          </button>
        </div>
      )}

      {!open && (
        <button
          type="button"
          className="ama-launcher"
          aria-expanded={open}
          onClick={() => {
            setTeaser(false);
            setOpen(true);
          }}
        >
          <span className="ama-avatar" aria-hidden="true">
            <img src={GUIDE_AVATAR_URL} alt="" className="ama-avatarImg" width={34} height={34} decoding="async" />
          </span>
          <span className="ama-launcher__text">Une question ?</span>
        </button>
      )}
    </div>
  );
}
