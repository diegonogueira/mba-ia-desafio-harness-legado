#!/usr/bin/env node
// Compara respostas de casos de borda da API com as do código original, gravadas em contrato.json
// antes da refatoração. Cobre o que a suíte blackbox/ não cobre: cabeçalhos, mensagens e entradas
// estranhas. Uso, com o ambiente no ar: node harness/conferir-contrato.mjs [endereço da API]
import fs from 'node:fs'
import { parseEnv } from 'node:util'

const daqui = (arquivo) => new URL(arquivo, import.meta.url)
const API = process.argv[2] ?? parseEnv(fs.readFileSync(daqui('../.balcao/.env'), 'utf8')).VITE_API_URL
const ids = new Map()
const norm = (s) => typeof s !== 'string' ? s : s
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, (m) => { if (!ids.has(m)) ids.set(m, `ID${ids.size}`); return ids.get(m) })
  .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'DATA').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, 'JWT').replace(/c\d{10,}@x\.dev/g, 'EMAIL')
const log = []
async function r(nome, path, o = {}) {
  const res = await fetch(API + path, o); const t = await res.text()
  const h = {}; for (const k of ['content-type','content-disposition','access-control-allow-headers','vary','x-powered-by']) h[k] = norm(res.headers.get(k))
  log.push({ nome, status: res.status, h, body: norm(t) }); try { return JSON.parse(t) } catch { return t }
}
const J = (b, tk, m='POST') => ({ method: m, headers: { 'Content-Type':'application/json', ...(tk && { Authorization: 'Bearer '+tk }) }, body: typeof b === 'string' ? b : JSON.stringify(b) })
const G = (tk) => ({ headers: { Authorization: 'Bearer '+tk } })
const P = (tk) => ({ method:'POST', ...G(tk) })
const F = (tk, campo, bytes, type, nome) => { const f = new FormData(); if (campo) f.append(campo, new Blob([bytes], { type }), nome); else f.append('x','y'); return { method:'POST', ...G(tk), body: f } }
await r('health','/api/health'); await r('404','/api/nada'); await r('404 raiz','/'); await r('options','/api/tickets',{method:'OPTIONS',headers:{Origin:'http://x','Access-Control-Request-Method':'POST'}})
await r('json ruim','/api/auth/login',J('{ruim')); await r('login vazio','/api/auth/login',J({})); await r('login sem corpo','/api/auth/login',{method:'POST'})
const mail = `c${Date.now()}@x.dev`
for (const [n,b] of [['reg vazio',{}],['reg nome',{name:' ',email:mail,password:'12345678'}],['reg email',{name:'a',email:'x',password:'12345678'}],['reg curta',{name:'a',email:mail,password:'1'}],['reg admin',{name:' Zé ',email:mail.toUpperCase(),password:'12345678',role:'admin'}],['reg repetido',{name:'a',email:mail,password:'12345678'}]]) await r(n,'/api/auth/register',J(b))
const c = (await r('login c','/api/auth/login',J({email:mail,password:'12345678'}))).token
const a = (await r('login ag','/api/auth/login',J({email:'agente@balcao.dev',password:'Agente@123'}))).token
const d = (await r('login ad','/api/auth/login',J({email:'admin@balcao.dev',password:'Admin@123'}))).token
await r('me','/api/auth/me',G(c)); await r('basic','/api/auth/me',{headers:{Authorization:'Basic x'}}); await r('me ruim','/api/auth/me',G('x'))
const t = await r('cria','/api/tickets',J({title:'  Fatura urgente ',description:'Paguei duas vezes a fatura',extra:1},c))
await r('ag cria','/api/tickets',J({title:'abc',description:'0123456789'},a))
await r('cria nulo','/api/tickets',J('null',c)); await r('cria array','/api/tickets',J([],c)); await r('cria tipos','/api/tickets',J({title:1,description:2},c)); await r('sem corpo','/api/tickets',P(c))
for (const q of ['','?page=0','?page=-3','?page=abc','?page=2&page=3','?page[a]=1','?page[toString]=x','?page=1.9','?status=','?status=zzz','?status=open','?status=open&status=open','?status[a]=open','?page=1e9']) await r('lista'+q,'/api/tickets'+q,G(c))
await r('detalhe','/api/tickets/'+t.id,G(c)); await r('detalhe nada','/api/tickets/nada',G(c)); await r('put','/api/tickets/'+t.id,J({},c,'PUT'))
const u = `/api/tickets/${t.id}`
await r('sug cliente',u+'/suggest-reply',P(c)); await r('sug cliente nada','/api/tickets/nada/suggest-reply',P(c)); await r('sug ag nada','/api/tickets/nada/suggest-reply',P(a)); await r('sug',u+'/suggest-reply',P(a)); await r('sug adm',u+'/suggest-reply',P(d))
await r('resolve aberto ag',u+'/resolve',P(a)); await r('resolve aberto adm',u+'/resolve',P(d)); await r('resolve cli',u+'/resolve',P(c)); await r('assign cli',u+'/assign',P(c)); await r('assign nada','/api/tickets/nada/assign',P(a))
await r('reply vazia',u+'/replies',J({body:' '},c)); await r('reply nula',u+'/replies',J({},c)); await r('reply longa',u+'/replies',J({body:'x'.repeat(5001)},c)); await r('reply nada','/api/tickets/nada/replies',J({},c)); await r('reply',u+'/replies',J({body:' oi '},c))
const an = await r('anexo',u+'/attachments',F(c,'file','olá','text/plain','relatório "x".txt')); await r('anexo campo',u+'/attachments',F(c,'outro','x','text/plain','a.txt')); await r('anexo sem arq',u+'/attachments',F(c,null)); await r('anexo json',u+'/attachments',J({},c)); await r('anexo gif',u+'/attachments',F(c,'file','x','image/gif','a.gif')); await r('anexo nada','/api/tickets/nada/attachments',F(c,'file','x','image/gif','a.gif')); await r('anexo multipart ruim',u+'/attachments',{method:'POST',headers:{Authorization:'Bearer '+c,'Content-Type':'multipart/form-data'},body:'x'})
await r('baixa',`/api/attachments/${an.id}/download`,G(c)); await r('baixa nada','/api/attachments/x/download',G(c)); await r('baixa sem token',`/api/attachments/${an.id}/download`)
await r('assign',u+'/assign',P(a)); await r('assign de novo',u+'/assign',P(d)); await r('resolve outro',u+'/resolve',P(a)); await r('resolve',u+'/resolve',P(d)); await r('assign resolvido',u+'/assign',P(a)); await r('reabre',u+'/replies',J({body:'voltou'},c))
for (let i=0;i<30;i++){ const x=await (await fetch(API+u,G(c))).json(); if(x.triageStatus!=='pending')break; await new Promise(s=>setTimeout(s,500)) }
await r('detalhe final',u,G(c)); await r('stats cli','/api/stats',G(c)); await r('stats ag','/api/stats',G(a)); await r('stats sem','/api/stats')
const st = await (await fetch(API+'/api/stats',G(d))).json(); log.push({nome:'stats chaves',body:JSON.stringify(Object.fromEntries(Object.entries(st).map(([k,v])=>[k,Object.keys(v)])))})

const esperado = JSON.parse(fs.readFileSync(daqui('contrato.json'), 'utf8'))
const diferentes = log.filter((caso, i) => JSON.stringify(caso) !== JSON.stringify(esperado[i]))
for (const caso of diferentes) {
  console.log(`DIFERENTE: ${caso.nome}`)
  console.log(`  esperado: ${JSON.stringify(esperado.find((e) => e.nome === caso.nome))}`)
  console.log(`  recebido: ${JSON.stringify(caso)}`)
}
if (log.length !== esperado.length) console.log(`Foram ${log.length} casos; o esperado são ${esperado.length}.`)
const igual = diferentes.length === 0 && log.length === esperado.length
if (igual) console.log(`Contrato igual ao original em ${log.length} casos.`)
process.exitCode = igual ? 0 : 1
