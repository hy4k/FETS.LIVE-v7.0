import React from "react";
/** Role illustrations share the same perspective, lighting and scale. */
export function Room({ role: r }: { role: number }) {
  const ink = ["#165d50", "#845321", "#305688"][r],
    mid = ["#58a18d", "#d29b57", "#739acd"][r],
    light = ["#bbe0cb", "#f1d299", "#b9d2ed"][r];
  const screen = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path fill={ink} d="M18 24h5v6h6v2H11v-2h7z" />
      <rect width="41" height="26" rx="3" fill={ink} />
      <rect x="2.4" y="2.4" width="36" height="20" rx="1" fill={light} />
      <path d="M3 3H32L13 22H3" fill="white" opacity=".45" />
      <rect x="6" y="7" rx="1" width="16" height="2" fill={mid} />
      <rect x="6" y="11" width="11" rx="1" height="2" fill={mid} />
    </g>
  );
  const plant = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M0 0Q-1-23-19-28Q-19-10 0 0M0 0Q-14-23 1-43Q10-26 0 0"
        fill={ink}
      />
      <path
        d="M0 0Q1-27 18-31Q18-14 0 0M0 0Q-8-15-22-13Q-14 0 0 0"
        fill={mid}
      />
      <path fill="#fffdf4" d="M-11-3H11L8 16H-8Z" />
      <path fill={light} d="M0-3H11L8 16H2Z" />
    </g>
  );
  return (
    <svg className="fd-art" aria-hidden="true" viewBox="0 0 196 120">
      <circle cx="111" cy="61" r="54" fill="#fff" opacity=".43" />
      <path d="M8 106H189" stroke={mid} strokeWidth="1.2" />
      <ellipse cx="105" cy="108" rx="80" ry="3" fill={ink} opacity=".09" />
      {r === 0 ? (
        <>
          <path fill={light} d="M77 71V34a27 27 0 0 1 54 0v37" />
          <path stroke="white" strokeWidth="2" d="M104 7V71M77 36H131" />
          {plant(33, 90, 1)}
          {screen(70, 41, 0.86)}
          <path d="M58 70H162V106H58Z" fill={mid} />
          <path d="M58 70H138V106H58Z" fill={ink} />
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={`M${64 + i * 6} 74v28`}
              stroke={mid}
              opacity=".55"
              strokeWidth="2"
            />
          ))}
          <rect x="52" y="65" width="116" height="6" rx="2" fill="#fffdf4" />
          <path d="M145 3V30" stroke={ink} strokeWidth="2" />
          <path d="M132 35a13 13 0 0 1 26 0" fill={ink} />
          <circle cx="145" cy="38" r="3" fill="#eab55e" />
          <path
            d="M119 64h22l-1-3h-20zM122 60a8 7 0 0 1 16 0z"
            fill="#be8446"
          />
        </>
      ) : r === 1 ? (
        <>
          <rect x="45" y="21" width="68" height="40" rx="2" fill={light} />
          <path d="M51 28h45m-45 5h32m-32 5h25" stroke="#fff" strokeWidth="2" />
          {plant(163, 93, 0.8)}
          {screen(65, 39, 0.98)}
          {screen(111, 45, 0.8)}
          <rect x="41" y="70" width="113" height="6" fill={mid} rx="2" />
          <path d="M48 76h5v30h-5zm91 0h5v30h-5z" fill={ink} />
          <rect x="112" y="77" width="19" height="29" fill={ink} rx="2" />
          <path d="M116 83h11m-11 4h11" stroke={mid} strokeWidth="2" />
          <circle cx="126" cy="99" r="1.5" fill="white" />
          <path
            d="M83 89v14m-11 2 11-3 12 3"
            fill="none"
            stroke={ink}
            strokeWidth="3"
          />
          <rect x="62" y="62" width="39" height="25" rx="8" fill={ink} />
          <rect x="66" y="65" width="31" height="18" rx="6" fill={mid} />
          <rect x="62" y="87" width="43" height="4" rx="2" fill={ink} />
          <circle
            cx="133"
            cy="23"
            r="12"
            fill="white"
            stroke={mid}
            strokeWidth="2"
          />
          <path
            d="M133 16V24L139 27"
            fill="none"
            stroke={ink}
            strokeWidth="2"
          />
        </>
      ) : (
        <>
          <rect x="46" y="16" width="99" height="44" fill={light} rx="3" />
          <path
            stroke="white"
            strokeWidth="3"
            d="M78 16V60M111 16V60M46 28H145"
          />
          {[0, 1].map((i) => (
            <g key={i} transform={`translate(${i ? 0 : 26} ${i ? 27 : 6})`}>
              {[0, 1, 2].map((j) => (
                <g key={j}>
                  {screen(25 + j * 39, 23, 0.76)}
                  <rect
                    x={25 + j * 39}
                    y="52"
                    width="32"
                    height="15"
                    fill={light}
                  />
                  <rect
                    x={30 + j * 39}
                    y="55"
                    width="23"
                    height="21"
                    rx="5"
                    fill={ink}
                  />
                  <rect
                    x={32 + j * 39}
                    y="57"
                    width="19"
                    height="13"
                    rx="4"
                    fill={mid}
                  />
                </g>
              ))}
              <rect x="17" y="47" width="127" height="6" rx="2" fill={ink} />
            </g>
          ))}
          {plant(166, 95, 0.65)}
        </>
      )}
    </svg>
  );
}
