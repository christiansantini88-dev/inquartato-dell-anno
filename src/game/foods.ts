import type { FoodDef } from './types';

export const FAT_FOODS: readonly FoodDef[] = [
  { id: 'lasagna', name: 'Lasagna', coefficient: 15, group: 'fat', fill: '#e23b3b', accent: '#f0b429' },
  { id: 'torta', name: 'Torta', coefficient: 10, group: 'fat', fill: '#ff8cbc', accent: '#fff6e8' },
  { id: 'pizza', name: 'Pizza', coefficient: 5, group: 'fat', fill: '#f0b429', accent: '#e23b3b' },
  { id: 'ciambella', name: 'Ciambella', coefficient: 3, group: 'fat', fill: '#ff4f93', accent: '#f0b2c8' },
  { id: 'patatine', name: 'Patatine', coefficient: 1, group: 'fat', fill: '#ffd84a', accent: '#e23b3b' },
];

export const HEALTHY_FOODS: readonly FoodDef[] = [
  { id: 'insalata', name: 'Insalata', coefficient: -10, group: 'healthy', fill: '#37d15c', accent: '#f0d7b0' },
  { id: 'broccoli', name: 'Broccoli', coefficient: -8, group: 'healthy', fill: '#1f7a38', accent: '#37d15c' },
  { id: 'mela', name: 'Mela', coefficient: -6, group: 'healthy', fill: '#e23b3b', accent: '#37d15c' },
];

export const FOODS: readonly FoodDef[] = [...FAT_FOODS, ...HEALTHY_FOODS];

export function pickFood(healthyChance: number, random: () => number = Math.random): FoodDef {
  const chance = Math.min(1, Math.max(0, healthyChance));
  const pool = random() < chance ? HEALTHY_FOODS : FAT_FOODS;
  const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
  return pool[index]!;
}
