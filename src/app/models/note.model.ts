export interface Note {
  id: string;
  title: string;
  body: string;
  /** Either a preset id from NOTE_COLORS (e.g. "yellow") or a custom "#rrggbb" hex value. */
  color: string;
  createdAt: number; // epoch ms
  updatedAt: number; // epoch ms
}

export function isCustomColor(color: string): boolean {
  return color.startsWith('#');
}

export const NOTE_COLORS = [
  { id: 'default', hex: '#ffffff' },
  { id: 'yellow', hex: '#ffd60a' },
  { id: 'pink', hex: '#ff375f' },
  { id: 'blue', hex: '#0a84ff' },
  { id: 'green', hex: '#30d158' },
  { id: 'purple', hex: '#bf5af2' },
  { id: 'orange', hex: '#ff9f0a' },
  { id: 'teal', hex: '#5ac8fa' },
  { id: 'gray', hex: '#8e8e93' },
];
