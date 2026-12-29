/** Shared drawing tools: a wobbly line, pencil grain and hatching. Referenced by url(#…) from CSS and charts. */
export function PencilDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <defs>
        <filter id="rough" x="-5%" y="-20%" width="110%" height="140%">
          <feTurbulence baseFrequency="0.035" numOctaves="3" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="3" />
        </filter>
        <filter id="pencil">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="2" result="noise" />
          <feColorMatrix in="noise" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4 3.4" result="grain" />
          <feComposite in="SourceGraphic" in2="grain" operator="in" />
        </filter>
        <pattern id="hatch" width="6" height="6" patternTransform="rotate(28)" patternUnits="userSpaceOnUse">
          <path d="M1 0V6" stroke="var(--hatch)" strokeWidth="2.2" />
        </pattern>
      </defs>
    </svg>
  );
}
