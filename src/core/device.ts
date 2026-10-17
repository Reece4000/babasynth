// Phones and tablets get a lighter setup: their audio thread has far less
// headroom than a laptop's, and every millisecond the canvas spends is shared.
// Add ?light to the URL to try it on a computer.
export const LIGHT =
  typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('light'));
