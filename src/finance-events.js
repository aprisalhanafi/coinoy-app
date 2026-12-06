export async function readFinanceEvents(stream,onProgress) {
  const reader=stream.pipeThrough(new TextDecoderStream()).getReader();
  let pending='';
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done)break;
      const rows=(pending+value).split('\n');
      pending=rows.pop();
      for(const row of rows) {
        if(!row)continue;
        const event=JSON.parse(row);
        if(event.type==='progress')onProgress(event.stage);
        if(event.type==='answer')return event.result;
        if(event.type==='error')throw new Error(event.error);
      }
    }
    throw new Error('Jawaban belum selesai diterima. Coba kirim lagi.');
  } finally {
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
