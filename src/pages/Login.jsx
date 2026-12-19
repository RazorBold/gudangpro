import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Field } from '../ui.jsx';
import { TruckLoad } from '../Truck.jsx';
import { PERAN } from '../user.js';

const MUATAN = ['Semen', 'Bata', 'Besi', 'Cat', 'Kayu', 'Keramik', 'Semen', 'Pipa', 'Bata', 'Semen'].map((category, id) => ({ id, category }));
const TERISI = new Set([0, 1, 2, 3, 4, 5, 6, 7]);

export default function Login({ onLogin }) {
  const [mode, setMode] = useState(null), [f, setF] = useState({ username: '', password: '' });
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api('/mode').then(setMode, (e) => setError(e.message)); }, []);
  const masuk = async (url, body) => {
    setBusy(true); setError('');
    try { onLogin(await api(url, { method: 'POST', body })); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <div className="login">
      <section className="login-art">
        <div className="brand"><img src="/icon.svg" alt="" width="42" height="42" /><span>GudangPro</span></div>
        <h1>Yang keluar dari gudang sama dengan yang sampai ke customer.</h1>
        <TruckLoad items={MUATAN} done={TERISI} label="Truk bak berisi semen, bata, besi, cat, dan barang bangunan lain" />
      </section>
      <section className="login-form">
        <form onSubmit={(e) => { e.preventDefault(); masuk('/login', f); }}>
          <h2>Masuk ke akun</h2>
          <Field label="Username">{(id) => <input id={id} autoComplete="username" autoCapitalize="none" required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />}</Field>
          <Field label="Password">{(id) => <input id={id} type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
          {error && <p className="note red" role="alert">{error}</p>}
          <button className="btn primary wide" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk'}</button>
        </form>
        {mode?.demo && (
          <div className="demo">
            <h3>Coba sebagai</h3>
            <div className="demo-list">
              {mode.accounts.map((a) => (
                <button type="button" key={a.username} disabled={busy} onClick={() => masuk('/demo-login', { username: a.username })}>
                  <strong>{a.name}</strong><span>{a.roles.map((r) => PERAN[r]).join(', ')}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
