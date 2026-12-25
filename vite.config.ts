import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflarePages } from './vite.cloudflare'

// Le meme code monte deux sites. Ce que lisent les robots sans JavaScript
// (titre, description, texte de secours) doit etre celui du site monte :
// Netlify donne SITE_NAME et URL pendant la construction, Cloudflare CF_PAGES_URL.
const CAPCARRIERE = /capcarriere/i.test(
  [process.env.SITE_NAME, process.env.URL, process.env.CF_PAGES_URL].join(' '),
)

const TITRE = "Étudier à l'étranger : formations, bourses et dossier prêt | CapCarrière"
const DESCRIPTION =
  "Trouve gratuitement tes formations et tes bourses en France, au Canada et en Belgique. Prépare ensuite ton CV, tes textes et ton entretien selon les habitudes du pays."
const IMAGE = 'https://capcarriere.go4jobapp.com/guide-etudes/images/campus.jpg'
const SECOURS = `<noscript>
      <main>
        <h1>CapCarrière : étudier en France, au Canada ou en Belgique</h1>
        <p>Réponds à quelques questions et vois les formations et les bourses qui te correspondent, avec le budget de ta première année. C'est gratuit et sans compte.</p>
        <p>Le pack Étudier à l'étranger t'aide ensuite à préparer ton CV, tes textes de motivation, ton entretien et tes pièces, pour les trois pays. Tu relis tout, et tu envoies toi-même ton dossier.</p>
        <p>CapCarrière est un service indépendant de GLOBAL DREAMS & CO. Il n'est lié ni à Campus France, ni à un État, ni à un établissement. Personne ne peut garantir une admission, une bourse ou un visa.</p>
        <ul>
          <li><a href="/etudes">Étudier à l'étranger : les pays, les formations et le pack</a></li>
          <li><a href="/etudes/parcours">Trouver mes formations et mes bourses</a></li>
          <li><a href="/guide-etudes/">Lire le guide gratuit des études à l'étranger</a></li>
          <li><a href="/contact">Nous écrire</a></li>
        </ul>
        <p>Pour utiliser les outils du site, active JavaScript dans ton navigateur.</p>
      </main>
    </noscript>
    `

function pageCapCarriere(): Plugin {
  const changer = (html: string, avant: RegExp, apres: string) => {
    // Une balise renommee dans index.html arrete la construction : jamais un
    // titre JobRadar sur CapCarriere sans que personne le voie.
    if (!avant.test(html)) throw new Error(`index.html : ${avant} introuvable pour CapCarriere`)
    return html.replace(avant, () => apres)
  }
  return {
    name: 'page-capcarriere',
    transformIndexHtml(html) {
      if (!CAPCARRIERE) return html
      const e = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
      let h = changer(html, /<title>[^<]*<\/title>/, `<title>${e(TITRE)}</title>`)
      h = changer(
        h,
        /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
        `<meta name="description" content="${e(DESCRIPTION)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="CapCarrière" />
    <meta property="og:title" content="${e(TITRE)}" />
    <meta property="og:description" content="${e(DESCRIPTION)}" />
    <meta property="og:image" content="${IMAGE}" />`,
      )
      h = changer(h, /<link rel="icon"[^>]*>/, '<link rel="icon" type="image/png" href="/capcarriere/favicon.png" />')
      h = changer(h, /<link rel="apple-touch-icon"[^>]*>/, '<link rel="apple-touch-icon" href="/capcarriere/icon-192.png" />')
      h = changer(h, /\s*<link rel="manifest"[^>]*>/, '')
      h = changer(h, /<meta name="apple-mobile-web-app-title"[^>]*>/, '<meta name="apple-mobile-web-app-title" content="CapCarrière" />')
      return changer(h, /<div id="root"><\/div>\s*/, `<div id="root"></div>\n    ${SECOURS.replace('DREAMS & CO', 'DREAMS &amp; CO')}`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pageCapCarriere(), cloudflarePages()],
})
