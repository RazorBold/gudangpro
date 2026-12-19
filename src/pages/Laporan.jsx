import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { angka, bulan, hariIni, tanggal, useApi } from '../api.js';
import { Empty, ErrorNote, Loading, PageHead } from '../ui.jsx';

const SERI = [['selesai', 'Selesai'], ['selisih', 'Ada selisih'], ['gagal', 'Gagal antar'], ['proses', 'Masih berjalan']];

const RINGKAS = 8;

// Daftar panjang dibuka hanya kalau diminta.
function Terlipat({ rows, kepala, baris }) {
  const [semua, setSemua] = useState(false);
  return (
    <>
      <div className="scroll"><table className="table jumlah"><thead><tr>{kepala}</tr></thead><tbody>{(semua ? rows : rows.slice(0, RINGKAS)).map(baris)}</tbody></table></div>
      {rows.length > RINGKAS && <button type="button" className="btn small lipat" aria-expanded={semua} onClick={() => setSemua(!semua)}>{semua ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${rows.length})`}</button>}
    </>
  );
}

export default function Laporan() {
  const [r, setR] = useState({ dari: hariIni(6), sampai: hariIni() });
  const url = `?dari=${r.dari}&sampai=${r.sampai}`, { data, error, stale, reload } = useApi(`/laporan${url}`);
  const jumlah = (d) => SERI.reduce((a, [k]) => a + d[k], 0), max = data ? Math.max(1, ...data.days.map(jumlah)) : 1;
  return (
    <>
      <PageHead title="Laporan" sub="Ringkasan pengiriman dan pergerakan stok.">
        <a className="btn primary" href={`/api/laporan.csv${url}`} download><Download size={18} aria-hidden="true" />Unduh untuk Excel</a>
      </PageHead>
      <div className="filters lepas">
        <label>Dari<input type="date" value={r.dari} max={r.sampai} onChange={(e) => e.target.value && setR({ ...r, dari: e.target.value })} /></label>
        <label>Sampai<input type="date" value={r.sampai} min={r.dari} onChange={(e) => e.target.value && setR({ ...r, sampai: e.target.value })} /></label>
        {[[6, '7 hari'], [29, '30 hari'], [364, '1 tahun']].map(([n, t]) => <button type="button" key={n} className="btn" aria-pressed={r.dari === hariIni(n) && r.sampai === hariIni()} onClick={() => setR({ dari: hariIni(n), sampai: hariIni() })}>{t}</button>)}
      </div>
      {error && <ErrorNote error={error} retry={reload} />}
      {!data ? !error && <Loading rows={8} /> : !data.days.length ? <section className="panel"><Empty title="Tidak ada nota pada rentang ini">Pilih tanggal lain.</Empty></section> : (
        <div className={stale ? 'is-stale' : ''}>
          <section className="panel">
            <div className="panel-head"><h2>{data.days[0].tgl.length === 7 ? 'Nota per bulan' : 'Nota per hari'}</h2><ul className="legenda">{SERI.map(([k, t]) => <li key={k}><i className={k} />{t}</li>)}</ul></div>
            <ul className="harian">
              {data.days.map((d) => (
                <li key={d.tgl}><span>{d.tgl.length === 7 ? bulan(d.tgl) : tanggal(d.tgl)}</span>
                  <div className="bar" role="img" aria-label={SERI.map(([k, t]) => `${t} ${d[k]}`).join(', ')} style={{ '--w': `${(jumlah(d) / max) * 100}%` }}><div>{SERI.map(([k]) => d[k] > 0 && <i key={k} className={k} style={{ flexGrow: d[k] }}>{angka(d[k])}</i>)}</div></div>
                  <strong>{angka(jumlah(d))}</strong></li>
              ))}
            </ul>
          </section>
          <div className="dua">
            <section className="panel">
              <h2>Hasil per supir</h2>
              <Terlipat rows={data.drivers} kepala={<><th>Supir</th><th className="r">Nota</th><th className="r">Selesai</th><th className="r">Selisih</th><th className="r">Gagal</th></>}
                baris={(d) => <tr key={d.name}><td><strong>{d.name}</strong></td><td className="r">{angka(d.total)}</td><td className="r">{angka(d.selesai)}</td><td className={`r ${d.selisih ? 't-red tebal' : 'muted'}`}>{d.selisih}</td><td className={`r ${d.gagal ? 't-red tebal' : 'muted'}`}>{d.gagal}</td></tr>} />
            </section>
            <section className="panel">
              <div className="panel-head"><h2>Pergerakan barang</h2><Link to={`/riwayat${url}`}>Lihat riwayat dan pembeli</Link></div>
              <Terlipat rows={data.goods} kepala={<><th>Barang</th><th className="r">Keluar</th><th className="r">Kembali</th><th className="r">Masuk</th></>}
                baris={(g) => <tr key={g.id}><td><Link className="nota-link" to={`/riwayat${url}&q=${encodeURIComponent(g.name)}`}>{g.name}</Link><small>{g.unit}</small></td><td className="r">{angka(g.keluar)}</td><td className="r">{angka(g.kembali)}</td><td className="r">{angka(g.masuk)}</td></tr>} />
            </section>
          </div>
        </div>
      )}
    </>
  );
}
