import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Package, Truck } from 'lucide-react';
import { api, hariIni, useApi } from '../api.js';
import { ErrorNote, Field, Loading, PageHead, useToast } from '../ui.jsx';
import { BarisBarang, bacaBaris, barisBaru, namaBarang } from './BarisBarang.jsx';

export default function NotaForm() {
  const { id } = useParams(), nav = useNavigate(), toast = useToast();
  const { data: ref, error: e1 } = useApi('/ref'), { data: items, error: e2 } = useApi('/items');
  const [f, setF] = useState(id ? null : { no: '', nota_date: hariIni(), customer: '', phone: '', address: '', kind: 'antar', driver_id: '', vehicle_id: '', note: '' });
  const [rows, setRows] = useState([barisBaru()]), [error, setError] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!id || !items || f) return;
    api(`/notas/${id}`).then((n) => {
      setF({ no: n.no, nota_date: n.nota_date, customer: n.customer, phone: n.phone, address: n.address, kind: n.kind, driver_id: n.driver_id ?? '', vehicle_id: n.vehicle_id ?? '', note: n.note });
      setRows(n.items.map((x) => barisBaru(namaBarang(items.find((i) => i.id === x.item_id)), String(x.qty).replace('.', ','))));
    }, setError);
  }, [id, items, f]);
  if (e1 || e2) return <ErrorNote error={e1 ?? e2} />;
  if (!f || !ref || !items) return error ? <ErrorNote error={error} /> : <Loading rows={8} />;
  const on = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const antar = f.kind === 'antar';
  const simpan = async (e) => {
    e.preventDefault(); setError(null);
    try {
      const body = { ...f, items: bacaBaris(rows, items) };
      setBusy(true);
      const r = await api(id ? `/notas/${id}` : '/notas', { method: id ? 'PUT' : 'POST', body });
      toast(`Nota ${f.no.toUpperCase()} disimpan`);
      nav(`/nota/${r.id}`, { replace: true });
    } catch (err) { setError(err); setBusy(false); }
  };
  return (
    <>
      <PageHead title={id ? `Ubah nota ${f.no}` : 'Input nota'} sub="Salin dari nota kasir. Barang dan jumlah harus lengkap sebelum proses muat dimulai." />
      <form className="panel form" onSubmit={simpan}>
        <fieldset>
          <legend>Data nota</legend>
          <div className="cols">
            <Field label="Nomor nota">{(i) => <input id={i} required maxLength={40} placeholder="Contoh: INV-0258" {...on('no')} />}</Field>
            <Field label="Tanggal nota">{(i) => <input id={i} type="date" required {...on('nota_date')} />}</Field>
            <Field label="Nama customer">{(i) => <input id={i} required maxLength={200} {...on('customer')} />}</Field>
            <Field label={antar ? 'Nomor HP' : 'Nomor HP (boleh kosong)'}>{(i) => <input id={i} type="tel" required={antar} maxLength={30} {...on('phone')} />}</Field>
          </div>
        </fieldset>
        <fieldset><legend>Barang</legend><BarisBarang rows={rows} setRows={setRows} items={items} cekStok /></fieldset>
        <fieldset>
          <legend>Pengiriman</legend>
          <div className="pilih">
            {[['antar', 'Diantar supir', Truck], ['ambil', 'Diambil customer', Package]].map(([k, label, Icon]) => (
              <label key={k}><input type="radio" name="kind" value={k} checked={f.kind === k} onChange={() => setF({ ...f, kind: k })} /><Icon size={20} aria-hidden="true" />{label}</label>
            ))}
          </div>
          {antar && (
            <div className="cols">
              <Field label="Supir">{(i) => <select id={i} required {...on('driver_id')}><option value="">Pilih supir</option>{ref.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}</Field>
              <Field label="Mobil">{(i) => <select id={i} required {...on('vehicle_id')}><option value="">Pilih mobil</option>{ref.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}, {v.plate}</option>)}</select>}</Field>
              <div className="full"><Field label="Alamat dan patokan">{(i) => <textarea id={i} rows={2} required maxLength={500} {...on('address')} />}</Field></div>
            </div>
          )}
          <Field label="Catatan (boleh kosong)">{(i) => <textarea id={i} rows={2} maxLength={500} placeholder="Contoh: turunkan di samping rumah" {...on('note')} />}</Field>
        </fieldset>
        {error && <ErrorNote error={error} />}
        <div className="form-actions">
          <button className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan nota'}</button>
          <Link className="btn ghost" to={id ? `/nota/${id}` : '/nota'}>Batal</Link>
        </div>
      </form>
    </>
  );
}
