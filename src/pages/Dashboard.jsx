import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight, PackageMinus, Plus, XCircle } from 'lucide-react';
import { angka, sapaan, tanggalPanjang, useApi, waktu } from '../api.js';
import { Empty, ErrorNote, Loading, PageHead, Status } from '../ui.jsx';
import { TruckMini } from '../Truck.jsx';
import { useUser } from '../user.js';

const TAHAP = [['muat', 'Menunggu muat'], ['cek', 'Cek supir'], ['jalan', 'Di jalan'], ['selesai', 'Selesai'], ['gagal', 'Gagal antar']];
const HALTE = ['Muat', 'Dicek', 'Di jalan', 'Di lokasi'];
const POSISI = { menunggu_muat: 0, menunggu_cek: 1, diantar: 2, tiba: 3 };

function Alur({ stages, total }) {
  const list = TAHAP.filter(([k]) => k !== 'gagal' || stages.gagal > 0);
  return (
    <section className="panel alur" aria-label="Alur nota hari ini">
      <Link to="/nota?hari=1" className="alur-total"><span>Nota hari ini</span><strong>{total}</strong></Link>
      <ol>
        {list.map(([k, label]) => (
          <li key={k} className={k}><Link to={`/nota?hari=1&status=${k}`}><span>{label}</span><strong>{stages[k]}</strong></Link></li>
        ))}
      </ol>
      {total > 0 && <div className="alur-bar" aria-hidden="true">{list.map(([k]) => stages[k] > 0 && <i key={k} className={k} style={{ flexGrow: stages[k] }} />)}</div>}
    </section>
  );
}

function Lintasan({ drivers }) {
  if (!drivers.length) return <Empty title="Semua supir sedang kosong">Supir muncul di sini setelah mendapat nota untuk diantar.</Empty>;
  return (
    <div className="lintasan">
      <div className="halte" aria-hidden="true"><span /><div>{HALTE.map((h) => <span key={h}>{h}</span>)}</div></div>
      {drivers.map((d) => (
        <Link key={d.id} to={`/nota/${d.nota_id}`} className="jalur">
          <span className="jalur-nama"><strong>{d.name}</strong><span>{d.plate}</span></span>
          <span className={`lajur p${POSISI[d.status]}`}><i /><span className="truk"><TruckMini /></span></span>
          <span className="jalur-info"><span>{d.no}</span><span>{d.count > 1 ? `${d.count} nota dibawa` : '1 nota dibawa'}</span></span>
        </Link>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const user = useUser(), { data, error, reload } = useApi('/dashboard', 8000);
  return (
    <>
      <PageHead title="Dashboard Operasional" sub={`${tanggalPanjang(new Date())}. ${sapaan()}, ${user.name}.`}>
        <Link to="/nota/baru" className="btn primary"><Plus size={19} aria-hidden="true" />Input nota</Link>
      </PageHead>
      {error && <ErrorNote error={error} retry={reload} />}
      {!data ? !error && <Loading rows={8} /> : (
        <>
          <Alur {...data} />
          <div className="dash-grid">
            <section className="panel">
              <h2>Posisi supir</h2>
              <Lintasan drivers={data.drivers} />
            </section>
            <section className="panel">
              <h2>Perlu perhatian</h2>
              {!data.attention.length && !data.low.length ? <Empty title="Tidak ada masalah">Selisih, gagal antar, dan stok menipis akan muncul di sini.</Empty> : (
                <ul className="perhatian">
                  {data.attention.map((a) => (
                    <li key={a.id}><Link to={`/nota/${a.id}`}>
                      {a.status === 'gagal' ? <XCircle className="t-red" aria-hidden="true" /> : <AlertTriangle className="t-amber" aria-hidden="true" />}
                      <span><strong>{a.status === 'gagal' ? 'Gagal antar' : 'Selisih barang'}, {a.no}</strong><span>{a.info || a.customer}</span></span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </Link></li>
                  ))}
                  {data.low.map((i) => (
                    <li key={`s${i.id}`}><Link to="/stok?menipis=1">
                      <PackageMinus className="t-amber" aria-hidden="true" />
                      <span><strong>Stok menipis, {i.name}</strong><span>Tersedia {angka(i.stock - i.reserved)} {i.unit}, batas minimum {angka(i.min_stock)}</span></span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </Link></li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <section className="panel">
            <div className="panel-head"><h2>Pengiriman terbaru</h2><Link to="/nota">Lihat semua nota</Link></div>
            <TabelNota rows={data.latest} />
          </section>
        </>
      )}
    </>
  );
}

export function TabelNota({ rows, withDate }) {
  return (
    <table className="table">
      <thead><tr><th>No. nota</th>{withDate && <th>Tanggal</th>}<th>Customer</th><th>Supir dan mobil</th><th>Status</th><th className="r">Diperbarui</th></tr></thead>
      <tbody>
        {rows.map((n) => (
          <tr key={n.id}>
            <td><Link className="nota-link" to={`/nota/${n.id}`}>{n.no}</Link></td>
            {withDate && <td data-label="Tanggal">{n.nota_date.split('-').reverse().join('/')}</td>}
            <td className="main-cell"><strong>{n.customer}</strong></td>
            <td data-label="Supir">{n.kind === 'ambil' ? <span className="muted">Diambil customer</span> : <span className="supir">{n.driver}<span className="plat">{n.plate}</span></span>}</td>
            <td><Status value={n.status} /></td>
            <td className="r" data-label="Diperbarui">{waktu(n.updated_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
