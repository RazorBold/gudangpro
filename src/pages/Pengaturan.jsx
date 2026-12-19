import { useState } from 'react';
import { api, useApi } from '../api.js';
import { ErrorNote, Field, Loading, PageHead, useToast } from '../ui.jsx';
import { PERAN, useUser } from '../user.js';

function FormAkun({ onSaved }) {
  const toast = useToast(), kosong = { name: '', username: '', password: '', roles: [] }, [f, setF] = useState(kosong), [err, setErr] = useState(null);
  const simpan = async (e) => {
    e.preventDefault(); setErr(null);
    try { await api('/users', { method: 'POST', body: f }); toast(`Akun ${f.name} dibuat`); setF(kosong); onSaved(); } catch (x) { setErr(x); }
  };
  const on = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="form tambah" onSubmit={simpan}>
      <h3>Tambah akun</h3>
      <div className="cols tiga">
        <Field label="Nama">{(id) => <input id={id} required {...on('name')} />}</Field>
        <Field label="Username">{(id) => <input id={id} required autoCapitalize="none" autoComplete="off" {...on('username')} />}</Field>
        <Field label="Password">{(id) => <input id={id} type="password" required minLength={8} autoComplete="new-password" {...on('password')} />}</Field>
      </div>
      <div className="pilih" role="group" aria-label="Peran">{Object.entries(PERAN).map(([k, t]) => <label key={k}><input type="checkbox" checked={f.roles.includes(k)} onChange={(e) => setF({ ...f, roles: e.target.checked ? [...f.roles, k] : f.roles.filter((x) => x !== k) })} />{t}</label>)}</div>
      {err && <ErrorNote error={err} />}
      <div className="form-actions"><button className="btn">Tambah akun</button></div>
    </form>
  );
}

export default function Pengaturan() {
  const me = useUser(), toast = useToast(), { data: mode } = useApi('/mode'), u = useApi('/users'), v = useApi('/vehicles');
  const [mobil, setMobil] = useState({ name: '', plate: '' }), [err, setErr] = useState(null), buka = mode && !mode.demo, [tab, setTab] = useState('akun');
  const ubah = async (url, body, muat) => { try { await api(url, { method: 'PATCH', body }); muat(); } catch (x) { toast(x.message, 'err'); } };
  const tambahMobil = async (e) => {
    e.preventDefault(); setErr(null);
    try { await api('/vehicles', { method: 'POST', body: mobil }); toast(`${mobil.plate.toUpperCase()} ditambahkan`); setMobil({ name: '', plate: '' }); v.reload(); } catch (x) { setErr(x); }
  };
  return (
    <>
      <PageHead title="Pengaturan" sub="Atur siapa yang bisa masuk dan mobil yang dipakai mengantar." />
      {mode?.demo && <p className="note amber">Mode demo: akun dan mobil hanya bisa dilihat supaya akun contoh tidak berubah.</p>}
      <div className="tabs" role="group" aria-label="Pilih pengaturan">
        {[['akun', 'Akun', u.data], ['mobil', 'Mobil', v.data]].map(([k, t, d]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}{d && ` (${d.filter((x) => x.active).length})`}</button>)}
      </div>
      {tab === 'akun' && <section className="panel">
        <h2>Akun</h2>
        {u.error && <ErrorNote error={u.error} retry={u.reload} />}
        {!u.data ? !u.error && <Loading /> : (
          <ul className="daftar">{u.data.map((a) => (
            <li key={a.id} className={a.active ? '' : 'mati'}><div><strong>{a.name}</strong><span>{a.username}, {a.roles.map((r) => PERAN[r]).join(' dan ')}{!a.active && ', nonaktif'}</span></div>
              {buka && a.id !== me.id && <button type="button" className="btn small" onClick={() => ubah(`/users/${a.id}`, { active: !a.active }, u.reload)}>{a.active ? 'Nonaktifkan' : 'Aktifkan'}</button>}</li>
          ))}</ul>
        )}
        {buka && <FormAkun onSaved={u.reload} />}
      </section>}
      {tab === 'mobil' && <section className="panel">
        <h2>Mobil</h2>
        {v.error && <ErrorNote error={v.error} retry={v.reload} />}
        {!v.data ? !v.error && <Loading rows={3} /> : (
          <ul className="daftar">{v.data.map((m) => (
            <li key={m.id} className={m.active ? '' : 'mati'}><div><strong>{m.name}</strong><span><span className="plat">{m.plate}</span>{!m.active && ' Nonaktif'}</span></div>
              {buka && <button type="button" className="btn small" onClick={() => ubah(`/vehicles/${m.id}`, { active: !m.active }, v.reload)}>{m.active ? 'Nonaktifkan' : 'Aktifkan'}</button>}</li>
          ))}</ul>
        )}
        {buka && (
          <form className="form tambah" onSubmit={tambahMobil}>
            <h3>Tambah mobil</h3>
            <div className="cols">
              <Field label="Nama mobil">{(id) => <input id={id} required value={mobil.name} onChange={(e) => setMobil({ ...mobil, name: e.target.value })} />}</Field>
              <Field label="Plat nomor">{(id) => <input id={id} required value={mobil.plate} onChange={(e) => setMobil({ ...mobil, plate: e.target.value })} />}</Field>
            </div>
            {err && <ErrorNote error={err} />}
            <div className="form-actions"><button className="btn">Tambah mobil</button></div>
          </form>
        )}
      </section>}
    </>
  );
}
