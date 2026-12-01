export type LocationAccuracy = 'address' | 'street' | 'neighborhood' | 'city' | 'manual';

export interface IAddress {
  countryCode?: string;
  country?: string;
  stateCode?: string;
  state?: string;
  locationAccuracy?: LocationAccuracy | null;
  id?: number;
  neighborhood?: string;
  street?: string | null;
  houseNumber?: string | null;
  city?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export class Address implements IAddress {
  countryCode?: string;
  country?: string;
  stateCode?: string;
  state?: string;
  locationAccuracy?: LocationAccuracy | null;

  constructor(
    public id?: number,
    public neighborhood?: string,
    public street?: string | null,
    public houseNumber?: string | null,
    public city?: string,
    public latitude?: number | null,
    public longitude?: number | null,
  ) {}
}
