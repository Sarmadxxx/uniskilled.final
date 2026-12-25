// Who an email comes from. UniSkilled is the default; a university deployment overrides only what differs.
export type Brand = {
  id: string; name: string; senderName: string; from: string; replyTo: string; site: string;
  logo: string; logoOnDark: string; logoAlt: string; logoW: number; logoH: number;
  navy: string; action: string; accent: string;
  tagline: string; legal: string; poweredBy?: string; assets?: string; scenes?: Record<string, string>; welcomeLine?: string;
};
export const UNISKILLED: Brand = {
  id: 'uniskilled', name: 'UniSkilled', senderName: 'UniSkilled', from: 'info@uniskilled.com', replyTo: 'info@uniskilled.com',
  site: 'https://uniskilled.com', logo: 'https://uniskilled.com/uniskilled-logo-sm.png', logoOnDark: 'https://uniskilled.com/uniskilled-logo-white-sm.png',
  logoAlt: 'UniSkilled', logoW: 145, logoH: 36,
  navy: '#0f2460', action: '#1457d6', accent: '#28a9e0',
  tagline: 'Study Campus and online tutoring',
  legal: 'UNISKILLED LTD, registered in England and Wales, company number 17574736. Registered office: 65 London Wall, London EC2M 5TU, United Kingdom.',
};
/** Safe override: unknown or empty values keep the UniSkilled default; colours must be #rrggbb, addresses must be https or a plain email. */
export function brandFor(o: Partial<Brand> | null | undefined): Brand {
  const b: any = { ...UNISKILLED };
  for (const [k, v] of Object.entries(o || {})) {
    if (v === undefined || v === null || v === '') continue;
    if (['navy', 'action', 'accent'].includes(k) && !/^#[0-9a-f]{6}$/i.test(String(v))) continue;
    if (['site', 'logo', 'logoOnDark', 'assets'].includes(k) && !/^https:\/\//.test(String(v))) continue;
    if (['from', 'replyTo'].includes(k) && !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(String(v))) continue;
    b[k] = v;
  }
  return b;
}
