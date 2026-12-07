// Photos live in a private Supabase Storage bucket, one folder per household.
import { useEffect, useState } from 'react';
import { supabase } from '../supabase.js';
import { newId } from '../store.js';

const BUCKET = 'pup-photos';

/** Shrinks a photo to at most 1600px (JPEG) so uploads are quick on cell data. */
export async function shrink(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
    return { blob, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadPhoto(hid, file) {
  const { blob, w, h } = await shrink(file);
  const path = `${hid}/${newId()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error('Upload failed. Check your connection and try again.');
  return { path, w, h };
}

export const deletePhotoFile = (path) => path && supabase.storage.from(BUCKET).remove([path]).catch(() => {});

// Signed links last a day; kept in memory (and on this phone) so photos don't re-download.
const SKEY = 'pupplus.signed';
const signed = (() => {
  try {
    return JSON.parse(sessionStorage.getItem(SKEY) || '{}');
  } catch {
    return {};
  }
})();
const waiting = new Map();
let batch = null;

function request(path) {
  const hit = signed[path];
  if (hit && hit.exp > Date.now() + 60000) return Promise.resolve(hit.url);
  if (waiting.has(path)) return waiting.get(path).promise;
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  waiting.set(path, { promise, resolve });
  if (!batch)
    batch = setTimeout(async () => {
      const paths = [...waiting.keys()];
      const entries = [...waiting.values()];
      waiting.clear();
      batch = null;
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 86400);
      (data || []).forEach((d, i) => {
        if (d.signedUrl) signed[paths[i]] = { url: d.signedUrl, exp: Date.now() + 86400000 };
        entries[i].resolve(d.signedUrl || null);
      });
      try {
        sessionStorage.setItem(SKEY, JSON.stringify(signed));
      } catch {
        /* ignore */
      }
    }, 30);
  return promise;
}

export function usePhotoUrl(path) {
  const [url, setUrl] = useState(() => (path && signed[path] && signed[path].exp > Date.now() + 60000 ? signed[path].url : null));
  useEffect(() => {
    let live = true;
    if (path && supabase) request(path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [path]);
  return url;
}

export const signedUrl = (path) => request(path);
/** The photo file itself (for drawing into the timelapse video). */
export async function downloadPhoto(path) {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw error;
  return data;
}
