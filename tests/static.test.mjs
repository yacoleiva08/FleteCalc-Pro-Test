import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const html=readFileSync('index.html','utf8');
test('Aplicación apunta solo al Firebase de pruebas',()=>{
 assert.match(html,/projectId:\s*["']fletecalc-pro-test["']/);
 assert.doesNotMatch(html,/balanza-el-mingo\.firebaseapp\.com/);
 assert.match(html,/ENTORNO DE PRUEBAS/);
});
test('La aplicación tiene JavaScript sintácticamente válido',()=>{
 const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.trim());
 assert.ok(scripts.length>0);
 for(const script of scripts){
   const source=script.replace(/^\s*import\s*\{[\s\S]*?\}\s*from\s*["'][^"']+["'];/gm,'').replace(/^\s*import\s+[^;\n]+;/gm,'');
   new Script(source,{filename:'index.html'});
 }
});
test('No existen identificadores HTML duplicados ni referencias directas ausentes',()=>{
 const ids=[...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length,'IDs duplicados');
 const existing=new Set(ids);
 const refs=[...html.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map(m=>m[1]);
 for(const id of refs) assert.ok(existing.has(id),'Elemento inexistente: '+id);
});
test('Movimientos y viajes nuevos usan subcolecciones',()=>{
 assert.match(html,/addDoc\(recordCollection\('movements'\)/);
 assert.match(html,/addDoc\(recordCollection\('trips'\)/);
 assert.doesNotMatch(html,/saveAccount\('finance',/);
 assert.doesNotMatch(html,/saveAccount\('history',/);
});

test('Panel de suscriptores ofrece búsqueda y gestión reversible',()=>{
 for(const id of ['subscriberSearch','subscriberStatusFilter','subscribersSummary','newSubEmail']){
   assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.match(html,/status:'suspended',suspendedAt:serverTimestamp\(\),expiresAt:new Date\(0\)/);
 assert.match(html,/window\.renewSubscriber=async idx/);
 assert.match(html,/window\.editSubscriber=async idx/);
 assert.doesNotMatch(html,/deleteDoc\(doc\(db,'subscribers',sub\.id\)\)/);
});

test('Las cuentas antiguas pueden seguir sin correo y estado, sin migración obligatoria',()=>{
 assert.match(html,/if\(s\.status==='suspended'\)return 'suspended'/);
 assert.match(html,/s\.email\|\|'Sin correo'/);
 assert.match(html,/expiresAt:new Date\(0\)/);
});

test('Renovar no debe reiniciar una empresa abierta ni perder su contexto',()=>{
  assert.match(html,/if\(companyContext\)\{\s*if\(companyContext\.id===user\.uid\)/);
  assert.match(html,/if\(currentSession\?\.uid===user\.uid && currentSession\.role==='user'\)/);
});
test('El entorno de pruebas no simula pagos automáticos',()=>{
  assert.match(html,/ENTORNO DE PRUEBAS/);
  assert.match(html,/activaciones se verifican manualmente/);
  assert.match(html,/projectId: "fletecalc-pro-test"/);
});
