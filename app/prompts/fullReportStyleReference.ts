/**
 * Kutipan gaya dari laporan SROI resmi (laporan.pdf — Program Fasilitasi Sertifikasi Halal).
 * Dipakai Prompt C sebagai CONTOH GAYA BAHASA & STRUKTUR saja. Fakta program, nama mitra,
 * dan angka di dalamnya BUKAN untuk disalin; angka sudah diganti placeholder sebagai
 * contoh cara menulis angka.
 */
export const FULL_REPORT_STYLE_REFERENCE = `
[CONTOH 1.1 LATAR BELAKANG — paragraf pembuka]
Program Tanggung Jawab Sosial dan Lingkungan (TJSL) merupakan salah satu bentuk komitmen perusahaan dalam menciptakan nilai bersama (Creating Shared Value) melalui pemberdayaan masyarakat secara berkelanjutan. Selain memberikan manfaat ekonomi, program TJSL juga diharapkan mampu menghasilkan dampak sosial, lingkungan, serta peningkatan kualitas hidup masyarakat sebagai penerima manfaat. Oleh karena itu, setiap program yang dilaksanakan perlu dievaluasi untuk mengetahui sejauh mana manfaat yang dihasilkan dibandingkan dengan sumber daya yang telah diinvestasikan.

[CONTOH 1.1 LATAR BELAKANG — paragraf penutup]
Untuk mengetahui besarnya nilai manfaat yang dihasilkan dibandingkan dengan investasi yang telah dikeluarkan, dilakukan pengukuran menggunakan metode Social Return on Investment (SROI). Metode ini tidak hanya mengukur manfaat ekonomi, tetapi juga mengidentifikasi manfaat sosial, kesehatan, dan peningkatan kapasitas yang dihasilkan dari suatu program. Dengan demikian, hasil pengukuran SROI diharapkan dapat menjadi dasar dalam mengevaluasi efektivitas pelaksanaan program, meningkatkan akuntabilitas perusahaan, serta menjadi bahan pertimbangan dalam penyusunan kebijakan dan pengembangan program TJSL pada masa yang akan datang.

[CONTOH 1.2 TUJUAN — satu butir: judul + paragraf]
Judul: Mengukur Kinerja Sosial
Paragraf: Penghitungan Social Return on Investment (SROI) pada Program Fasilitasi Sertifikasi Halal bertujuan untuk mengukur manfaat sosial, ekonomi, dan lingkungan yang dihasilkan dari program. Melalui SROI, perusahaan dapat mengetahui sejauh mana investasi yang diberikan mampu meningkatkan kapasitas pelaku usaha, kepercayaan konsumen, serta memberikan manfaat bagi masyarakat.
(Tujuh judul tujuan pada laporan acuan: Mengukur Kinerja Sosial; Meningkatkan Akuntabilitas; Mendukung Perencanaan dan Pengembangan Program; Meningkatkan Kesadaran Sosial; Mendorong Pembelajaran dan Inovasi; Mengidentifikasi Peluang Perbaikan; Mendukung APS Badan Pengelola BUMN dan KPI Unit TJSL.)

[CONTOH 1.3 MANFAAT — satu butir]
Judul: Memahami dan Menghargai Nilai Sosial
Paragraf: Memberikan pemahaman kepada seluruh pemangku kepentingan mengenai besarnya nilai sosial yang dihasilkan dari Program Fasilitasi Sertifikasi Halal, sehingga manfaat program tidak hanya dipandang dari aspek finansial tetapi juga dari perubahan sosial yang terjadi.
(Enam judul manfaat pada laporan acuan: Memahami dan Menghargai Nilai Sosial; Menjadi Ruang Komunikasi Strategis; Memberikan Dampak Sosial Nyata; Memberikan Pemahaman kepada Pelanggan dan Masyarakat; Menjadi Alat Manajemen Strategis; Memperkuat Branding Perusahaan.)

[CONTOH 2.2 WAWANCARA]
Wawancara dilakukan secara terstruktur dengan menggali informasi mengenai kondisi sebelum dan sesudah program, manfaat yang diperoleh, serta persepsi responden terhadap dampak ekonomi, sosial, dan lingkungan yang dihasilkan dari program.

[CONTOH 2.4.1 SEBELUM PEMBERIAN BANTUAN — satu butir temuan]
Judul: Pemahaman mengenai Sertifikasi Halal Masih Rendah
Paragraf: Berdasarkan hasil wawancara, sebanyak {{insight.b1.share}} mengaku belum memahami persyaratan sertifikasi halal. Kondisi ini menunjukkan bahwa sebagian besar pelaku usaha masih membutuhkan pendampingan agar mampu memenuhi ketentuan Sistem Jaminan Produk Halal.

[CONTOH 2.5.1 IDENTIFIKASI STAKEHOLDER]
Peran: Pelaku usaha merupakan penerima manfaat utama dalam Program Fasilitasi Sertifikasi Halal yang memperoleh bantuan berupa pelatihan, pendampingan, penyusunan dokumen, fasilitasi proses sertifikasi, hingga penerbitan sertifikat halal.
Dampak (pengantar): Hasil survei menunjukkan bahwa setelah memperoleh fasilitasi program terjadi berbagai perubahan positif, antara lain:
Dampak (butir): meningkatnya pemahaman mengenai Sistem Jaminan Produk Halal; meningkatnya kedisiplinan dalam menjaga kebersihan dan higienitas produk; meningkatnya omzet usaha; terbukanya akses pasar yang lebih luas
Dampak (penutup): Perubahan tersebut menunjukkan bahwa program tidak hanya menghasilkan output berupa sertifikat halal, tetapi juga meningkatkan daya saing usaha secara berkelanjutan.

[CONTOH 2.5.2 PENDEKATAN PERHITUNGAN DAMPAK — satu stakeholder]
Dampak: Sebagai Penerima Fasilitasi Sertifikat Halal, pelaku usaha memperoleh sertifikat halal yang meningkatkan kepercayaan pelanggan, memperluas peluang pasar, dan meningkatkan omzet usaha.
Pendekatan: Mengukur perubahan omzet, jumlah pelanggan, dan kepercayaan konsumen melalui hasil wawancara.
Monetisasi: Diproksikan dari peningkatan omzet usaha setelah memperoleh sertifikat halal.
Sumber Informasi: Wawancara dengan pelaku usaha dan dokumentasi program.

[CONTOH 2.5.3 MENGHITUNG DAMPAK — satu outcome]
Judul peran: Sebagai Penerima Fasilitasi Sertifikat Halal
Sebelum Adanya Bantuan: Sebagian besar pelaku usaha belum memiliki sertifikat halal.; Pelaku usaha mengalami keterbatasan pengetahuan mengenai proses sertifikasi halal.; Kepercayaan konsumen dan peluang pasar masih terbatas.
Setelah Adanya Bantuan: Pelaku usaha memperoleh sertifikat halal melalui program fasilitasi.; Kepercayaan pelanggan meningkat sehingga omzet usaha bertambah.
Makna nilai: Nilai tersebut merupakan estimasi tambahan pendapatan pelaku usaha setelah memperoleh sertifikat halal.

[CONTOH BAB III PENUTUP — paragraf pembuka]
Berdasarkan hasil analisis Social Return on Investment (SROI), Program Bantuan Jasa Konsultasi dan Pendampingan Sertifikasi Halal Kantin Universitas Jenderal Soedirman (UNSOED) memberikan dampak positif bagi pelaku usaha, Halal Center UNSOED, serta konsumen sebagai penerima manfaat tidak langsung. Program ini tidak hanya menghasilkan output berupa sertifikat halal, tetapi juga meningkatkan kapasitas pelaku usaha dalam menerapkan Sistem Jaminan Produk Halal (SJPH), memperbaiki tata kelola usaha, serta meningkatkan kepercayaan konsumen terhadap produk yang dihasilkan.

[CONTOH BAB III PENUTUP — paragraf penegasan]
Hasil tersebut menunjukkan bahwa setiap investasi sebesar Rp 1,00 yang dikeluarkan dalam program mampu menghasilkan manfaat sosial, ekonomi, dan lingkungan sebesar Rp {{totals.ratio_value}}. Dengan demikian, program dinilai memberikan nilai sosial yang baik, sehingga layak untuk dilanjutkan dan dikembangkan pada program-program serupa di masa mendatang.

[CONTOH BAB III — butir aspek]
Aspek Sosial: Meningkatnya pengetahuan pelaku usaha mengenai sertifikasi halal dan Sistem Jaminan Produk Halal (SJPH).
Aspek Ekonomi: Meningkatnya omzet dan daya saing pelaku usaha setelah memperoleh sertifikat halal.
Aspek Lingkungan: Meningkatnya penerapan kebersihan area produksi dan tempat penyajian makanan.
`;
