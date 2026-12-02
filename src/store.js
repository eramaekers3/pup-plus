// Shared, local-first data for one pup.
//
// Every change is saved on this phone right away (so logging is instant and works offline), then
// pushed to Supabase. The other phone in the household hears about it live (Realtime) and pulls it.
// If the same record changed on both phones, the newer edit wins.

import { useSyncExternalStore } from 'react';
import { supabase } from './supabase.js';

const KEY = 'pupplus.data.v1';

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.records) return { hid: raw.hid, records: raw.records, dirty: new Set(raw.dirty || []), lastPull: raw.lastPull || null };
  } catch {
    /* storage unavailable */
  }
  return { hid: null, records: {}, dirty: new Set(), lastPull: null };
}

let db = load();
let version = 0;
const listeners = new Set();
const cache = new Map();
let me = null; // { id, name }

let persistTimer = null;
function persist() {
  if (persistTimer) return;
  persistTimer = setTimeout(flushPersist, 200);
}
function flushPersist() {
  clearTimeout(persistTimer);
  persistTimer = null;
  try {
    localStorage.setItem(KEY, JSON.stringify({ hid: db.hid, records: db.records, dirty: [...db.dirty], lastPull: db.lastPull }));
  } catch {
    /* full or blocked */
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPersist);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPersist();
    else syncSoon(50);
  });
}

function emit(kinds) {
  version++;
  if (kinds) kinds.forEach((k) => cache.delete(k));
  else cache.clear();
  listeners.forEach((l) => l());
}
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getVersion = () => version;

/* ---------- Reading ---------- */

export function list(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const out = [];
  for (const r of Object.values(db.records)) if (r.kind === kind && !r.deleted) out.push(r.data);
  cache.set(kind, out);
  return out;
}
export const get = (id) => {
  const r = db.records[id];
  return r && !r.deleted ? r.data : undefined;
};
export function useKind(kind) {
  useSyncExternalStore(subscribe, getVersion);
  return list(kind);
}
export function useRecord(id) {
  useSyncExternalStore(subscribe, getVersion);
  return get(id);
}
export const useVersion = () => useSyncExternalStore(subscribe, getVersion);

/* ---------- Writing ---------- */

export const newId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

function write(kind, data, kinds) {
  const id = data.id || newId();
  const prev = db.records[id];
  kinds.add(kind);
  if (prev) kinds.add(prev.kind);
  const stamp = prev ? {} : { by: me && me.id, created: new Date().toISOString() };
  db.records[id] = { id, kind, data: { ...stamp, ...data, id }, updated_at: new Date().toISOString(), deleted: false };
  db.dirty.add(id);
  return db.records[id].data;
}

/** Saves a record (new or changed). New records remember who made them (`by`). */
export function put(kind, data) {
  const kinds = new Set();
  const out = write(kind, data, kinds);
  persist();
  emit(kinds);
  syncSoon();
  return out;
}
export function patch(id, changes) {
  const r = db.records[id];
  if (!r || r.deleted) return;
  return put(r.kind, { ...r.data, ...changes });
}
export function remove(id) {
  const r = db.records[id];
  if (!r) return;
  db.records[id] = { ...r, deleted: true, updated_at: new Date().toISOString() };
  db.dirty.add(id);
  persist();
  emit([r.kind]);
  syncSoon();
}
/** Brings back a record removed a moment ago (Undo). */
export function restore(id) {
  const r = db.records[id];
  if (!r) return;
  db.records[id] = { ...r, deleted: false, updated_at: new Date().toISOString() };
  db.dirty.add(id);
  persist();
  emit([r.kind]);
  syncSoon();
}

/* ---------- Sync ---------- */

const statusListeners = new Set();
let status = 'idle'; // idle | syncing | error | offline
function setStatus(s) {
  if (s === status) return;
  status = s;
  statusListeners.forEach((l) => l());
}
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      statusListeners.add(l);
      return () => statusListeners.delete(l);
    },
    () => status
  );

let timer = null;
let running = false;
let again = false;
export function syncSoon(ms = 400) {
  clearTimeout(timer);
  timer = setTimeout(sync, ms);
}

async function sync() {
  if (!supabase || !db.hid || !me) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  setStatus('syncing');
  try {
    // 1. Push local changes.
    const ids = [...db.dirty];
    if (ids.length) {
      const rows = ids
        .map((id) => db.records[id])
        .filter(Boolean)
        .map((r) => ({ id: r.id, household_id: db.hid, kind: r.kind, data: r.data, updated_at: r.updated_at, deleted: !!r.deleted }));
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await supabase.from('pup_records').upsert(rows.slice(i, i + 200), { onConflict: 'id' });
        if (error) throw error;
      }
      // Only clear what didn't change again while we were pushing.
      rows.forEach((row) => {
        const cur = db.records[row.id];
        if (cur && cur.updated_at === row.updated_at) db.dirty.delete(row.id);
      });
    }
    // 2. Pull everything new from the server (a little overlap so nothing slips between clocks).
    let from = db.lastPull;
    let changed = new Set();
    for (;;) {
      let q = supabase.from('pup_records').select('id,kind,data,updated_at,deleted,synced_at').eq('household_id', db.hid).order('synced_at').limit(1000);
      if (from) q = q.gt('synced_at', from);
      const { data, error } = await q;
      if (error) throw error;
      for (const row of data) {
        const local = db.records[row.id];
        if (!local || (!db.dirty.has(row.id) && row.updated_at >= local.updated_at) || row.updated_at > local.updated_at) {
          db.records[row.id] = { id: row.id, kind: row.kind, data: row.data, updated_at: row.updated_at, deleted: row.deleted };
          db.dirty.delete(row.id);
          changed.add(row.kind);
          if (local) changed.add(local.kind);
        }
        from = row.synced_at;
      }
      if (data.length < 1000) break;
    }
    if (from) db.lastPull = new Date(new Date(from).getTime() - 2000).toISOString();
    persist();
    if (changed.size) emit(changed);
    setStatus(navigator.onLine === false ? 'offline' : 'idle');
  } catch (e) {
    console.warn('sync failed', e);
    setStatus(navigator.onLine === false ? 'offline' : 'error');
    clearTimeout(timer);
    timer = setTimeout(sync, 15000);
  } finally {
    running = false;
    if (again) {
      again = false;
      syncSoon(100);
    }
  }
}

let channel = null;
/** Points the store at a household and the signed-in person. Starts live updates. */
export function startSync(hid, person) {
  me = person;
  if (db.hid !== hid) {
    db = { hid, records: {}, dirty: new Set(), lastPull: null };
    persist();
    emit();
  }
  if (channel) supabase.removeChannel(channel);
  channel = supabase
    .channel(`pup-${hid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pup_records', filter: `household_id=eq.${hid}` }, () => syncSoon(150))
    .subscribe();
  syncSoon(10);
  clearInterval(startSync.poll);
  startSync.poll = setInterval(() => document.visibilityState === 'visible' && syncSoon(10), 60000);
}

export function stopSync() {
  if (channel && supabase) supabase.removeChannel(channel);
  channel = null;
  clearInterval(startSync.poll);
  me = null;
}

/** Forget this phone's copy (on sign out). The data stays in the cloud. */
export function clearLocal() {
  db = { hid: null, records: {}, dirty: new Set(), lastPull: null };
  flushPersist();
  emit();
}

export const myId = () => me && me.id;
export const hasUnsynced = () => db.dirty.size > 0;

/** True once this phone has pulled from the server at least once (so seeding never races the other phone). */
export const hasPulled = () => !!db.lastPull;
/** A record with this id exists on this phone, even if it was deleted. */
export const everExisted = (id) => !!db.records[id];

/** A stable uuid made from text, so both phones create the same starter records. */
export function stableId(text) {
  const h = (seed) => {
    let a = 0xdeadbeef ^ seed;
    let b = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
  };
  const hex = h(1) + h(2);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
