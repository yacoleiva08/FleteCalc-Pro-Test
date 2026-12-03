'use strict';
const crypto=require('node:crypto');
const ARS_MONTHLY=10000;
function verifyWebhookSignature({dataId,requestId,signature,secret,now=Date.now()}){
  if(!dataId||!requestId||!signature||!secret)return false;
  const parts=Object.fromEntries(String(signature).split(',').map(x=>x.trim().split('=')));
  if(!/^\d{10,13}$/.test(parts.ts||'')||!/^[a-f0-9]{64}$/i.test(parts.v1||''))return false;
  const raw=Number(parts.ts);
  const millis=parts.ts.length===10?raw*1000:raw;
  if(Math.abs(now-millis)>10*60*1000)return false;
  const manifest='id:'+String(dataId).toLowerCase()+';request-id:'+requestId+';ts:'+parts.ts+';';
  const hex=crypto.createHmac('sha256',secret).update(manifest).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(hex,'hex'),Buffer.from(parts.v1,'hex'));
}
function approvedInvoice(invoice){
 return String(invoice?.payment?.status)==='approved'
  && String(invoice?.currency_id)==='ARS'
  && Number(invoice?.transaction_amount)===ARS_MONTHLY
  && typeof invoice?.preapproval_id==='string'
  && String(invoice?.id||'').length>0;
}
function extendThirtyDays(base,now=Date.now()){
 const ts=typeof base?.toMillis==='function'?base.toMillis():new Date(base||0).getTime();
 return new Date(Math.max(now,Number.isFinite(ts)?ts:0)+30*24*60*60*1000);
}
module.exports={ARS_MONTHLY,verifyWebhookSignature,approvedInvoice,extendThirtyDays};
