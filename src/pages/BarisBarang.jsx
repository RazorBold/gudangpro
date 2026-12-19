import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { angka, bacaAngka } from '../api.js';

let urut = 0;
export const barisBaru = (teks = '', qty = '') => ({ key: ++urut, teks, qty });
export const namaBarang = (i) => `${i.name} (${i.code})`;
const cari = (items, teks) => items.find((i) => namaBarang(i).toLowerCase() === teks.trim().toLowerCase());

/** Ubah baris form menjadi data kiriman, atau lempar pesan yang menunjuk baris bermasalah. */
export function bacaBaris(rows, items) {
  const isi = rows.filter((r) => r.teks.trim() || r.qty.trim());
  if (!isi.length) throw new Error('Tambahkan minimal 1 barang');
  return isi.map((r, i) => {
    const it = cari(items, r.teks), qty = bacaAngka(r.qty);
    if (!it) throw new Error(`Barang baris ${i + 1} belum dipilih dari daftar`);
    if (!(qty > 0)) throw new Error(`Isi jumlah ${it.name} dengan angka lebih dari 0`);
    return { item_id: it.id, qty };
  });
}

export function BarisBarang({ rows, setRows, items, cekStok }) {
  const list = useId();
  const ubah = (key, patch) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  return (
    <div className="baris">
      <datalist id={list}>{items.map((i) => <option key={i.id} value={namaBarang(i)} />)}</datalist>
      {rows.map((r, n) => {
        const it = cari(items, r.teks), sisa = it && it.stock - it.reserved, kurang = cekStok && it && bacaAngka(r.qty) > sisa;
        return (
          <div className="baris-row" key={r.key}>
            <label className="baris-nama"><span>Barang {n + 1}</span><input list={list} placeholder="Ketik nama atau kode barang" value={r.teks} onChange={(e) => ubah(r.key, { teks: e.target.value })} /></label>
            <label className="baris-qty"><span>Jumlah{it ? ` (${it.unit})` : ''}</span><input inputMode="decimal" value={r.qty} onChange={(e) => ubah(r.key, { qty: e.target.value })} /></label>
            <button type="button" className="icon-btn" aria-label={`Hapus barang ${n + 1}`} disabled={rows.length === 1} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><Trash2 size={19} /></button>
            {it && <p className={kurang ? 'hint t-red' : 'hint'}>{kurang ? `Stok tersedia hanya ${angka(sisa)} ${it.unit}. Nota tetap bisa disimpan.` : `Stok tersedia ${angka(sisa)} ${it.unit}`}</p>}
          </div>
        );
      })}
      <button type="button" className="btn" onClick={() => setRows([...rows, barisBaru()])}><Plus size={18} aria-hidden="true" />Tambah barang</button>
    </div>
  );
}
