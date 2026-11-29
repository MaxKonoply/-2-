import {circuit,coilSegments,DEFAULT_PHYSICS,mutualInductance,selfInductance} from './physics';

export type FleetMode='truck'|'yard';
export type Zone={id:string;name:string;minutes:number;places:number;hint:string};
export const TRUCK_ZONES:Zone[]=[
 {id:'gateWait',name:'Ожидание допуска',minutes:15,places:2,hint:'Сценарный ориентир 15–30 мин. Москва Карго: норматив электронной очереди до 30 мин.'},
 {id:'gate',name:'Въездной КПП',minutes:2,places:1,hint:'Расчётный диапазон 1–5 мин; автоматизация может сократить его до секунд.'},
 {id:'docs',name:'Оформление документов',minutes:10,places:2,hint:'Ориентир 5–20 мин. Москва Карго: очередь за документами до 10 мин; не обязательно стоянка над катушкой.'},
 {id:'rampWait',name:'Ожидание освобождения рампы',minutes:20,places:3,hint:'Сценарный диапазон 15–60 мин; на хорошо управляемом терминале ожидание может отсутствовать.'},
 {id:'dock',name:'Погрузка / разгрузка',minutes:40,places:4,hint:'Сценарный диапазон 30–60 мин. Один визит = одна совмещённая грузовая операция, без двойного учёта.'},
 {id:'exitDocs',name:'Ожидание итоговых документов',minutes:10,places:2,hint:'Расчётный диапазон 5–20 мин, только если это отдельная стоянка.'},
 {id:'exit',name:'Выездной КПП',minutes:2,places:1,hint:'Расчётный диапазон 1–5 мин. Не включайте время движущейся очереди.'},
];
export const YARD_ZONES:Zone[]=[
 {id:'task',name:'Ожидание задания',minutes:3,places:2,hint:'Сценарный диапазон 1–5 мин на цикл, не наблюдение конкретного парка.'},
 {id:'load',name:'Приём груза / полуприцепа',minutes:5,places:2,hint:'Сценарный диапазон 3–10 мин на цикл.'},
 {id:'handover',name:'Передача / разгрузка',minutes:5,places:2,hint:'Сценарный диапазон 3–10 мин на цикл.'},
 {id:'queue',name:'Ожидание свободного места',minutes:2,places:1,hint:'Сценарный диапазон 0–5 мин на цикл.'},
];
export const TRUCK_SCENARIOS=[
 {id:'priority',name:'1 · Приоритетные зоны',zones:['docs','rampWait','dock']},
 {id:'minimal',name:'2 · Рампы и ожидание',zones:['rampWait','dock']},
 {id:'full',name:'3 · Все зоны',zones:TRUCK_ZONES.map(z=>z.id)},
];
export const YARD_SCENARIO={id:'yard',name:'4 · Автономный парк',zones:YARD_ZONES.map(z=>z.id)};
export interface TerminalSettings {
 fleet:number;cycles:number;distance:number;consumption:number;cycleEnergy:number;speed:number;shift:number;days:number;
 battery:number;startSoc:number;reserveSoc:number;maxBatteryPower:number;gridPower:number;baseEfficiency:number;offset:number;gap:number;longOffset:number;temperature:number;extraLoss:number;availability:number;sitePower:number;openHours:number;manoeuvre:number;mode:'design'|'physical';
 nightPower:number;nightHours:number;nightEfficiency:number;nightTariff:number;contactPower:number;contactEfficiency:number;contactTariff:number;contactOverlap:number;stationOverhead:number;hybridTariff:number;hourValue:number;monetised:number;
 modulePrice:number;modulesPerPlace:number;placeEquipment:number;installation:number;receiver:number;connection:number;maintenance:number;years:number;discount:number;replacementYear:number;replacementPct:number;avoidedCapex:number;
}
export const DEFAULT_TRUCK:TerminalSettings={fleet:10,cycles:3,distance:240,consumption:1.5,cycleEnergy:6,speed:45,shift:13,days:300,battery:300,startSoc:90,reserveSoc:15,maxBatteryPower:180,gridPower:150,baseEfficiency:85,offset:50,gap:180,longOffset:30,temperature:20,extraLoss:5,availability:90,sitePower:600,openHours:16,manoeuvre:1,mode:'design',nightPower:60,nightHours:8,nightEfficiency:94,nightTariff:6,contactPower:150,contactEfficiency:94,contactTariff:15,contactOverlap:0,stationOverhead:10,hybridTariff:8,hourValue:1500,monetised:70,modulePrice:200250,modulesPerPlace:1,placeEquipment:850000,installation:300000,receiver:450000,connection:1000000,maintenance:3,years:7,discount:20,replacementYear:0,replacementPct:20,avoidedCapex:0};
export const DEFAULT_YARD:TerminalSettings={...DEFAULT_TRUCK,fleet:8,cycles:24,distance:48,cycleEnergy:6,speed:12,shift:16,battery:100,startSoc:90,reserveSoc:15,maxBatteryPower:70,gridPower:60,offset:20,longOffset:20,sitePower:180,openHours:20,nightPower:25,nightHours:8,contactPower:60,stationOverhead:5,hourValue:1000,receiver:300000,placeEquipment:400000,installation:200000};

const seg=coilSegments(DEFAULT_PHYSICS.turns), l=selfInductance(seg);
export function geometryTransfer(gap:number,offset:number,longOffset:number,temperature:number){
 const s={...DEFAULT_PHYSICS,gap,offset,ambient:temperature,targetPower:10000};
 const evaluate=(dx:number,dy:number,dz:number,temp:number)=>circuit(mutualInductance(seg,[dx/1000,dy/1000,dz/1000]),l,{...s,ambient:temp});
 const ref=evaluate(0,180,0,20), actual=evaluate(longOffset,gap,offset,temperature);
 return {actual,ref,powerFactor:Math.min(1,actual.availablePower/Math.max(1e-9,ref.availablePower)),efficiencyFactor:Math.min(1,actual.efficiency/Math.max(1e-9,ref.efficiency))};
}
export type Transfer=ReturnType<typeof geometryTransfer>;
export function terminalPower(s:TerminalSettings,g:Transfer,places:number){
 const gridLimit=places>0?Math.min(s.gridPower,s.sitePower/places):0;
 // The current circuit is kept intact. Design mode extrapolates only dimensionless ratios to unbuilt equipment.
 const efficiency=(s.mode==='physical'?g.actual.efficiency/100:s.baseEfficiency/100*g.efficiencyFactor)*(1-s.extraLoss/100);
 const rated=s.mode==='physical'?g.actual.availablePower*(1-s.extraLoss/100):s.gridPower*s.baseEfficiency/100*g.powerFactor*(1-s.extraLoss/100);
 const battery=Math.max(0,Math.min(rated,gridLimit*efficiency,s.maxBatteryPower));
 return {battery,grid:efficiency>0?battery/efficiency:0,efficiency,gridLimit,rated};
}
export interface DayResult {feasible:boolean;hybrid:number;hybridGrid:number;contact:number;night:number;minutes:number;sessions:number;endSoc:number;minSoc:number;timeline:{x:number;y:number}[];byZone:Record<string,number>;overlap:number;dayCost:number;reason:string;}
export function terminalStudy(s:TerminalSettings,zones:Zone[],selected:string[],mode:FleetMode,g:Transfer){
 const enabled=zones.filter(z=>selected.includes(z.id)&&z.places>0), places=enabled.reduce((n,z)=>n+z.places,0);
 const power=terminalPower(s,g,places);
 const need=mode==='truck'?s.distance*s.consumption:s.cycles*s.cycleEnergy;
 const leg=need/(2*s.cycles),capacity=s.battery, start=capacity*s.startSoc/100,reserve=capacity*s.reserveSoc/100;
 const duration=zones.reduce((n,z)=>n+z.minutes,0)*s.cycles;
 const travelMinutes=s.distance/s.speed*60;
 const nominalMinutes=duration+travelMinutes;
 const nightWindow=Math.min(s.nightHours,Math.max(0,24-s.shift));
 const nightLimit=s.nightPower*nightWindow*s.nightEfficiency/100;
 const overlapCapacity=Math.min(s.contactOverlap,zones.reduce((n,z)=>n+z.minutes,0));
 const details=zones.map(z=>{
  const active=enabled.includes(z),request=s.fleet*s.cycles*z.minutes/60;
  const occupancy=active?request/(z.places*s.openHours):0;
  const coverage=active?Math.min(1,1/Math.max(1,occupancy))*s.availability/100:0;
  const minutes=active?Math.max(0,z.minutes-s.manoeuvre)*coverage:0;
  return {...z,active,occupancy,coverage,chargeMinutes:minutes,potential:minutes*power.battery/60};
 });
 function simulate(useHybrid:boolean):DayResult {
  let soc=start,minSoc=start,hybrid=0,hybridGrid=0,contact=0,night=0,minutes=0,sessions=0,overlap=0,time=0,reason='',remainingDrive=need;
  const timeline=[{x:0,y:s.startSoc}],byZone:Record<string,number>={};
  const mark=()=>{minSoc=Math.min(minSoc,soc);timeline.push({x:time/60,y:100*soc/capacity});};
  const addContact=(energy:number,sharedMinutes=0)=>{
   const accepted=Math.max(0,Math.min(energy,capacity-soc)); if(accepted<1e-8)return 0;
   const chargeMinutes=accepted/s.contactPower*60;
   if(sharedMinutes===0){minutes+=chargeMinutes+s.stationOverhead;sessions++;time+=chargeMinutes+s.stationOverhead;}
   else{overlap+=chargeMinutes;}
   soc+=accepted;contact+=accepted;return accepted;
  };
  const drive=()=>{
   if(leg>capacity-reserve+1e-7){reason='Один перегон превышает доступную ёмкость батареи.';return false;}
   if(soc-leg<reserve-1e-8){
    // Consolidate necessary sessions rather than charging the bare minimum at every leg.
    const target=Math.min(capacity,Math.max(reserve,start-nightLimit)+remainingDrive);
    addContact(target-soc);mark();
   }
   soc-=leg;remainingDrive-=leg;time+=travelMinutes/(2*s.cycles);mark();return true;
  };
  if(start<reserve){reason='Стартовый заряд ниже установленного резерва.';}
  for(let i=0;i<s.cycles&&!reason;i++){
   if(!drive())break;
   for(const z of details){
    const received=useHybrid?Math.max(0,Math.min(z.potential,capacity-soc,start+leg*(2*(s.cycles-i)-1)-soc)):0;
    hybrid+=received;hybridGrid+=power.efficiency>0?received/power.efficiency:0;soc+=received;
    byZone[z.id]=(byZone[z.id]??0)+received;time+=z.minutes;mark();
   }
   // Optional ordinary charging can overlap only time not occupied by the wireless session.
   const occupied=useHybrid?details.reduce((n,z)=>n+z.chargeMinutes,0):0;
   const shared=Math.min(overlapCapacity,Math.max(0,duration/s.cycles-occupied));
   const remaining=leg*(2*(s.cycles-i)-1);
   const required=Math.max(0,remaining+Math.max(reserve,start-nightLimit)-soc);
   if(shared>0){addContact(Math.min(required,shared*s.contactPower/60),shared);mark();}
   if(!drive())break;
  }
  if(!reason){
   // Restore at least the departure target each day; do not assume a fresh battery for free.
   const shortage=Math.max(0,start-soc-nightLimit);
   if(shortage>1e-8){addContact(shortage);mark();}
   night=Math.max(0,Math.min(start-soc,nightLimit));
   // Wireless energy is capped to the remaining daily demand plus departure target.
   if(nominalMinutes+minutes>s.shift*60+1e-8)reason='Операции и отдельная зарядка не помещаются в заданную смену.';
  }
  return {feasible:!reason,hybrid,hybridGrid,contact,night,minutes,sessions,endSoc:soc/capacity*100,minSoc:minSoc/capacity*100,timeline,byZone,overlap,dayCost:hybridGrid*s.hybridTariff+contact/(s.contactEfficiency/100)*s.contactTariff+night/(s.nightEfficiency/100)*s.nightTariff,reason};
 }
 const base=simulate(false),hybrid=simulate(true);
 const scale=s.fleet*s.days;
 const savedMinutes=base.minutes-hybrid.minutes;
 const timeValue=savedMinutes/60*scale*s.hourValue*s.monetised/100;
 const energyValue=(base.dayCost-hybrid.dayCost)*scale;
 const capex=places?(places*(s.modulesPerPlace*s.modulePrice+s.placeEquipment+s.installation)+s.fleet*s.receiver+s.connection):0;
 const additionalCapex=capex-(places?s.avoidedCapex:0);
 const opex=capex*s.maintenance/100,annualNet=timeValue+energyValue-opex;
 const flows=Array.from({length:s.years+1},(_,y)=>y===0?-additionalCapex:annualNet-(s.replacementYear===y?capex*s.replacementPct/100:0));
 const npvAt=(rate:number)=>flows.reduce((n,f,i)=>n+f/(1+rate)**i,0);
 let npv=0; const timeline=flows.map((f,year)=>({year,value:npv+=f/(1+s.discount/100)**year}));
 const dpp=timeline.find(p=>p.value>=0&&timeline.slice(p.year).every(q=>q.value>=0))?.year??null;
 let irr:number|null=null;
 // IRR only for conventional cash flows (one sign change); otherwise ambiguous.
 if(flows[0]<0&&flows.slice(1).every(f=>f>=0)&&flows.slice(1).some(f=>f>0)){
  let lo=-.999,hi=10;if(npvAt(lo)>0&&npvAt(hi)<0){for(let i=0;i<80;i++){const mid=(lo+hi)/2;if(npvAt(mid)>0)lo=mid;else hi=mid;}irr=(lo+hi)/2*100;}
 }
 const comparable=base.feasible&&hybrid.feasible;
 const annualEnergy=hybrid.hybrid*scale;
 const annuity=Array.from({length:s.years},(_,i)=>1/(1+s.discount/100)**(i+1)).reduce((a,b)=>a+b,0);
 const replaceFactor=s.replacementYear>0&&s.replacementYear<=s.years?s.replacementPct/100/(1+s.discount/100)**s.replacementYear:0;
 const lcoe=annualEnergy>0?(capex+capex*replaceFactor+(opex+hybrid.hybridGrid*scale*s.hybridTariff)*annuity)/(annualEnergy*annuity):null;
 const maxCapex=Math.max(0,((places?s.avoidedCapex:0)+(timeValue+energyValue)*annuity)/(1+s.maintenance/100*annuity+replaceFactor));
 return {base,hybrid,power,details,places,need,nominalMinutes,nightWindow,savedMinutes,timeValue,energyValue,capex,additionalCapex,opex,annualNet,npv,irr,dpp,timeline,comparable,annualEnergy,lcoe,maxCapex,annualSavedHours:savedMinutes/60*scale};
}
export type TerminalResult=ReturnType<typeof terminalStudy>;
