import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import { useApi, waktu } from '../api.js';
import { Empty, ErrorNote, Loading, PageHead, Pager, Status } from '../ui.jsx';
import { useUser } from '../user.js';

const LANGKAH = { menunggu_muat: 'Tunggu gudang selesai memuat', menunggu_cek: 'Cek barang sebelum berangkat', diantar: 'Foto saat tiba di lokasi', tiba: 'Bongkar dan ceklis barang' };
const URUT = ['tiba', 'diantar', 'menunggu_cek', 'menunggu_muat'];

export default function Tugas() {
  const user = useUser(), [riwayat, setRiwayat] = useState(false), [page, setPage] = useState(1);
  const { data, error, reload } = useApi(`/notas?supir=${user.id}&${riwayat ? `status=selesai&page=${page}` : 'status=aktif'}`, 8000);
  const rows = data && (riwayat ? data.rows : data.rows.filter((n) => LANGKAH[n.status]).sort((a, b) => URUT.indexOf(a.status) - URUT.indexOf(b.status)));
  return (
    <div className="sempit">
      <PageHead title={riwayat ? 'Riwayat saya' : 'Tugas saya'} sub={rows && !riwayat ? (rows.length ? `${data.total} nota perlu diselesaikan` : undefined) : undefined} />
      <div className="tabs" role="group" aria-label="Pilih daftar">
        <button type="button" aria-pressed={!riwayat} onClick={() => setRiwayat(false)}>Tugas</button>
        <button type="button" aria-pressed={riwayat} onClick={() => { setRiwayat(true); setPage(1); }}>Riwayat</button>
      </div>
      {error && <ErrorNote error={error} retry={reload} />}
      {!rows ? !error && <Loading /> : !rows.length ? <Empty title={riwayat ? 'Belum ada pengantaran selesai' : 'Tidak ada tugas'}>{!riwayat && 'Nota baru akan muncul otomatis di sini.'}</Empty> : (
        <><ul className="tugas">
          {rows.map((n) => (
            <li key={n.id}><Link to={`/nota/${n.id}`} className="panel">
              <div className="tugas-top"><strong>{n.customer}</strong><Status value={n.status} /></div>
              <p><MapPin size={17} aria-hidden="true" />{n.address}</p>
              <div className={n.status === 'menunggu_muat' ? 'tugas-next tunggu' : 'tugas-next'}><span>{riwayat ? `Selesai ${waktu(n.done_at)}` : LANGKAH[n.status]}</span><ChevronRight size={20} aria-hidden="true" /></div>
              <small>{n.no}, {n.item_count} jenis barang, {n.plate}</small>
            </Link></li>
          ))}
        </ul>
        {riwayat && <Pager {...data} unit="nota" onPage={setPage} />}</>
      )}
    </div>
  );
}
