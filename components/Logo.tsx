const NAVY = "#1B1B1B";
const RED = "#E03A3E";

// The mark from the printed coupon: a dot above two leaves cupped into a bowl,
// the left leaf dark and the right one red.
function Mark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 52" className={className} aria-hidden="true">
      <circle cx="50" cy="8" r="7" fill={NAVY} />
      <path
        d="M50 24 C50 24 26 10 10 16 C10 16 16 30 34 31 C42 31.5 50 28 50 24 Z"
        fill={RED}
      />
      <path
        d="M50 24 C50 24 74 10 90 16 C90 16 84 30 66 31 C58 31.5 50 28 50 24 Z"
        fill={RED}
      />
      <path
        d="M14 28 C14 28 24 50 50 50 C76 50 86 28 86 28 C86 28 70 38 50 38 C30 38 14 28 14 28 Z"
        fill={NAVY}
      />
    </svg>
  );
}

function Waves({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 14" className={className} aria-hidden="true">
      {[2, 7, 12].map((y) => (
        <path
          key={y}
          d={`M0 ${y} q 6 -3 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0`}
          fill="none"
          stroke={NAVY}
          strokeWidth="1.6"
        />
      ))}
    </svg>
  );
}

/**
 * The full lockup as printed on the coupons: mark, wordmark with its red
 * flourish, waves, then the tagline.
 */
export default function Logo({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    return (
      <span className={`inline-flex items-center gap-2 ${className}`}>
        <Mark className="h-5 w-auto" />
        <span className="relative text-xl font-bold tracking-tight text-[#1B1B1B]">
          Tahoor
          <span className="absolute -right-2.5 top-0 text-[#E03A3E]">؛</span>
        </span>
      </span>
    );
  }

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <Mark className="h-8 w-auto" />
      <div className="relative -mt-0.5">
        <span className="text-[28px] leading-none font-bold tracking-tight text-[#1B1B1B]">
          Tahoor
        </span>
        <span className="absolute -right-3 top-0 text-[22px] leading-none text-[#E03A3E]">
          ؛
        </span>
      </div>
      <Waves className="mt-1 h-2 w-full opacity-80" />
      <div className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.18em] text-[#1B1B1B]">
        Premium Drinking Water
      </div>
    </div>
  );
}
