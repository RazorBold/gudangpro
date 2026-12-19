import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { angka, hariIni, JENIS, useApi, waktu } from '../api.js';
import { useSaringan } from '../saring.js';
import { Empty, ErrorNote, Loading, PageHead, Pager } from '../ui.jsx';

const TAB = [['', 'Semua'], ['keluar', 'Keluar'], ['masuk', 'Masuk'], ['kembali', 'Kembali'], ['koreksi', 'Koreksi']];

export default function Riwayat() {
  const { sp, set, q, setQ, hapus, aktif } = useSaringan();
  const { data, error, stale, reload } = useApi(`/riwayat?${sp}`, 8000);
  const dari = sp.get('dari') ?? '', sampai = sp.get('sampai') ?? '';
  return (
    <>
      <PageHead title="Riwayat Barang" sub="Kapan barang keluar atau masuk, berapa banyak, dan siapa pembelinya." />
      <section className="panel">
        <div className="tabs" role="group" aria-label="Saring menurut jenis">
          {TAB.map(([k, label]) => <button type="button" key={k} aria-pressed={(sp.get('jenis') ?? '') === k} onClick={() => set({ jenis: k })}>{label}</button>)}
        </div>
        <div className="filters bawah">
          <label className="search"><span>Cari</span><Search size={18} aria-hidden="true" /><input type="search" maxLength={200} placeholder="Barang, pembeli, atau supplier" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label><span>Dari tanggal</span><input type="date" value={dari} max={sampai || hariIni()} onChange={(e) => set({ dari: e.target.value })} /></label>
          <label><span>Sampai tanggal</span><input type="date" value={sampai} min={dari} max={hariIni()} onChange={(e) => set({ sampai: e.target.value })} /></label>
          {aktif && <button type="button" className="btn ghost" onClick={hapus}>Hapus saringan</button>}
        </div>
        {error && <ErrorNote error={error} retry={reload} />}
        {!data ? !error && <Loading rows={8} /> : !data.rows.length ? (
          <Empty title={aktif ? 'Tidak ada riwayat yang cocok' : 'Belum ada barang keluar masuk'}>{aktif ? 'Ubah kata pencarian atau hapus saringan.' : 'Catatan muncul otomatis saat barang keluar atau masuk.'}</Empty>
        ) : (
          <div className={stale ? 'is-stale' : ''}>
            <table className="table riwayat-barang">
              <thead><tr><th>Barang</th><th className="r">Jumlah</th><th>Waktu</th><th>Pembeli atau supplier</th><th>Keterangan</th></tr></thead>
              <tbody>{data.rows.map((m) => (
                <tr key={m.id}>
                  <td className="main-cell"><strong>{m.name}</strong></td>
                  <td className={`r tebal jumlah-sel ${m.qty < 0 ? 't-red' : 't-green'}`}>{m.qty > 0 ? '+' : '−'}{angka(Math.abs(m.qty))} {m.unit}</td>
                  <td className="waktu-sel" data-label="Waktu">{waktu(m.created_at)}</td>
                  <td data-label={m.kind === 'masuk' ? 'Supplier' : 'Pembeli'}>{m.customer ?? (m.kind === 'masuk' ? m.note : '–')}</td>
                  <td data-label="Keterangan"><span>{JENIS[m.kind]}{m.nota_id ? <> <Link to={`/nota/${m.nota_id}`}>{m.note}</Link></> : m.kind === 'koreksi' && `, ${m.note}`}</span></td>
                </tr>
              ))}</tbody>
            </table>
            <Pager {...data} unit="catatan" onPage={(page) => set({ page: String(page) })} />
          </div>
        )}
      </section>
    </>
  );
}
