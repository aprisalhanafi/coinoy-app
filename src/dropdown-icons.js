import {
  ArrowLeftRight, BookOpen, Calculator, CalendarClock, CalendarDays, Car, Eye, FileSpreadsheet, FileText, FlaskConical, Gauge,
  HandCoins, Hash, History, House, KeyRound, Landmark, Languages, Layers, Lightbulb, ListChecks, ListTree, PenLine, Pencil,
  Percent, Plus, Repeat, Scale, Settings2, Shapes, ShieldCheck, Smartphone, Split, Tag, Target, Timer, TrendingUp, User, Users, Wallet, WalletCards,
} from 'lucide-react';

// First matching rule wins, so specific phrases come before generic verbs.
const rules=[
  [/bahasa|language/i,Languages],
  [/jenis akses|kunci|api/i,KeyRound],
  [/cakupan/i,Eye],
  [/masa berlaku/i,Timer],
  [/akhir pekan|jadwal|ditunda/i,CalendarClock],
  [/bulan laporan|bulan pembanding|^bulan$|^tahun$|tanggal/i,CalendarDays],
  [/ulangi|frekuensi/i,Repeat],
  [/kategori|^tag/i,Tag],
  [/dibayar oleh/i,User],
  [/cara bagi|bagi pengeluaran|split/i,Split],
  [/patungan/i,HandCoins],
  [/kontribusi|dana bersama|per orang/i,Users],
  [/pembiayaan/i,Landmark],
  [/cicilan|bunga|metode/i,Percent],
  [/rumah/i,House],
  [/kendaraan|mobil/i,Car],
  [/investasi|lot|aset|portofolio|harga|pensiun/i,TrendingUp],
  [/rekening/i,WalletCards],
  [/pengalihan|arus kas|mutasi/i,ArrowLeftRight],
  [/data ruang uji/i,FlaskConical],
  [/excel|workbook|filter laporan/i,FileSpreadsheet],
  [/kelengkapan/i,ListChecks],
  [/tinjauan|saran/i,Lightbulb],
  [/dasar perhitungan|perkiraan/i,Gauge],
  [/sumber/i,BookOpen],
  [/^riwayat/i,History],
  [/^rincian/i,ListTree],
  [/^(tambah|buat)/i,Plus],
  [/^catat/i,PenLine],
  [/^(ubah|perbarui|koreksi)/i,Pencil],
  [/pengaturan|kelola/i,Settings2],
  [/setoran|target|tujuan|dana darurat/i,Target],
  [/dokumen|penawaran|teks|tulis|draf|invoice/i,FileText],
  [/simulasi|hitung|bandingkan/i,Calculator],
  [/setoran yang dijaga|aman/i,ShieldCheck],
  [/perangkat/i,Smartphone],
  [/jenis|layanan/i,Shapes],
  [/angka|nominal/i,Hash],
  [/pos|saldo|anggaran|amplop/i,Wallet],
  [/pilihan|cara menutup/i,Scale],
];

export function dropdownIcon(text) {
  const value=typeof text==='string'?text:'';
  return rules.find(([pattern])=>pattern.test(value))?.[1]??Layers;
}
