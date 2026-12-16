export default function Buddy({
  mood = "idle",
  size = "small",
}: {
  mood?: "idle" | "thinking" | "celebrating" | "curious";
  size?: "small" | "hero";
}) {
  return (
    <span
      className={`buddy-mascot buddy-${mood} buddy-${size}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 160 124"
        fill="none"
        stroke="#14294a"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g className="buddy-sketch" stroke="currentColor" strokeWidth="3">
          <path d="M17 63l-9 4m13 4-6 8M130 14l4-8m4 15 9-5" />
          <path
            d="M23 5q0 9 8 9-8 0-8 9 0-9-8-9 8 0 8-9Z"
            fill="#ffc664"
            stroke="#f1a337"
            strokeWidth="2"
          />
        </g>
        <path
          fill="#fff9ea"
          d="M38 36Q17 42 12 20C5 44 16 57 38 57ZM122 36q21 6 26-16c7 24-4 37-26 37Z"
        />
        <path
          stroke="none"
          fill="#e0cfb7"
          d="M13 37q7 13 24 11v7Q16 55 13 37Zm134 0q-7 13-24 11v7q21 0 24-18Z"
        />
        <rect x="28" y="24" width="104" height="73" rx="13" fill="#28436a" />
        <rect
          x="34"
          y="30"
          width="92"
          height="60"
          rx="8"
          strokeWidth="2"
          fill="#63b7ff"
        />
        <path
          fill="#3087eb"
          stroke="none"
          d="M36 81V65L78 32h39q7 0 7 7v42q0 7-7 7H43q-7 0-7-7Z"
        />
        <path fill="#f4f8ff" d="M28 95h104l12 13q1 7-10 7H26q-11 0-10-7Z" />
        <path d="M18 108h124M45 101h70" strokeWidth="2.8" />
        <path
          fill="#824828"
          d="M54 39Q41 24 62 12q7-4 17-3L74 4q28 0 35 15 6 14-9 21l1-8Q93 44 76 43l5-8q-12 5-20-4l-1 8Z"
        />
        <path stroke="#c88045" strokeWidth="4" d="M60 23q5-8 17-7m12-2 7 4" />
        <g className="buddy-eyes">
          {mood === "celebrating" ? (
            <path d="M54 62q5-12 12 0m28 0q5-12 12 0" />
          ) : (
            [60, 100].map((x) => (
              <g key={x}>
                <ellipse
                  cx={x}
                  cy="59"
                  rx="6"
                  ry="8"
                  fill="#14294a"
                  stroke="none"
                />
                <circle cx={x - 1} cy="56" r="2.2" fill="#fff" stroke="none" />
              </g>
            ))
          )}
        </g>
        <path stroke="#ffb298" strokeWidth="5" d="M47 69h5m56 0h5" />
        {mood === "thinking" || mood === "curious" ? (
          <ellipse cx="81" cy="74" rx="5" ry="4" fill="#fff" />
        ) : (
          <path
            fill="#fff"
            d="M69 69q11 4 22 0-2 12-11 12T69 69Z"
            strokeWidth="3"
          />
        )}
      </svg>
    </span>
  );
}

export function Celebration() {
  return (
    <span className="celebration" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} style={{ "--piece": i } as React.CSSProperties} />
      ))}
    </span>
  );
}
