const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {verifyWebhookSignature,approvedInvoice,extendThirtyDays,ARS_MONTHLY}=require('../payment-utils.cjs');
test('Firma HMAC válida, timestamp reciente y no alterado',()=>{
 const ts=String(Date.now());const secret='secreto-solo-prueba',id='12345',requestId='uuid-001';
 const digest=crypto.createHmac('sha256',secret).update('id:'+id+';request-id:'+requestId+';ts:'+ts+';').digest('hex');
 const base={dataId:id,requestId,signature:'ts='+ts+',v1='+digest,secret};
 assert.equal(verifyWebhookSignature(base),true);
 assert.equal(verifyWebhookSignature({...base,dataId:'12346'}),false);
 assert.equal(verifyWebhookSignature({...base,secret:'otro'}),false);
 assert.equal(verifyWebhookSignature({...base,now:Date.now()+7200000}),false);
});
test('Solo facturas aprobadas por ARS 10.000 son elegibles',()=>{
 const x={id:123,preapproval_id:'sub-1',transaction_amount:ARS_MONTHLY,currency_id:'ARS',payment:{status:'approved'}};
 assert.equal(approvedInvoice(x),true);
 assert.equal(approvedInvoice({...x,payment:{status:'pending'}}),false);
 assert.equal(approvedInvoice({...x,transaction_amount:1}),false);
 assert.equal(approvedInvoice({...x,currency_id:'USD'}),false);
});
test('Renovación se añade al vencimiento activo o desde ahora',()=>{
 const now=Date.UTC(2026,11,3),later=new Date(now+5*86400000);
 assert.equal(extendThirtyDays(later,now).getTime(),later.getTime()+30*86400000);
 assert.equal(extendThirtyDays(new Date(0),now).getTime(),now+30*86400000);
});
