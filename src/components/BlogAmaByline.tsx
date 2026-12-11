import { GUIDE_AVATAR_URL, GUIDE_NAME, GUIDE_ROLE } from "../lib/jobradarVoice";

// Signature des articles ecrits avec la voix d'Ama. On dit toujours
// qu'Ama est une assistante automatique (docs/voix-jobradar.md).
export default function BlogAmaByline({ children }: { children?: React.ReactNode }) {
  return (
    <div className="blogByline">
      <img className="blogByline__avatar" src={GUIDE_AVATAR_URL} alt="" width={40} height={40} loading="lazy" />
      <div className="blogByline__text">
        <span className="blogByline__name">
          {GUIDE_NAME}, {GUIDE_ROLE}
        </span>
        {children && <span className="blogByline__meta">{children}</span>}
      </div>
    </div>
  );
}
