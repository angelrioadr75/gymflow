export type WeightUnit = 'kg' | 'lb';
export const KG_TO_LB = 2.2046226218;
export function fromKg(valueKg: number, unit: WeightUnit): number {
  return unit === 'lb' ? valueKg * KG_TO_LB : valueKg;
}
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? value / KG_TO_LB : value;
}
export function formatWeight(valueKg: number, unit: WeightUnit, maximumFractionDigits = 2): string {
  return `${fromKg(valueKg, unit).toLocaleString('es-ES', { maximumFractionDigits })} ${unit}`;
}
export function inputWeight(valueKg: number, unit: WeightUnit): string {
  const value = fromKg(valueKg, unit);
  return Number(value.toFixed(2)).toString();
}
