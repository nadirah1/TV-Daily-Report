# TV Daily Pulse

**TV Daily Pulse** ialah papan pemuka prestasi penyiaran harian untuk memantau jumlah tontonan (*viewership*), syer pasaran (*market share*), sorotan utama harian, dan perbandingan rancangan waktu perdana (*primetime* 7:00 PM – 12:00 AM) berbanding saluran pesaing utama.

---

## Pautan Aplikasi

Anda boleh terus mencuba dan menggunakan aplikasi ini melalui pautan di bawah:

**[Buka Aplikasi TV Daily Pulse](https://ais-pre-fwxnerek2feu56trgduce4-420009313324.asia-east1.run.app)**

---

## Fungsi Utama

1. **Papan Pemuka Prestasi Harian (*Daily Performance Dashboard*)**
   - Paparan ringkas **Current Day Viewership** dan **Current Day Share** berserta graf trend 7 hari dan perbandingan YTD (*Year-to-Date*).
   - Penukar tarikh pantas untuk melihat laporan mengikut hari atau menambah tarikh laporan baharu.
   - Bahagian **Key Highlights** yang boleh disunting terus di skrin.
   - Jadual **Primetime Performance (7:00 PM – 12:00 AM)** untuk membandingkan prestasi rancangan saluran sendiri dengan 4 saluran pesaing.
   - Pratonton dan muat turun lampiran data asal dalam format `.xlsx` atau `.csv` melalui butang **Open Sheet**.

2. **Kemas Kini & Muat Naik Data (*Update Daily Report*)**
   - Sokongan muat naik fail Excel atau CSV (`.xlsx`, `.xls`, `.csv`) secara *drag-and-drop* atau pilih fail dari komputer.
   - Pengiraan **Auto-Variance** secara langsung berbanding purata 7 hari apabila angka tontonan diubah.
   - Sokongan lebih daripada satu rancangan bagi setiap slot masa (`+ Add Program`) serta penapisan automatik untuk program di bawah 5 minit.
   - Tetapan nama saluran (*Own Channel* dan saluran pesaing) yang boleh diubah suai mengikut keperluan.

3. **Eksport & Kongsi Laporan (*Export & Share*)**
   - **PDF Preview & Muat Turun PDF**: Menjana fail PDF laporan harian yang kemas dan sedia untuk dikongsi.
   - **Ringkasan Teks (WhatsApp / E-mel)**: Menjana teks ringkasan automatik yang boleh disalin dengan satu klik (**Copy Text Summary**).

---

## Cara Menggunakan Secara Ringkas

1. Buka [pautan aplikasi](https://ais-pre-fwxnerek2feu56trgduce4-420009313324.asia-east1.run.app) dan pilih tarikh laporan yang ingin disemak.
2. Klik **Update Data** untuk memuat naik fail Excel/CSV baharu atau mengemas kini angka rancangan serta sorotan harian secara manual, kemudian tekan **Generate & Update Dashboard**.
3. Klik **Export / Share** untuk menyemak pratonton laporan, menyalin ringkasan WhatsApp/E-mel, atau memuat turun fail PDF.

---

## Menjalankan Projek Secara Tempatan (*Local Setup*)

Jika anda ingin menjalankan kod ini di komputer sendiri:

1. Pastikan **Node.js** telah dipasang.
2. Pasang kebergantungan projek:
   ```bash
   npm install
   ```
3. Mulakan pelayan pembangunan:
   ```bash
   npm run dev
   ```
4. Buka pelayar web dan layari `http://localhost:3000`.
