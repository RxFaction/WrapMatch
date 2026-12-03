import { useId } from "react";
export function Wave({ compact = false }: { compact?: boolean }) {
  const id = useId().replace(/:/g, "");
  const line = (offset: number) =>
    Array.from({ length: 103 }, (_, i) => {
      const x = -60 + i * 10;
      const y =
        258 +
        83 * Math.sin((x - 95) / 154) +
        26 * Math.sin(x / 86) +
        offset * (0.28 + 0.72 * Math.pow(Math.sin((x + 85) / 280), 2));
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
  return (
    <div
      className={`wave-art ${compact ? "wave-art--compact" : ""}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 900 520" fill="none" focusable="false">
        <defs>
          <linearGradient
            id={`${id}-color`}
            x1="40"
            y1="420"
            x2="840"
            y2="140"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#9b7aff" />
            <stop offset=".32" stopColor="#c5b6ff" />
            <stop offset=".57" stopColor="#7acbf3" />
            <stop offset=".83" stopColor="#8f91ff" />
            <stop offset="1" stopColor="#b6df7d" />
          </linearGradient>
          <radialGradient id={`${id}-halo`}>
            <stop stopColor="#7970cb" stopOpacity=".22" />
            <stop offset="1" stopColor="#7970cb" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse
          cx="440"
          cy="270"
          rx="440"
          ry="230"
          fill={`url(#${id}-halo)`}
        />
        {[110, 76, 46, 25].map((width, i) => (
          <path
            key={width}
            d={line(0)}
            stroke={`url(#${id}-color)`}
            strokeWidth={width}
            opacity={0.025 + i * 0.012}
          />
        ))}
        {Array.from({ length: 35 }, (_, i) => (
          <path
            key={i}
            d={line((i - 17) * 4.8)}
            stroke={`url(#${id}-color)`}
            strokeWidth={i % 7 === 0 ? 1.7 : 0.85}
            opacity={0.12 + 0.6 * Math.sin(((i + 1) / 36) * Math.PI)}
          />
        ))}
        <path
          d={line(-5)}
          stroke={`url(#${id}-color)`}
          strokeWidth="2.2"
          opacity=".9"
        />
      </svg>
    </div>
  );
}
export function Mark() {
  return (
    <svg
      className="wordmark-symbol"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 12v8m6-13v18m7-21v24m7-19v14m6-10v6"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Lock() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="5"
        y="10"
        width="14"
        height="11"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M8 10V7a4 4 0 0 1 8 0v3"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}
export function UploadIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="8" cy="8" r="1.5" fill="currentColor" />
      <path
        d="m4 17 5-5 4 4 3-4 5 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
