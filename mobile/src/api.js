import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

// On the web build (served from the same server at /app) the API is same-origin.
// On Android / iOS it talks to the live server configured in app.json → extra.apiUrl.
const NATIVE_API = (Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.apiUrl) || 'https://www.anishafinancialservices.com';
export const BASE = Platform.OS === 'web' ? '' : NATIVE_API;

let token = null;
export async function loadToken(kind) { token = await AsyncStorage.getItem('tok_' + kind); return token; }
export async function saveToken(kind, t) { token = t; if (t) await AsyncStorage.setItem('tok_' + kind, t); else await AsyncStorage.removeItem('tok_' + kind); }
let currentKind = 'customer';
export function setKind(k) { currentKind = k; }

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(BASE + '/api' + path, { method, headers, body: payload });
  const nt = r.headers.get('X-Refresh-Token');
  if (nt) await saveToken(currentKind, nt);
  let data = {};
  try { data = await r.json(); } catch (e) { /* empty */ }
  if (!r.ok) { const e = new Error(data.error || 'Network error'); e.status = r.status; throw e; }
  return data;
}

// Upload a picked file (expo-image-picker / document-picker asset)
export async function upload(path, asset, fields = {}) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  const name = asset.fileName || asset.name || ('upload.' + ((asset.mimeType || '').includes('pdf') ? 'pdf' : 'jpg'));
  const type = asset.mimeType || (name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  if (Platform.OS === 'web') {
    const blob = asset.file || await (await fetch(asset.uri)).blob();
    fd.append('file', blob, name);
  } else {
    // Expo's fetch needs a real file object (expo-file-system File), not {uri, name, type}
    const { File } = require('expo-file-system');
    fd.append('file', new File(asset.uri));
  }
  return api(path, { method: 'POST', form: fd });
}

export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const fdate = (d, time) => {
  if (!d) return '';
  const x = d instanceof Date ? d : new Date(String(d).replace(' ', 'T'));
  if (isNaN(x)) return String(d);
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${x.getDate()} ${M[x.getMonth()]}` + (time ? `, ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}` : ` ${x.getFullYear()}`);
};

// Opens a private document in the phone's browser / PDF viewer through a 5-minute signed link.
export async function openDocument(id) {
  const { Linking } = require('react-native');
  const r = await api(`/documents/${id}/link`);
  const url = (BASE || (typeof window !== 'undefined' ? window.location.origin : '')) + r.url;
  if (typeof window !== 'undefined' && window.open && !BASE) { window.open(url, '_blank'); return; }
  await Linking.openURL(url);
}

export async function openLeadDocument(id) {
  const { Linking } = require('react-native');
  const r = await api(`/documents/lead/${id}/link`);
  const url = (BASE || (typeof window !== 'undefined' ? window.location.origin : '')) + r.url;
  if (typeof window !== 'undefined' && window.open && !BASE) { window.open(url, '_blank'); return; }
  await Linking.openURL(url);
}
