import { useId } from "react";

/** Ilustração decorativa própria (roxo/ciano): serra, lago e balão de conversa. */
export function Landscape({ className = "" }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const sky = `sky-${uid}`;
  const lake = `lake-${uid}`;
  const bubble = `bubble-${uid}`;
  const pine = `pine-${uid}`;
  const star = `star-${uid}`;
  return (
    <svg
      className={`landscape block h-auto w-full max-w-[440px] ${className}`}
      viewBox="0 0 400 200"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <radialGradient id={sky} cy="85%" r="80%">
          <stop stopColor="#c6c5ff" />
          <stop offset=".46" stopColor="#505bd5" />
          <stop offset="1" stopColor="#252354" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={lake} x2="0" y2="1">
          <stop stopColor="#2f8fb8" />
          <stop offset="1" stopColor="#202144" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={bubble} x2=".3" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#9b9eff" />
        </linearGradient>
        <path
          id={pine}
          d="M0 0 -4 13 -2 12 -7 23 -4 22 -10 34 10 34 4 22 7 23 2 12 4 13Z"
        />
        <path id={star} d="M0-6 1-1 5 0 1 1 0 6 -1 1 -5 0 -1-1Z" />
      </defs>
      <ellipse cx="200" cy="82" rx="174" ry="80" fill={`url(#${sky})`} />
      <g fill="#d8d9ff">
        <use href={`#${star}`} x="112" y="58" />
        <use href={`#${star}`} x="271" y="38" />
        <use href={`#${star}`} x="321" y="85" />
        {[
          [79, 87],
          [147, 40],
          [132, 81],
          [184, 14],
          [255, 77],
          [294, 65],
          [345, 108],
          [225, 22],
          [95, 43],
        ].map(([cx, cy]) => (
          <circle key={cx} cx={cx} cy={cy} r="1.5" />
        ))}
      </g>
      <path
        fill="#5659af"
        d="M48 139 129 87 172 122 185 116 207 132 258 98 274 106 294 89 361 140Z"
      />
      <path
        fill="#adaaf9"
        d="m129 87 43 35 -32-17 2 7 -19-15 -16 9Z M294 89l36 28-28-14 5 8-15-14-18 9Z"
      />
      <path
        fill="#343778"
        d="m36 141 53-39 58 20 10-3 42 22 43-23 19 3 52-14 64 34Z"
      />
      <path fill={`url(#${lake})`} d="M29 141H371L222 196H161Z" />
      <path
        stroke="#c0bffa"
        strokeLinecap="round"
        strokeWidth="2"
        d="M142 143h107m-79 5h43m8 0h9m-39 6h31m-51 6h30m8 0h6m-23 8h18m-12 8h5"
      />
      <g fill="#212149">
        <path d="M10 144 89 126 155 138 173 144ZM230 144l84-22 76 22Z" />
        {[64, 83, 96, 112, 120, 283, 292, 310, 329, 342].map((x, i) => (
          <use
            key={x}
            href={`#${pine}`}
            transform={`translate(${x} 140) scale(${[0.7, 1.6, 1, 0.9, 0.5, 0.6, 1, 1.8, 1, 0.7][i]}) translate(0 -34)`}
          />
        ))}
      </g>
      <path
        fill={`url(#${bubble})`}
        d="M200 29c25 0 44 15 44 36s-19 36-44 36q-6 0-12-1l-21 11 5-18q-16-11-16-28c0-21 19-36 44-36Z"
      />
      {[183, 200, 217].map((x) => (
        <circle key={x} cx={x} cy="65" r="5" fill="#353679" />
      ))}
    </svg>
  );
}
