interface AstrolabeTransitionProps {
  mode: "to-app" | "to-landing";
}

/**
 * Spinning brass astrolabe compass dial that bridges the fade-out of the
 * travel landing page into the left-edge sidebar navigation of the workspace.
 */
export function AstrolabeTransition({ mode }: AstrolabeTransitionProps) {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#120f0c]/30"
      aria-hidden="true"
    >
      <div
        className={`absolute left-1/2 top-1/2 h-56 w-56 ${
          mode === "to-app" ? "anim-astrolabe-to-sidebar" : "anim-astrolabe-to-home"
        }`}
      >
        <svg viewBox="0 0 240 240" className="h-full w-full drop-shadow-[0_0_28px_rgba(245,158,11,0.35)]">
          <defs>
            <linearGradient id="brassRing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="50%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
          </defs>
          <circle cx="120" cy="120" r="108" fill="none" stroke="url(#brassRing)" strokeWidth="2.5" />
          <circle cx="120" cy="120" r="96" fill="none" stroke="url(#brassRing)" strokeWidth="1" strokeDasharray="3 5" opacity="0.85" />
          <ellipse cx="120" cy="120" rx="108" ry="44" fill="none" stroke="url(#brassRing)" strokeWidth="1.2" opacity="0.65" />
          <ellipse cx="120" cy="120" rx="44" ry="108" fill="none" stroke="url(#brassRing)" strokeWidth="1.2" opacity="0.65" />
          <circle cx="120" cy="120" r="64" fill="none" stroke="#f59e0b" strokeWidth="1.2" opacity="0.7" />
          <line x1="120" y1="6" x2="120" y2="234" stroke="#fcd34d" strokeWidth="1" opacity="0.55" />
          <line x1="6" y1="120" x2="234" y2="120" stroke="#fcd34d" strokeWidth="1" opacity="0.55" />
          <polygon points="120,18 127,120 120,136 113,120" fill="#fbbf24" />
          <polygon points="120,222 126,120 120,108 114,120" fill="#92400e" />
          <circle cx="120" cy="120" r="7" fill="#faf7f2" stroke="#b45309" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}
