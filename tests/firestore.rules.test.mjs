import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment, assertSucceeds, assertFails
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, addDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

const projectId = 'demo-fletecalc-test';
const adminId = 'KNoelWSfLQb6xKW7OCgCISav68E3';
const ownerId = 'company-owner';
const employeeId = 'company-operator';
const readerId = 'company-reader';
const clientA = 'client-a';
const clientB = 'client-b';
let env;
const as = uid => env.authenticatedContext(uid).firestore();
const account = uid => doc(as(uid), 'accounts', uid);
const license = uid => doc(as(adminId), 'subscribers', uid);
const company = (uid, id = ownerId) => doc(as(uid), 'companies', id);
const member = (uid, target, id = ownerId) => doc(as(uid), 'companies', id, 'members', target);

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') }
  });
});
after(async () => { if (env) await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const expiresAt = Timestamp.fromMillis(Date.now() + 7*86400000);
    for (const uid of [clientA,clientB,ownerId]) {
      await setDoc(doc(db, 'subscribers', uid), { expiresAt });
    }
    await setDoc(doc(db, 'accounts', clientA), { fleet: { trucks:[{plate:'AB123CD'}] } });
    await setDoc(doc(db, 'accounts', clientB), { fleet: { trucks:[] } });
    await setDoc(doc(db, 'companies', ownerId), {name:'Empresa ficticia',fleet:{trucks:[]},finance:[],history:[]});
    await setDoc(doc(db, 'companies', ownerId, 'members', employeeId), {role:'operator'});
    await setDoc(doc(db, 'companies', ownerId, 'members', readerId), {role:'reader'});
  });
});

test('Los clientes activos solo acceden a sus propias cuentas', async () => {
  await assertSucceeds(getDoc(account(clientA)));
  await assertSucceeds(setDoc(account(clientA), {notes:'propias'},{merge:true}));
  await assertFails(getDoc(doc(as(clientA),'accounts',clientB)));
  await assertFails(setDoc(doc(as(clientA),'accounts',clientB),{notes:'intruso'},{merge:true}));
});

test('Usuarios sin licencia no acceden a cuentas', async () => {
  await assertFails(getDoc(account('unlicensed')));
  await assertFails(setDoc(account('unlicensed'),{fleet:{}},{merge:true}));
});

test('Solo administrador puede conceder licencias', async () => {
  await assertSucceeds(getDoc(license(clientA)));
  await assertFails(setDoc(doc(as(clientA),'subscribers',clientA),{expiresAt:Timestamp.fromMillis(Date.now()+999999999)},{merge:true}));
  await assertFails(getDocs(collection(as(clientA),'subscribers')));
  await assertSucceeds(setDoc(doc(as(adminId),'subscribers','test-other'),{expiresAt:Timestamp.fromMillis(Date.now()+86400000)}));
});

test('Empleados y dueño pueden leer empresa mientras licencia siga activa', async () => {
  await assertSucceeds(getDoc(company(ownerId)));
  await assertSucceeds(getDoc(company(employeeId)));
  await assertSucceeds(getDoc(company(readerId)));
  await assertFails(getDoc(company(clientA)));
});

test('Operador no escribe arrays legacy, flota ni miembros', async () => {
  await assertFails(updateDoc(company(employeeId),{finance:[{amount:100,kind:'gasto'}]}));
  await assertFails(updateDoc(company(employeeId),{fleet:{trucks:[{plate:'INTRUSO'}]}}));
  await assertFails(setDoc(member(employeeId,employeeId),{role:'owner'}));
  await assertFails(deleteDoc(member(employeeId,readerId)));
});

test('Lector solo consulta datos empresariales', async () => {
  await assertSucceeds(getDoc(company(readerId)));
  await assertFails(updateDoc(company(readerId),{finance:[{amount:999}]}));
  await assertFails(setDoc(member(readerId,readerId),{role:'operator'}));
});

test('Dueño puede administrar miembros; otros no', async () => {
  await assertSucceeds(setDoc(member(ownerId,'new-worker'),{role:'operator'}));
  await assertSucceeds(deleteDoc(member(ownerId,employeeId)));
  await assertFails(setDoc(member(ownerId,'new-worker'),{role:'owner'}));
  await assertFails(setDoc(member(ownerId,ownerId),{role:'operator'}));
});

test('Licencia vencida bloquea acceso de dueños y empleados', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(),'subscribers',ownerId),{expiresAt:Timestamp.fromMillis(Date.now()-86400000)});
  });
  await assertFails(getDoc(company(ownerId)));
  await assertFails(getDoc(company(employeeId)));
  await assertFails(updateDoc(company(employeeId),{finance:[]}));
});

test('Usuarios anónimos no acceden a información privada', async () => {
  const db=env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db,'accounts',clientA)));
  await assertFails(getDoc(doc(db,'companies',ownerId)));
  await assertSucceeds(getDoc(doc(db,'config','pricing')));
});

test('Revocar membresía impide lecturas y escrituras posteriores', async () => {
  await assertSucceeds(getDoc(company(employeeId)));
  await assertSucceeds(deleteDoc(member(ownerId,employeeId)));
  await assertFails(getDoc(company(employeeId)));
  await assertFails(updateDoc(company(employeeId),{finance:[{amount:25}]}));
});

test('Una membresía no da permisos en otra empresa', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db=ctx.firestore();
    await setDoc(doc(db,'subscribers','other-owner'),{expiresAt:Timestamp.fromMillis(Date.now()+86400000)});
    await setDoc(doc(db,'companies','other-owner'),{name:'Otra empresa',finance:[]});
  });
  await assertFails(getDoc(company(employeeId,'other-owner')));
  await assertFails(updateDoc(company(employeeId,'other-owner'),{finance:[{amount:1}]}));
});

test('Empleados no pueden borrar la empresa ni modificar su nombre', async () => {
  await assertFails(deleteDoc(company(employeeId)));
  await assertFails(updateDoc(company(employeeId),{name:'Nombre alterado'}));
  await assertFails(deleteDoc(company(readerId)));
});

const record = (plate='AE123FG', amount=235000) => ({
  plate,date:'2026-12-03',kind:'combustible',amount,liters:100,note:'Prueba concurrente',
  createdBy: employeeId,createdAt:serverTimestamp()
});
const trip = () => ({
  date:'03/12/2026',route:'Buenos Aires - Rosario',totalKm:300,gross:900000,
  totalCost:500000,net:400000,minSuggested:600000,createdBy:employeeId,createdAt:serverTimestamp()
});
test('Dos empleados distintos escriben simultáneamente sin sobrescribir movimientos', async () => {
  const second='company-operator-2';
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(),'companies',ownerId,'members',second),{role:'operator'});
  });
  const [a,b]=await Promise.all([
    assertSucceeds(addDoc(collection(as(employeeId),'companies',ownerId,'movements'),record('AE123FG',235000))),
    assertSucceeds(addDoc(collection(as(second),'companies',ownerId,'movements'),{...record('AB123CD',100000),createdBy:second}))
  ]);
  assert.notEqual(a.id,b.id);
  const snap=await assertSucceeds(getDocs(collection(as(ownerId),'companies',ownerId,'movements')));
  assert.equal(snap.size,2);
  assert.equal(snap.docs.reduce((sum,d)=>sum+d.data().amount,0),335000);
  assert.equal(new Set(snap.docs.map(d=>d.data().createdBy)).size,2);
});
test('Un lector puede ver movimientos pero no crearlos ni borrarlos', async () => {
  const docs=collection(as(employeeId),'companies',ownerId,'movements');
  const created=await assertSucceeds(addDoc(docs,record()));
  await assertSucceeds(getDocs(collection(as(readerId),'companies',ownerId,'movements')));
  await assertFails(addDoc(collection(as(readerId),'companies',ownerId,'movements'),{...record(),createdBy:readerId}));
  await assertFails(deleteDoc(doc(as(readerId),'companies',ownerId,'movements',created.id)));
  await assertFails(deleteDoc(doc(as(employeeId),'companies',ownerId,'movements',created.id)));
  await assertSucceeds(deleteDoc(doc(as(ownerId),'companies',ownerId,'movements',created.id)));
});
test('Un operador no puede atribuirse registros a otro usuario', async () => {
  await assertFails(addDoc(collection(as(employeeId),'companies',ownerId,'movements'),{...record(),createdBy:ownerId}));
  await assertFails(addDoc(collection(as(employeeId),'companies',ownerId,'movements'),{...record(),admin:true}));
});
test('Documentos económicos personales están aislados entre clientes', async () => {
  const own=collection(as(clientA),'accounts',clientA,'movements');
  const created=await assertSucceeds(addDoc(own,{...record(),createdBy:clientA}));
  await assertFails(getDoc(doc(as(clientB),'accounts',clientA,'movements',created.id)));
  await assertFails(getDocs(collection(as(clientB),'accounts',clientA,'movements')));
  await assertFails(addDoc(collection(as(clientB),'accounts',clientA,'movements'),{...record(),createdBy:clientB}));
});
test('Los viajes se guardan por separado, respetando el rol de cada empleado', async () => {
  const trips=collection(as(employeeId),'companies',ownerId,'trips');
  const created=await assertSucceeds(addDoc(trips,trip()));
  await assertSucceeds(getDoc(doc(as(readerId),'companies',ownerId,'trips',created.id)));
  await assertFails(addDoc(collection(as(readerId),'companies',ownerId,'trips'),{...trip(),createdBy:readerId}));
  await assertFails(deleteDoc(doc(as(employeeId),'companies',ownerId,'trips',created.id)));
});
test('La revocación de empleados bloquea también subcolecciones económicas', async () => {
  await assertSucceeds(deleteDoc(member(ownerId,employeeId)));
  await assertFails(addDoc(collection(as(employeeId),'companies',ownerId,'movements'),record()));
  await assertFails(getDocs(collection(as(employeeId),'companies',ownerId,'movements')));
});
test('Vencimiento de suscripción bloquea registros individuales', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(),'subscribers',ownerId),{expiresAt:Timestamp.fromMillis(Date.now()-86400000)});
  });
  await assertFails(addDoc(collection(as(employeeId),'companies',ownerId,'movements'),record()));
  await assertFails(getDocs(collection(as(readerId),'companies',ownerId,'trips')));
});

test('Renovar la suscripción vuelve a habilitar al cliente y a la empresa', async () => {
  await env.withSecurityRulesDisabled(async ctx => {
    const db=ctx.firestore();
    await setDoc(doc(db,'subscribers',clientA),{expiresAt:Timestamp.fromMillis(Date.now()-86400000)});
    await setDoc(doc(db,'subscribers',ownerId),{expiresAt:Timestamp.fromMillis(Date.now()-86400000)});
  });
  await assertFails(getDoc(account(clientA)));
  await assertFails(getDoc(company(employeeId)));
  await assertSucceeds(setDoc(doc(as(adminId),'subscribers',clientA),{expiresAt:Timestamp.fromMillis(Date.now()+86400000)}));
  await assertSucceeds(setDoc(doc(as(adminId),'subscribers',ownerId),{expiresAt:Timestamp.fromMillis(Date.now()+86400000)}));
  await assertSucceeds(getDoc(account(clientA)));
  await assertSucceeds(getDoc(company(employeeId)));
});

test('Suspensión reversible conserva registro pero bloquea todas las consultas privadas', async () => {
  await assertSucceeds(getDoc(account(clientA)));
  await assertSucceeds(setDoc(license(clientA),{
    status:'suspended',expiresAt:Timestamp.fromMillis(0),expires:'1970-01-01'
  },{merge:true}));
  const snap=await assertSucceeds(getDoc(license(clientA)));
  assert.equal(snap.data().status,'suspended');
  await assertFails(getDoc(account(clientA)));
  await assertFails(getDocs(collection(as(clientA),'accounts',clientA,'movements')));
  await assertSucceeds(setDoc(license(clientA),{
    status:'active',expiresAt:Timestamp.fromMillis(Date.now()+30*86400000)
  },{merge:true}));
  await assertSucceeds(getDoc(account(clientA)));
});
test('Suspender la licencia del dueño bloquea a todos los empleados y reactivar restablece', async () => {
  await assertSucceeds(getDoc(company(employeeId)));
  await assertSucceeds(setDoc(license(ownerId),{
    status:'suspended',expiresAt:Timestamp.fromMillis(0)
  },{merge:true}));
  await assertFails(getDoc(company(employeeId)));
  await assertFails(getDoc(company(ownerId)));
  await assertSucceeds(setDoc(license(ownerId),{
    status:'active',expiresAt:Timestamp.fromMillis(Date.now()+30*86400000)
  },{merge:true}));
  await assertSucceeds(getDoc(company(employeeId)));
});
