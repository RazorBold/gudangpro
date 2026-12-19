import { AnimatePresence, motion } from 'motion/react';

// Satu gambar muatan per kategori barang, digambar di kotak 50 × 30.
const GOODS = {
  Semen: <><rect x="1" y="3" width="48" height="26" rx="8" fill="#d8cdb4" /><path d="M9 3v26M41 3v26" stroke="#b5a887" strokeWidth="2" /><rect x="15" y="10" width="20" height="12" rx="2" fill="#0d7f5f" /></>,
  Besi: <>{[6, 13, 20, 27].map((y) => <g key={y}><path d={`M2 ${y}h46`} stroke="#6a7686" strokeWidth="5" /><path d={`M2 ${y - 1.5}h46`} stroke="#93a0b0" strokeWidth="1.500" /></g>)}</>,
  Bata: <>{[[1, 2], [18, 2], [35, 2], [1, 11], [10, 11], [27, 11], [1, 20], [18, 20], [35, 20]].map(([x, y], i) => <rect key={i} x={x} y={y} width={y === 11 && x === 1 ? 7 : y === 11 && x === 27 ? 22 : 15} height="8" rx="1" fill={i % 2 ? '#b25a3c' : '#c46a49'} />)}</>,
  Pasir: <path d="M0 30C8 24 13 8 25 7s17 17 25 23z" fill="#d6b36c" />,
  Cat: <>{[3, 27].map((x) => <g key={x}><path d={`M${x} 8h20l-2 21h-16z`} fill="#f5f7fa" stroke="#a9b4c2" strokeWidth="1.500" /><path d={`M${x + 1} 14h18l-.8 8h-16.400z`} fill="#2f6fd0" /><path d={`M${x - 0.5} 7h21`} stroke="#8693a5" strokeWidth="3" /></g>)}</>,
  Pipa: <>{[7, 16, 25].map((y) => <g key={y}><path d={`M4 ${y}h44`} stroke="#c3ccd7" strokeWidth="8" /><ellipse cx="4.500" cy={y} rx="2.500" ry="4" fill="#5f6d80" /></g>)}</>,
  Keramik: <><rect x="2" y="3" width="46" height="26" rx="2" fill="#c79b64" /><path d="M2 12h46" stroke="#a67d49" strokeWidth="2" /><rect x="18" y="15" width="14" height="10" fill="#f1e6d3" /></>,
  Kayu: <>{[4, 10, 16, 22, 28].map((y, i) => <path key={y} d={`M1 ${y}h48`} stroke={i % 2 ? '#b98953' : '#d3a56c'} strokeWidth="5" />)}</>,
};
const BOX = <><rect x="3" y="4" width="44" height="25" rx="2" fill="#bd9668" /><path d="M21 4h8v25h-8z" fill="#d9bb93" /></>;

/** Bak truk terisi sesuai barang yang sudah diceklis. Garis putus-putus berarti barang belum diperiksa. */
export function TruckLoad({ items, done, label }) {
  const shown = items.slice(0, 10);
  const per = Math.max(1, Math.min(4, Math.floor(10 / Math.max(1, shown.length))));
  const slots = shown.flatMap((it) => Array.from({ length: per }, (_, i) => ({ key: `${it.id}-${i}`, it }))).slice(0, 10);
  return (
    <svg className="truck-load" viewBox="0 0 410 152" role="img" aria-label={label}>
      <path d="M4 149h402" stroke="#b9c3d0" strokeWidth="2" strokeLinecap="round" />
      {slots.map(({ key, it }, i) => {
        const x = 24 + (i % 5) * 53, y = 78 - Math.floor(i / 5) * 32;
        return (
          <g key={key} transform={`translate(${x} ${y})`}>
            {!done.has(it.id) && <rect x="1.500" y="2.500" width="47" height="26" rx="4" fill="none" stroke="#93a1b4" strokeWidth="1.500" strokeDasharray="4 4" />}
            <AnimatePresence initial={false}>
              {done.has(it.id) && (
                <motion.g key="isi" initial={{ y: -34, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -18, opacity: 0 }}
                  transition={{ duration: 0.32, delay: (i % per) * 0.05, ease: [0.16, 1, 0.3, 1] }}>
                  {GOODS[it.category] ?? BOX}
                </motion.g>
              )}
            </AnimatePresence>
          </g>
        );
      })}
      <path d="M14 108h282v18H14z" fill="#0d7f5f" />
      <path d="M14 108h282v4H14zM68 108v18M124 108v18M180 108v18M236 108v18" fill="#35a883" stroke="#086148" strokeWidth="1.500" />
      <path d="M10 126h384v7H10z" fill="#22324a" />
      <path d="M304 62h46q6 0 9 5l21 33q4 4 4 9v17h-80z" fill="#f6f8fb" stroke="#9aa7b8" strokeWidth="1.500" />
      <path d="M314 72h33l17 28h-50z" fill="#5b7794" />
      <path d="M312 108h14" stroke="#9aa7b8" strokeWidth="3" strokeLinecap="round" />
      <path d="M376 110h9v8h-9z" fill="#f2b84b" />
      {[72, 112, 340].map((x) => <g key={x}><circle cx={x} cy="133" r="16" fill="#1c2635" /><circle cx={x} cy="133" r="6.500" fill="#b9c3d0" /></g>)}
    </svg>
  );
}

export function TruckMini() {
  return (
    <svg viewBox="0 0 52 28" aria-hidden="true">
      <path d="M6 4h8v7H6zM15 4h8v7h-8zM24 4h8v7h-8z" fill="#e5b257" />
      <path d="M3 11h32v9H3z" fill="#0d7f5f" />
      <path d="M36 6h7l6 8v6H36z" fill="#1d3a5f" />
      <path d="M38.500 8.500h3.500l3.500 5h-7z" fill="#cfe0f2" />
      <circle cx="11" cy="22" r="4.500" fill="#1c2635" stroke="#fff" strokeWidth="1.500" /><circle cx="41" cy="22" r="4.500" fill="#1c2635" stroke="#fff" strokeWidth="1.500" />
    </svg>
  );
}
