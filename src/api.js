import { useCallback, useEffect, useRef, useState } from 'react';

export async function api(url, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${url}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Tidak ada koneksi. Periksa internet lalu coba lagi.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && url !== '/login' && url !== '/me') window.dispatchEvent(new Event('sesi-habis'));
    throw Object.assign(new Error(data?.error ?? 'Server bermasalah. Coba lagi sebentar.'), { status: res.status });
  }
  return data;
}

// Data lama tetap tampil selama penyegaran supaya layar tidak berkedip.
export function useApi(url, poll = 0) {
  const [state, setState] = useState({ data: null, error: null, url: null });
  const latest = useRef(0);
  const load = useCallback(async () => {
    const id = ++latest.current;
    try {
      const data = await api(url);
      if (id === latest.current) setState({ data, error: null, url });
    } catch (error) {
      if (id === latest.current) setState((s) => ({ data: s.data, error, url }));
    }
  }, [url]);
  useEffect(() => {
    load();
    const refresh = () => { if (!document.hidden) load(); };
    const t = poll && setInterval(refresh, poll);
    if (poll) document.addEventListener('visibilitychange', refresh);
    return () => { latest.current++; clearInterval(t); document.removeEventListener('visibilitychange', refresh); };
  }, [load, poll]);
  return { ...state, stale: state.url !== url, reload: load };
}

// Jenis pergerakan stok.
export const JENIS = { awal: 'Stok awal', masuk: 'Barang masuk', keluar: 'Keluar untuk nota', kembali: 'Kembali dari nota', koreksi: 'Koreksi stok' };

const TZ = 'Asia/Jakarta';
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const tf = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const df = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
const lf = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
const isoF = new Intl.DateTimeFormat('en-CA', { timeZone: TZ });
export const angka = (n) => (n == null ? '–' : nf.format(n));
export const jam = (d) => tf.format(new Date(d));
export const tanggal = (d) => df.format(new Date(d));
const bf = new Intl.DateTimeFormat('id-ID', { month: 'short', year: 'numeric', timeZone: TZ });
export const bulan = (d) => bf.format(new Date(d));
export const tanggalPanjang = (d) => lf.format(d);
export const hariIni = (mundur = 0) => isoF.format(new Date(Date.now() - mundur * 864e5));
export const waktu = (d) => (isoF.format(new Date(d)) === hariIni() ? jam(d) : `${tanggal(d)}, ${jam(d)}`);
export function sapaan() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: TZ }).format(new Date()));
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
}
// Menerima "2,5" maupun "2.5" dari keyboard HP.
export const bacaAngka = (s) => {
  const t = String(s).trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
};
