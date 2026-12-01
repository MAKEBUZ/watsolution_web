import type { Express, Request, Response, NextFunction } from 'express';

// Keep the SPA policy aligned with client/nginx.conf. Bold is the only external
// executable integration; its checkout runs inside its own HTTPS frame.
export const contentSecurityPolicy =
  "default-src 'self'; script-src 'self' https://checkout.bold.co; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://basemaps.cartocdn.com https://*.basemaps.cartocdn.com https://tiles.basemaps.cartocdn.com; worker-src 'self' blob:; frame-src 'self' https://checkout.bold.co; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://checkout.bold.co; upgrade-insecure-requests";
export const permissionsPolicy = 'camera=(), microphone=(), geolocation=(), browsing-topics=()';

export function configureHttpSecurity(app: Express) {
  // Safari upgrades localhost assets to HTTPS when this directive is present.
  const localHttp = process.env.BACKEND_ENV === 'local';
  const policy = localHttp ? contentSecurityPolicy.replace('; upgrade-insecure-requests', '') : contentSecurityPolicy;
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Content-Security-Policy', policy);
    res.setHeader('Permissions-Policy', permissionsPolicy);
    // The HTTPS reverse proxy terminates TLS before forwarding to Node. Browsers ignore HSTS on HTTP.
    if (!localHttp) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });
}
