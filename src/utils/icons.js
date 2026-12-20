import { createIcons, icons } from 'lucide';

export function hydrateIcons(root = document) {
  createIcons({
    icons,
    attrs: {
      'stroke-width': '1.8'
    }
  });
}
