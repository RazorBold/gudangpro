import { Link } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useApi } from '../api.js';
import { useSaringan } from '../saring.js';
import { Empty, ErrorNote, Loading, PageHead, Pager } from '../ui.jsx';
import { TabelNota } from './Dashboard.jsx';

const TAB = [['', 'Semua'], ['muat', 'Menunggu muat'], ['cek', 'Cek supir'], ['jalan', 'Di jalan'], ['selesai', 'Selesai'], ['gagal', 'Gagal'], ['batal', 'Batal']];

export default function NotaList() {
  const { sp, set, q, setQ, hapus, aktif: filtered } = useSaringan();
  const { data: ref } = useApi('/ref');
  const { data, error, stale, reload } = useApi(`/notas?${sp}`, 8000);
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
          {filtered && <button type="button" className="btn ghost" onClick={hapus}>Hapus saringan</button>}
        </div>
        {error && <ErrorNote error={error} retry={reload} />}
        {!data ? !error && <Loading /> : !data.rows.length ? (
          <Empty title={filtered ? 'Tidak ada nota yang cocok' : 'Belum ada nota'}>{filtered ? 'Ubah kata pencarian atau hapus saringan.' : 'Tekan Input nota untuk memasukkan nota pertama dari kasir.'}</Empty>
        ) : (
          <div className={stale ? 'is-stale' : ''}>
            <TabelNota rows={data.rows} withDate />
            <Pager {...data} unit="nota" onPage={(page) => set({ page: String(page) })} />
          </div>
        )}
      </section>
    </>
  );
}
