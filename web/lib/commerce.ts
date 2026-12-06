export interface Brand {
  id: string;
  name: string;
  name_ar?: string | null;
  _count?: { products: number };
}
export interface DeliveryZone {
  name: string;
  cities: string[];
  fee: number;
}
export interface DeliveryMethod {
  id: string;
  name: string;
  name_ar?: string | null;
  enabled: boolean;
  fee: number | string;
  minDays: number;
  maxDays: number;
  freeAbove: number | string | null;
  zones: DeliveryZone[];
}
export interface CommerceSettings {
  delivery: DeliveryMethod[];
  payments: { codEnabled: boolean; cardEnabled: boolean; cardReady: boolean };
  paymentMethods: string[];
}
export function deliveryFee(
  method: DeliveryMethod,
  subtotal: number,
  city = '',
) {
  if (method.freeAbove !== null && subtotal >= Number(method.freeAbove))
    return 0;
  const normalize = (value: string) =>
    value.trim().normalize('NFKC').toLocaleLowerCase('fr');
  const zone = method.zones.find((zone) =>
    zone.cities.some((value) => normalize(value) === normalize(city)),
  );
  return zone ? Number(zone.fee) : Number(method.fee);
}
