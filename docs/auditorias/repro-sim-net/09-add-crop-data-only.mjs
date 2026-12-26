// Aplicar antes en una COPIA del repo la edición de solo datos descrita en el informe (hallazgo de extensibilidad); CE=<copia>
import { S } from "./ce.mjs";
const t=(n,f)=>{try{console.log(n,f())}catch(e){console.log(n,'LANZA',e.message)}};
const mk=()=>{const w=new S.World(1);w.addPlayer(0);w.start();return w};
t('usar cebolla dispara:',()=>{const w=mk();w.stock=[1,1,1,5];w.applyInput(0,{seq:1,mx:0,my:0,ax:50,ay:0,buttons:2,crop:3});return Object.keys(S.Shot)[w.projectiles[0].kind]});
t('stock inicial de cebolla:',()=>mk().stock[3]);
t('cosechar cebolla:',()=>{const w=mk();w.plots[0]={stage:3,crop:3,t:0};const m=w.players.get(0).mover;m.x=S.PLOTS[0].x;m.y=S.PLOTS[0].y;w.applyInput(0,{seq:1,mx:0,my:0,ax:50,ay:0,buttons:8,crop:0});return w.stock[3]});
t('cebolla que despierta aparece como:',()=>{const w=mk();w.plots[0]={stage:4,crop:3,t:1e9};w.step();return S.ENEMIES[w.enemies[0].kind].name});
t('matar babosa:',()=>{const w=mk();const e=w.spawnEnemy(S.EnemyKind.Slug,0,90);w.hurtEnemy(e,999,1,0,0,0);return w.pickups.map(p=>S.CROPS[p.crop].name)});
t('matar cebolla despierta:',()=>{const w=mk();const e=w.spawnEnemy(S.EnemyKind.Onion,0,90);w.hurtEnemy(e,999,1,0,0,0);return w.pickups.length});
