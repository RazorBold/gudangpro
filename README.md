# GudangPro

Kontrol gudang dan pengiriman toko bangunan.

React + Vite di depan, Express di belakang, Postgres di Neon. Satu layanan Render melayani keduanya.

## Menjalankan di komputer

```
npm install
npm run dev      # buka http://localhost:5173
npm test         # tes alur nota, stok, dan batasan akun (database sementara di memori)
```

Salin `.env.example` menjadi `.env`. Jika `DATABASE_URL` kosong, aplikasi memakai database lokal di folder `.data`. Isi data contoh dengan `npm run seed` (hanya berjalan pada database kosong).

## Deploy ke Render

1. Simpan proyek ini di repo GitHub.
2. Di Render pilih **New > Blueprint**, lalu pilih repo tersebut. `render.yaml` terbaca otomatis.
3. Isi `DATABASE_URL` dengan nilai dari `.env`.

## Sebelum dipakai toko sungguhan

- Buat database Neon baru tanpa data contoh dan buat akun pemilik dengan password sendiri.
- Ubah `DEMO_MODE` menjadi `false`. Selama `true`, siapa pun yang punya tautan bisa masuk sebagai akun contoh.
- Foto disimpan di Postgres. Pindahkan ke penyimpanan objek (misalnya Cloudflare R2) sebelum jumlahnya besar.
