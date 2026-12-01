import axios from 'axios';
let pending: Promise<any> | undefined;
let denied = false;
export const GOOGLE_MAP_FAILURE = 'watsolution:google-map-failure';
export function loadGoogleMaps(): Promise<any> {
  if (denied) return Promise.reject(new Error('Google Maps rechazó la llave de prueba.'));
  if (pending) return pending;
  pending = (async () => {
    const { data } = await axios.get('/api/admin/maps-config');
    if (!data.googleMapsKey) throw new Error('Google Maps no está configurado.');
    const win = window as any;
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return; settled = true; clearTimeout(timer);
        error ? reject(error) : resolve();
      };
      const timer = setTimeout(() => finish(new Error('Google Maps no respondió.')), 15000);
      win.gm_authFailure = () => {
        denied = true;
        window.dispatchEvent(new Event(GOOGLE_MAP_FAILURE));
        finish(new Error('Google rechazó la configuración. Revisa la facturación y los permisos de la llave.'));
      };
      win.wsGoogleMapsReady = () => finish();
      const script = document.createElement('script');
      const url = new URL('https://maps.googleapis.com/maps/api/js');
      url.search = new URLSearchParams({ key: data.googleMapsKey, loading: 'async', callback: 'wsGoogleMapsReady', v: 'weekly', language: 'es', region: 'CO' }).toString();
      script.src = url.toString(); script.async = true;
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      script.onerror = () => finish(new Error('No se pudo conectar con Google Maps.'));
      document.head.appendChild(script);
    });
    await Promise.all([win.google.maps.importLibrary('maps'), win.google.maps.importLibrary('marker')]);
    return win.google.maps;
  })();
  return pending;
}
