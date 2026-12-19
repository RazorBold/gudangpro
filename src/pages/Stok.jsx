import { Fragment, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { angka, api, bacaAngka, useApi, waktu } from '../api.js';
import { Empty, ErrorNote, Field, Loading, PageHead, useToast } from '../ui.jsx';
import { useUser } from '../user.js';
import { BarisBarang, bacaBaris, barisBaru } from './BarisBarang.jsx';

const JENIS = { awal: 'Stok awal', masuk: 'Barang masuk', keluar: 'Keluar untuk nota', kembali: 'Kembali dari nota', koreksi: 'Koreksi stok' };
const KATEGORI = ['Semen', 'Besi', 'Bata', 'Pasir', 'Cat', 'Pipa', 'Keramik', 'Kayu', 'Paku', 'Lainnya'];

function Rincian({ item, onSaved }) {
  const user = useUser(), toast = useToast(), { data, error, reload } = useApi(`/items/${item.id}/mutasi`);
  const [stock, setStock] = useState(''), [note, setNote] = useState(''), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const simpan = async (e) => {
    e.preventDefault(); setErr(null);
    const n = bacaAngka(stock);
    if (Number.isNaN(n)) { setErr(new Error('Isi jumlah fisik dengan angka')); return; }
    setBusy(true);
    try { await api(`/items/${item.id}/koreksi`, { method: 'POST', body: { stock: n, note } }); toast(`Stok ${item.name} dikoreksi`); setStock(''); setNote(''); reload(); onSaved(); } catch (x) { setErr(x); }
    setBusy(false);
  };
  return (
    <div className="rincian">
      <div>
        <h3>Keluar masuk terakhir</h3>
        {error ? <ErrorNote error={error} retry={reload} /> : !data ? <Loading rows={3} /> : (
          <ul className="mutasi">{data.map((m) => <li key={m.id}><strong className={m.qty < 0 ? 't-red' : 't-green'}>{m.qty > 0 ? '+' : '−'}{angka(Math.abs(m.qty))}</strong><span>{JENIS[m.kind]}{m.nota_id ? <> <Link to={`/nota/${m.nota_id}`}>{m.note}</Link></> : m.note && m.note !== JENIS[m.kind] ? `, ${m.note}` : ''}</span><small>{m.by}, {waktu(m.created_at)}</small></li>)}</ul>
        )}
      </div>
      {user.roles.includes('pemilik') && (
        <form onSubmit={simpan}>
          <h3>Koreksi stok</h3>
          <Field label={`Jumlah fisik di gudang (${item.unit})`}>{(id) => <input id={id} inputMode="decimal" required value={stock} onChange={(e) => setStock(e.target.value)} />}</Field>
          <Field label="Alasan">{(id) => <input id={id} required maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          {err && <ErrorNote error={err} />}
          <button className="btn" disabled={busy}>Simpan koreksi</button>
        </form>
      )}
    </div>
  );
}

function BarangBaru({ onSaved, onClose }) {
  const toast = useToast(), [f, setF] = useState({ code: '', name: '', category: 'Semen', unit: '', stock: '', min_stock: '' }), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const on = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const simpan = async (e) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try { await api('/items', { method: 'POST', body: { ...f, stock: bacaAngka(f.stock || '0'), min_stock: bacaAngka(f.min_stock || '0') } }); toast(`${f.name} ditambahkan`); onSaved(); onClose(); } catch (x) { setErr(x); setBusy(false); }
  };
  return (
    <form className="panel form" onSubmit={simpan}>
      <h2>Barang baru</h2>
      <div className="cols tiga">
        <Field label="Kode">{(id) => <input id={id} required autoFocus {...on('code')} />}</Field>
        <Field label="Nama barang">{(id) => <input id={id} required {...on('name')} />}</Field>
        <Field label="Kategori">{(id) => <select id={id} {...on('category')}>{KATEGORI.map((k) => <option key={k}>{k}</option>)}</select>}</Field>
        <Field label="Satuan">{(id) => <input id={id} required placeholder="sak, batang, m³" {...on('unit')} />}</Field>
        <Field label="Stok awal">{(id) => <input id={id} inputMode="decimal" {...on('stock')} />}</Field>
        <Field label="Batas stok minimum">{(id) => <input id={id} inputMode="decimal" {...on('min_stock')} />}</Field>
      </div>
      {err && <ErrorNote error={err} />}
      <div className="form-actions"><button className="btn primary" disabled={busy}>Simpan barang</button><button type="button" className="btn ghost" onClick={onClose}>Batal</button></div>
    </form>
  );
}

export function Stok() {
  const user = useUser(), [sp, setSp] = useSearchParams(), [q, setQ] = useState(''), [buka, setBuka] = useState(null), [baru, setBaru] = useState(false);
  const { data, error, reload } = useApi('/items', 8000), tipis = sp.get('menipis') === '1';
  const low = (i) => i.stock - i.reserved <= i.min_stock;
  const rows = data?.filter((i) => (!tipis || low(i)) && `${i.name} ${i.code} ${i.category}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <PageHead title="Stok Barang" sub="Tersedia adalah stok fisik dikurangi barang yang sudah dipesan nota.">
        {user.roles.some((r) => ['pemilik', 'admin'].includes(r)) && !baru && <button type="button" className="btn primary" onClick={() => setBaru(true)}><Plus size={19} aria-hidden="true" />Barang baru</button>}
      </PageHead>
      {baru && <BarangBaru onSaved={reload} onClose={() => setBaru(false)} />}
      <section className="panel">
        <div className="filters">
          <label className="search"><Search size={18} aria-hidden="true" /><span className="sr">Cari barang</span><input type="search" placeholder="Cari nama, kode, atau kategori" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={tipis} onChange={(e) => setSp(e.target.checked ? { menipis: '1' } : {}, { replace: true })} />Yang menipis saja</label>
        </div>
        {error && <ErrorNote error={error} retry={reload} />}
        {!rows ? !error && <Loading rows={8} /> : !rows.length ? <Empty title="Tidak ada barang yang cocok">Ubah kata pencarian atau saringan.</Empty> : (
          <table className="table stok">
            <thead><tr><th>Barang</th><th className="r">Stok fisik</th><th className="r">Dipesan</th><th className="r">Tersedia</th><th>Dibanding minimum</th><th><span className="sr">Rincian</span></th></tr></thead>
            <tbody>
              {rows.map((i) => {
                const ada = i.stock - i.reserved, skala = Math.max(i.stock, i.min_stock * 2, 1);
                return (
                  <Fragment key={i.id}>
                    <tr>
                      <td className="main-cell"><strong>{i.name}</strong><small>{i.code}, {i.category}</small></td>
                      <td className="r" data-label="Stok fisik">{angka(i.stock)} {i.unit}</td>
                      <td className="r" data-label="Dipesan">{i.reserved ? angka(i.reserved) : '–'}</td>
                      <td className={`r tebal ${low(i) ? 't-red' : ''}`} data-label="Tersedia">{angka(ada)}</td>
                      <td data-label="Minimum"><span className="takar" role="img" aria-label={`Tersedia ${angka(ada)}, minimum ${angka(i.min_stock)}`}><i className={low(i) ? 'low' : ''} style={{ width: `${Math.max(0, Math.min(100, (ada / skala) * 100))}%` }} /><b style={{ left: `${(i.min_stock / skala) * 100}%` }} /></span><small>Min. {angka(i.min_stock)}</small></td>
                      <td className="r"><button type="button" className="btn small" aria-expanded={buka === i.id} onClick={() => setBuka(buka === i.id ? null : i.id)}>{buka === i.id ? 'Tutup' : 'Rincian'}</button></td>
                    </tr>
                    {buka === i.id && <tr className="row-open"><td colSpan={6}><Rincian item={i} onSaved={reload} /></td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

export function BarangMasuk() {
  const toast = useToast(), { data: items, error: e1, reload: r1 } = useApi('/items'), { data: hist, error: e2, reload: r2 } = useApi('/barang-masuk');
  const [supplier, setSupplier] = useState(''), [rows, setRows] = useState([barisBaru()]), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  const simpan = async (e) => {
    e.preventDefault(); setErr(null);
    try {
      const body = { supplier, items: bacaBaris(rows, items) };
      setBusy(true);
      await api('/barang-masuk', { method: 'POST', body });
      toast('Barang masuk dicatat, stok sudah bertambah'); setSupplier(''); setRows([barisBaru()]); r1(); r2();
    } catch (x) { setErr(x); }
    setBusy(false);
  };
  return (
    <>
      <PageHead title="Barang Masuk" sub="Catat kiriman dari supplier supaya stok di sistem sama dengan di gudang." />
      <div className="dua">
        {items ? (
          <form className="panel form" onSubmit={simpan}>
            <h2>Catat kiriman</h2>
            <Field label="Supplier">{(id) => <input id={id} required maxLength={200} value={supplier} onChange={(e) => setSupplier(e.target.value)} />}</Field>
            <BarisBarang rows={rows} setRows={setRows} items={items} />
            {err && <ErrorNote error={err} />}
            <div className="form-actions"><button className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Tambah ke stok'}</button></div>
          </form>
        ) : e1 ? <ErrorNote error={e1} retry={r1} /> : <Loading />}
        <section className="panel">
          <h2>Terakhir dicatat</h2>
          {e2 ? <ErrorNote error={e2} retry={r2} /> : !hist ? <Loading /> : !hist.length ? <Empty title="Belum ada barang masuk">Kiriman pertama yang dicatat akan muncul di sini.</Empty> : (
            <ul className="mutasi">{hist.map((m) => <li key={m.id}><strong className="t-green">+{angka(m.qty)} {m.unit}</strong><span>{m.name}</span><small>{m.note}, {m.by}, {waktu(m.created_at)}</small></li>)}</ul>
          )}
        </section>
      </div>
    </>
  );
}
