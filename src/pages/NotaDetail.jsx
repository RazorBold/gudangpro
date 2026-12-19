import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, MapPin, Pencil, Phone } from 'lucide-react';
import { angka, jam, tanggal, useApi, waktu } from '../api.js';
import { ErrorNote, Loading, Status } from '../ui.jsx';
import { useUser } from '../user.js';
import { TruckLoad } from '../Truck.jsx';
import Tindakan, { TAHAP_FOTO } from './Tindakan.jsx';

const LANGKAH = {
  antar: [['Nota masuk', ['input']], ['Dimuat', ['muat']], ['Dicek supir', ['cek']], ['Tiba', ['tiba']], ['Dibongkar', ['bongkar']]],
  ambil: [['Nota masuk', ['input']], ['Diserahkan', ['serah']]],
};
const SELESAI = { menunggu_muat: 1, menunggu_serah: 1, menunggu_cek: 2, diantar: 3, tiba: 4 };
const KEJADIAN = {
  input: 'Nota diinput', ubah: 'Nota diubah', muat: 'Barang selesai dimuat', serah: 'Barang diserahkan ke customer', cek: 'Supir mengecek, barang sesuai. Berangkat',
  tolak: 'Supir menemukan selisih, dikembalikan ke gudang', tiba: 'Tiba di lokasi', bongkar: 'Barang selesai dibongkar', gagal: 'Gagal diantar', kembali: 'Barang kembali diterima gudang', batal: 'Nota dibatalkan',
};
const TUNGGU = {
  menunggu_muat: 'Menunggu kepala gudang memuat dan menceklis barang.', menunggu_serah: 'Menunggu kepala gudang menyerahkan barang ke customer.',
  menunggu_cek: 'Menunggu supir mengecek ulang barang di mobil.', diantar: 'Supir sedang menuju lokasi customer.', tiba: 'Supir sudah tiba dan sedang membongkar barang.',
};

function aksiUntuk(user, n) {
  const bisa = (r) => user.roles.includes(r), supir = bisa('supir') && n.driver_id === user.id;
  if (n.status === 'menunggu_muat' && bisa('kepala')) return 'muat';
  if (n.status === 'menunggu_serah' && bisa('kepala')) return 'serah';
  if (n.status === 'menunggu_cek' && supir) return 'cek';
  if (n.status === 'diantar' && supir) return 'tiba';
  if (n.status === 'tiba' && supir) return 'bongkar';
  if (n.return_pending && (bisa('kepala') || bisa('admin'))) return 'kembali';
  return null;
}

export default function NotaDetail() {
  const { id } = useParams(), user = useUser(), [foto, setFoto] = useState(null);
  const { data: n, error, reload } = useApi(`/notas/${id}`, 8000);
  if (!n) return error ? <ErrorNote error={error} retry={reload} /> : <Loading rows={8} />;
  const aksi = aksiUntuk(user, n), kantor = user.roles.some((r) => r !== 'supir');
  const belumMuat = ['menunggu_muat', 'menunggu_serah'].includes(n.status);
  const steps = LANGKAH[n.kind], sampai = SELESAI[n.status] ?? (n.status === 'batal' ? 1 : n.events.some((e) => ['bongkar', 'serah'].includes(e.type)) ? steps.length : n.events.some((e) => e.type === 'tiba') ? 4 : 3);
  const tahap = [...new Set(n.photos.map((p) => p.stage))];
  return (
    <>
      <header className="page-head">
        <div><h1>{n.customer}</h1><p>Nota {n.no}, {tanggal(n.nota_date)}</p></div>
        <div className="page-actions"><Status value={n.status} />{kantor && belumMuat && <Link className="btn" to={`/nota/${id}/ubah`}><Pencil size={17} aria-hidden="true" />Ubah nota</Link>}</div>
      </header>
      {error && <ErrorNote error={error} retry={reload} />}
      <ol className="steps">
        {steps.map(([label, types], i) => {
          const e = i < sampai && n.events.findLast((x) => types.includes(x.type));
          return <li key={label} className={i < sampai ? 'done' : i === sampai && SELESAI[n.status] ? 'now' : ''}><i aria-hidden="true">{i < sampai && <Check size={15} strokeWidth={3} />}</i><span>{label}</span><small>{e ? waktu(e.created_at) : ''}</small></li>;
        })}
      </ol>
      <div className="detail">
        <div className="detail-main">
          {aksi && <Tindakan key={`${n.id}-${aksi}`} aksi={aksi} nota={n} onDone={reload} />}
          <section className="panel">
            <h2>Barang di nota ini</h2>
            {!aksi && TUNGGU[n.status] && (
              <div className="truck-box">
                <TruckLoad items={n.items} done={new Set(n.items.filter((i) => (i.received ?? i.loaded) > 0).map((i) => i.id))} label={TUNGGU[n.status]} />
                <p>{TUNGGU[n.status]}</p>
              </div>
            )}
            <div className="scroll">
              <table className="table jumlah">
                <thead><tr><th>Barang</th><th className="r">Nota</th><th className="r">Dimuat</th>{n.kind === 'antar' && <th className="r">Dicek</th>}<th className="r">Diterima</th></tr></thead>
                <tbody>
                  {n.items.map((i) => (
                    <tr key={i.id}>
                      <td><strong>{i.name}</strong>{i.reason && <small className="t-red">{i.reason}</small>}{i.returned != null && <small>{angka(i.returned)} {i.unit} kembali ke gudang</small>}</td>
                      <td className="r">{angka(i.qty)} {i.unit}</td>
                      <Jumlah v={i.loaded} dari={i.qty} />{n.kind === 'antar' && <Jumlah v={i.checked} dari={i.loaded ?? i.qty} />}<Jumlah v={i.received} dari={i.qty} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h2>Foto bukti</h2>
            {!tahap.length ? <p className="muted">Belum ada foto. Foto pertama diambil setelah barang selesai dimuat.</p> : (
              <div className="fotos">
                {n.photos.map((p) => (
                  <button type="button" key={p.id} onClick={() => setFoto(p)}>
                    <img src={`/api/photos/${p.id}`} alt={`${TAHAP_FOTO[p.stage]}, nota ${n.no}`} loading="lazy" width="520" height="350" />
                    <strong>{TAHAP_FOTO[p.stage]}</strong><span>{p.by}, {waktu(p.created_at)}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
        <aside className="detail-side">
          <section className="panel info">
            {n.kind === 'antar' ? <>
              <h2>{n.driver}</h2><p>{n.vehicle}, <span className="plat">{n.plate}</span></p>
              <hr />
              <p className="ic"><MapPin size={18} aria-hidden="true" />{n.address}</p>
            </> : <h2>Diambil customer</h2>}
            {n.phone && <a className="btn wide" href={`tel:${n.phone.replace(/[^\d+]/g, '')}`}><Phone size={17} aria-hidden="true" />{n.phone}</a>}
            {n.kind === 'antar' && <a className="btn wide" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(n.address)}`}><MapPin size={17} aria-hidden="true" />Buka di Maps</a>}
            {n.note && <div className="note amber"><p>{n.note}</p></div>}
            {n.receiver && <p>Diterima oleh <strong>{n.receiver}</strong></p>}
          </section>
          <section className="panel">
            <h2>Riwayat</h2>
            <ol className="riwayat">
              {n.events.toReversed().map((e) => <li key={e.id}><strong>{KEJADIAN[e.type]}</strong><span>{e.by}, {waktu(e.created_at)}</span>{e.note && <p>{e.note}</p>}</li>)}
            </ol>
          </section>
          {['menunggu_muat', 'menunggu_serah', 'menunggu_cek'].includes(n.status) && user.roles.some((r) => ['admin', 'pemilik'].includes(r)) && <Tindakan aksi="batal" nota={n} onDone={reload} />}
        </aside>
      </div>
      {foto && (
        <dialog className="lihat" ref={(el) => { if (el && !el.open) el.showModal(); }} onClose={() => setFoto(null)} onClick={(e) => e.target === e.currentTarget && setFoto(null)}>
          <img src={`/api/photos/${foto.id}`} alt={TAHAP_FOTO[foto.stage]} />
          <div><p><strong>{TAHAP_FOTO[foto.stage]}</strong> oleh {foto.by}, {tanggal(foto.created_at)} {jam(foto.created_at)}{n.driver && `. Supir ${n.driver}, ${n.plate}`}</p><button type="button" className="btn" autoFocus onClick={() => setFoto(null)}>Tutup</button></div>
        </dialog>
      )}
    </>
  );
}

function Jumlah({ v, dari }) {
  return <td className={`r ${v == null ? 'muted' : v !== dari ? 't-red beda' : 't-green'}`}>{angka(v)}</td>;
}
