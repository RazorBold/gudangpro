import { useState } from 'react';
import { Download } from 'lucide-react';
import { angka, hariIni, tanggal, useApi } from '../api.js';
import { Empty, ErrorNote, Loading, PageHead } from '../ui.jsx';

const SERI = [['selesai', 'Selesai'], ['selisih', 'Ada selisih'], ['gagal', 'Gagal antar'], ['proses', 'Masih berjalan']];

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
        {[[6, '7 hari'], [29, '30 hari']].map(([n, t]) => <button type="button" key={n} className="btn" aria-pressed={r.dari === hariIni(n) && r.sampai === hariIni()} onClick={() => setR({ dari: hariIni(n), sampai: hariIni() })}>{t}</button>)}
      </div>
      {error && <ErrorNote error={error} retry={reload} />}
      {!data ? !error && <Loading rows={8} /> : !data.days.length ? <section className="panel"><Empty title="Tidak ada nota pada rentang ini">Pilih tanggal lain.</Empty></section> : (
        <div className={stale ? 'is-stale' : ''}>
          <section className="panel">
            <div className="panel-head"><h2>Nota per hari</h2><ul className="legenda">{SERI.map(([k, t]) => <li key={k}><i className={k} />{t}</li>)}</ul></div>
            <ul className="harian">
              {data.days.map((d) => (
                <li key={d.tgl}><span>{tanggal(d.tgl)}</span>
                  <div className="bar" role="img" aria-label={SERI.map(([k, t]) => `${t} ${d[k]}`).join(', ')} style={{ '--w': `${(jumlah(d) / max) * 100}%` }}><div>{SERI.map(([k]) => d[k] > 0 && <i key={k} className={k} style={{ flexGrow: d[k] }}>{d[k]}</i>)}</div></div>
                  <strong>{jumlah(d)}</strong></li>
              ))}
            </ul>
          </section>
          <div className="dua">
            <section className="panel">
              <h2>Hasil per supir</h2>
              <div className="scroll"><table className="table jumlah"><thead><tr><th>Supir</th><th className="r">Nota</th><th className="r">Selesai</th><th className="r">Selisih</th><th className="r">Gagal</th></tr></thead>
                <tbody>{data.drivers.map((d) => <tr key={d.name}><td><strong>{d.name}</strong></td><td className="r">{d.total}</td><td className="r">{d.selesai}</td><td className={`r ${d.selisih ? 't-red tebal' : 'muted'}`}>{d.selisih}</td><td className={`r ${d.gagal ? 't-red tebal' : 'muted'}`}>{d.gagal}</td></tr>)}</tbody></table></div>
            </section>
            <section className="panel">
              <h2>Pergerakan barang</h2>
              <div className="scroll"><table className="table jumlah"><thead><tr><th>Barang</th><th className="r">Keluar</th><th className="r">Kembali</th><th className="r">Masuk</th></tr></thead>
                <tbody>{data.goods.map((g) => <tr key={g.name}><td><strong>{g.name}</strong><small>{g.unit}</small></td><td className="r">{angka(g.keluar)}</td><td className="r">{angka(g.kembali)}</td><td className="r">{angka(g.masuk)}</td></tr>)}</tbody></table></div>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
