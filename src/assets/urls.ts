/** Resolve authored public URLs beneath Vite's deployment base without changing asset IDs. */
export function assetUrl(url:string):string {
  if (!/^\/(assets|models|optimized|decoders)\//.test(url)) return url;
  return import.meta.env.BASE_URL + url.slice(1);
}

export function fetchAsset(url:string):Promise<Response> { return fetch(assetUrl(url)); }
