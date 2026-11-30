import { useCopy } from './i18n.jsx';
import { Toast } from './toast.jsx';

const requestMessages={
  'Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar, lalu coba lagi.':
    ['Terlalu banyak permintaan','Tunggu sebentar sebelum mencoba lagi.'],
  'Terlalu banyak percobaan masuk dalam waktu singkat. Tunggu satu menit, lalu coba lagi.':
    ['Terlalu banyak percobaan masuk','Tunggu satu menit, lalu coba masuk lagi.'],
  'PIN dikunci sementara karena beberapa percobaan gagal. Tunggu hingga 15 menit, lalu coba lagi.':
    ['PIN terkunci sementara','Beberapa percobaan gagal. Tunggu hingga 15 menit, lalu coba lagi.'],
  'Terlalu banyak pertanyaan dikirim dalam waktu singkat. Tunggu satu menit sebelum bertanya lagi.':
    ['Terlalu banyak pertanyaan','Tunggu satu menit sebelum bertanya lagi.'],
  'Terlalu banyak draf AI diminta dalam waktu singkat. Tunggu satu menit sebelum mencoba lagi.':
    ['Terlalu banyak draf AI diminta','Tunggu satu menit sebelum menyusun draf lagi.'],
  'Jatah Isi dengan AI hari ini habis. Kamu masih bisa isi sendiri.':
    ['Jatah Isi dengan AI hari ini habis',null],
  'Batas pembuatan kunci baca sudah tercapai. Gunakan kunci yang masih aktif atau coba lagi nanti.':
    ['Batas pembuatan kunci baca tercapai','Gunakan kunci yang masih aktif atau coba lagi nanti.'],
  'Sesi kamu berakhir. Masuk lagi untuk melanjutkan.':
    ['Sesi kamu berakhir','Masuk lagi untuk melanjutkan.'],
  'Coinoy tidak bisa terhubung. Cek koneksi internet, lalu coba lagi.':
    ['Coinoy tidak bisa terhubung','Cek koneksi internet di perangkatmu.'],
  'Layanan Coinoy sedang tidak tersedia. Tunggu sebentar, lalu coba lagi.':
    ['Layanan Coinoy sedang tidak tersedia','Tunggu sebentar sebelum mencoba lagi.'],
  'Akun ini belum punya izin untuk membuka bagian ini. Gunakan akun yang punya akses.':
    ['Akses diperlukan','Gunakan akun yang punya izin untuk membuka bagian ini.'],
  'Terlalu banyak perangkat sedang masuk. Keluarkan salah satu perangkat dulu.':
    ['Batas perangkat aktif tercapai','Di perangkat yang masih masuk, buka Pengaturan dan cari Perangkat aktif. Cabut akses perangkat yang sudah tidak dipakai.'],
  'Akun ini belum diundang ke Coinoy staging.':
    ['Akun ini belum diundang','Masuk dengan email yang menerima undangan.'],
};

export function Skeleton({label,layout='rows'}) {
  const {t}=useCopy();
  return <div className={'skeleton-state skeleton-'+layout} role="status">
    <span className="skeleton-label">{t(label)}</span>
    <div className="skeleton-shapes" aria-hidden="true"><span/><span/><span/><span/></div>
  </div>;
}

export function Notice({children,title,tone='neutral',live=false,alert=false,action,section=false}) {
  const {t}=useCopy();
  const message=typeof children==='string'?t(children):children;
  // Confirmations float as a toast; errors, warnings and notes stay in the page next to what they are about.
  if(tone==='success')return <Toast action={action}>{title&&<strong>{t(title)}</strong>}{message}</Toast>;
  return <div className={'notice '+tone+(section?' notice-section':'')}>
    <div className="notice-content">
      <div role={alert||tone==='error'?'alert':live?'status':undefined}>
        {title&&<strong className="notice-title">{t(title)}</strong>}
        {title&&typeof children==='string'?<p className="notice-description">{message}</p>:message}
      </div>
      {action&&<div className="notice-actions">{action}</div>}
    </div>
  </div>;
}

export function RequestNotice({error,children,section=false}) {
  if(!error)return null;
  const message=typeof error==='string'?error:error.message;
  const [title,description]=Object.hasOwn(requestMessages,message)?requestMessages[message]:[null,message];
  const temporary=error.status===429||error.code==='auth/too-many-requests';
  return <Notice tone={temporary?'warning':'error'} alert title={title} section={section} action={children}>{description}</Notice>;
}
