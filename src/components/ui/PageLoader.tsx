// Écran de chargement commun : le logo qui respire et une phrase courte,
// à la place d'un « Chargement… » nu (NN/g : montrer que le système travaille).
export default function PageLoader({ label = "Un instant, ça arrive…" }: { label?: string }) {
  return (
    <div className="jr-loader" role="status" aria-live="polite">
      <div className="jr-loader__inner">
        <span className="jr-loader__mark" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}
