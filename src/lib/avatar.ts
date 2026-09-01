/**
 * Gradientes de orbe por contacto. No son fotos reales — el canvas de diseño no
 * puede cargar imagenes externas — pero cumplen el mismo trabajo: reconocer a
 * alguien de un vistazo sin leer el nombre. Deliberadamente NINGUNO usa el hue
 * de marca (azul/indigo), que queda reservado para el resaltador.
 */
const AVATAR_GRADIENTS = [
  ["#e8b4b8", "#c97b7f"], // rosa polvo
  ["#b8c9a8", "#8fa377"], // salvia
  ["#e0b94f", "#c79a2e"], // ocre
  ["#a8b4c4", "#7c8ca3"], // pizarra
  ["#e0956b", "#c4713f"], // terracota
  ["#c7b8d9", "#a692c2"], // lavanda
  ["#8fbfb5", "#5f9089"] // verde azulado
] as const;

/** Hash simple y determinista: el mismo id siempre cae en el mismo gradiente. */
function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function avatarGradient(seed: string): string {
  const [from, to] = AVATAR_GRADIENTS[hashString(seed) % AVATAR_GRADIENTS.length];
  return `linear-gradient(135deg, ${from}, ${to})`;
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
