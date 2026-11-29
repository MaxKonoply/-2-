import {useMemo,useState} from 'react';
import {ChevronDown,RotateCcw,Truck,Bot,Download} from 'lucide-react';
import {Slider,Metric,format} from './Controls';
import {Chart} from './Chart';
import {DEFAULT_TRUCK,DEFAULT_YARD,TRUCK_ZONES,YARD_ZONES,TRUCK_SCENARIOS,YARD_SCENARIO,geometryTransfer,terminalStudy,type TerminalSettings,type FleetMode} from '../models/terminalStudy';
import './terminalStudy.css';

type NumericKey={ [K in keyof TerminalSettings]: TerminalSettings[K] extends number?K:never }[keyof TerminalSettings];
type Param=[NumericKey,string,string,number,number,number,string];
const tech:Param[]=[
 ['gridPower','Мощность из сети на место','кВт',0,350,5,'150 кВт — проектное задание из сети; в курсовой 150 кВт заданы на батарее. Не подтверждено испытаниями.'],
 ['baseEfficiency','КПД при точном совмещении','%',40,98,1,'85% — расчётное допущение для проектного оборудования; в режиме текущей цепи КПД вычисляется автоматически.'],
 ['offset','Боковое смещение','мм',0,400,5,'50 мм — сценарная ошибка парковки; диапазон исходной физической модели до 400 мм.'],
 ['longOffset','Продольное смещение','мм',0,400,5,'30 мм — условная ошибка позиционирования вдоль места.'],
 ['gap','Зазор между катушками','мм',100,350,5,'180 мм — исходное значение инженерной модели; снег и загрузка меняют зазор.'],
 ['temperature','Температура обмоток','°C',-20,80,5,'20 °C — исходная температура проводника; не температура воздуха.'],
 ['extraLoss','Дополнительные потери','%',0,40,1,'5% — запас на неучтённые эффекты; не измеренная погрешность.'],
 ['availability','Доступность зарядного места','%',0,100,1,'90% — условная готовность, включая отказ и уборку; фактическая доля неизвестна.'],
 ['sitePower','Доступная мощность объекта','кВт',0,3000,10,'600 кВт для грузового сценария — допущение. Делится между всеми оборудованными местами в консервативной оценке.'],
 ['maxBatteryPower','Предел приёма батареи','кВт',10,350,5,'180 кВт для тягача — допущение; зарядная кривая не моделируется.'],
 ['manoeuvre','Время без передачи на остановке','мин',0,10,.5,'1 мин — условное время позиционирования и разрешения передачи.'],
 ['openHours','Часы работы зарядных мест','ч/сут',1,24,1,'16 ч для терминала, 20 ч для автономного парка — сценарные значения.'],
];
const vehicle:Param[]=[
 ['fleet','Количество машин','ед.',1,100,1,'10 тягачей / 8 автономных машин — модельный парк, не данные Селятино.'],
 ['cycles','Посещений / циклов на машину','раз/сут',1,60,1,'3 визита для тягача или 24 коротких цикла для автономного парка.'],
 ['distance','Пробег за смену','км',0,600,1,'240 км для регионального тягача / 48 км для парка — условные маршруты.'],
 ['consumption','Расход на пробег','кВт·ч/км',.3,3,.1,'1,5 — сценарий с запасом. Испытание Volvo FH Electric, 40 т: 1,1 кВт·ч/км.'],
 ['cycleEnergy','Расход за полный цикл','кВт·ч',.5,50,.5,'6 кВт·ч — условный расход автономной машины, включая вспомогательное оборудование.'],
 ['speed','Средняя скорость в движении','км/ч',5,90,1,'45 км/ч для регионального маршрута, 12 км/ч для территории — допущения.'],
 ['shift','Длительность рабочей смены','ч',1,24,1,'13 ч для машины с возможной сменой водителя; 16 ч для автономного парка. Не норматив труда водителя.'],
 ['days','Рабочих дней в году','дн.',1,365,1,'300 дней — сценарная загрузка парка.'],
 ['battery','Ёмкость батареи','кВт·ч',20,800,5,'300 кВт·ч для тягача / 100 кВт·ч для автономной машины — допущения.'],
 ['startSoc','Целевой заряд после ночи','%',10,100,1,'90% — расчётный старт каждого дня. Модель учитывает энергию для его восстановления.'],
 ['reserveSoc','Минимальный резерв','%',5,50,1,'15% — условный эксплуатационный резерв.'],
];
const alternative:Param[]=[
 ['nightPower','Мощность ночной зарядки из сети','кВт',0,200,5,'60 кВт на тягач / 25 кВт на машину парка — допущения для индивидуального места.'],
 ['nightHours','Доступное окно ночной зарядки','ч',0,16,.5,'8 ч — сценарное окно. Если его недостаточно, потребуется дополнительная зарядка днём.'],
 ['nightEfficiency','КПД ночной зарядки','%',50,99,1,'94% — расчётное допущение контактной системы.'],
 ['nightTariff','Цена ночной энергии из сети','₽/кВт·ч',0,40,.5,'6 ₽/кВт·ч — условный тариф, заменить договорным.'],
 ['contactPower','Дневная контактная мощность в батарею','кВт',5,350,5,'150 кВт для тягача / 60 кВт для автономной машины — сравниваемые допущения.'],
 ['contactEfficiency','КПД дневной контактной зарядки','%',50,99,1,'94% — расчётное допущение.'],
 ['contactTariff','Дневная энергия из сети','₽/кВт·ч',0,60,.5,'15 ₽/кВт·ч — условная цена, не действующий тариф станции. Если тариф за энергию в батарее, установите КПД 100% (или пересчитайте цену).'],
 ['contactOverlap','Обычная зарядка в ходе операции','мин/визит',0,120,1,'0 мин по умолчанию. Если кабель можно подключить на рампе, увеличьте значение для честного сравнения.'],
 ['stationOverhead','Заезд, ожидание и подключение','мин/сеанс',0,60,1,'10 мин для тягача / 5 мин для парка — расчётный ориентир.'],
 ['hybridTariff','Цена энергии HybridCell из сети','₽/кВт·ч',0,40,.5,'8 ₽/кВт·ч — допущение, включая переменные сетевые расходы.'],
 ['hourValue','Ценность высвобождённого часа','₽/ч',0,5000,50,'1 500 ₽/ч — сценарная маржа или реально устранимый расход, а не вся выручка.'],
 ['monetised','Доля времени, превращаемого в деньги','%',0,100,1,'70% — допущение; 0% если экономия времени не приносит финансового эффекта.'],
];
const finance:Param[]=[
 ['modulePrice','Цена модуля','₽',0,1000000,250,'200 250 ₽ без НДС — расчётная цена из курсовой, не предложение поставщика.'],
 ['modulesPerPlace','Модулей на одно место','шт.',1,10,1,'1 — предварительная комплектация; мощность задаётся на всё место, не умножается на число модулей.'],
 ['placeEquipment','Силовое оборудование на место','₽',0,3000000,10000,'850 тыс. ₽ для тягача / 400 тыс. ₽ для парка — бюджетное допущение.'],
 ['installation','Монтаж одного места','₽',0,2000000,10000,'300 тыс. ₽ / 200 тыс. ₽ — условная оценка дорожных и электромонтажных работ.'],
 ['receiver','Бортовой приёмник и монтаж','₽/машину',0,2000000,10000,'450 тыс. ₽ / 300 тыс. ₽ — оценка без подтверждённой сметы.'],
 ['connection','Подключение и общие работы','₽',0,20000000,100000,'1 млн ₽ — сценарное подключение при наличии мощности.'],
 ['avoidedCapex','Избегаемые вложения в обычные станции','₽',0,10000000,100000,'0 ₽ — по умолчанию обычная инфраструктура считается общей; вычитайте только реально исключаемые вложения.'],
 ['maintenance','Обслуживание в год','% CAPEX',0,15,.5,'3% — бюджетная оценка, включая текущий ремонт.'],
 ['years','Горизонт расчёта','лет',1,20,1,'7 лет — расчётный горизонт, не подтверждённый ресурс модулей.'],
 ['discount','Ставка дисконтирования','%',0,40,1,'20% — условная требуемая доходность; заменить ставкой инвестора.'],
 ['replacementYear','Год крупной замены','год',0,20,1,'0 — не включена. Укажите год в пределах горизонта при необходимости.'],
 ['replacementPct','Стоимость крупной замены','% CAPEX',0,100,5,'20% — условная стоимость замены, учитывается только в выбранном году.'],
];
// 100% is supported as a bookkeeping convention for tariffs billed per delivered kWh.
alternative.find(p=>p[0]==='contactEfficiency')![4]=100;
function Controls({params,s,change}:{params:Param[];s:TerminalSettings;change:(k:NumericKey,v:number)=>void}){return <div className="terminal-control-grid">{params.map(([key,label,unit,min,max,step,hint])=><Slider key={key} label={label} unit={unit} min={min} max={max} step={step} value={s[key]} hint={hint} onChange={v=>change(key,v)}/>)}</div>;}
const money=(n:number)=>format(n/1e6,2)+' млн ₽';
const energy=(n:number)=>format(n,1)+' кВт·ч';
const mins=(n:number)=>format(n,1)+' мин';
const presets=()=>TRUCK_SCENARIOS.map(s=>({...s,zones:[...s.zones]}));
export function TerminalStudy(){
 const [mode,setMode]=useState<FleetMode>('truck');
 const [truck,setTruck]=useState({...DEFAULT_TRUCK});const [yard,setYard]=useState({...DEFAULT_YARD});
 const [truckZones,setTruckZones]=useState(TRUCK_ZONES.map(z=>({...z})));const [yardZones,setYardZones]=useState(YARD_ZONES.map(z=>({...z})));
 const [scenarios,setScenarios]=useState(presets);const [yardSelection,setYardSelection]=useState([...YARD_SCENARIO.zones]);
 const [current,setCurrent]=useState('priority');
 const s=mode==='truck'?truck:yard, zones=mode==='truck'?truckZones:yardZones;
 const setSettings=mode==='truck'?setTruck:setYard,setZones=mode==='truck'?setTruckZones:setYardZones;
 const change=(key:NumericKey,value:number)=>setSettings(p=>({...p,[key]:value}));
 const changeZone=(id:string,key:'minutes'|'places',value:number)=>setZones(p=>p.map(z=>z.id===id?{...z,[key]:value}:z));
 const options=mode==='truck'?scenarios:[{...YARD_SCENARIO,zones:yardSelection}];
 const chosen=options.find(p=>p.id===current)??options[0];
 const g=useMemo(()=>geometryTransfer(s.gap,s.offset,s.longOffset,s.temperature),[s.gap,s.offset,s.longOffset,s.temperature]);
 const results=options.map(p=>({...p,result:terminalStudy(s,zones,p.zones,mode,g)}));
 const r=results.find(p=>p.id===chosen.id)!.result;
 const best=useMemo(()=>{
  let max:{ids:string[];npv:number}|null=null;
  for(let mask=1;mask<(1<<zones.length);mask++){
   const ids=zones.filter((_,i)=>mask&(1<<i)).map(z=>z.id),res=terminalStudy(s,zones,ids,mode,g);
   if(res.places&&res.comparable&&res.hybrid.minutes<1e-7&&(!max||res.npv>max.npv))max={ids,npv:res.npv};
  }return max;
 },[s,zones,mode,g]);
 const toggle=(id:string)=>{if(mode==='truck')setScenarios(p=>p.map(q=>q.id===chosen.id?{...q,zones:q.zones.includes(id)?q.zones.filter(z=>z!==id):[...q.zones,id]}:q));else setYardSelection(p=>p.includes(id)?p.filter(z=>z!==id):[...p,id]);};
 const applyBest=()=>{if(!best)return;if(mode==='truck')setScenarios(p=>p.map(q=>q.id===chosen.id?{...q,zones:[...best.ids]}:q));else setYardSelection([...best.ids]);};
 const reset=()=>{setSettings({...mode==='truck'?DEFAULT_TRUCK:DEFAULT_YARD});setZones((mode==='truck'?TRUCK_ZONES:YARD_ZONES).map(z=>({...z})));if(mode==='truck')setScenarios(presets());else setYardSelection([...YARD_SCENARIO.zones]);};
 const exportData=()=>{const blob=new Blob([JSON.stringify({version:1,mode,settings:s,zones,scenarios:results},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='hybridcell-terminal-study.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return <section className="terminal-study" aria-label="Сценарии внедрения HybridCell">
  <header className="terminal-heading"><div><h2>Сценарии и экономическая выгода</h2><p className="hint">Подзарядка в ходе технологических остановок · сравнение с контактной зарядкой</p></div><div className="terminal-actions"><button className="quiet-button" onClick={reset}><RotateCcw size={15}/>Сбросить</button><button className="quiet-button" onClick={exportData}><Download size={15}/>Экспорт</button></div></header>
  <div className="segmented terminal-mode" role="group" aria-label="Тип парка"><button aria-pressed={mode==='truck'} onClick={()=>setMode('truck')}><Truck size={16}/>Грузовые перевозки</button><button aria-pressed={mode==='yard'} onClick={()=>setMode('yard')}><Bot size={16}/>Автономный парк</button></div>
  <div className="terminal-presets" role="group" aria-label="Сценарий внедрения">{options.map(p=><button key={p.id} aria-pressed={chosen.id===p.id} onClick={()=>setCurrent(p.id)}><strong>{p.name}</strong><span>{p.zones.length} зон · {p.id==='priority'?'грузовые операции и документы':p.id==='minimal'?'минимум инфраструктуры':p.id==='full'?'все технологические стоянки':'внутритерминальные циклы'}</span></button>)}</div>
  <section className="panel terminal-panel terminal-overview"><div className="terminal-metrics"><Metric label="Энергия HybridCell / машина / день" value={format(r.hybrid.hybrid,1)} unit="кВт·ч" accent/><Metric label="Экономия отдельной зарядки" value={format(r.savedMinutes,1)} unit="мин/сут"/><Metric label="NPV относительно контактной" value={r.comparable?format(r.npv/1e6,2):'—'} unit="млн ₽" accent/><Metric label="Инвестиции в HybridCell" value={format(r.capex/1e6,2)} unit="млн ₽"/></div>
   <p className="terminal-status" role="status">{!r.hybrid.feasible?'С HybridCell: '+r.hybrid.reason:!r.base.feasible?'Контактный вариант не помещается в условия: '+r.base.reason+' NPV не сопоставим при одинаковой смене.':r.hybrid.minutes<1e-7?'Отдельная дневная зарядка не требуется в расчётном цикле.':'Остаётся отдельная дневная зарядка: '+mins(r.hybrid.minutes)+'.'} {r.comparable&&r.npv<0?' При текущих допущениях инвестиции не окупаются на заданном горизонте.':''}</p>
   {s.shift+s.nightHours>24&&<p className="terminal-warning">Ночное окно ограничено оставшимся временем суток: {format(r.nightWindow,1)} ч.</p>}
   {s.mode==='design'&&<p className="hint">Проектный режим: промышленная мощность и КПД — допущения; геометрическая поправка получена существующей моделью катушек. Это не результат испытаний 150 кВт.</p>}
  </section>
  <section className="panel terminal-panel"><h3>Зоны зарядки</h3><p className="hint">Включайте нужные места для выбранного сценария. Время операций общее для всех сценариев этого типа парка; не суммируйте пересекающиеся простои.</p>
   <div className="terminal-zone-grid">{zones.map(z=><div key={z.id} className="terminal-zone" data-active={chosen.zones.includes(z.id)}><label className="terminal-check"><input type="checkbox" checked={chosen.zones.includes(z.id)} onChange={()=>toggle(z.id)}/><strong>{z.name}</strong></label><Slider label={`Время стоянки: ${z.name}`} value={z.minutes} min={0} max={mode==='truck'?120:30} unit="мин" hint={z.hint} onChange={v=>changeZone(z.id,'minutes',v)}/><Slider label={`Мест: ${z.name}`} value={z.places} min={0} max={30} unit="шт." hint={`Исходно ${(mode==='truck'?TRUCK_ZONES:YARD_ZONES).find(p=>p.id===z.id)?.places} — допущение. Одно место обслуживает одну машину одновременно.`} onChange={v=>changeZone(z.id,'places',v)}/><p className="terminal-zone-result">{chosen.zones.includes(z.id)?`${energy(r.hybrid.byZone[z.id]??0)} / машина в сутки · доступно ${format((r.details.find(d=>d.id===z.id)?.coverage??0)*100,0)}% остановок (экв.)`:'Не оборудуется в этом сценарии'}</p>{(r.details.find(d=>d.id===z.id)?.occupancy??0)>1&&<p className="terminal-warning">Спрос выше пропускной способности. Передача энергии ограничена.</p>}</div>)}</div>
  </section>
  <details className="panel terminal-panel terminal-disclosure" open><summary>Мощность, КПД и смещение<ChevronDown size={17}/></summary><div className="segmented terminal-mode" role="group" aria-label="Модель мощности"><button aria-pressed={s.mode==='design'} onClick={()=>setSettings(p=>({...p,mode:'design'}))}>Проектная мощность</button><button aria-pressed={s.mode==='physical'} onClick={()=>setSettings(p=>({...p,mode:'physical'}))}>Текущая цепь (400 В / 100 А)</button></div><Controls params={s.mode==='physical'?tech.filter(p=>p[0]!=='baseEfficiency'):tech} s={s} change={change}/><div className="terminal-mini"><span>КПД на месте: <b>{format(r.power.efficiency*100,1)}%</b></span><span>В батарею: <b>{format(r.power.battery,1)} кВт</b></span><span>Ограничение сети: <b>{format(r.power.gridLimit,1)} кВт</b></span><span>Текущая цепь: <b>{format(g.actual.availablePower,1)} кВт макс.</b></span><span>Поправка мощности: <b>{format(g.powerFactor*100,1)}%</b></span><span>Поправка КПД: <b>{format(g.efficiencyFactor*100,1)}%</b></span></div><p className="hint">Использованы coilSegments, selfInductance, mutualInductance и circuit из physics.ts. Проектный режим масштабирует относительно эталона 180 мм, 0 мм смещения и 20 °C; коэффициенты ограничены сверху 1. В текущей цепи действуют исходные пределы. Дополнительная потеря учитывается один раз.</p></details>
  <details className="panel terminal-panel terminal-disclosure" open><summary>Транспорт и рабочий цикл<ChevronDown size={17}/></summary><Controls params={vehicle.filter(p=>mode==='truck'?p[0]!=='cycleEnergy':p[0]!=='consumption')} s={s} change={change}/><p className="hint">Модельный день: {s.cycles} повторных циклов с двумя одинаковыми перегонами и одной последовательностью остановок; движение {format(s.distance/s.speed,1)} ч, операции {format((r.nominalMinutes-s.distance/s.speed*60)/60,1)} ч. Потребность {energy(r.need)} на машину.</p></details>
  <details className="panel terminal-panel terminal-disclosure"><summary>Ночная и дневная контактная зарядка<ChevronDown size={17}/></summary><Controls params={alternative} s={s} change={change}/><p className="hint">Отдельная зарядка выполняется по необходимости перед перегоном и при нехватке ночного окна. При заезде модель старается покрыть оставшийся расход одной сессией в пределах ёмкости батареи. Кабельная зарядка внутри операции может использовать только свободное время. Станции считаются доступными; тариф и время заезда регулируются.</p></details>
  <section className="panel terminal-panel"><h3>Энергетический баланс за смену</h3><div className="terminal-table-wrap"><table><thead><tr><th>На одну машину</th><th>Контактная</th><th>HybridCell</th></tr></thead><tbody>{[
   ['Расход на рабочий цикл',energy(r.need),energy(r.need)],['Беспроводная энергия в батарею',energy(0),energy(r.hybrid.hybrid)],['Дневная контактная энергия',energy(r.base.contact),energy(r.hybrid.contact)],['Ночная энергия в батарею',energy(r.base.night),energy(r.hybrid.night)],['Доп. время за смену',mins(r.base.minutes),mins(r.hybrid.minutes)],['Отдельные сеансы',String(r.base.sessions),String(r.hybrid.sessions)],['Минимальный SOC',format(r.base.minSoc,1)+'%',format(r.hybrid.minSoc,1)+'%'],['SOC перед ночной зарядкой',format(r.base.endSoc,1)+'%',format(r.hybrid.endSoc,1)+'%'],['Затраты энергии за сутки',format(r.base.dayCost,0)+' ₽',format(r.hybrid.dayCost,0)+' ₽']].map(([label,a,b])=><tr key={label}><th scope="row">{label}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table></div>
   <Chart series={[{name:'Контактная',color:'var(--chart-alt)',dashed:true,data:r.base.timeline},{name:'HybridCell',color:'var(--chart-main)',data:r.hybrid.timeline}]} xLabel="Часы с начала смены" yLabel="SOC, %" height={230} threshold={s.reserveSoc}/><p className="hint">График показывает события в хронологическом порядке, включая отдельные дневные зарядки. Заряд между днями восстанавливается за счёт ночной и, если нужно, дневной станции; не предполагается бесплатный заряд. Ограничения парка и сети применяются к среднему расчётному циклу, а не к каждому отдельному прибытию.</p></section>
  <details className="panel terminal-panel terminal-disclosure"><summary>Инвестиции и финансовые параметры<ChevronDown size={17}/></summary><Controls params={finance} s={s} change={change}/></details>
  <section className="panel terminal-panel"><h3>Инвестиционная эффективность</h3><div className="terminal-metrics"><Metric label="Дополнительный CAPEX" value={format(r.additionalCapex/1e6,2)} unit="млн ₽"/><Metric label="Годовой денежный эффект" value={r.comparable?format(r.annualNet/1e6,2):'—'} unit="млн ₽"/><Metric label="IRR" value={r.comparable&&r.irr!==null?format(r.irr,1):'—'} unit="%"/><Metric label="Дисконтированная окупаемость" value={r.comparable&&r.dpp!==null?String(r.dpp):'—'} unit="лет"/></div><div className="terminal-mini"><span>Места / модули: <b>{r.places} / {r.places*s.modulesPerPlace}</b></span><span>Машино-часов в год: <b>{format(r.annualSavedHours,0)}</b></span><span>Денежный эффект времени: <b>{money(r.timeValue)}</b></span><span>Разница затрат на энергию: <b>{money(r.energyValue)}</b></span><span>Обслуживание: <b>{money(r.opex)}/год</b></span><span>Энергия HybridCell: <b>{format(r.annualEnergy/1000,1)} МВт·ч/год</b></span><span>Приведённая стоимость зарядки: <b>{r.comparable&&r.lcoe!==null?format(r.lcoe,2)+" ₽/кВт·ч":"—"}</b></span><span>Предельный полный CAPEX при NPV = 0: <b>{r.comparable?money(r.maxCapex):"—"}</b></span></div>{r.comparable&&<Chart series={[{name:'Накопленный NPV',color:'var(--chart-main)',data:r.timeline.map(p=>({x:p.year,y:p.value/1e6}))}]} xLabel="Год" yLabel="млн ₽" height={200} threshold={0}/>}<p className="hint">NPV заказчика = − дополнительный CAPEX + дисконтированный денежный эффект. Эффект = монетизированное время + разница затрат энергии − обслуживание − замены. Предельный CAPEX рассчитан при фиксированных операционных результатах и долях обслуживания и замены. Приведённая стоимость зарядки включает полный CAPEX, обслуживание, замены и сетевую энергию. Без налогов, инфляции, остаточной стоимости и роста парка. IRR выводится только для стандартных денежных потоков. Не является прогнозом доходности поставщика HybridCell.</p></section>
  <section className="panel terminal-panel"><h3>Сравнение сценариев</h3><div className="terminal-table-wrap"><table><thead><tr><th>Сценарий</th><th>Места</th><th>Энергия / день</th><th>Доп. зарядка</th><th>CAPEX</th><th>NPV</th></tr></thead><tbody><tr><th>0 · Контактная</th><td>—</td><td>—</td><td>{mins(r.base.minutes)}</td><td>0 (база)</td><td>0 (база)</td></tr>{results.map(p=><tr key={p.id} data-selected={p.id===chosen.id}><th>{p.name}</th><td>{p.result.places}</td><td>{energy(p.result.hybrid.hybrid)}</td><td>{mins(p.result.hybrid.minutes)}</td><td>{money(p.result.capex)}</td><td>{p.result.comparable?money(p.result.npv):'Несопоставим'}</td></tr>)}</tbody></table></div><h3 className="terminal-opt-heading">Оптимизация зон</h3><p className="hint">Перебор всех непустых наборов при заданном числе мест, без дополнительной дневной зарядки и с соблюдением длительности смены. Нулевая конфигурация остаётся альтернативой.</p>{best?<><p><strong>{best.ids.map(id=>zones.find(z=>z.id===id)?.name).join(' · ')}</strong> — {money(best.npv)}.</p>{best.npv<=0&&<p className="terminal-warning">Ни одна подходящая комбинация не даёт положительного NPV: контактная база финансово выгоднее.</p>}<button className="outline-button" onClick={applyBest}>Применить к выбранному сценарию</button></>:<p>Нет конфигурации, одновременно удовлетворяющей условиям смены и исключающей отдельную дневную зарядку.</p>}</section>
  <details className="panel terminal-panel terminal-disclosure"><summary>Источники и границы расчёта<ChevronDown size={17}/></summary><p>Остановки и цены — сценарные ориентиры, не средние по Селятино. <a href="https://www.moscow-cargo.com/ru/uslugi/normativy-obsluzhivaniya" target="_blank" rel="noreferrer">Москва Карго: нормативы обслуживания</a> (электронная очередь до 30 мин, очередь за документами до 10 мин). <a href="https://www.volvotrucks.com/en-en/news-stories/press-releases/2022/jan/volvos-heavy-duty-electric-truck-is-put-to-the-test-excels-in-both-range-and-energy-efficiency.html" target="_blank" rel="noreferrer">Volvo Trucks: испытание 40-тонного электротягача, 1,1 кВт·ч/км</a>. Геометрия и электрическая цепь — ENGINEERING.md и physics.ts; модульная цена — курсовая, стр. 13. Для коммерческой оценки нужны замеры времени неподвижной стоянки, совместимый транспорт, смета и договорной тариф.</p><p>Оценка мощности по зазору и смещению не является моделью промышленной катушки. Ограничение сети предполагает одновременную работу всех мест; доступность и перегрузка моделируются средними долями. Не моделируются очереди по отдельным прибытиям, тепловой режим, зарядная кривая, нормативы режима труда, резервирование и отдельная стоимость электроэнергии по часам. Случайные сбои и зимнее снижение следует проверять изменением параметров.</p></details>
 </section>;
}
