export function EscudoJoaca({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 135 760 885"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Escudo Joaca Rugby Clube"
    >
      {/* Contorno externo cinza do escudo */}
      <path
        d="M0 140 C220 202, 540 202, 760 140 L760 555 C760 778, 575 935, 380 1015 C185 935, 0 778, 0 555 Z"
        fill="#808285"
      />

      {/* Metade esquerda preta */}
      <path
        d="M24 166 C195 212, 310 218, 380 218 L380 990 C205 916, 24 766, 24 553 Z"
        fill="#040404"
      />

      {/* Metade direita azul royal */}
      <path
        d="M380 218 C450 218, 565 212, 736 166 L736 553 C736 766, 555 916, 380 990 Z"
        fill="#2E56A1"
      />

      {/* Plumagem esquerda (azul com contorno branco) */}
      <path
        d="M72 178 L84 214 C235 305, 342 465, 348 680 C348 765, 312 840, 248 892 C306 832, 336 756, 336 675 C330 462, 224 300, 72 178 Z"
        fill="#2E56A1"
        stroke="#FFFFFF"
        strokeWidth="6"
        strokeLinejoin="round"
      />

      {/* Plumagem direita (preta com contorno branco) */}
      <path
        d="M688 178 L676 214 C525 305, 418 465, 412 680 C412 765, 448 840, 512 892 C454 832, 424 756, 424 675 C430 462, 536 300, 688 178 Z"
        fill="#040404"
        stroke="#FFFFFF"
        strokeWidth="6"
        strokeLinejoin="round"
      />

      {/* Olho esquerdo (sombra cinza + íris laranja + pupila + brilho) */}
      <path
        d="M106 490 C158 462, 232 486, 276 554 C218 614, 114 590, 106 490 Z"
        fill="#D1D3D4"
      />
      <path
        d="M118 485 C166 462, 234 486, 276 552 C222 604, 126 582, 118 485 Z"
        fill="#E69013"
      />
      <path
        d="M144 483 C184 472, 234 494, 266 544 C222 558, 162 536, 144 483 Z"
        fill="#1F140D"
      />
      <circle cx="166" cy="505" r="16" fill="#FFFFFF" />

      {/* Olho direito (sombra cinza + íris laranja + pupila + brilho) */}
      <path
        d="M654 490 C602 462, 528 486, 484 554 C542 614, 646 590, 654 490 Z"
        fill="#D1D3D4"
      />
      <path
        d="M642 485 C594 462, 526 486, 484 552 C538 604, 634 582, 642 485 Z"
        fill="#E69013"
      />
      <path
        d="M616 483 C576 472, 526 494, 494 544 C538 558, 598 536, 616 483 Z"
        fill="#1F140D"
      />
      <circle cx="594" cy="505" r="16" fill="#FFFFFF" />
    </svg>
  );
}