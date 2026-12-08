// Brand mark: an isometric desk block (the 3D office) with a spark (the AI helper).
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id="lm-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#1e40af" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#lm-bg)" />
      <path d="M20 9.5 30 15v11l-10 5.5L10 26V15z" fill="#fff" fillOpacity=".18" />
      <path d="M20 9.5 30 15l-10 5.5L10 15z" fill="#fff" />
      <path d="M20 20.5V31.5L10 26V15z" fill="#bae6fd" />
      <path d="M20 20.5 30 15v11l-10 5.5z" fill="#7dd3fc" />
      <path d="M31.5 5.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" fill="#fff" />
    </svg>
  );
}

export function Logo({ sub }: { sub: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark className="h-9 w-9 drop-shadow-[0_4px_10px_rgb(29_78_216/0.35)]" />
      <div className="leading-tight">
        <div className="font-display text-[15px] font-bold tracking-tight text-blue-950">
          AI<span className="text-sky-600">·</span>Office
        </div>
        <div className="text-xs text-slate-700">{sub}</div>
      </div>
    </div>
  );
}
