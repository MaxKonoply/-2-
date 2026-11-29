import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_TRUCK,DEFAULT_YARD,TRUCK_ZONES,YARD_ZONES,TRUCK_SCENARIOS,YARD_SCENARIO,geometryTransfer,terminalPower,terminalStudy} from '../src/models/terminalStudy';
const g=geometryTransfer(180,50,30,20);
const selected=TRUCK_SCENARIOS[1].zones;
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const study=(patch:Partial<typeof DEFAULT_TRUCK>={},ids=selected,zones=TRUCK_ZONES)=>terminalStudy({...DEFAULT_TRUCK,...patch},zones,ids,'truck',g);
test('no infrastructure reproduces conventional charging, zero incremental cash flow',()=>{
 const r=study({},[]);close(r.base.minutes,r.hybrid.minutes);close(r.base.dayCost,r.hybrid.dayCost);close(r.npv,0);close(r.capex,0);close(r.hybrid.hybrid,0);
});
test('all presets restore departure energy and respect battery limits',()=>{
 for(const ids of TRUCK_SCENARIOS.map(p=>p.zones)){
  const r=study({},ids);assert.ok(r.comparable);
  for(const d of [r.base,r.hybrid]){close(d.hybrid+d.contact+d.night,r.need);assert.ok(d.timeline.every(p=>p.y>=DEFAULT_TRUCK.reserveSoc-1e-7&&p.y<=100+1e-7));}
 }
 const r=terminalStudy(DEFAULT_YARD,YARD_ZONES,YARD_SCENARIO.zones,'yard',g);assert.ok(r.comparable);close(r.hybrid.hybrid+r.hybrid.contact+r.hybrid.night,r.need);
});
test('conventional top-up is consolidated rather than charged at every leg',()=>{
 const r=study();assert.equal(r.base.sessions,1);close(r.base.contact,135);close(r.base.minutes,64);
});
test('zero grid power or availability cannot deliver energy',()=>{
 for(const patch of [{gridPower:0},{sitePower:0},{availability:0},{extraLoss:100}]){const r=study(patch);close(r.hybrid.hybrid,0);close(r.savedMinutes,0);assert.ok(r.npv<0);}
});
test('power respects original circuit, site and battery limits',()=>{
 const p=terminalPower({...DEFAULT_TRUCK,mode:'physical',extraLoss:0},g,1);assert.ok(p.battery<=g.actual.availablePower+1e-9);assert.ok(p.grid<=p.gridLimit+1e-9);
 const q=terminalPower({...DEFAULT_TRUCK,sitePower:100,maxBatteryPower:10},g,5);assert.ok(q.battery<=10);assert.ok(q.grid*5<=100+1e-9);
});
test('increasing misalignment changes the actual electromagnetic circuit',()=>{
 const a=geometryTransfer(180,0,0,20),b=geometryTransfer(180,400,0,20);assert.notEqual(a.actual.m,b.actual.m);assert.notEqual(a.actual.availablePower,b.actual.availablePower);assert.ok(b.efficiencyFactor<=1&&b.powerFactor<=1);
});
test('fleet occupancy limits equivalent availability',()=>{
 const r=study({fleet:100,openHours:2});assert.ok(r.details.some(d=>d.active&&d.occupancy>1));assert.ok(r.details.filter(d=>d.active).every(d=>d.coverage<=1));assert.ok(r.hybrid.hybrid<study().hybrid.hybrid);
});
test('contact charging during operations reduces avoidable separate time',()=>{
 const r=study({contactOverlap:120});assert.ok(r.base.minutes<study().base.minutes);assert.ok(r.savedMinutes<=study().savedMinutes);
});
test('short night window is capped at hours left in day, no free energy',()=>{
 const r=study({shift:22,nightHours:8,nightPower:20});close(r.nightWindow,2);assert.ok(r.hybrid.night<=2*20*.94+1e-9);close(r.hybrid.hybrid+r.hybrid.contact+r.hybrid.night,r.need);
});
test('infeasible leg or shift flagged rather than presenting comparable NPV',()=>{
 assert.equal(study({battery:20}).comparable,false);assert.equal(study({shift:1}).comparable,false);assert.equal(study({startSoc:10,reserveSoc:20}).comparable,false);
});
test('NPV is incremental and replacement is deducted in chosen year',()=>{
 const a=study(),b=study({replacementYear:3,replacementPct:20});close(a.npv-b.npv,a.capex*.2/(1+DEFAULT_TRUCK.discount/100)**3);
 close(a.npv,-a.additionalCapex+Array.from({length:DEFAULT_TRUCK.years},(_,i)=>a.annualNet/(1+DEFAULT_TRUCK.discount/100)**(i+1)).reduce((x,y)=>x+y,0));
});
test('installed idle places still cost money and zero hours do not transfer energy',()=>{
 const r=study({},selected,TRUCK_ZONES.map(z=>({...z,minutes:0})));assert.ok(r.capex>0);close(r.hybrid.hybrid,0);
});
test('discounted charging cost and break-even capex reconcile with discounted flows',()=>{
 const r=study();assert.ok(r.lcoe!==null&&r.lcoe>0);const a=Array.from({length:DEFAULT_TRUCK.years},(_,i)=>1/(1+DEFAULT_TRUCK.discount/100)**(i+1)).reduce((x,y)=>x+y,0);close(r.maxCapex*(1+DEFAULT_TRUCK.maintenance/100*a),(r.timeValue+r.energyValue)*a);assert.equal(study({},[]).lcoe,null);
});
test('feasible settings conserve energy over a range of night windows and charge powers',()=>{
 for(const nightHours of [0,2,8,16])for(const gridPower of [0,50,150,350])for(const contactOverlap of [0,20,120]){
  const r=study({nightHours,gridPower,contactOverlap,shift:18});
  for(const d of [r.base,r.hybrid])if(d.feasible){close(d.hybrid+d.contact+d.night,r.need);assert.ok(d.minSoc>=DEFAULT_TRUCK.reserveSoc-1e-7);}
  assert.ok(Number.isFinite(r.npv));
 }
});
