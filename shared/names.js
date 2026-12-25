// A name that is safe to show: no strange invisible signs, and not too long.
export const NAME_LENGTH = 12;
export function cleanName(name) {
  if (typeof name !== 'string') return '';
  const text = name.slice(0, 200).replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, NAME_LENGTH).join('').trim();
}
