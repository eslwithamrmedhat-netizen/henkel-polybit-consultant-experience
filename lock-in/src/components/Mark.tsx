/** The LOCK IN mark: corner brackets locked onto a red point. Brackets follow the text colour. */
export function Mark({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="112 112 288 288" className={className} role="img" aria-label="LOCK IN">
      <g fill="none" stroke="currentColor" strokeWidth="36" strokeLinecap="square">
        <path d="M140 212 V140 H212" />
        <path d="M300 140 H372 V212" />
        <path d="M372 300 V372 H300" />
        <path d="M212 372 H140 V300" />
      </g>
      <rect x="224" y="224" width="64" height="64" fill="#c4222f" />
    </svg>
  );
}
