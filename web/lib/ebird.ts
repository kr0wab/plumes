export interface EBirdObservation {
  speciesCode: string;
  comName: string;
  sciName: string;
  obsDt: string;
  howMany?: number;
  lat: number;
  lng: number;
  locName: string;
  subId: string;
  imageUrl?: string | null;
  /** eBird exotic-species tag: N=Naturalized, P=Provisional, X=Escapee. */
  exoticCategory?: "N" | "P" | "X" | null;
}

export async function fetchNearbyNotable(
  lat: number,
  lon: number,
): Promise<EBirdObservation[]> {
  const res = await fetch(`/api/ebird/nearby?lat=${lat}&lon=${lon}`);
  if (!res.ok) return [];
  return res.json();
}
