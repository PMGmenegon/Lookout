import { useSyncExternalStore } from 'react';

/* Estado "animações de fundo pausadas", compartilhado entre a cena (canvas) e
   o botão da faixa de eventos (WCAG 2.2.2: pausar movimento automático). */

let paused = false;
const listeners = new Set<() => void>();

export function isMotionPaused() {
  return paused;
}

export function setMotionPaused(value: boolean) {
  if (value === paused) return;
  paused = value;
  listeners.forEach((l) => l());
}

export function subscribeMotion(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useMotionPaused() {
  return useSyncExternalStore(subscribeMotion, isMotionPaused, isMotionPaused);
}
