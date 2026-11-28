import { useState } from 'react';

/** Foco automático só no desktop: no celular abriria o teclado e esconderia a tela. */
export function useDesktopAutoFocus(): boolean {
  const [enabled] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  );
  return enabled;
}
