/** Decorative background behind the intro: a receding 3D grid and slow glowing orbs. CSS-only, paused for reduced motion. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="plane">
        <div className="lines" />
      </div>
      <i className="orb a" />
      <i className="orb b" />
      <i className="orb c" />
    </div>
  );
}
