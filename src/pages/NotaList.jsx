import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import { useApi } from '../api.js';
import { Empty, ErrorNote, Loading, PageHead } from '../ui.jsx';
import { TabelNota } from './Dashboard.jsx';

const TAB = [['', 'Semua'], ['muat', 'Menunggu muat'], ['cek', 'Cek supir'], ['jalan', 'Di jalan'], ['selesai', 'Selesai'], ['gagal', 'Gagal'], ['batal', 'Batal']];

export default function NotaList() {
  const [sp, setSp] = useSearchParams(), [q, setQ] = useState(sp.get('q') ?? '');
  const { data: ref } = useApi('/ref');
  const { data, error, stale, reload } = useApi(`/notas?${sp}`, 8000);
  // Baca dari alamat terbaru, bukan dari render terakhir: pencarian yang tertunda tidak boleh menimpa saringan baru.
  const set = (patch) => {
    const n = new URLSearchParams(window.location.search);
    if (!('page' in patch)) n.delete('page');
    for (const [k, v] of Object.entries(patch)) if (v) n.set(k, v); else n.delete(k);
    setSp(n, { replace: true });
  };
  useEffect(() => {
    if (q === (sp.get('q') ?? '')) return undefined;
    const t = setTimeout(() => set({ q }), 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1, filtered = [...sp.keys()].some((k) => k !== 'page');
  return (
    <>
      <PageHead title="Nota & Pengiriman" sub="Cari nota dan lihat posisinya dari gudang sampai customer.">
        <Link to="/nota/baru" className="btn primary"><Plus size={19} aria-hidden="true" />Input nota</Link>
      </PageHead>
      <section className="panel">
        <div className="tabs" role="group" aria-label="Saring menurut status">
          {TAB.map(([k, label]) => <button type="button" key={k} aria-pressed={(sp.get('status') ?? '') === k} onClick={() => set({ status: k })}>{label}</button>)}
        </div>
        <div className="filters">
          <label className="search"><Search size={18} aria-hidden="true" /><span className="sr">Cari nomor nota atau customer</span><input type="search" placeholder="Cari nomor nota atau customer" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label><span className="sr">Tanggal nota</span><input type="date" value={sp.get('dari') ?? ''} onChange={(e) => set({ dari: e.target.value, sampai: e.target.value })} /></label>
          <label><span className="sr">Supir</span><select value={sp.get('supir') ?? ''} onChange={(e) => set({ supir: e.target.value })}><option value="">Semua supir</option>{ref?.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          <label className="check"><input type="checkbox" checked={sp.get('hari') === '1'} onChange={(e) => set({ hari: e.target.checked ? '1' : '' })} />Hari ini saja</label>
          {filtered && <button type="button" className="btn ghost" onClick={() => { setQ(''); setSp({}, { replace: true }); }}>Hapus saringan</button>}
        </div>
        {error && <ErrorNote error={error} retry={reload} />}
        {!data ? !error && <Loading /> : !data.rows.length ? (
          <Empty title={filtered ? 'Tidak ada nota yang cocok' : 'Belum ada nota'}>{filtered ? 'Ubah kata pencarian atau hapus saringan.' : 'Tekan Input nota untuk memasukkan nota pertama dari kasir.'}</Empty>
        ) : (
          <div className={stale ? 'is-stale' : ''}>
            <TabelNota rows={data.rows} withDate />
            <nav className="pager" aria-label="Halaman">
              <span>{(data.page - 1) * data.size + 1}–{(data.page - 1) * data.size + data.rows.length} dari {data.total} nota</span>
              <div>
                <button type="button" className="icon-btn" aria-label="Halaman sebelumnya" disabled={data.page <= 1} onClick={() => set({ page: String(data.page - 1) })}><ChevronLeft /></button>
                <span>{data.page} / {pages}</span>
                <button type="button" className="icon-btn" aria-label="Halaman berikutnya" disabled={data.page >= pages} onClick={() => set({ page: String(data.page + 1) })}><ChevronRight /></button>
              </div>
            </nav>
          </div>
        )}
      </section>
    </>
  );
}
