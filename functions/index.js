'use strict';
const {onCall,HttpsError,onRequest}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore,Timestamp}=require('firebase-admin/firestore');
const {ARS_MONTHLY,verifyWebhookSignature,approvedInvoice,extendThirtyDays}=require('./payment-utils.cjs');

initializeApp();
const db=getFirestore();
const MP_TOKEN=defineSecret('MP_ACCESS_TOKEN_TEST');
const MP_SIGNATURE=defineSecret('MP_WEBHOOK_SECRET_TEST');
const REGION='southamerica-east1';
const RETURN_URL='https://yacoleiva08.github.io/FleteCalc-Pro-Test/';

async function mercadoPago(method,path,token,body){
  const response=await fetch('https://api.mercadopago.com'+path,{
    method,headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json'},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  if(!response.ok){
    const reason=(await response.text()).slice(0,400);
    console.error('Mercado Pago API',response.status,path,reason);
    throw new Error('Mercado Pago no respondió correctamente');
  }
  return response.json();
}
function urlAllowed(value){
  try{
    const u=new URL(value);
    return u.protocol==='https:'&&(u.hostname==='mercadopago.com'||u.hostname.endsWith('.mercadopago.com')||u.hostname.endsWith('.mercadopago.com.ar')||u.hostname==='mercadopago.com.ar');
  }catch{return false;}
}

// Los precios y el destinatario se fijan en el servidor; el navegador no decide cuánto cobrar.
exports.createMercadoPagoSubscription=onCall({
  region:REGION,secrets:[MP_TOKEN],maxInstances:10
},async request=>{
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Ingresá a tu cuenta primero.');
  const uid=request.auth.uid;
  const email=request.auth.token.email;
  if(!email||!request.auth.token.email_verified){
    throw new HttpsError('failed-precondition','Verificá tu correo electrónico para suscribirte.');
  }
  const mappingRef=db.doc('mpSubscriptions/'+uid);
  const existing=await mappingRef.get();
  if(existing.exists){
    const item=existing.data();
    if(item?.preapprovalId){
      try{
        const subscription=await mercadoPago('GET','/preapproval/'+encodeURIComponent(item.preapprovalId),MP_TOKEN.value());
        if(['pending','authorized'].includes(subscription.status)&&urlAllowed(subscription.init_point)){
          return {url:subscription.init_point,subscriptionId:item.preapprovalId};
        }
        if(subscription.status==='authorized')throw new HttpsError('already-exists','Ya existe una suscripción activa de Mercado Pago.');
      }catch(err){
        if(err instanceof HttpsError)throw err;
        throw new HttpsError('unavailable','No pudimos consultar la suscripción anterior.');
      }
    }
  }
  let payment;
  try{
    payment=await mercadoPago('POST','/preapproval',MP_TOKEN.value(),{
      reason:'FleteCalc Pro - Suscripción mensual',
      external_reference:uid,
      payer_email:email,
      auto_recurring:{frequency:1,frequency_type:'months',transaction_amount:ARS_MONTHLY,currency_id:'ARS'},
      back_url:RETURN_URL,
      status:'pending'
    });
  }catch{
    throw new HttpsError('unavailable','Mercado Pago no pudo generar la suscripción.');
  }
  if(typeof payment.id!=='string'||!urlAllowed(payment.init_point)){
    throw new HttpsError('internal','Mercado Pago devolvió una respuesta incompleta.');
  }
  await mappingRef.set({
    preapprovalId:payment.id,payerEmail:email,status:'pending',updatedAt:Timestamp.now()
  });
  return {url:payment.init_point,subscriptionId:payment.id};
});

// Webhook firmado: es solo una notificación, no una prueba suficiente de cobro.
// Verificamos la factura y la suscripción consultando directamente a Mercado Pago.
exports.mercadoPagoWebhook=onRequest({
  region:REGION,secrets:[MP_TOKEN,MP_SIGNATURE],maxInstances:10,timeoutSeconds:30
},async(req,res)=>{
  if(req.method!=='POST')return res.status(405).send('Método no permitido');
  const topic=String(req.query.type||req.body?.type||'');
  const invoiceId=String(req.query['data.id']||req.body?.data?.id||'');
  const requestId=req.get('x-request-id')||'';
  const signature=req.get('x-signature')||'';
  if(!verifyWebhookSignature({dataId:invoiceId,requestId,signature,secret:MP_SIGNATURE.value()})){
    return res.status(401).send('Firma inválida');
  }
  if(topic!=='subscription_authorized_payment')return res.status(200).send('Evento ignorado');
  if(!/^\d{1,32}$/.test(invoiceId))return res.status(400).send('ID inválido');
  try{
    const invoice=await mercadoPago('GET','/authorized_payments/'+invoiceId,MP_TOKEN.value());
    if(!approvedInvoice(invoice))return res.status(200).send('Sin pago aprobado');
    const preapprovalId=invoice.preapproval_id;
    const subscription=await mercadoPago('GET','/preapproval/'+encodeURIComponent(preapprovalId),MP_TOKEN.value());
    const uid=String(subscription.external_reference||'');
    if(!/^[A-Za-z0-9_-]{20,128}$/.test(uid))return res.status(200).send('Referencia ignorada');
    const mapping=await db.doc('mpSubscriptions/'+uid).get();
    if(!mapping.exists||mapping.data().preapprovalId!==preapprovalId){
      return res.status(200).send('Suscripción desconocida');
    }
    if(!['authorized','pending'].includes(subscription.status)){
      return res.status(200).send('Suscripción sin autorización');
    }
    if(String(subscription.auto_recurring?.currency_id)!=='ARS'||
      Number(subscription.auto_recurring?.transaction_amount)!==ARS_MONTHLY){
      return res.status(200).send('Plan o importe distinto');
    }
    const paidRef=db.doc('mpPayments/'+invoiceId);
    const licenseRef=db.doc('subscribers/'+uid);
    await db.runTransaction(async tx=>{
      const [already,old]=await Promise.all([tx.get(paidRef),tx.get(licenseRef)]);
      if(already.exists)return;
      const previous=old.data()||{};
      const expiresAt=Timestamp.fromDate(extendThirtyDays(previous.expiresAt));
      tx.set(paidRef,{
        uid,preapprovalId,amount:ARS_MONTHLY,currency:'ARS',paymentStatus:'approved',
        createdAt:Timestamp.now()
      });
      tx.set(licenseRef,{
        name:previous.name||subscription.payer_email||'Suscriptor Mercado Pago',
        email:previous.email||subscription.payer_email||'',
        plate:previous.plate||'',
        status:'active',expiresAt,expires:expiresAt.toDate().toISOString().slice(0,10),
        paymentProvider:'mercadopago',mpSubscriptionId:preapprovalId,lastApprovedPayment:invoiceId
      },{merge:true});
    });
    return res.status(200).send('OK');
  }catch(err){
    console.error('Falló verificación de factura Mercado Pago',err);
    return res.status(500).send('Reintentar notificación');
  }
});
