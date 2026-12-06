/** Star rating with a text equivalent, so the score is not shown by colour or shape alone. */
export function Stars({ rating }: { rating: number }) {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="stars">
      <span aria-hidden="true">{"★".repeat(n)}{"☆".repeat(5 - n)}</span>
      <span className="sr-only">{n} out of 5 stars</span>
    </span>
  );
}
