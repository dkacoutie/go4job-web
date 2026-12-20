// Couvertures des articles du blog emploi (refonte du 20/12/2026).
// Une illustration par rubrique, dessinee en SVG : nette sur tous les
// ecrans, legere, sans photo de banque d'images et sans cout de generation.
// Repere suivi : Glassdoor et Indeed donnent une image a chaque carte pour
// que l'oeil reconnaisse la rubrique avant de lire le titre.

type Theme = {
  from: string;
  to: string;
  glow: string;
  ink: string;
};

const THEMES: Record<string, Theme> = {
  CV: { from: "#1b4fa6", to: "#071433", glow: "#6d93d6", ink: "#e1e9f7" },
  "Se protéger": { from: "#23704c", to: "#0d2f20", glow: "#7fc4a0", ink: "#e2f0e7" },
  Entretien: { from: "#c86438", to: "#5a2414", glow: "#f1b08f", ink: "#fbf3ee" },
  "Premier emploi": { from: "#b9892f", to: "#4a3410", glow: "#f2d38a", ink: "#fbf8f2" },
  Candidature: { from: "#2b63c4", to: "#0b2a5c", glow: "#9db8ea", ink: "#f1f5fc" },
};

const DEFAULT_THEME = THEMES.CV;

function coverTheme(category?: string): Theme {
  return (category && THEMES[category]) || DEFAULT_THEME;
}

function Illustration({ category, theme }: { category?: string; theme: Theme }) {
  const w = "#ffffff";
  switch (category) {
    case "Se protéger":
      return (
        <g>
          <path
            d="M320 92 L392 120 V182 C392 228 360 258 320 274 C280 258 248 228 248 182 V120 Z"
            fill={w}
            opacity="0.96"
          />
          <path d="M290 182 L312 204 L352 160" fill="none" stroke={theme.from} strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
          <g transform="translate(418 92)">
            <rect width="92" height="56" rx="14" fill={w} opacity="0.22" />
            <circle cx="22" cy="28" r="9" fill="none" stroke={w} strokeWidth="4" />
            <path d="M15 35 L29 21" stroke={w} strokeWidth="4" strokeLinecap="round" />
            <rect x="40" y="20" width="38" height="6" rx="3" fill={w} opacity="0.7" />
            <rect x="40" y="32" width="26" height="6" rx="3" fill={w} opacity="0.5" />
          </g>
          <g transform="translate(128 210)">
            <rect width="96" height="50" rx="14" fill={w} opacity="0.18" />
            <rect x="16" y="15" width="44" height="6" rx="3" fill={w} opacity="0.7" />
            <rect x="16" y="28" width="62" height="6" rx="3" fill={w} opacity="0.45" />
          </g>
        </g>
      );
    case "Entretien":
      return (
        <g>
          <path d="M170 104 h170 a24 24 0 0 1 24 24 v66 a24 24 0 0 1 -24 24 h-110 l-38 30 v-30 h-22 a24 24 0 0 1 -24 -24 v-66 a24 24 0 0 1 24 -24z" fill={w} opacity="0.95" />
          <circle cx="214" cy="161" r="10" fill={theme.from} />
          <circle cx="255" cy="161" r="10" fill={theme.from} opacity="0.75" />
          <circle cx="296" cy="161" r="10" fill={theme.from} opacity="0.5" />
          <path d="M330 176 h122 a22 22 0 0 1 22 22 v52 a22 22 0 0 1 -22 22 h-12 v26 l-32 -26 h-78 a22 22 0 0 1 -22 -22 v-52 a22 22 0 0 1 22 -22z" fill={theme.ink} opacity="0.35" />
          <rect x="350" y="204" width="86" height="8" rx="4" fill={w} opacity="0.9" />
          <rect x="350" y="226" width="58" height="8" rx="4" fill={w} opacity="0.65" />
        </g>
      );
    case "Premier emploi":
      return (
        <g>
          <path d="M320 98 L436 146 L320 194 L204 146 Z" fill={w} opacity="0.96" />
          <path d="M252 166 V214 C252 232 286 248 320 248 C354 248 388 232 388 214 V166 L320 194 Z" fill={theme.ink} opacity="0.55" />
          <path d="M436 146 V206" stroke={w} strokeWidth="6" strokeLinecap="round" />
          <circle cx="436" cy="212" r="9" fill={w} />
          <g transform="translate(150 238)" fill="none" stroke={w} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
            <path d="M0 40 L36 10 L64 28 L108 -10" />
            <path d="M84 -12 L110 -12 L110 14" />
          </g>
        </g>
      );
    case "Candidature":
      return (
        <g>
          <rect x="196" y="122" width="210" height="140" rx="16" fill={w} opacity="0.96" />
          <path d="M196 138 L301 208 L406 138" fill="none" stroke={theme.from} strokeWidth="8" strokeLinejoin="round" />
          <g transform="translate(388 82) rotate(-18)">
            <path d="M0 40 L96 0 L66 86 L44 54 Z" fill={theme.ink} />
            <path d="M44 54 L96 0" stroke={theme.from} strokeWidth="4" />
          </g>
          <path d="M150 218 h30 M136 240 h44 M160 196 h20" stroke={w} strokeWidth="6" strokeLinecap="round" opacity="0.55" />
        </g>
      );
    case "CV":
    default:
      return (
        <g>
          <rect x="236" y="70" width="168" height="220" rx="16" fill={w} opacity="0.97" />
          <circle cx="276" cy="116" r="20" fill={theme.ink} />
          <rect x="306" y="104" width="76" height="9" rx="4.5" fill={theme.from} />
          <rect x="306" y="122" width="52" height="7" rx="3.5" fill={theme.glow} />
          <rect x="258" y="160" width="124" height="7" rx="3.5" fill={theme.glow} opacity="0.8" />
          <rect x="258" y="178" width="104" height="7" rx="3.5" fill={theme.glow} opacity="0.6" />
          <rect x="258" y="206" width="124" height="7" rx="3.5" fill={theme.glow} opacity="0.8" />
          <rect x="258" y="224" width="84" height="7" rx="3.5" fill={theme.glow} opacity="0.6" />
          <rect x="258" y="252" width="110" height="7" rx="3.5" fill={theme.glow} opacity="0.6" />
          <circle cx="410" cy="252" r="30" fill="#1f8a4c" />
          <path d="M396 252 L406 262 L426 240" fill="none" stroke={w} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
  }
}

/** Illustration de couverture d'un article, decorative (alt vide cote lecteur d'ecran). */
export default function CareerArticleCover({ category, className }: { category?: string; className?: string }) {
  const theme = coverTheme(category);
  const id = `cover-${(category ?? "cv").normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase()}`;
  return (
    <svg
      className={className}
      viewBox="0 0 640 360"
      preserveAspectRatio="xMidYMid slice"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={theme.from} />
          <stop offset="1" stopColor={theme.to} />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.78" cy="0.18" r="0.6">
          <stop offset="0" stopColor={theme.glow} stopOpacity="0.55" />
          <stop offset="1" stopColor={theme.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="640" height="360" fill={`url(#${id}-bg)`} />
      <rect width="640" height="360" fill={`url(#${id}-glow)`} />
      <circle cx="70" cy="320" r="120" fill="#ffffff" opacity="0.05" />
      <circle cx="600" cy="40" r="70" fill="#ffffff" opacity="0.06" />
      <g fill="#ffffff" opacity="0.18">
        <circle cx="560" cy="290" r="4" />
        <circle cx="584" cy="290" r="4" />
        <circle cx="608" cy="290" r="4" />
        <circle cx="560" cy="314" r="4" />
        <circle cx="584" cy="314" r="4" />
        <circle cx="608" cy="314" r="4" />
      </g>
      <Illustration category={category} theme={theme} />
    </svg>
  );
}
