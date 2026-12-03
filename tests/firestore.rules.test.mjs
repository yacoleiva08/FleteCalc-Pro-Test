import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment, assertSucceeds, assertFails
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, Timestamp } from 'firebase/firestore';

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

test('Operador escribe finanzas pero no modifica flota ni miembros', async () => {
  await assertSucceeds(updateDoc(company(employeeId),{finance:[{amount:100,kind:'gasto'}]}));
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
