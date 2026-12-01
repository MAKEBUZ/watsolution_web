/** @jsxImportSource react */
import { useEffect } from 'react';
import { Map, MapMarker, MarkerContent, MarkerPopup, MapRoute, useMap } from './map';
export interface MapStop {
  id: number;
  name: string;
  address?: string;
  accuracyLabel?: string;
  longitude: number;
  latitude: number;
}
export interface RouteMapProps {
  stops: MapStop[];
  line: [number, number][];
  onError?: (message: string) => void;
}
function Viewport({ stops, line, onError }: RouteMapProps) {
  const { map, isLoaded } = useMap();
  useEffect(() => {
    if (!map) return;
    const failed = () => onError?.('No se pudo cargar una capa del mapa. Comprueba tu conexión.');
    map.on('error', failed);
    return () => {
      map.off('error', failed);
    };
  }, [map, onError]);
  useEffect(() => {
    if (!map || !isLoaded) return;
    const points = line.length ? line : stops.map(s => [s.longitude, s.latitude]);
    if (!points.length) return;
    const bounds = points.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
    map.fitBounds(
      [
        [bounds[0], bounds[1]],
        [bounds[2], bounds[3]],
      ],
      { padding: 65, maxZoom: 16, duration: 500 },
    );
  }, [map, isLoaded, stops, line]);
  return (
    <div className="map-tools">
      <button aria-label="Acercar mapa" onClick={() => map?.zoomIn()}>
        +
      </button>
      <button aria-label="Alejar mapa" onClick={() => map?.zoomOut()}>
        −
      </button>
    </div>
  );
}
export function RouteMap(props: RouteMapProps) {
  const groups = new globalThis.Map<string, MapStop[]>();
  props.stops.forEach(p => { const key = `${p.latitude},${p.longitude}`; groups.set(key, [...(groups.get(key) ?? []), p]); });
  return (
    <Map className="ws-map-cn" center={[-74.1, 4.6]} zoom={7} theme="light">
      <Viewport {...props} />
      {Array.from(groups.values()).map((group, index) => (
        <MapMarker key={group[0].id} longitude={group[0].longitude} latitude={group[0].latitude}>
          <MarkerContent>
            <button className="house-marker" aria-label={group.length > 1 ? `${group.length} suscriptores` : group[0].name}>
              {group.length > 1 ? `${group.length}` : index + 1}
            </button>
          </MarkerContent>
          <MarkerPopup>
            <div className="house-popup" style={{ maxHeight: 280, overflowY: 'auto' }}>
              {group.length > 1 && <strong>{group.length} suscriptores comparten esta referencia</strong>}
              {group.map(p => <section key={p.id}><strong>{p.name}</strong><p>{p.address}</p><p>{p.accuracyLabel}</p></section>)}
            </div>
          </MarkerPopup>
        </MapMarker>
      ))}
      {props.line.length > 1 && <MapRoute coordinates={props.line} color="#176b61" width={5} />}
    </Map>
  );
}
