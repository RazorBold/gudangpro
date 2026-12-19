import { useEffect, useId, useState } from 'react';
import { Camera, Check, Trash2 } from 'lucide-react';
import { angka, api, bacaAngka, jam, tanggal } from '../api.js';
import { ErrorNote, Field, useToast } from '../ui.jsx';
import { useUser } from '../user.js';
import { TruckLoad } from '../Truck.jsx';

export const TAHAP_FOTO = { muat: 'Setelah dimuat', serah: 'Diserahkan ke customer', tiba: 'Tiba di lokasi', bongkar: 'Setelah dibongkar', gagal: 'Gagal antar' };
const ALASAN = {
  muat: ['Stok kurang', 'Barang rusak', 'Muatan penuh'], serah: ['Stok kurang', 'Barang rusak'], cek: ['Jumlah kurang', 'Jumlah lebih', 'Barang salah', 'Barang rusak'],
  bongkar: ['Rusak di jalan', 'Ditolak customer', 'Jumlah kurang'], kembali: ['Rusak, tidak bisa dijual', 'Hilang'],
};
const SET = {
  muat: { judul: 'Ceklis barang yang dimuat', bantu: 'Hitung barang di mobil, lalu ketuk baris yang jumlahnya sesuai.', tombol: 'Selesai muat', ok: 'Muatan tersimpan. Menunggu cek supir.', target: 'qty', foto: 'Foto barang di mobil' },
  serah: { judul: 'Ceklis barang yang diserahkan', bantu: 'Ketuk baris setelah barang diterima customer.', tombol: 'Selesai diserahkan', ok: 'Barang tercatat sudah diserahkan.', target: 'qty', foto: 'Foto serah terima' },
  cek: { judul: 'Cek ulang sebelum berangkat', bantu: 'Hitung sendiri barang di mobil. Ketuk baris yang sesuai.', tombol: 'Semua sesuai, berangkat', ok: 'Selamat jalan. Status menjadi sedang diantar.', target: 'loaded' },
  tiba: { judul: 'Sudah sampai di lokasi?', bantu: 'Ambil foto barang di mobil sebelum dibongkar.', tombol: 'Simpan, mulai bongkar', ok: 'Tercatat sudah tiba.', foto: 'Foto sebelum bongkar' },
  bongkar: { judul: 'Ceklis barang yang diturunkan', bantu: 'Ketuk baris setelah barangnya turun dan jumlahnya cocok.', tombol: 'Selesaikan pengantaran', ok: 'Pengantaran selesai.', target: 'loaded', foto: 'Foto barang yang sudah turun' },
  gagal: { judul: 'Lapor gagal antar', tombol: 'Kirim laporan gagal', ok: 'Laporan terkirim. Bawa barang kembali ke gudang.', foto: 'Foto kondisi di lokasi', alasan: 'Kenapa tidak bisa diantar?' },
  kembali: { judul: 'Terima barang kembali', bantu: 'Hitung barang yang masih layak jual. Jumlah ini masuk lagi ke stok.', tombol: 'Terima ke stok', ok: 'Stok sudah ditambah.', target: 'sisa' },
  batal: { judul: 'Batalkan nota', tombol: 'Batalkan nota', ok: 'Nota dibatalkan.', alasan: 'Alasan pembatalan' },
};

/** Kecilkan foto dan tempelkan keterangan langsung di gambarnya. */
async function olahFoto(file, baris) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const skala = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * skala); c.height = Math.round(bmp.height * skala);
  const g = c.getContext('2d');
  g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const fs = Math.max(12, Math.round(c.width / 38)), tinggi = fs * 1.4 * baris.length + fs;
  g.fillStyle = 'rgba(16,28,46,.8)'; g.fillRect(0, c.height - tinggi, c.width, tinggi);
  g.fillStyle = '#fff';
  baris.forEach((t, i) => { g.font = `${i ? 400 : 700} ${fs}px "Archivo Variable", Arial, sans-serif`; g.fillText(t, fs, c.height - tinggi + fs * 1.5 + i * fs * 1.4, c.width - fs * 2); });
  return c.toDataURL('image/jpeg', 0.75);
}

export default function Tindakan({ aksi: awal, nota, onDone }) {
  const user = useUser(), toast = useToast(), fotoId = useId();
  const [aksi, setAksi] = useState(awal), [buka, setBuka] = useState(awal !== 'batal');
  const s = SET[aksi], simpanan = `ceklis-${nota.id}-${aksi}`;
  const target = (i) => (s.target === 'sisa' ? Math.round(((i.loaded ?? 0) - (i.received ?? 0)) * 1000) / 1000 : i[s.target]);
  const barang = s.target ? nota.items.filter((i) => target(i) > 0) : [];
  // Ceklis disimpan di HP supaya bisa dilanjutkan kalau aplikasi tertutup.
  const [isi, setIsi] = useState(() => { try { return JSON.parse(localStorage.getItem(`ceklis-${nota.id}-${awal}`)) ?? {}; } catch { return {}; } });
  const [fotos, setFotos] = useState([]), [note, setNote] = useState(''), [receiver, setReceiver] = useState('');
  const [error, setError] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => { if (s.target) try { localStorage.setItem(simpanan, JSON.stringify(isi)); } catch { /* penyimpanan penuh: ceklis tetap jalan di layar */ } }, [isi, simpanan, s.target]);

  const set = (id, v) => setIsi((p) => { const n = { ...p }; if (v) n[id] = v; else delete n[id]; return n; });
  const siap = (i) => { const v = isi[i.id]; return !!v && (v.sama || (!Number.isNaN(bacaAngka(v.qty)) && !!v.reason)); };
  const selesai = barang.filter(siap), beda = barang.some((i) => isi[i.id] && !isi[i.id].sama);
  const kurang = [barang.length > selesai.length && `${barang.length - selesai.length} barang belum diperiksa`, s.foto && !fotos.length && 'foto belum diambil', s.alasan && !note.trim() && 'alasan belum diisi'].filter(Boolean);

  const ambil = async (e) => {
    const files = [...e.target.files].slice(0, 5 - fotos.length); e.target.value = ''; setError(null);
    try {
      const now = new Date(), baru = [];
      for (const f of files) baru.push(await olahFoto(f, [`${nota.no}, ${TAHAP_FOTO[aksi]}`, `Petugas ${user.name}${nota.driver ? `, supir ${nota.driver}, ${nota.vehicle} ${nota.plate}` : ''}`, `${tanggal(now)} ${jam(now)}`]));
      setFotos((p) => [...p, ...baru]);
    } catch { setError(new Error('Foto tidak bisa dibaca. Ambil ulang dengan kamera.')); }
  };
  const kirim = async () => {
    setBusy(true); setError(null);
    try {
      const items = s.target ? nota.items.map((i) => { const v = isi[i.id]; return { id: i.id, qty: target(i) > 0 && !v.sama ? bacaAngka(v.qty) : target(i) ?? 0, reason: v && !v.sama ? v.reason : '' }; }) : undefined;
      const r = await api(`/notas/${nota.id}/aksi`, { method: 'POST', body: { type: aksi, items, photos: fotos, note, receiver } });
      localStorage.removeItem(simpanan);
      toast(aksi === 'cek' && r.status === 'menunggu_muat' ? 'Selisih dilaporkan. Gudang akan memeriksa ulang muatan.' : s.ok);
      onDone();
    } catch (e) { setError(e); if (e.status === 409) onDone(); } finally { setBusy(false); }
  };

  if (!buka) return <button type="button" className="btn danger" onClick={() => setBuka(true)}>Batalkan nota</button>;
  return (
    <section className={`panel tindakan ${['gagal', 'batal'].includes(aksi) ? '' : 'utama'}`}>
      <h2>{s.judul}</h2>
      {s.bantu && <p>{s.bantu}</p>}
      {s.target && <>
        <div className="truck-box">
          <TruckLoad items={barang} done={new Set(selesai.map((i) => i.id))} label={`${selesai.length} dari ${barang.length} barang sudah diperiksa`} />
          <p aria-live="polite"><strong>{selesai.length} dari {barang.length}</strong> barang diperiksa</p>
        </div>
        <ul className="ceklis">
          {barang.map((i) => {
            const v = isi[i.id];
            return (
              <li key={i.id} className={v ? (v.sama ? 'ok' : 'beda') : ''}>
                <button type="button" className="ceklis-main" aria-pressed={!!v?.sama} onClick={() => set(i.id, v?.sama ? null : { sama: true })}>
                  <i aria-hidden="true">{v?.sama && <Check size={20} strokeWidth={3} />}</i><span>{i.name}</span><strong>{angka(target(i))} <small>{i.unit}</small></strong>
                </button>
                {v && !v.sama ? (
                  <div className="ceklis-beda">
                    <label>Jumlah sebenarnya<input inputMode="decimal" autoFocus value={v.qty} onChange={(e) => set(i.id, { ...v, qty: e.target.value })} /></label>
                    <label>Alasan<select value={v.reason} onChange={(e) => set(i.id, { ...v, reason: e.target.value })}><option value="">Pilih alasan</option>{ALASAN[aksi].map((a) => <option key={a}>{a}</option>)}</select></label>
                  </div>
                ) : <button type="button" className="link" onClick={() => set(i.id, { qty: '', reason: '' })}>Jumlah berbeda</button>}
              </li>
            );
          })}
        </ul>
      </>}
      {s.foto && (
        <div className="field">
          <span className="label" id={`${fotoId}l`}>{s.foto}</span>
          <div className="ambil">
            {fotos.map((f, n) => <figure key={n}><img src={f} alt={`Foto ${n + 1}`} /><button type="button" className="icon-btn" aria-label={`Hapus foto ${n + 1}`} onClick={() => setFotos(fotos.filter((_, x) => x !== n))}><Trash2 size={18} /></button></figure>)}
            {fotos.length < 5 && <label className="kamera"><input id={fotoId} className="sr" type="file" accept="image/*" capture="environment" aria-labelledby={`${fotoId}l`} onChange={ambil} /><Camera size={26} aria-hidden="true" />{fotos.length ? 'Tambah foto' : 'Ambil foto'}</label>}
          </div>
        </div>
      )}
      {['bongkar', 'serah'].includes(aksi) && <Field label="Nama penerima (boleh kosong)">{(id) => <input id={id} maxLength={100} value={receiver} onChange={(e) => setReceiver(e.target.value)} />}</Field>}
      <Field label={s.alasan ?? 'Catatan (boleh kosong)'}>{(id) => <textarea id={id} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      {error && <ErrorNote error={error} />}
      <div className="form-actions">
        <button type="button" className={aksi === 'batal' || aksi === 'gagal' ? 'btn danger' : 'btn primary'} disabled={busy || !!kurang.length} onClick={kirim}>{busy ? 'Mengirim…' : aksi === 'cek' && beda ? 'Laporkan selisih ke gudang' : s.tombol}</button>
        {aksi === 'gagal' && <button type="button" className="btn ghost" onClick={() => setAksi(awal)}>Kembali</button>}
        {aksi === 'batal' && <button type="button" className="btn ghost" onClick={() => setBuka(false)}>Tidak jadi</button>}
        {kurang.length > 0 && <p className="hint">Belum bisa dikirim: {kurang.join(', ')}.</p>}
      </div>
      {['tiba', 'bongkar'].includes(aksi) && <button type="button" className="link" onClick={() => { setAksi('gagal'); setFotos([]); setNote(''); }}>Tidak bisa diantar? Lapor gagal antar</button>}
    </section>
  );
}
