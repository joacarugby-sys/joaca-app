export function EscudoJoaca({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Escudo Joaca Rugby Clube"
    >
      {/* Contorno externo cinza (#979796) */}
      <path
        d="M12 14 C65 24, 135 24, 188 14 L188 106 C188 162, 145 196, 100 212 C55 196, 12 162, 12 106 Z"
        fill="#979796"
      />
      {/* Metade esquerda preta (#040404) */}
      <path
        d="M20 22 C58 29, 82 30, 100 30 L100 202 C60 187, 20 156, 20 105 Z"
        fill="#040404"
      />
      {/* Metade direita azul royal (#2E56A1) */}
      <path
        d="M100 30 C118 30, 142 29, 180 22 L180 105 C180 156, 140 187, 100 202 Z"
        fill="#2E56A1"
      />
      {/* Sobrancelha / plumagem esquerda */}
      <path
        d="M26 27 C62 46, 86 92, 95 152 C82 100, 56 54, 24 34 Z"
        fill="#2E56A1"
        stroke="#FFFFFF"
        strokeWidth="1.8"
      />
      {/* Sobrancelha / plumagem direita */}
      <path
        d="M174 27 C138 46, 114 92, 105 152 C118 100, 144 54, 176 34 Z"
        fill="#040404"
        stroke="#FFFFFF"
        strokeWidth="1.8"
      />
      {/* Olho esquerdo laranja (#EF8F02) */}
      <path
        d="M36 86 C54 78, 76 88, 84 104 C68 112, 46 106, 36 86 Z"
        fill="#EF8F02"
      />
      <ellipse cx="58" cy="94" rx="11" ry="7" transform="rotate(14 58 94)" fill="#1A1108" />
      <circle cx="52" cy="90" r="3.2" fill="#FFFFFF" />

      {/* Olho direito laranja (#EF8F02) */}
      <path
        d="M164 86 C146 78, 124 88, 116 104 C132 112, 154 106, 164 86 Z"
        fill="#EF8F02"
      />
      <ellipse cx="142" cy="94" rx="11" ry="7" transform="rotate(-14 142 94)" fill="#1A1108" />
      <circle cx="148" cy="90" r="3.2" fill="#FFFFFF" />
    </svg>
  );
}