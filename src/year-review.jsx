import {useMemo,useState} from 'react';
import {CalendarCheck,Landmark,Download,Repeat,Share2,Sparkles,TrendingDown,TrendingUp} from 'lucide-react';
import {REVIEW_MIN_MONTHS,reviewYear,shareSummary,yearReview} from '../domain/year-review.js';
import {useCopy} from './i18n.jsx';
import {MonthlyFlowChart} from './insights.jsx';
import {Empty,Panel} from './ui.jsx';
import {track} from './usage.js';
import './insights.css';
import './year-review.css';

const savingWords={
  strong:'Banyak yang tersisa untuk ditabung',
  some:'Ada yang tersisa untuk ditabung',
  even:'Uang masuk dan keluar hampir seimbang',
  over:'Pengeluaran lebih besar dari pemasukan',
  unknown:'Pemasukan belum tercatat',
};

function wrapLines(context,text,width) {
  const words=text.split(' '), lines=[];
  let line='';
  for(const word of words) {
    const next=line?line+' '+word:word;
    if(context.measureText(next).width>width&&line){lines.push(line);line=word;}
    else line=next;
  }
  if(line)lines.push(line);
  return lines;
}

// A 1080×1350 picture with no money amounts: the year, how long was recorded, top categories and a saving sentence.
async function shareImage(summary,t) {
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=1350;
  const context=canvas.getContext('2d');
  const font='system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  context.fillStyle='#1c2e87';context.fillRect(0,0,1080,1350);
  context.fillStyle='#263db5';context.beginPath();context.arc(980,140,260,0,Math.PI*2);context.fill();
  context.fillStyle='#ffffff';
  context.font=`600 44px ${font}`;context.fillText('Coinoy',96,150);
  context.font=`700 104px ${font}`;context.fillText(t('Kilas Balik {year}',{year:summary.year}),96,330);
  context.font=`400 42px ${font}`;context.fillStyle='#d8defa';
  context.fillText(t(summary.months===1?'1 bulan tercatat, {days} hari mencatat':'{months} bulan tercatat, {days} hari mencatat',{months:summary.months,days:summary.days}),96,410);
  let y=560;
  context.fillStyle='#ffffff';context.font=`600 40px ${font}`;context.fillText(t('Pengeluaran terbesar'),96,y);
  summary.top.forEach((name,index)=>{
    y+=86;
    context.fillStyle='#8fa0f0';context.font=`700 52px ${font}`;context.fillText(String(index+1),96,y);
    context.fillStyle='#ffffff';context.font=`500 52px ${font}`;context.fillText(t(name),170,y);
  });
  y+=130;
  context.font=`500 46px ${font}`;context.fillStyle='#ffffff';
  for(const line of wrapLines(context,t(savingWords[summary.saving]),888)){context.fillText(line,96,y);y+=62;}
  if(summary.change) {
    context.font=`400 40px ${font}`;context.fillStyle='#d8defa';
    const text=t(summary.change.up?'{name} naik dibanding awal tahun':'{name} turun dibanding awal tahun',{name:t(summary.change.name)});
    for(const line of wrapLines(context,text,888)){context.fillText(line,96,y);y+=56;}
  }
  context.font=`400 34px ${font}`;context.fillStyle='#aab6f2';context.fillText('coinoy.id',96,1260);
  return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}

function ShareCard({review}) {
  const {t}=useCopy();
  const [status,setStatus]=useState('');
  async function share() {
    setStatus('busy');
    try {
      const blob=await shareImage(shareSummary(review),t);
      const file=new File([blob],`coinoy-kilas-balik-${review.year}.png`,{type:'image/png'});
      track('review.share');
      if(navigator.canShare?.({files:[file]})) {
        await navigator.share({files:[file],title:t('Kilas Balik {year}',{year:review.year})});
      } else {
        const url=URL.createObjectURL(blob);
        const link=Object.assign(document.createElement('a'),{href:url,download:file.name});
        document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
      setStatus('');
    } catch(error) {setStatus(error?.name==='AbortError'?'':'error');}
  }
  return <Panel title="Bagikan tanpa angka" description="Gambarnya hanya berisi tahun, jumlah bulan tercatat, nama kategori terbesar, dan kalimat tentang tabungan. Tidak ada nominal.">
    <div className="year-review-share">
      <button type="button" className="btn secondary" onClick={share} disabled={status==='busy'}>
        {typeof navigator!=='undefined'&&navigator.canShare?<Share2 size={16} aria-hidden="true"/>:<Download size={16} aria-hidden="true"/>}
        {t(status==='busy'?'Menyiapkan gambar…':'Buat gambar')}</button>
      {status==='error'&&<p role="alert">{t('Gambar belum bisa dibuat. Coba lagi.')}</p>}
    </div>
  </Panel>;
}

export function YearReviewPage({ledger,today,year:asked}) {
  const {t,money,signed,month,locale}=useCopy();
  const year=asked??reviewYear(today)??Number(today.slice(0,4));
  const review=useMemo(()=>yearReview(ledger,year,today),[ledger,year,today]);
  if(!review)return <Empty title="Belum ada transaksi tahun ini" body="Kilas balik muncul setelah ada transaksi yang tercatat."/>;
  const percent=new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:0});
  const thin=review.recorded<REVIEW_MIN_MONTHS;
  const others=review.categories.slice(5);
  const highlights=[
    review.heaviest&&{Icon:TrendingUp,text:t('Pengeluaran terbesar di {month}: {amount}',{month:month(review.heaviest.month),amount:money(review.heaviest.expense)})},
    review.lightest&&{Icon:TrendingDown,text:t('Paling hemat di {month}: {amount}',{month:month(review.lightest.month),amount:money(review.lightest.expense)})},
    review.change&&{Icon:review.change.ratio>0?TrendingUp:TrendingDown,text:t(review.change.ratio>0?'{name} naik {percent} dari awal ke akhir pencatatan':'{name} turun {percent} dari awal ke akhir pencatatan',
      {name:t(review.change.name),percent:percent.format(Math.abs(review.change.ratio))})},
    review.habit&&{Icon:Repeat,text:t('Paling sering: {label}, {count} kali',{label:review.habit.label,count:review.habit.count})},
  ].filter(Boolean);
  return <div className="year-review">
    <section className="year-review-hero" aria-labelledby="year-review-title">
      <p className="year-review-kicker"><CalendarCheck size={16} aria-hidden="true"/>
        {t(review.recorded===1?'1 bulan tercatat · {count} transaksi':'{months} bulan tercatat · {count} transaksi',{months:review.recorded,count:review.count})}</p>
      <h2 id="year-review-title">{t('Kilas Balik {year}',{year})}</h2>
      <dl className="year-review-figures">
        <div><dt>{t('Uang masuk')}</dt><dd>{money(review.income)}</dd></div>
        <div><dt>{t('Uang keluar')}</dt><dd>{money(review.expense)}</dd></div>
        <div><dt>{t('Selisih')}</dt><dd>{signed(review.net)}</dd></div>
        {/* One or two months swing the rate too far to read as a year, so it waits for enough months. */}
        {thin?null:<div><dt>{t('Rasio tabungan')}</dt><dd>{review.savingRate===null?'—':percent.format(review.savingRate)}</dd></div>}
      </dl>
      {thin?<p className="year-review-saying">{t('Rasio tabungan muncul setelah {n} bulan tercatat.',{n:REVIEW_MIN_MONTHS})}</p>
        :<p className="year-review-saying">{t(savingWords[shareSummary(review).saving])}</p>}
    </section>
    {review.months.length>1&&<Panel title="Per bulan" description="Uang masuk, keluar, dan selisihnya setiap bulan yang tercatat.">
      <MonthlyFlowChart series={review.months}/>
    </Panel>}
    <Panel title="Ke mana uangnya pergi" description="Kategori utama, sudah dikurangi uang kembali yang diterima.">
      <ol className="year-review-categories">{review.categories.slice(0,5).map(row=><li key={row.id}>
        <span className="year-review-category">{t(row.name)}</span>
        <span className="year-review-amount">{money(row.amount)} <small>{percent.format(row.share)}</small></span>
        <span className="year-review-bar" aria-hidden="true"><span style={{width:`${Math.max(2,row.share*100)}%`}}/></span>
      </li>)}</ol>
      {others.length>0&&<p className="year-review-note">{t('+{count} kategori lain: {amount}',
        {count:others.length,amount:money(others.reduce((sum,row)=>sum+row.amount,0))})}</p>}
    </Panel>
    {highlights.length>0&&<Panel title="Yang menonjol">
      <ul className="year-review-highlights">{highlights.map(({Icon,text})=><li key={text}>
        <Icon size={18} aria-hidden="true"/><span>{text}</span></li>)}</ul>
    </Panel>}
    <ShareCard review={review}/>
    <a className="action-link year-review-next" href="#data/pajak"><Landmark size={16} aria-hidden="true"/>{t('Siapkan SPT {year}',{year})}</a>
  </div>;
}
