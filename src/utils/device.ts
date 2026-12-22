/** Fokus otomatis hanya untuk laptop + scanner USB; di HP itu membuka keyboard. */
export function focusForScanner(input: HTMLInputElement | null): void {
  if (window.matchMedia('(pointer: coarse)').matches) return;
  input?.focus({ preventScroll: true });
}

/** Di layar kecil hasil scan ditaruh paling atas, jadi gulir ke sana. */
export function showResultOnMobile(): void {
  if (window.matchMedia('(max-width: 1023px)').matches) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
