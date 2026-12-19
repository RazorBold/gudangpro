import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { angka, hariIni, JENIS, tanggal, useApi, waktu } from '../api.js';
import { Empty, ErrorNote, Loading, PageHead } from '../ui.jsx';

const SERI = [['selesai', 'Selesai'], ['selisih', 'Ada selisih'], ['gagal', 'Gagal antar'], ['proses', 'Masih berjalan']];

function Riwayat({ rentang }) {
  const [ketik, setKetik] = useState(''), [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(ketik.trim()), 300); return () => clearTimeout(t); }, [ketik]);
  const { data, error, stale, reload } = useApi(`/laporan/mutasi${rentang}&q=${encodeURIComponent(q)}`, 8000);
  return (
    <section className="panel riwayat-barang">
      <h2>Riwayat keluar masuk barang</h2>
      <div className="filters"><label className="search"><Search size={18} aria-hidden="true" /><span className="sr">Cari riwayat</span><input type="search" maxLength={200} placeholder="Cari barang, pembeli, atau supplier" value={ketik} onChange={(e) => setKetik(e.target.value)} /></label></div>
      {error && <ErrorNote error={error} retry={reload} />}
      {!data ? !error && <Loading rows={6} /> : !data.rows.length ? <Empty title="Tidak ada barang keluar masuk yang cocok">Ubah kata pencarian atau rentang tanggal.</Empty> : (
        <div className={stale ? 'is-stale' : ''}>
          <table className="table">
            <thead><tr><th>Barang</th><th>Waktu</th><th className="r">Jumlah</th><th>Pembeli atau supplier</th><th>Keterangan</th></tr></thead>
            <tbody>{data.rows.map((m) => (
              <tr key={m.id}>
                <td className="main-cell"><strong>{m.name}</strong></td>
                <td data-label="Waktu">{waktu(m.created_at)}</td>
                <td className={`r tebal ${m.qty < 0 ? 't-red' : 't-green'}`} data-label="Jumlah">{m.qty > 0 ? '+' : '−'}{angka(Math.abs(m.qty))} {m.unit}</td>
                <td data-label="Pembeli atau supplier">{m.customer ?? (m.kind === 'masuk' ? m.note : '–')}</td>
                <td data-label="Keterangan"><span>{JENIS[m.kind]}{m.nota_id ? <> <Link to={`/nota/${m.nota_id}`}>{m.note}</Link></> : m.kind === 'koreksi' && `, ${m.note}`}</span></td>
              </tr>
            ))}</tbody>
          </table>
          {data.more && <p className="muted">Hanya 200 catatan terbaru yang tampil. Persempit tanggal atau pencarian untuk melihat yang lain.</p>}
        </div>
      )}
    </section>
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
      <Riwayat rentang={url} />
    </>
  );
}
