import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Saringan yang disimpan di alamat halaman, dengan pencarian yang menunggu 300 ms setelah berhenti mengetik. */
export function useSaringan() {
  const [sp, setSp] = useSearchParams(), dariAlamat = sp.get('q') ?? '', [q, setQ] = useState(dariAlamat);
  // Baca dari alamat terbaru, bukan dari render terakhir: pencarian yang tertunda tidak boleh menimpa saringan baru.
  const set = (patch) => {
    const n = new URLSearchParams(window.location.search);
    if (!('page' in patch)) n.delete('page');
    for (const [k, v] of Object.entries(patch)) if (v) n.set(k, v); else n.delete(k);
    setSp(n, { replace: true });
  };
  useEffect(() => {
    if (q === dariAlamat) return undefined;
    const t = setTimeout(() => set({ q }), 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const hapus = () => { setQ(''); setSp({}, { replace: true }); };
  return { sp, set, q, setQ, hapus, aktif: [...sp.keys()].some((k) => k !== 'page') };
}
