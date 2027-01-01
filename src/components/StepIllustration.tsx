export type StepVisualHint =
  | 'density-particles'
  | 'density-units'
  | 'density-triangle'
  | 'displacement-cylinder'
  | 'floating-sinking'
  | 'quadratic-parabola'
  | 'photosynthesis-leaf'
  | 'ph-scale'
  | 'generic-framework';

export function inferStepVisualHint(
  topic: string,
  heading: string,
  explicit?: StepVisualHint
): StepVisualHint {
  if (explicit) return explicit;
  const combined = `${topic} ${heading}`.toLowerCase();
  if (combined.includes('density')) {
    if (combined.includes('unit') || combined.includes('convert')) return 'density-units';
    if (combined.includes('rearrang') || combined.includes('triangle') || combined.includes('formula')) return 'density-triangle';
    if (combined.includes('irregular') || combined.includes('displace') || combined.includes('stone') || combined.includes('cylinder')) return 'displacement-cylinder';
    if (combined.includes('float') || combined.includes('sink') || combined.includes('application')) return 'floating-sinking';
    return 'density-particles';
  }
  if (combined.includes('quadratic') || combined.includes('parabola')) return 'quadratic-parabola';
  if (combined.includes('photosynthesis') || combined.includes('leaf') || combined.includes('chlorophyll')) return 'photosynthesis-leaf';
  if (combined.includes('acid') || combined.includes('base') || combined.includes('alkali') || combined.includes('ph')) return 'ph-scale';
  return 'generic-framework';
}

export function StepIllustration({
  hint,
  inverted = true,
  stepHeading,
  keyRule,
}: {
  hint?: StepVisualHint;
  inverted?: boolean;
  stepHeading?: string;
  keyRule?: string;
}) {
  if (!hint) return null;

  const frameClass = inverted
    ? 'rounded-xl border border-white/15 bg-slate-950/60 p-3 sm:p-4'
    : 'rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 sm:p-4';
  const captionClass = inverted
    ? 'text-[11px] text-slate-300 text-center mt-2'
    : 'text-[11px] text-slate-600 dark:text-slate-300 text-center mt-2';

  const ink = inverted ? '#f1f5f9' : '#0b1d36';
  const muted = inverted ? '#94a3b8' : '#475569';
  const boxFill = inverted ? '#12294a' : '#f1f5f9';
  const accent = '#1aa36b';

  if (hint === 'density-particles') {
    const woodDots = [
      [58, 56], [108, 60], [72, 92], [116, 102], [62, 128], [102, 126],
    ];
    const ironDots: Array<[number, number]> = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        ironDots.push([246 + c * 18, 48 + r * 20]);
      }
    }
    return (
      <figure className={frameClass}>
        <svg viewBox="0 0 380 175" className="w-full max-w-[440px] mx-auto h-auto" role="img" aria-label="Comparison of loosely packed wood particles and tightly packed iron particles in equal volume">
          <text x="90" y="24" textAnchor="middle" fill={ink} fontSize="12" fontWeight="700">Wood (Low Density)</text>
          <rect x="36" y="34" width="108" height="108" rx="8" fill={boxFill} stroke={accent} strokeWidth="2" />
          {woodDots.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="7" fill="#d97706" />
          ))}
          <text x="90" y="160" textAnchor="middle" fill={muted} fontSize="10">Same volume · Fewer particles</text>

          <text x="190" y="92" textAnchor="middle" fill={accent} fontSize="14" fontWeight="700">vs</text>

          <text x="282" y="24" textAnchor="middle" fill={ink} fontSize="12" fontWeight="700">Iron (High Density)</text>
          <rect x="228" y="34" width="108" height="108" rx="8" fill={boxFill} stroke={accent} strokeWidth="2" />
          {ironDots.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="6.5" fill="#38bdf8" />
          ))}
          <text x="282" y="160" textAnchor="middle" fill={muted} fontSize="10">Same volume · Many particles</text>
        </svg>
        <figcaption className={captionClass}>
          Both cubes have the exact same volume (size), yet iron packs far more mass inside it — so iron is denser and heavier.
        </figcaption>
      </figure>
    );
  }

  if (hint === 'density-units') {
    return (
      <figure className={frameClass}>
        <svg viewBox="0 0 420 140" className="w-full max-w-[480px] mx-auto h-auto" role="img" aria-label="Unit conversion between grams per cubic centimetre and kilograms per cubic metre">
          <rect x="18" y="32" width="128" height="62" rx="10" fill={boxFill} stroke={accent} strokeWidth="2" />
          <text x="82" y="59" textAnchor="middle" fill={ink} fontSize="15" fontWeight="700">g/cm³</text>
          <text x="82" y="79" textAnchor="middle" fill={muted} fontSize="10">Common Lab Unit</text>

          <line x1="154" y1="49" x2="264" y2="49" stroke="#1aa36b" strokeWidth="2.5" />
          <polygon points="264,49 254,43 254,55" fill="#1aa36b" />
          <text x="209" y="40" textAnchor="middle" fill="#1aa36b" fontSize="12" fontWeight="700">× 1,000</text>

          <line x1="264" y1="78" x2="154" y2="78" stroke="#38bdf8" strokeWidth="2.5" />
          <polygon points="154,78 164,72 164,84" fill="#38bdf8" />
          <text x="209" y="96" textAnchor="middle" fill="#38bdf8" fontSize="12" fontWeight="700">÷ 1,000</text>

          <rect x="274" y="32" width="128" height="62" rx="10" fill={boxFill} stroke="#38bdf8" strokeWidth="2" />
          <text x="338" y="59" textAnchor="middle" fill={ink} fontSize="15" fontWeight="700">kg/m³</text>
          <text x="338" y="79" textAnchor="middle" fill={muted} fontSize="10">SI Standard Unit</text>

          <text x="210" y="124" textAnchor="middle" fill={ink} fontSize="11" fontWeight="600">
            Reference: Pure Water = 1 g/cm³ = 1,000 kg/m³
          </text>
        </svg>
        <figcaption className={captionClass}>
          Example: 2.5 g/cm³ × 1,000 = 2,500 kg/m³ · Never divide grams by m³ without converting first!
        </figcaption>
      </figure>
    );
  }

  if (hint === 'density-triangle') {
    return (
      <figure className={frameClass}>
        <svg viewBox="0 0 380 185" className="w-full max-w-[440px] mx-auto h-auto" role="img" aria-label="Density formula triangle with Mass m on top, Density rho and Volume V on bottom">
          <polygon points="118,18 28,158 208,158" fill={boxFill} stroke={accent} strokeWidth="2.5" />
          <line x1="69" y1="95" x2="167" y2="95" stroke={accent} strokeWidth="2" />
          <line x1="118" y1="95" x2="118" y2="158" stroke={accent} strokeWidth="2" />
          <text x="118" y="72" textAnchor="middle" fill={ink} fontSize="22" fontWeight="700">m</text>
          <text x="118" y="88" textAnchor="middle" fill={muted} fontSize="9">Mass</text>
          <text x="86" y="132" textAnchor="middle" fill={accent} fontSize="22" fontWeight="700">ρ</text>
          <text x="86" y="149" textAnchor="middle" fill={muted} fontSize="9">Density</text>
          <text x="150" y="132" textAnchor="middle" fill="#38bdf8" fontSize="22" fontWeight="700">V</text>
          <text x="150" y="149" textAnchor="middle" fill={muted} fontSize="9">Volume</text>

          <text x="232" y="54" fill={ink} fontSize="11.5" fontWeight="700">Cover what you want:</text>
          <text x="232" y="82" fill={accent} fontSize="12" fontWeight="700">ρ = m ÷ V</text>
          <text x="232" y="110" fill={ink} fontSize="12" fontWeight="700">m = ρ × V</text>
          <text x="232" y="138" fill="#38bdf8" fontSize="12" fontWeight="700">V = m ÷ ρ</text>
        </svg>
        <figcaption className={captionClass}>
          Put your finger over the letter you want to find: m above ρ or V means divide; ρ beside V means multiply.
        </figcaption>
      </figure>
    );
  }

  if (hint === 'displacement-cylinder') {
    return (
      <figure className={frameClass}>
        <svg viewBox="0 0 420 190" className="w-full max-w-[480px] mx-auto h-auto" role="img" aria-label="Measuring volume of an irregular stone by water displacement from V1 to V2">
          {/* Cylinder 1 */}
          <text x="95" y="20" textAnchor="middle" fill={ink} fontSize="11.5" fontWeight="700">Before: Water only</text>
          <rect x="65" y="32" width="60" height="122" rx="4" fill={boxFill} stroke={muted} strokeWidth="2" />
          <rect x="67" y="106" width="56" height="46" fill="#0ea5e9" fillOpacity="0.55" />
          <path d="M 67 106 Q 95 112 123 106" fill="none" stroke="#38bdf8" strokeWidth="2" />
          {[50, 70, 90, 110, 130].map((y) => (
            <line key={y} x1="65" y1={y} x2="77" y2={y} stroke={ink} strokeWidth="1.2" />
          ))}
          <text x="136" y="110" fill="#38bdf8" fontSize="11" fontWeight="700">V₁ = 40 cm³</text>

          {/* Arrow */}
          <text x="210" y="92" textAnchor="middle" fill={accent} fontSize="11" fontWeight="700">Lower stone</text>
          <line x1="184" y1="102" x2="236" y2="102" stroke={accent} strokeWidth="2.5" />
          <polygon points="236,102 226,96 226,108" fill={accent} />

          {/* Cylinder 2 */}
          <text x="292" y="20" textAnchor="middle" fill={ink} fontSize="11.5" fontWeight="700">After: Stone inside</text>
          <rect x="262" y="32" width="60" height="122" rx="4" fill={boxFill} stroke={muted} strokeWidth="2" />
          <rect x="264" y="62" width="56" height="90" fill="#0ea5e9" fillOpacity="0.55" />
          <path d="M 264 62 Q 292 68 320 62" fill="none" stroke="#38bdf8" strokeWidth="2" />
          <line x1="292" y1="28" x2="292" y2="128" stroke={ink} strokeWidth="1" strokeDasharray="3 2" />
          <ellipse cx="292" cy="136" rx="16" ry="12" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.5" />
          {[50, 70, 90, 110, 130].map((y) => (
            <line key={y} x1="262" y1={y} x2="274" y2={y} stroke={ink} strokeWidth="1.2" />
          ))}
          <text x="332" y="66" fill="#38bdf8" fontSize="11" fontWeight="700">V₂ = 100 cm³</text>

          <text x="210" y="176" textAnchor="middle" fill={accent} fontSize="12" fontWeight="700">
            Stone Volume = V₂ − V₁ = 100 − 40 = 60 cm³
          </text>
        </svg>
        <figcaption className={captionClass}>
          Read at the bottom curve (meniscus) at eye level, and lower the stone gently on a thin thread so no water splashes out.
        </figcaption>
      </figure>
    );
  }

  if (hint === 'floating-sinking') {
    return (
      <figure className={frameClass}>
        <svg viewBox="0 0 380 180" className="w-full max-w-[440px] mx-auto h-auto" role="img" aria-label="Floating wood block and sinking iron stone in water">
          <rect x="85" y="24" width="210" height="128" rx="6" fill={boxFill} stroke={muted} strokeWidth="2" />
          <rect x="87" y="62" width="206" height="88" fill="#0ea5e9" fillOpacity="0.4" />
          <line x1="87" y1="62" x2="293" y2="62" stroke="#38bdf8" strokeWidth="2" />

          {/* Floating Wood */}
          <rect x="115" y="45" width="58" height="28" rx="4" fill="#d97706" stroke="#fde68a" strokeWidth="1.5" />
          <text x="144" y="63" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">Wood</text>
          <text x="144" y="38" textAnchor="middle" fill={accent} fontSize="9.5" fontWeight="700">ρ = 0.8 &lt; 1.0</text>

          {/* Sinking Stone */}
          <ellipse cx="235" cy="134" rx="26" ry="14" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="235" y="138" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">Stone</text>
          <text x="235" y="112" textAnchor="middle" fill="#fca5a5" fontSize="9.5" fontWeight="700">ρ = 2.5 &gt; 1.0</text>

          <text x="190" y="170" textAnchor="middle" fill={ink} fontSize="10.5" fontWeight="600">
            Pure Water Density = 1.0 g/cm³ (1,000 kg/m³)
          </text>
        </svg>
        <figcaption className={captionClass}>
          Less dense than water → floats · More dense than water → sinks! A hollow steel ship traps air so its average density is below 1.0 g/cm³.
        </figcaption>
      </figure>
    );
  }

  if (hint === 'quadratic-parabola') {
    const pts: string[] = [];
    for (let x = 0; x <= 5; x += 0.2) {
      const yVal = x * x - 5 * x + 6;
      const sx = 60 + x * 48;
      const sy = 122 - yVal * 15;
      pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    return (
      <figure className={frameClass}>
        <svg viewBox="0 0 360 175" className="w-full max-w-[420px] mx-auto h-auto" role="img" aria-label="Parabola graph of y equals x squared minus 5x plus 6 with roots at x equals 2 and x equals 3">
          <line x1="40" y1="122" x2="320" y2="122" stroke={muted} strokeWidth="1.5" />
          <line x1="60" y1="18" x2="60" y2="152" stroke={muted} strokeWidth="1.5" />
          <text x="326" y="126" fill={ink} fontSize="11" fontWeight="700">x</text>
          <text x="56" y="14" textAnchor="middle" fill={ink} fontSize="11" fontWeight="700">y</text>

          <polyline points={pts.join(' ')} fill="none" stroke={accent} strokeWidth="3" />
          <circle cx="156" cy="122" r="5" fill="#f59e0b" />
          <text x="156" y="140" textAnchor="middle" fill="#f59e0b" fontSize="10" fontWeight="700">x = 2</text>
          <circle cx="204" cy="122" r="5" fill="#f59e0b" />
          <text x="204" y="140" textAnchor="middle" fill="#f59e0b" fontSize="10" fontWeight="700">x = 3</text>
          <text x="238" y="42" fill={accent} fontSize="11" fontWeight="700">y = x² − 5x + 6</text>
        </svg>
        <figcaption className={captionClass}>
          The roots (x = 2 and x = 3) are the exact points where the curve crosses the x-axis (where y = 0).
        </figcaption>
      </figure>
    );
  }

  if (hint === 'photosynthesis-leaf') {
    return (
      <figure className={frameClass}>
        <svg viewBox="0 0 420 170" className="w-full max-w-[480px] mx-auto h-auto" role="img" aria-label="Leaf photosynthesis diagram showing sunlight, carbon dioxide, water, oxygen, and glucose">
          <circle cx="66" cy="40" r="18" fill="#f59e0b" />
          <text x="66" y="44" textAnchor="middle" fill="#0b1d36" fontSize="9.5" fontWeight="700">Light</text>
          <line x1="88" y1="48" x2="145" y2="72" stroke="#f59e0b" strokeWidth="2.5" />

          <ellipse cx="215" cy="92" rx="84" ry="44" fill="#128557" stroke="#6ee7b7" strokeWidth="2.5" />
          <line x1="138" y1="92" x2="292" y2="92" stroke="#a7f3d0" strokeWidth="1.5" />
          <text x="215" y="88" textAnchor="middle" fill="#fff" fontSize="11.5" fontWeight="700">Green Leaf</text>
          <text x="215" y="106" textAnchor="middle" fill="#d1fae5" fontSize="9.5">Chlorophyll in chloroplasts</text>

          <text x="48" y="106" fill="#38bdf8" fontSize="11" fontWeight="700">CO₂ →</text>
          <text x="195" y="158" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="700">↑ Water (H₂O) from roots</text>

          <text x="315" y="76" fill="#fde68a" fontSize="11" fontWeight="700">→ Oxygen (O₂)</text>
          <text x="315" y="108" fill="#a7f3d0" fontSize="11" fontWeight="700">→ Glucose</text>
        </svg>
        <figcaption className={captionClass}>
          Raw materials enter the leaf (CO₂ + H₂O), light energy drives the reaction, producing Glucose (food) and Oxygen (O₂).
        </figcaption>
      </figure>
    );
  }

  if (hint === 'generic-framework') {
    const cleanHeading = (stepHeading || 'Key Concept').slice(0, 38);
    const cleanRule = (keyRule || 'Concept → Evidence → Application').slice(0, 56);
    return (
      <figure className={frameClass}>
        <svg
          viewBox="0 0 420 112"
          className="w-full max-w-[480px] mx-auto h-auto"
          role="img"
          aria-label={`Study flow diagram for ${cleanHeading}`}
        >
          <rect x="10" y="20" width="116" height="58" rx="9" fill={boxFill} stroke={accent} strokeWidth="2" />
          <text x="68" y="45" textAnchor="middle" fill={accent} fontSize="10" fontWeight="700">1. UNDERSTAND</text>
          <text x="68" y="63" textAnchor="middle" fill={ink} fontSize="10" fontWeight="600">Core Idea</text>

          <line x1="128" y1="49" x2="148" y2="49" stroke={accent} strokeWidth="2" />
          <polygon points="148,49 141,44 141,54" fill={accent} />

          <rect x="152" y="20" width="116" height="58" rx="9" fill={boxFill} stroke="#38bdf8" strokeWidth="2" />
          <text x="210" y="45" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="700">2. APPLY RULE</text>
          <text x="210" y="63" textAnchor="middle" fill={ink} fontSize="10" fontWeight="600">Steps / Evidence</text>

          <line x1="270" y1="49" x2="290" y2="49" stroke="#38bdf8" strokeWidth="2" />
          <polygon points="290,49 283,44 283,54" fill="#38bdf8" />

          <rect x="294" y="20" width="116" height="58" rx="9" fill={boxFill} stroke="#f59e0b" strokeWidth="2" />
          <text x="352" y="45" textAnchor="middle" fill="#f59e0b" fontSize="10" fontWeight="700">3. CHECK</text>
          <text x="352" y="63" textAnchor="middle" fill={ink} fontSize="10" fontWeight="600">Real-Life Link</text>

          <text x="210" y="99" textAnchor="middle" fill={muted} fontSize="10" fontWeight="600">
            {cleanRule}
          </text>
        </svg>
        <figcaption className={captionClass}>
          Visual study map for {cleanHeading}: understand the idea first, apply the rule step by step, then check your answer in context.
        </figcaption>
      </figure>
    );
  }

  // ph-scale
  const bands = [
    { label: '0–2', color: '#dc2626', ex: 'Strong Acid' },
    { label: '3–6', color: '#f97316', ex: 'Lemon/Vinegar' },
    { label: '7', color: '#16a34a', ex: 'Pure Water' },
    { label: '8–10', color: '#0ea5e9', ex: 'Soap/Lime' },
    { label: '11–14', color: '#4f46e5', ex: 'Strong Alkali' },
  ];
  return (
    <figure className={frameClass}>
      <svg viewBox="0 0 420 105" className="w-full max-w-[480px] mx-auto h-auto" role="img" aria-label="pH scale from 0 acidic through 7 neutral to 14 alkaline">
        {bands.map((b, i) => (
          <g key={b.label}>
            <rect x={10 + i * 80} y="24" width="76" height="36" rx="6" fill={b.color} />
            <text x={48 + i * 80} y="46" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">
              {b.label}
            </text>
            <text x={48 + i * 80} y="80" textAnchor="middle" fill={muted} fontSize="10" fontWeight="600">
              {b.ex}
            </text>
          </g>
        ))}
        <text x="10" y="14" fill={ink} fontSize="10" fontWeight="700">← More Acidic (H⁺)</text>
        <text x="410" y="14" textAnchor="end" fill={ink} fontSize="10" fontWeight="700">More Alkaline (OH⁻) →</text>
      </svg>
      <figcaption className={captionClass}>
        Neutralisation happens when an acid (pH &lt; 7) reacts with a base/alkali (pH &gt; 7) to form a salt and water.
      </figcaption>
    </figure>
  );
}
