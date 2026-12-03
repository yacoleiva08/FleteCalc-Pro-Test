import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const app=readFileSync('lanzamiento/index.html','utf8');
const rules=readFileSync('lanzamiento/firestore.rules','utf8');
const docs=readFileSync('lanzamiento/GUIA-DE-PUBLICACION.md','utf8');
test('Ninguna credencial ni proyecto de test en el paquete comercial',()=>{
 assert.doesNotMatch(app,/fletecalc-pro-test|AIzaSyA2qKDE0LK|KNoelWSfLQb6xKW7OCgCISav68E3/);
 assert.doesNotMatch(rules,/KNoelWSfLQb6xKW7OCgCISav68E3/);
 assert.match(app,/REEMPLAZAR_PROYECTO/);
 assert.match(app,/REEMPLAZAR_UID_ADMIN_PRODUCCION/);
 assert.match(rules,/REEMPLAZAR_UID_ADMIN_PRODUCCION/);
});
test('JS del paquete comercial compila',()=>{
 for(const [,s] of app.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)){
  const c=s.replace(/^\s*import\s*\{[\s\S]*?\}\s*from\s*["'][^"']+["'];/gm,'').replace(/^\s*import\s+[^;\n]+;/gm,'');
  new Script(c);
 }
});
test('Los IDs del HTML son únicos y no hay referencias directas ausentes',()=>{
 const ids=[...app.matchAll(/\bid=["']([^"']+)["']/g)].map(x=>x[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const [,id] of app.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g))assert.ok(ids.includes(id),id);
});
test('Lanzamiento es pago manual y no incluye backend automático',()=>{
 assert.match(app,/No se realizan débitos automáticos/);
 assert.match(docs,/no hay débito automático/i);
 assert.match(docs,/proyecto Firebase \*\*nuevo y vacío\*\*/);
 assert.doesNotMatch(app,/createMercadoPagoSubscription/);
});
