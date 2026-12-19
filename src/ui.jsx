import { createContext, useCallback, useContext, useId, useRef, useState } from 'react';
import { AlertTriangle, Ban, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, MapPin, Package, PackageCheck, RotateCcw, Truck, XCircle } from 'lucide-react';

export const STATUS = {
  menunggu_muat: ['Menunggu muat', 'amber', Package],
  menunggu_serah: ['Menunggu diambil', 'amber', PackageCheck],
  menunggu_cek: ['Menunggu cek supir', 'amber', ClipboardCheck],
  diantar: ['Sedang diantar', 'blue', Truck],
  tiba: ['Tiba di lokasi', 'blue', MapPin],
  selesai: ['Selesai', 'green', CheckCircle2],
  selisih: ['Ada selisih', 'red', AlertTriangle],
  gagal: ['Gagal antar', 'red', XCircle],
  kembali: ['Kembali ke gudang', 'gray', RotateCcw],
  batal: ['Dibatalkan', 'gray', Ban],
};
export function Status({ value }) {
  const [label, tone, Icon] = STATUS[value];
  return <span className={`status ${tone}`}><Icon size={15} aria-hidden="true" />{label}</span>;
}

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [msg, setMsg] = useState(null);
  const timer = useRef();
  const show = useCallback((text, tone = 'ok') => {
    clearTimeout(timer.current);
    setMsg({ text, tone });
    timer.current = setTimeout(() => setMsg(null), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toast-wrap" role="status" aria-live="polite">{msg && <p className={`toast ${msg.tone}`}>{msg.text}</p>}</div>
    </ToastCtx.Provider>
  );
}

export function Field({ label, hint, children }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function PageHead({ title, sub, children }) {
  return (
    <header className="page-head">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function Pager({ page, size, total, unit, onPage }) {
  const akhir = Math.max(1, Math.ceil(total / size));
  return (
    <nav className="pager" aria-label="Halaman">
      <span>{Math.min((page - 1) * size + 1, total)}–{Math.min(page * size, total)} dari {total.toLocaleString('id-ID')} {unit}</span>
      {akhir > 1 && (
        <div>
          <button type="button" className="icon-btn" aria-label="Halaman sebelumnya" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft /></button>
          <span>{page} / {akhir.toLocaleString('id-ID')}</span>
          <button type="button" className="icon-btn" aria-label="Halaman berikutnya" disabled={page >= akhir} onClick={() => onPage(page + 1)}><ChevronRight /></button>
        </div>
      )}
    </nav>
  );
}

export function Loading({ rows = 5 }) {
  return <div className="skeleton" aria-busy="true" aria-label="Memuat data">{Array.from({ length: rows }, (_, i) => <span key={i} />)}</div>;
}
export function ErrorNote({ error, retry }) {
  return <div className="note red" role="alert"><p>{error.message}</p>{retry && <button type="button" className="btn small" onClick={retry}>Coba lagi</button>}</div>;
}
export function Empty({ title, children }) {
  return <div className="empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>;
}
