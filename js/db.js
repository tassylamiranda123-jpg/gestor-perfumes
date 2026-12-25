/**
 * Dual-layer offline storage (IndexedDB primary + localStorage mirror)
 * and JSON Backup / Restore engine for Essência Gestor.
 */

import { generateId, getMonthKeyFromDate, getTodayISO } from './format.js';

const DB_NAME = 'EssenciaGestorDB';
const DB_VERSION = 1;
const STORE_NAME = 'app_store';
const DATA_KEY = 'store_data_v1';
const LS_KEY = 'essencia_gestor_data_v1';

export function createEmptyStore() {
  return {
    schemaVersion: 1,
    perfumes: [],
    raffles: [],
    meta: {
      lastBackupAt: null,
      updatedAt: null,
    },
  };
}

function openIndexedDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB open error'));
  });
}

async function readFromIndexedDB() {
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(DATA_KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

async function writeToIndexedDB(payload) {
  const db = await openIndexedDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(payload, DATA_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function readFromLocalStorage() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeToLocalStorage(payload) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors if IndexedDB handles storage
  }
}

function sanitizePerfume(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  if (!name) return null;

  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date.slice(0, 10))
    ? raw.date.slice(0, 10)
    : getTodayISO();

  const cost = Math.max(0, Number(raw.cost) || 0);
  const price = Math.max(0, Number(raw.price) || 0);
  const status = raw.status === 'sold' ? 'sold' : 'in_stock';

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('perf'),
    name,
    brand: String(raw.brand || '').trim(),
    date,
    cost: Math.round(cost * 100) / 100,
    price: Math.round(price * 100) / 100,
    status,
    createdAt: raw.createdAt || new Date().toISOString(),
    soldAt: status === 'sold' ? (raw.soldAt || new Date().toISOString()) : null,
  };
}

function sanitizeRaffle(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  if (!name) return null;

  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date.slice(0, 10))
    ? raw.date.slice(0, 10)
    : getTodayISO();

  const cost = Math.max(0, Number(raw.cost) || 0);
  const earned = Math.max(0, Number(raw.earned) || 0);
  const shipping = Math.max(0, Number(raw.shipping) || 0);

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId('rifa'),
    name,
    date,
    cost: Math.round(cost * 100) / 100,
    earned: Math.round(earned * 100) / 100,
    shipping: Math.round(shipping * 100) / 100,
    notes: String(raw.notes || '').trim(),
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function normalizeStore(raw) {
  const empty = createEmptyStore();
  if (!raw || typeof raw !== 'object') return empty;

  const perfumes = Array.isArray(raw.perfumes)
    ? raw.perfumes.map(sanitizePerfume).filter(Boolean)
    : [];

  const raffles = Array.isArray(raw.raffles)
    ? raw.raffles.map(sanitizeRaffle).filter(Boolean)
    : [];

  return {
    schemaVersion: 1,
    perfumes,
    raffles,
    meta: {
      lastBackupAt: raw.meta?.lastBackupAt || null,
      updatedAt: raw.meta?.updatedAt || null,
    },
  };
}

export async function loadStore() {
  let idbData = null;
  try {
    idbData = await readFromIndexedDB();
  } catch {
    idbData = null;
  }

  const lsData = readFromLocalStorage();

  // Choose whichever source exists and is more recent
  let chosen = idbData || lsData;
  if (idbData && lsData) {
    const idbTime = new Date(idbData.meta?.updatedAt || 0).getTime();
    const lsTime = new Date(lsData.meta?.updatedAt || 0).getTime();
    chosen = lsTime > idbTime ? lsData : idbData;
  }

  const normalized = normalizeStore(chosen);

  // Sync mirror if needed
  if (chosen) {
    writeToLocalStorage(normalized);
    writeToIndexedDB(normalized).catch(() => {});
  }

  return normalized;
}

export async function saveStore(store) {
  const payload = {
    ...store,
    schemaVersion: 1,
    meta: {
      ...store.meta,
      updatedAt: new Date().toISOString(),
    },
  };

  writeToLocalStorage(payload);
  try {
    await writeToIndexedDB(payload);
  } catch {
    // localStorage mirror already succeeded
  }
  return payload;
}

export function collectActiveMonths(perfumes, raffles) {
  const set = new Set();
  for (const p of perfumes) set.add(getMonthKeyFromDate(p.date));
  for (const r of raffles) set.add(getMonthKeyFromDate(r.date));
  return Array.from(set).sort().reverse();
}

/**
 * Exports all data (perfumes, months, raffles) to a dated .json file download.
 */
export function exportBackupJSON(store) {
  const exportedAt = new Date().toISOString();
  const months = collectActiveMonths(store.perfumes, store.raffles);

  const backupObject = {
    app: 'ClubeDaPerfumaria',
    schemaVersion: 1,
    exportedAt,
    summary: {
      perfumesCount: store.perfumes.length,
      rafflesCount: store.raffles.length,
      months,
    },
    data: {
      perfumes: store.perfumes,
      raffles: store.raffles,
    },
  };

  const jsonString = JSON.stringify(backupObject, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const dateStamp = getTodayISO();
  const filename = `clube-da-perfumaria-backup-${dateStamp}.json`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1500);

  return { filename, exportedAt };
}

/**
 * Validates and parses an uploaded JSON backup file before restoring.
 */
export function parseBackupJSON(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { valid: false, error: 'O arquivo selecionado não é um JSON válido.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Estrutura de backup inválida.' };
  }

  const container = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

  if (!Array.isArray(container.perfumes) && !Array.isArray(container.raffles)) {
    return {
      valid: false,
      error: 'Este arquivo não contém registros válidos de perfumes ou rifas do Clube da Perfumaria.',
    };
  }

  const perfumes = Array.isArray(container.perfumes)
    ? container.perfumes.map(sanitizePerfume).filter(Boolean)
    : [];

  const raffles = Array.isArray(container.raffles)
    ? container.raffles.map(sanitizeRaffle).filter(Boolean)
    : [];

  const months = collectActiveMonths(perfumes, raffles);

  return {
    valid: true,
    perfumes,
    raffles,
    months,
    exportedAt: parsed.exportedAt || null,
  };
}

/**
 * Creates realistic sample data for quick testing across current and previous month.
 */
export function createDemoData(year, monthIndex) {
  const ym = (y, mIdx, day) => `${y}-${String(mIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const prevDate = new Date(year, monthIndex - 1, 1);
  const py = prevDate.getFullYear();
  const pm = prevDate.getMonth();

  const perfumes = [
    {
      id: generateId('perf'),
      name: 'Sauvage Eau de Parfum',
      brand: 'Dior · 100ml',
      date: ym(year, monthIndex, 4),
      cost: 365.0,
      price: 590.0,
      status: 'sold',
      createdAt: new Date().toISOString(),
      soldAt: new Date().toISOString(),
    },
    {
      id: generateId('perf'),
      name: 'Good Girl Eau de Parfum',
      brand: 'Carolina Herrera · 80ml',
      date: ym(year, monthIndex, 9),
      cost: 320.0,
      price: 520.0,
      status: 'sold',
      createdAt: new Date().toISOString(),
      soldAt: new Date().toISOString(),
    },
    {
      id: generateId('perf'),
      name: '212 VIP Rosé',
      brand: 'Carolina Herrera · 80ml',
      date: ym(year, monthIndex, 14),
      cost: 295.0,
      price: 470.0,
      status: 'in_stock',
      createdAt: new Date().toISOString(),
      soldAt: null,
    },
    {
      id: generateId('perf'),
      name: 'La Vie Est Belle',
      brand: 'Lancôme · 100ml',
      date: ym(year, monthIndex, 18),
      cost: 340.0,
      price: 560.0,
      status: 'in_stock',
      createdAt: new Date().toISOString(),
      soldAt: null,
    },
    {
      id: generateId('perf'),
      name: 'Bleu de Chanel EDP',
      brand: 'Chanel · 100ml',
      date: ym(py, pm, 12),
      cost: 490.0,
      price: 760.0,
      status: 'sold',
      createdAt: new Date().toISOString(),
      soldAt: new Date().toISOString(),
    },
    {
      id: generateId('perf'),
      name: '1 Million Parfum',
      brand: 'Paco Rabanne · 100ml',
      date: ym(py, pm, 21),
      cost: 280.0,
      price: 450.0,
      status: 'sold',
      createdAt: new Date().toISOString(),
      soldAt: new Date().toISOString(),
    },
  ];

  const raffles = [
    {
      id: generateId('rifa'),
      name: '212 VIP Black 100ml',
      date: ym(year, monthIndex, 11),
      cost: 275.0,
      earned: 620.0,
      shipping: 34.5,
      notes: '@camila.santos · Enviado via Sedex',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId('rifa'),
      name: 'Scandal Eau de Parfum 80ml',
      date: ym(year, monthIndex, 20),
      cost: 310.0,
      earned: 680.0,
      shipping: 29.0,
      notes: '@rafael.mendes · Retirada/Motoboy',
      createdAt: new Date().toISOString(),
    },
    {
      id: generateId('rifa'),
      name: 'Invictus Victory 100ml',
      date: ym(py, pm, 26),
      cost: 290.0,
      earned: 600.0,
      shipping: 32.0,
      notes: '@juliana.lima · PAC Correios',
      createdAt: new Date().toISOString(),
    },
  ];

  return { perfumes, raffles };
}
