import type { LocationAccuracy } from '@/shared/model/address.model';
export const PASTO_CENTER: [number, number] = [1.2136, -77.2811];

export interface SubscriberLocation {
  id: number;
  demo?: boolean;
  locationAccuracy?: LocationAccuracy | null;
  fullName: string;
  subscriberNumber: string | null;
  addressId: number | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  pendingCount: number;
  paidCount: number;
  pendingAmount: number;
}

export function coordinates(latitude: unknown, longitude: unknown): [number, number] | null {
  if (latitude == null || longitude == null || latitude === '' || longitude === '') return null;
  const lat = Number(latitude);
  const lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? [lat, lng] : null;
}

export function paymentState(person: Pick<SubscriberLocation, 'pendingCount' | 'paidCount'>) {
  if (person.pendingCount > 0) return { key: 'pending', label: 'Facturas pendientes', color: '#dc2626' };
  if (person.paidCount > 0) return { key: 'paid', label: 'Facturas pagadas', color: '#15803d' };
  return { key: 'empty', label: 'Sin facturas vigentes', color: '#64748b' };
}

export function locationDescription(accuracy?: LocationAccuracy | null) {
  const labels: Record<LocationAccuracy, string> = {
    address: 'Dirección encontrada', manual: 'Ubicación seleccionada en el mapa',
    neighborhood: 'Ubicación aproximada del barrio; vivienda sin confirmar',
    street: 'Ubicación aproximada de la vía; vivienda sin confirmar',
    city: 'Referencia de la ciudad; vivienda sin confirmar',
  };
  return accuracy ? labels[accuracy] || 'Ubicación registrada' : 'Ubicación registrada';
}

export function confirmedLocation(p: { latitude?: unknown; longitude?: unknown; locationAccuracy?: string | null } | null | undefined) {
  return !!p && ['address', 'manual'].includes(p.locationAccuracy ?? '') && !!coordinates(p.latitude, p.longitude);
}
