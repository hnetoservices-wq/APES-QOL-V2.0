(function accountOverview(){
  'use strict';
const apesHtml_accountOverview = window.APES?.i18n?.html || ((s, ...v) => String.raw({ raw: s }, ...v));

  const ROOT='apes-v2-village-overlay',KEY='apes_qol_account_population_history_v1',SOURCE='APES_QOL_VILLAGE_DASHBOARD_BRIDGE';
  const TRAINING={19:'Barracks',20:'Stable',21:'Workshop',29:'Great Barracks',30:'Great Stable'};
  const RESOURCE_TYPES=[
    {key:'wood',label:'Wood',color:'#a5b67a'},
    {key:'clay',label:'Clay',color:'#d59c70'},
    {key:'iron',label:'Iron',color:'#a4bdd2'},
    {key:'crop',label:'Crop',color:'#dfc66e'}
  ];
  // The fifth production line is derived from the four stored resource
  // totals for each *complete* Scan Now pass; no extra network/storage needed.
  const TOTAL_PRODUCTION={key:'total',label:'Total',color:'#C9A7EB'};
  const RESOURCE_CHART_TYPES=[...RESOURCE_TYPES,TOTAL_PRODUCTION];
  const productionValue=(row,resource)=>resource.key==='total'
    ? RESOURCE_TYPES.reduce((sum,item)=>sum+Number(row.totals[item.key]),0)
    : Number(row.totals[resource.key]);
  const TRIBES={1:'Romans',2:'Teutons',3:'Gauls'};
  const TROOP_NAMES={
    1:['Legionnaire','Praetorian','Imperian','Equites Legati','Equites Imperatoris','Equites Caesaris','Battering Ram','Fire Catapult','Senator','Settler'],
    2:['Clubswinger','Spearman','Axeman','Scout','Paladin','Teutonic Knight','Ram','Catapult','Chief','Settler'],
    3:['Phalanx','Swordsman','Pathfinder','Theutates Thunder','Druidrider','Haeduan','Ram','Trebuchet','Chieftain','Settler']
  };
  let snapshot=null,lastPopulation='',lastRender='';
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=v=>v===''||v==null?null:Number.isFinite(Number(v))?Number(v):null;
  const fmt=v=>Math.round(Number(v)||0).toLocaleString();
  const compact=v=>{const n=Number(v)||0;return Math.abs(n)>=1e6?(n/1e6).toFixed(1)+'m':Math.abs(n)>=1e3?(n/1e3).toFixed(1)+'k':fmt(n);};
  const ts=v=>{const n=num(v);return n!=null&&n>0?(n<1e11?n*1000:n):null;};
  const day=timestamp=>{const d=new Date(timestamp);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  const dateLabel=d=>String(d).slice(8,10)+'/'+String(d).slice(5,7);
  const storageKey=p=>`${KEY}:${location.host}:${p}`;
  function popHistory(player){
    try{const data=JSON.parse(localStorage.getItem(storageKey(player))||'[]');return Array.isArray(data)?data.filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v?.day)&&num(v.population)!=null).sort((a,b)=>a.day.localeCompare(b.day)).slice(-365):[];}catch(_){return [];}
  }
  function recordPopulation(payload){
    const villages=payload?.villages,player=String(payload?.playerId||'');
    if(!/^\d+$/.test(player)||!Array.isArray(villages)||!villages.length||villages.some(v=>!v?.villageId||num(v.population)==null||Number(v.population)<0))return;
    const ids=villages.map(v=>String(v.villageId));
    if(new Set(ids).size!==ids.length)return;
    const population=villages.reduce((n,v)=>n+Number(v.population),0),today=day(Date.now()),signature=player+'|'+today+'|'+population+'|'+ids.sort().join(',');
    if(signature===lastPopulation)return;
    const records=popHistory(player),i=records.findIndex(r=>r.day===today);
    if(i>=0&&records[i].population===population&&records[i].villages===villages.length){lastPopulation=signature;return;}
    const next={day:today,population,villages:villages.length,timestamp:Date.now()};
    if(i>=0)records[i]=next;else records.push(next);
    try{localStorage.setItem(storageKey(player),JSON.stringify(records.slice(-365)));lastPopulation=signature;}
    catch(error){console.warn('[APES Account Overview] Population history storage failed:',error);}
  }
  // Derive account totals directly from existing dated village histories.
  // Each day uses the most recent reading at or before that day per village,
  // so villages do not have to be scanned on exactly the same date.
  // Coverage is explicit: a village with no earlier reading is not zero.
  function armyHistory(payload){
    const villages=payload?.villages||[],api=window.APES?.villageDashboardIntel;
    if(!villages.length||!api?.historyForVillage||!api?.powerForCounts)return [];
    const perVillage=villages.map(v=>{
      const rows=api.historyForVillage(v.villageId);
      const daily=new Map();
      for(const scan of Array.isArray(rows)?rows:[]){
        const counts=scan?.counts;
        const date=scan?.day|| (num(scan?.timestamp)!==null?day(Number(scan.timestamp)):null);
        const tribe=Number(scan?.tribeId||v.tribeId);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!TROOP_NAMES[tribe]||
           !Array.isArray(counts)||counts.length<10||
           counts.slice(0,10).some(value=>num(value)===null||Number(value)<0))continue;
        const previous=daily.get(date);
        if(!previous||Number(scan.timestamp)>Number(previous.timestamp))daily.set(date,scan);
      }
      return {v, daily};
    });
    const dates=[...new Set(perVillage.flatMap(item=>[...item.daily.keys()]))].sort();
    return dates.map(date=>{
      let troops=0,attack=0,defense=0,coverage=0,updated=0;
      for(const {v,daily} of perVillage){
        const latest=[...daily.keys()].filter(key=>key<=date).sort().at(-1);
        if(!latest)continue;
        const reading=daily.get(latest),counts=reading.counts.slice(0,10).map(Number);
        const power=api.powerForCounts(reading.tribeId||v.tribeId,counts);
        if(!power||![power.attack,power.defInf,power.defCav].every(Number.isFinite))continue;
        troops+=counts.reduce((sum,value)=>sum+value,0);
        attack+=power.attack;
        defense+=(power.defInf+power.defCav)/2;
        coverage++;
        if(latest===date)updated++;
      }
      return {day:date,troops,attack,defense,coverage,updated,villages:villages.length};
    }).filter(row=>row.coverage>0).slice(-365);
  }
  function resourceOverview(villages){
    const records=window.APES?.villageResourceProduction?.all?.()||{};
    const complete=[];
    for(const village of villages){
      const record=records[String(village.villageId)];
      const production=record?.production;
      if(!production||RESOURCE_TYPES.some(item=>num(production[item.key])===null))continue;
      complete.push({name:String(village.name||'Village'),
        values:Object.fromEntries(RESOURCE_TYPES.map(item=>[item.key,num(production[item.key])])),
        scannedAt:Number(record.scannedAt)||0});
    }
    const totals=Object.fromEntries(RESOURCE_TYPES.map(item=>
      [item.key,complete.reduce((sum,v)=>sum+v.values[item.key],0)]));
    return {totals,complete:complete.length,villages:villages.length,
      oldest:complete.length?Math.min(...complete.map(v=>v.scannedAt)):0};
  }

  // Snapshot history is tribe-specific. Never merge local unit index 1
  // from different tribes, and never include queued/untrained units here.
  function unitCounter(villages){
    const api=window.APES?.villageDashboardIntel;
    const byType=new Map();
    let scanned=0,oldest=null,latest=null;
    if(!api?.historyForVillage)return {rows:[],total:0,scanned:0,villages:villages.length,oldest:null,latest:null};
    for(const village of villages){
      const scans=api.historyForVillage(village.villageId);
      const record=Array.isArray(scans)&&scans.length?scans[scans.length-1]:null;
      const counts=record?.counts,tribe=Number(record?.tribeId||village.tribeId);
      if(!TROOP_NAMES[tribe]||!Array.isArray(counts)||counts.length<10||
         counts.slice(0,10).some(value=>num(value)===null||Number(value)<0))continue;
      scanned++;
      const at=Number(record.timestamp);
      if(Number.isFinite(at)&&at>0){
        oldest=oldest===null?at:Math.min(oldest,at);
        latest=latest===null?at:Math.max(latest,at);
      }
      counts.slice(0,10).forEach((raw,index)=>{
        const count=Number(raw);
        if(!count)return;
        const key=tribe+':'+index;
        const existing=byType.get(key);
        if(existing)existing.count+=count;
        else byType.set(key,{tribe,index,name:TROOP_NAMES[tribe][index],
          tribeName:TRIBES[tribe],count,color:`hsl(${(70+(tribe-1)*112+index*37)%360} 62% 64%)`});
      });
    }
    const rows=[...byType.values()].sort((a,b)=>b.count-a.count||
      a.tribe-b.tribe||a.index-b.index);
    const total=rows.reduce((sum,row)=>sum+row.count,0);
    return {rows,total,scanned,villages:villages.length,oldest,latest};
  }

  function resourceDevelopmentHtml(history, options = {}) {
    const village = options.villageName !== undefined;
    const all=Array.isArray(history)?history:[];
    const records=all.filter(row=>(village || (row?.complete===true &&
      Number(row?.captured)>0 && Number(row.captured)===Number(row.villages))) &&
      RESOURCE_TYPES.every(resource=>num(row?.totals?.[resource.key])!==null));
    const last=all.at(-1);
    const note=!village && last && !last.complete ? `Latest scan partial: ${fmt(last.captured)}/${fmt(last.villages)} villages; excluded from graph.` : '';
    const heading=apesHtml_accountOverview`<div class="apes-ao-resource-trend-head">
      <strong>Resource Production Development</strong>
      <small>${village ? `${safe(options.villageName)} · Production per hour · ${records.length} saved reading${records.length===1?'':'s'}` : `Account totals per hour · ${records.length} complete scan${records.length===1?'':'s'}`}</small></div>`;
    if(!records.length) return apesHtml_accountOverview`<div class="apes-ao-resource-trend">${heading}
      <div class="apes-ao-resource-empty">${village ? 'No production history for this village yet. Use Scan Now to record its first reading.' : 'No complete production scans yet. Use Scan Now to record the first snapshot.'}</div>
      ${note?apesHtml_accountOverview`<small class="apes-ao-caveat">${safe(note)}</small>`:''}</div>`;
    const W=700,H=150,L=55,R=13,T=13,B=26,PW=W-L-R,PH=H-T-B;
    let minimum=0,maximum=0;
    for(const row of records){
      for(const resource of RESOURCE_CHART_TYPES){
        const value=productionValue(row,resource);
        minimum=Math.min(minimum,value);
        maximum=Math.max(maximum,value);
      }
    }
    if(maximum===minimum){maximum+=1;minimum-=1;}
    const range=maximum-minimum;
    const firstTimestamp=Number(records[0].timestamp);
    const duration=Number(records.at(-1).timestamp)-firstTimestamp;
    const x=i=>duration>0?L+PW*(Number(records[i].timestamp)-firstTimestamp)/duration:L+PW/2;
    const y=n=>T+PH*(maximum-n)/range;
    const grid=[0,.25,.5,.75,1].map(frac=>{
      const value=minimum+frac*range, yy=y(value);
      return `<line class="apes-ao-gridline" x1="${L}" y1="${yy.toFixed(2)}" x2="${W-R}" y2="${yy.toFixed(2)}"/>
        <text class="apes-ao-axis" text-anchor="end" x="${L-7}" y="${(yy+3).toFixed(2)}">${safe(compact(value))}</text>`;
    }).join('');
    const lines=RESOURCE_CHART_TYPES.map(resource=>{
      const values=records.map(row=>productionValue(row,resource));
      const points=values.map((value,i)=>`${x(i).toFixed(2)},${y(value).toFixed(2)}`).join(' ');
      const path=records.length>1?`<polyline points="${points}" fill="none" stroke="${resource.color}"
        stroke-width="${resource.key==='total'?'3.5':'2.6'}" stroke-linecap="round" stroke-linejoin="round"/>`:
        `<line x1="${x(0)-5}" x2="${x(0)+5}" y1="${y(values[0])}" y2="${y(values[0])}" stroke="${resource.color}" stroke-width="2.6" stroke-linecap="round"/>`;
      const hoverTargets=values.map((value,i)=>{
        const stamp=new Date(Number(records[i].timestamp)).toLocaleString();
        return `<circle r="${resource.key==='total'?'4':'3.4'}" cx="${x(i).toFixed(2)}" cy="${y(value).toFixed(2)}"
          fill="transparent"><title>${safe(resource.label)}: ${safe(fmt(value))}/h · ${safe(stamp)}</title></circle>`;
      }).join('');
      return path+hoverTargets;
    }).join('');
    // Keep endpoint labels readable even when many scans occur on one day.
    const labelIndexes=[...new Set([0,records.length-1])];
    const labels=labelIndexes.map(i=>{
      const d=new Date(Number(records[i].timestamp));
      const stamp=d.toLocaleDateString(undefined,{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
      return `<text class="apes-ao-axis" x="${x(i).toFixed(2)}" y="${H-8}" text-anchor="${i===0?'start':i===records.length-1?'end':'middle'}">${safe(stamp)}</text>`;
    }).join('');
    const legend=RESOURCE_CHART_TYPES.map(item=>{
      const current=productionValue(records.at(-1),item);
      return apesHtml_accountOverview`<span><i style="background:${item.color}"></i><b>${safe(item.label)}</b>
        <em>${current>0?'+':''}${safe(fmt(current))}/h</em></span>`;
    }).join('');
    return apesHtml_accountOverview`<div class="apes-ao-resource-trend">${heading}
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Historical wood, clay, iron, crop and total production per hour${village ? ` for ${safe(options.villageName)}` : ''}">${grid}${lines}${labels}</svg>
      <div class="apes-ao-resource-legend">${legend}</div>
      <small class="apes-ao-chart-foot">${village ? 'Saved village readings · Use Scan Now to update the trend. Crop includes troop upkeep.' : 'Each point represents one complete Scan Now pass.'}${records.length===1?' Scan again to build a trend.':''}</small>
      ${note?apesHtml_accountOverview`<small class="apes-ao-caveat">${safe(note)}</small>`:''}</div>`;
  }

  function resourceHtml(summary){
    const available=summary.complete>0;
    const coverage=`${summary.complete}/${summary.villages} villages recorded`;
    const tiles=RESOURCE_TYPES.map(resource=>{
      const value=summary.totals[resource.key];
      const display=available?`${value>0?'+':''}${fmt(value)}/h`:'—';
      return apesHtml_accountOverview`<div class="apes-ao-resource-tile ${resource.key}">
        <div class="apes-ao-resource-label"><i style="background:${resource.color}"></i><span>${safe(resource.label)}</span></div>
        <strong>${safe(display)}</strong></div>`;
    }).join('');
    const combined=RESOURCE_TYPES.reduce((sum,item)=>sum+summary.totals[item.key],0);
    const oldest=summary.oldest>0?new Date(summary.oldest).toLocaleString():'—';
    return apesHtml_accountOverview`<section class="apes-ao-manager apes-ao-resources">
      <div class="apes-ao-manager-head"><div class="apes-ao-resource-heading">
        <strong>Total Resource Production</strong>
        <small>${safe(coverage)}</small></div></div>
      <div class="apes-ao-resource-tiles">${tiles}</div>
      <div class="apes-ao-resource-bottom"><span>Combined net production
        <b>${available?safe(fmt(combined)+'/h'):'—'}</b></span>
        <small>${available?'Oldest village reading: '+safe(oldest):'No production readings yet. Use Scan Now to visit villages.'}</small></div>
      ${summary.complete<summary.villages?
        apesHtml_accountOverview`<small class="apes-ao-caveat">Partial account data: unscanned villages are excluded, not counted as zero.</small>`:''}
    </section>`;
  }

  function troopHtml(counter){
    const coverage=`${counter.scanned}/${counter.villages} villages scanned`;
    if(!counter.scanned)return apesHtml_accountOverview`<section class="apes-ao-manager apes-ao-units">
      <div class="apes-ao-manager-head"><strong>Unit Counter</strong>
        <small>Own troops · ${safe(coverage)}</small></div>
      <div class="apes-ao-empty">No troop history yet. Run Scan Army in a village's expanded Info panel to collect troop counts.</div>
    </section>`;
    let offset=0;
    const stops=counter.rows.map(row=>{
      const from=offset;
      offset+=100*row.count/Math.max(1,counter.total);
      return `${row.color} ${from.toFixed(4)}% ${offset.toFixed(4)}%`;
    });
    const gradient=stops.length?`conic-gradient(${stops.join(',')})`:
      'conic-gradient(rgba(177,171,147,.22) 0% 100%)';
    const ring=apesHtml_accountOverview`<div class="apes-ao-unit-donut" style="background:${gradient}">
      <div class="apes-ao-unit-center"><strong>${safe(fmt(counter.total))}</strong>
        <small>Own troops</small></div></div>`;
    const labels=counter.rows.map(row=>{
      const pct=counter.total?100*row.count/counter.total:0;
      return apesHtml_accountOverview`<div class="apes-ao-unit-row" title="${safe(row.name)} (${safe(row.tribeName)}): ${safe(fmt(row.count))} troops">
        <i style="background:${row.color}"></i><span>${safe(row.name)}
          <small>${safe(row.tribeName)}</small></span>
        <b>${safe(fmt(row.count))}</b><em>${pct<.1&&pct>0?'&lt;0.1':pct.toFixed(1)}%</em></div>`;
    }).join('');
    const oldest=counter.oldest?new Date(counter.oldest).toLocaleString():'Unknown';
    const stale=counter.oldest&&Date.now()-counter.oldest>86400000;
    return apesHtml_accountOverview`<section class="apes-ao-manager apes-ao-units">
      <div class="apes-ao-manager-head"><strong>Unit Counter</strong>
        <small>Latest saved own-troop scans · ${safe(coverage)}
          ${stale?' · Older data':''}</small></div>
      <div class="apes-ao-unit-content">${ring}
        <div class="apes-ao-unit-list">${labels||apesHtml_accountOverview`<p class="apes-ao-empty-list">No troops recorded</p>`}</div></div>
      <div class="apes-ao-unit-footer"><small>Oldest village scan: ${safe(oldest)}. Counts exclude troops still in training.</small>
        ${counter.scanned<counter.villages?
          apesHtml_accountOverview`<small class="apes-ao-caveat">Partial account data. Scan Army to include every village.</small>`:''}</div>
    </section>`;
  }

  // Show all villages, not only the earliest account-wide threshold. Each
  // resource forecast uses the stock and rate captured together by Scan Now.
  function storageForecast(villages) {
    const records=window.APES?.villageResourceProduction?.all?.()||{};
    const now=Date.now(),maxAge=24*3600000;
    let covered=0,stale=0;
    const rows=villages.map(village=>{
      const id=String(village.villageId);
      const record=records[id]||{};
      const at=num(record.stockAt);
      const hasStock=at!=null&&at>0&&at<=now+60000&&record.stock&&record.stockRates;
      const expired=hasStock&&now-at>maxAge;
      const rates=hasStock?record.stockRates:record.production||{};
      const resources={};
      let valid=Boolean(hasStock&&!expired);
      for(const resource of RESOURCE_TYPES){
        const stock=record.stock?.[resource.key];
        const rate=num(rates?.[resource.key]);
        const amount=num(stock?.amount),capacity=num(stock?.capacity);
        if(rate===null||amount===null||capacity===null||amount<0||capacity<=0)valid=false;
        resources[resource.key]={rate,amount,capacity,finish:null,status:'missing',direction:null};
        if(!hasStock||expired||rate===null||amount===null||capacity===null||amount<0||capacity<=0){
          resources[resource.key].status=expired?'stale':'missing';
          continue;
        }
        const item=resources[resource.key];
        if(rate===0){item.status='steady';continue;}
        const fill=rate>0,target=fill?capacity:0;
        item.direction=fill?'full':'empty';
        if(fill&&amount>=capacity||!fill&&amount<=0){item.status='reached';continue;}
        const hours=(target-amount)/rate;
        const finish=at+Math.max(0,hours)*3600000;
        if(!Number.isFinite(finish)){item.status='missing';valid=false;continue;}
        item.finish=finish;
        item.status=finish<=now?'due':'countdown';
      }
      if(valid)covered++;
      else if(expired)stale++;
      return {id,name:String(village.name||'Village'),resources,valid,expired};
    });
    return {rows,covered,stale,total:villages.length};
  }

  // Keep forecast colors consistent with each second of remaining time.
  function storageCountdownTone(direction, remainingMs) {
    if (direction === 'empty' || remainingMs < 3 * 3600000) return 'red';
    if (remainingMs < 6 * 3600000) return 'orange';
    if (remainingMs <= 12 * 3600000) return 'yellow';
    return 'green';
  }

  function storageForecastHtml(summary) {
    const resources=RESOURCE_TYPES;
    const rateHtml=item=>item.rate===null?'—':
      `${item.rate>0?'+':''}${safe(fmt(item.rate))}/h`;
    const timerHtml=item=>{
      if(item.status==='countdown'){
        const direction=item.direction==='empty'?'empty':'full';
        const tone=storageCountdownTone(direction,item.finish-Date.now());
        return apesHtml_accountOverview`<span class="apes-vd-countdown apes-vd-storage-countdown"
          data-finish-ms="${Math.round(item.finish)}"
          data-forecast-direction="${direction}" data-forecast-tone="${tone}"
          title="Forecast: ${direction==='empty'?'resource depletion':'storage capacity reached'}, assuming constant production">—</span>`;
      }
      if(item.status==='reached')
        return apesHtml_accountOverview`<span class="apes-ao-storage-status" data-forecast-tone="red"
          title="Forecast target already reached at last scan">Reached</span>`;
      if(item.status==='due')
        return apesHtml_accountOverview`<span class="apes-ao-storage-status" data-forecast-tone="red" title="Forecast time has elapsed">Rescan</span>`;
      if(item.status==='stale')
        return apesHtml_accountOverview`<span class="apes-ao-storage-muted">Rescan</span>`;
      if(item.status==='steady')
        return apesHtml_accountOverview`<span class="apes-ao-storage-muted">Stable</span>`;
      return apesHtml_accountOverview`<span class="apes-ao-storage-muted">Scan Now</span>`;
    };
    const entries=summary.rows.map(row=>{
      const columns=resources.map(item=>row.resources[item.key]);
      const gridRow=(cells,kind)=>apesHtml_accountOverview`<div class="apes-ao-storage-grid-row ${kind}" role="row">${cells.join('')}</div>`;
      const cell=(text,role='cell')=>apesHtml_accountOverview`<div class="apes-ao-storage-grid-cell" role="${role}">${text}</div>`;
      const header=gridRow([
        cell(apesHtml_accountOverview`<span class="apes-ao-storage-village" data-apes-ao-village="${safe(row.id)}"
          role="button" tabindex="0" title="Open ${safe(row.name)}">${safe(row.name)}</span>`,'columnheader'),
        ...resources.map(resource=>cell(safe(resource.label),'columnheader'))
      ],'apes-ao-storage-grid-header');
      const production=gridRow([
        cell('Production','rowheader'),
        ...columns.map(item=>cell(rateHtml(item)))
      ],'apes-ao-storage-grid-production');
      const forecast=gridRow([
        cell('Timer','rowheader'),
        ...columns.map(item=>cell(timerHtml(item)))
      ],'apes-ao-storage-grid-forecast');
      return apesHtml_accountOverview`<div class="apes-ao-storage-village-grid" role="table"
        aria-label="Storage forecast for ${safe(row.name)}">${header}${production}${forecast}</div>`;
    }).join('');
    return apesHtml_accountOverview`<section class="apes-ao-chart apes-ao-storage">
      <div class="apes-ao-chart-head"><div><strong>Storage Forecast</strong>
        <small>Per-village production and estimated time until full or empty</small>
      </div></div>
      <div class="apes-ao-storage-list" data-apes-ao-scroll="storage">
        ${entries||apesHtml_accountOverview`<div class="apes-ao-empty-list">No villages found.</div>`}
      </div>
      <small class="apes-ao-storage-foot">${safe(fmt(summary.covered))}/${safe(fmt(summary.total))} villages with recent stock readings${summary.stale?' · '+safe(fmt(summary.stale))+' outdated':''}.
        Timers assume no resource spending, transfers, or other production changes.
        ${summary.covered?'':'Run Scan Now to collect current stock and capacity.'}</small>
    </section>`;
  }

  function activeQueues(villages){
    let total=0;const rows=[];
    for(const v of villages){
      let count=0;const summary=[];
      for(const [type,label] of Object.entries(TRAINING)){
        const items=v.unitQueue?.buildingTypes?.[type];
        if(!Array.isArray(items))continue;
        const amount=items.reduce((sum,item)=>sum+Math.max(0,num(item?.count)||0),0);
        if(amount){count+=amount;summary.push(label+': '+fmt(amount));}
      }
      total+=count;if(count)rows.push({id:String(v.villageId),name:String(v.name||'Village'),count,details:summary.join(' · ')});
    }
    rows.sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
    return {total,rows};
  }
  function celebrationCounts(villages){
    const active=[],idle=[];
    for(const v of villages){
      const end=ts(v.celebrationEnd),type=Number(v.celebrationType);
      const row={id:String(v.villageId),name:String(v.name||'Village'),end,
        label:type===2?'Great celebration':type===1?'Small celebration':'Celebration'};
      (end&&end>Date.now()?active:idle).push(row);
    }
    active.sort((a,b)=>a.end-b.end);idle.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    return {active,idle};
  }
  function graph(title,subtitle,records,lines,empty){
    const last=records.at(-1),header=apesHtml_accountOverview`<div class="apes-ao-chart-head"><div><strong>${safe(title)}</strong><small>${safe(subtitle)}</small></div>${last?`<b>${safe(compact(lines[0].values.at(-1)))}</b>`:''}</div>`;
    if(!records.length)return apesHtml_accountOverview`<section class="apes-ao-chart">${header}<div class="apes-ao-empty">${safe(empty)}</div></section>`;
    const W=400,H=190,L=46,R=10,T=12,B=30,PW=W-L-R,PH=H-T-B;
    const value=Math.max(1,...lines.flatMap(l=>l.values)),base=Math.pow(10,Math.floor(Math.log10(value))),ratio=value/base,max=base*(ratio<=1?1:ratio<=2?2:ratio<=5?5:10);
    const x=i=>records.length<=1?L+PW/2:L+PW*i/(records.length-1),y=v=>T+PH*(1-Math.max(0,v)/max);
    const grid=[0,.25,.5,.75,1].map(f=>`<line class="apes-ao-gridline" x1="${L}" x2="${W-R}" y1="${y(max*f)}" y2="${y(max*f)}"/><text class="apes-ao-axis" x="${L-7}" y="${y(max*f)+3}" text-anchor="end">${safe(compact(max*f))}</text>`).join('');
    const hasVillageCoverage=records.some(row=>Number.isFinite(row.coverage));
    const partial=hasVillageCoverage&&records.some(row=>row.coverage<row.villages);
    const paths=lines.map(line=>{
      const points=line.values.map((v,i)=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
      const path=records.length>1?`<polyline points="${points}" fill="none" stroke="${line.color}" stroke-width="2.5" stroke-linejoin="round"/>`:'';
      return path+line.values.map((v,i)=>`<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="${line.color}"><title>${safe(line.name)} · ${safe(fmt(v))} · ${safe(records[i].day)}${hasVillageCoverage?
      ' · '+records[i].coverage+'/'+records[i].villages+' villages ('+records[i].updated+' updated that day)':''}</title></circle>`).join('');
    }).join('');
    const labels=[...new Set([0,Math.floor((records.length-1)/2),records.length-1])].map(i=>`<text class="apes-ao-axis" x="${x(i).toFixed(1)}" y="${H-8}" text-anchor="${i===0?'start':i===records.length-1?'end':'middle'}">${safe(dateLabel(records[i].day))}</text>`).join('');
    const legend=lines.length>1?apesHtml_accountOverview`<div class="apes-ao-legend">${lines.map(l=>apesHtml_accountOverview`<span><i style="background:${l.color}"></i>${safe(l.name)} <b>${safe(compact(l.values.at(-1)))}</b></span>`).join('')}</div>`:'';
    return apesHtml_accountOverview`<section class="apes-ao-chart">${header}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${safe(title)} graph">${grid}${paths}${labels}</svg>${legend}<small class="apes-ao-chart-foot">${records.length} recorded day${records.length===1?' · More scans will build the trend':'s'}
       ${hasVillageCoverage?apesHtml_accountOverview`<span class="apes-ao-history-caveat">Merged from village history; last-known troop counts are carried forward between scans.`+
         (partial?' Some dates have partial village coverage.':'')+'</span>':''}</small></section>`;
  }

  // Read existing village snapshots and production records; never turn
  // missing village values into zeroes.
  // Both panels share one natural alphabetical comparator so corresponding
  // rows remain aligned, including missing data and numeric village prefixes.
  const compareVillageNames=(a,b)=>
    a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'})||
    a.id.localeCompare(b.id,undefined,{numeric:true});
  function villagePopulationRows(villages) {
    return villages.map(v=>{
      const value=num(v?.population);
      return {id:String(v?.villageId||''),name:String(v?.name||'Village'),
        population:value!==null&&value>=0?value:null};
    }).sort(compareVillageNames);
  }
  function villageCropBalanceRows(villages) {
    const records=window.APES?.villageResourceProduction?.all?.()||{};
    return villages.map(v=>{
      const value=num(records[String(v?.villageId||'')]?.production?.crop);
      return {id:String(v?.villageId||''),name:String(v?.name||'Village'),rate:value};
    }).sort(compareVillageNames);
  }
  function villagePopulationHtml(rows) {
    const observed=rows.filter(v=>v.population!==null);
    const max=Math.max(1,...observed.map(v=>v.population));
    const entries=rows.map(v=>{
      const value=v.population;
      const width=value===null?0:100*value/max;
      return apesHtml_accountOverview`<div class="apes-ao-rank-row" title="${safe(v.name)}: ${value===null?'No population data':fmt(value)+' population'}">
        <span class="apes-ao-rank-name" data-apes-ao-village="${safe(v.id)}"
          role="button" tabindex="0" title="Open ${safe(v.name)}">${safe(v.name)}</span>
        <span class="apes-ao-rank-track" aria-hidden="true"><i class="apes-ao-population-bar"
          style="width:${width.toFixed(2)}%"></i></span>
        <span class="apes-ao-rank-value">${value===null?'—':safe(fmt(value))}</span></div>`;
    }).join('');
    return apesHtml_accountOverview`<section class="apes-ao-chart apes-ao-village-ranking">
      <div class="apes-ao-chart-head"><div><strong>Village Population</strong>
        <small>Current population by village · alphabetical order</small></div></div>
      <div class="apes-ao-rank-scroll" data-apes-ao-scroll="village-population">
        ${entries||apesHtml_accountOverview`<div class="apes-ao-empty-list">No villages found.</div>`}</div>
      <small class="apes-ao-chart-foot">${safe(fmt(observed.length))}/${safe(fmt(rows.length))} villages with population data${rows.length>10?' · Scroll for more':''}</small>
    </section>`;
  }
  function villageCropBalanceHtml(rows) {
    const observed=rows.filter(v=>v.rate!==null);
    const max=Math.max(1,...observed.map(v=>Math.abs(v.rate)));
    const entries=rows.map(v=>{
      const value=v.rate;
      const sign=value===null?'unknown':value<0?'negative':value>0?'positive':'zero';
      const width=value===null?0:Math.min(50,50*Math.abs(value)/max);
      return apesHtml_accountOverview`<div class="apes-ao-rank-row" title="${safe(v.name)}: ${value===null?'No crop production reading':(value>0?'+':'')+fmt(value)+'/h'}">
        <span class="apes-ao-rank-name" data-apes-ao-village="${safe(v.id)}"
          role="button" tabindex="0" title="Open ${safe(v.name)}">${safe(v.name)}</span>
        <span class="apes-ao-crop-track" aria-hidden="true"><i class="apes-ao-crop-bar"
          data-sign="${sign}" style="width:${width.toFixed(2)}%"></i></span>
        <span class="apes-ao-rank-value" data-sign="${sign}">${value===null?'—':safe((value>0?'+':'')+fmt(value)+'/h')}</span></div>`;
    }).join('');
    return apesHtml_accountOverview`<section class="apes-ao-chart apes-ao-village-ranking apes-ao-crop-balance">
      <div class="apes-ao-chart-head"><div><strong>Crop Balance</strong>
        <small>Net crop production by village · alphabetical order</small></div></div>
      <div class="apes-ao-rank-scroll" data-apes-ao-scroll="crop-balance">
        ${entries||apesHtml_accountOverview`<div class="apes-ao-empty-list">No villages found.</div>`}</div>
      <small class="apes-ao-chart-foot">${safe(fmt(observed.length))}/${safe(fmt(rows.length))} villages with crop readings${rows.length>10?' · Scroll for more':''}. Trade routes not included.</small>
    </section>`;
  }

  function villageRow(row,info,details=''){
    return apesHtml_accountOverview`<div class="apes-ao-village-link" data-apes-ao-village="${safe(row.id)}" role="button" tabindex="0" title="Open ${safe(row.name)}"><span>${safe(row.name)}</span><em>${info}</em>${details}</div>`;
  }
  function render(data=snapshot){
    if(data)snapshot=data;
    const root=document.querySelector(`#${ROOT} .apes-v2-village-dashboard`),panel=root?.querySelector('.apes-vd-account-overview');
    if(!root?.classList.contains('apes-vd-account-mode')||!panel||!Array.isArray(snapshot?.villages))return;
    // During Scan Now each village produces multiple cache and resource
    // events. Rebuilding every Account Overview chart at each hop adds UI
    // jank and can hide the scanning state. Paint once after the full pass.
    if(window.APES?.villageDashboardCombinedScan?.isRunning?.())return;
    const villages=snapshot.villages;
    const pop=popHistory(snapshot.playerId).slice(-30),army=armyHistory(snapshot).slice(-30),last=army.at(-1);
    const c=celebrationCounts(villages),q=activeQueues(villages);
    const resources=resourceOverview(villages),units=unitCounter(villages);
    const villagePopulation=villagePopulationRows(villages);
    const villageCropBalance=villageCropBalanceRows(villages);
    const storage=storageForecast(villages);
    const resourceHistory=window.APES?.villageResourceProduction?.scanHistory?.()||[];
    const population=villages.reduce((a,v)=>a+Math.max(0,num(v.population)||0),0);
    const signature=JSON.stringify({population,pop,army,c,q,resources,units,storage,
      villagePopulation,villageCropBalance,player:snapshot.playerId,
      resourceHistoryCount:resourceHistory.length,resourceHistoryLatest:resourceHistory.at(-1)?.timestamp});
    if(signature===lastRender)return;
    lastRender=signature;
    const stats=[['Villages',fmt(villages.length),'Owned villages'],['Population',fmt(population),'Combined population'],
      ['Own troops',units.scanned?fmt(units.total):'—',
        units.scanned===villages.length?'Latest saved village scans':units.scanned+'/'+villages.length+' villages scanned'],
      ['Training',fmt(q.total),'Troops in training queues'],['Celebrations',fmt(c.active.length),fmt(c.idle.length)+' villages idle']]
      .map(([title,value,note])=>apesHtml_accountOverview`<div class="apes-ao-stat"><span>${safe(title)}</span><strong>${safe(value)}</strong><small>${safe(note)}</small></div>`).join('');
    const populationDevelopment=graph('Population Development','Daily account population',
      pop,[{name:'Population',color:'#a5d76b',values:pop.map(x=>Number(x.population))}],
      'Population tracking starts with your first dashboard snapshot.');
    const charts=[
      troopHtml(units),
      graph('Army Development','Merged existing village scan history',army,[{name:'Troops',color:'#bd9feb',values:army.map(x=>x.troops)}],'No saved village troop history yet. Scan Army from a village.'),
      graph('Power Development','Merged village offensive and average defensive power',army,[
        {name:'Attack',color:'#df886a',values:army.map(x=>x.attack)},
        {name:'Defense',color:'#73b3db',values:army.map(x=>x.defense)}
      ],'No saved village power history yet. Scan Army from a village.')
    ].join('');
    const celebrating=c.active.map(v=>villageRow(v,apesHtml_accountOverview`${safe(v.label)} · <span class="apes-vd-countdown" data-finish-ms="${v.end}">—</span>`)).join('');
    const idle=c.idle.map(v=>villageRow(v,'Idle')).join('');
    const training=q.rows.map(v=>villageRow(v,fmt(v.count)+' queued',apesHtml_accountOverview`<small>${safe(v.details)}</small>`)).join('');
    // Preserve scrolling when live village snapshots cause a new render.
    const scrollPositions=Object.fromEntries(
      [...panel.querySelectorAll('[data-apes-ao-scroll]')]
        .map(element=>[element.dataset.apesAoScroll,element.scrollTop])
    );
    panel.innerHTML=apesHtml_accountOverview`
      <div class="apes-ao-topline"><div><strong>Account at a glance</strong><small>Latest village cache · Scan Now refreshes villages</small></div></div>
      <div class="apes-ao-stats">${stats}</div>
      <div class="apes-ao-row-primary">
        <div class="apes-ao-resource-stack">
          ${resourceHtml(resources)}
          <section class="apes-ao-chart apes-ao-production-development">${resourceDevelopmentHtml(resourceHistory)}</section>
        </div>
        ${storageForecastHtml(storage)}
      </div>
      <div class="apes-ao-management">
        <section class="apes-ao-manager"><div class="apes-ao-manager-head"><strong>Celebration Manager</strong><small>${fmt(c.active.length)} active · ${fmt(c.idle.length)} idle villages</small></div>
          <div class="apes-ao-counters"><span>Celebrating <b>${fmt(c.active.length)}</b></span><span>Idle <b>${fmt(c.idle.length)}</b></span></div>
          <div class="apes-ao-manager-split apes-ao-celebration-split">
            <div><h4>Active celebrations</h4><div class="apes-ao-celebration-rows" data-apes-ao-scroll="celebrations-active">
              ${celebrating||apesHtml_accountOverview`<p class="apes-ao-empty-list">No active celebrations</p>`}</div></div>
            <div><h4>Idle villages</h4><div class="apes-ao-celebration-rows" data-apes-ao-scroll="celebrations-idle">
              ${idle||apesHtml_accountOverview`<p class="apes-ao-empty-list">All villages celebrating</p>`}</div></div>
          </div></section>
        <section class="apes-ao-manager"><div class="apes-ao-manager-head"><strong>Training Overview</strong><small>${fmt(q.total)} troops queued in ${fmt(q.rows.length)} villages</small></div>
          <div class="apes-ao-counters"><span>Total queued <b>${fmt(q.total)}</b></span><span>Active villages <b>${fmt(q.rows.length)}</b></span></div>
          <div class="apes-ao-training-list" data-apes-ao-scroll="training">${training||apesHtml_accountOverview`<p class="apes-ao-empty-list">No active training found</p>`}</div>
          <small class="apes-ao-caveat">Barracks, Stable, Workshop and Great variants. Healing excluded.</small></section>
      </div>
      <div class="apes-ao-charts">${charts}</div>
      <div class="apes-ao-population-bottom">
        ${populationDevelopment}
        ${villagePopulationHtml(villagePopulation)}
        ${villageCropBalanceHtml(villageCropBalance)}
      </div>`;
    panel.querySelectorAll('[data-apes-ao-scroll]').forEach(element=>{
      element.scrollTop=scrollPositions[element.dataset.apesAoScroll]||0;
    });
  }
  function trainingUnits(villages) {
    const units=new Map();
    for(const village of villages){
      for(const type of Object.keys(TRAINING)){
        const queue=village.unitQueue?.buildingTypes?.[type];
        if(!Array.isArray(queue))continue;
        for(const item of queue){
          const count=num(item?.count);
          if(!(count>0))continue;
          const id=item.unitType??item.unitTypeId??item.unitId??item.unitIndex;
          const name=id==null?'Unknown unit':
            window.APES_VILLAGE_PALETTE?.unitName?.(village.tribeId,id)??('Unit '+id);
          const key=String(village.tribeId)+':'+name;
          const entry=units.get(key)??{name,tribe:TRIBES[village.tribeId]??'',count:0};
          entry.count+=count;
          units.set(key,entry);
        }
      }
    }
    return [...units.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
  }

  function exportSheets(data) {
    const villages=data.villages;
    const resources=resourceOverview(villages), troops=unitCounter(villages);
    const training=activeQueues(villages), celebrations=celebrationCounts(villages);
    const production=window.APES?.villageResourceProduction;
    const records=production?.all?.()||{};
    const labels=RESOURCE_TYPES.map(item=>item.label);
    const rates=values=>RESOURCE_TYPES.map(item=>num(values?.[item.key]));
    const date=value=>{
      const timestamp=ts(value);
      return timestamp&&timestamp<=8.64e15?new Date(timestamp).toISOString():null;
    };
    return {
      Summary: [
        ['Metric','Value'],['Exported at (UTC)',new Date().toISOString()],['Villages',villages.length],
        ['Population',villages.reduce((sum,v)=>sum+Math.max(0,num(v.population)||0),0)],
        ['Own troops',troops.scanned?troops.total:null],['Villages with troop scans',troops.scanned],
        ['Oldest troop scan (UTC)',date(troops.oldest)],['Latest troop scan (UTC)',date(troops.latest)],
        ['Troops queued',training.total],['Villages training',training.rows.length],
        ['Celebrating villages',celebrations.active.length],['Idle villages',celebrations.idle.length],
        ['Villages with complete production readings',resources.complete],
        ['Oldest production scan (UTC)',date(resources.oldest)],
        ...RESOURCE_TYPES.map(item=>[item.label+' per hour',resources.complete?resources.totals[item.key]:null]),
        ['Total per hour',resources.complete?productionValue(resources,TOTAL_PRODUCTION):null]
      ],
      Villages: [
        ['Village ID','Village','Population',...labels.map(label=>label+' per hour'),'Production scanned at (UTC)'],
        ...villages.map(v=>[String(v.villageId),v.name,num(v.population),...rates(records[v.villageId]?.production),
          date(records[v.villageId]?.scannedAt)])
      ],
      Storage: [
        ['Village ID','Village','Resource','Rate per hour','Stock at scan','Capacity','Forecast','Status','Projected at (UTC)'],
        ...storageForecast(villages).rows.flatMap(v=>RESOURCE_TYPES.map(({key,label})=>{
          const r=v.resources[key];
          return [v.id,v.name,label,r.rate,r.amount,r.capacity,r.direction,r.status,date(r.finish)];
        }))
      ],
      Troops: [['Tribe','Unit','Count'],...troops.rows.map(r=>[r.tribeName,r.name,r.count])],
      Training: [['Unit','Queued troops','Tribe'],
        ...trainingUnits(villages).map(r=>[r.name,r.count,r.tribe]),
        [],['Village ID','Village','Queued troops','Queues'],
        ...training.rows.map(r=>[r.id,r.name,r.count,r.details])],
      Celebrations: [['Village ID','Village','State','Celebration','Ends at (UTC)'],
        ...celebrations.active.map(r=>[r.id,r.name,'Active',r.label,date(r.end)]),
        ...celebrations.idle.map(r=>[r.id,r.name,'Idle'])],
      'Production History': [['Scanned at (UTC)','Villages','Captured','Complete',...labels,'Total per hour'],
        ...(production?.scanHistory?.()||[]).map(r=>[date(r.timestamp),r.villages,r.captured,r.complete?'Yes':'No',
          ...rates(r.totals),productionValue(r,TOTAL_PRODUCTION)])],
      'Population History': [['Day','Population'],...popHistory(data.playerId).slice(-30).map(r=>[r.day,num(r.population)])],
      'Army and Power History': [['Day','Troops','Attack','Defense','Villages covered','Villages'],
        ...armyHistory(data).slice(-30).map(r=>[r.day,r.troops,r.attack,r.defense,r.coverage,r.villages])]
    };
  }

  function downloadOverview(control) {
    const status=control.parentElement.querySelector('.apes-vd-export-status');
    if(window.APES?.villageDashboardCombinedScan?.isRunning?.()){
      status.textContent='Wait for the scan to finish.';
      return;
    }
    if(!snapshot?.villages?.length){
      status.textContent='No village data to export. Run Scan Now.';
      return;
    }
    try {
      const url=URL.createObjectURL(window.APES.createWorkbook(exportSheets(snapshot)));
      const link=document.createElement('a');
      link.href=url;
      link.download='APES-Account-Overview-'+new Date().toISOString().slice(0,10)+'.xlsx';
      try {
        document.body.append(link);
        link.click();
        status.textContent='';
      } finally {
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
    } catch (error) {
      console.warn('[APES Account Overview] Export failed',error);
      status.textContent='Could not export the workbook.';
    }
  }

  document.addEventListener('click',event=>{
    const control=event.target?.closest?.(`#${ROOT} .apes-vd-export-btn`);
    if(control){
      downloadOverview(control);
      return;
    }
    const target=event.target?.closest?.('[data-apes-ao-village]');
    if(!target?.closest?.('.apes-vd-account-overview'))return;
    event.preventDefault();event.stopPropagation();
    const id=String(target.dataset.apesAoVillage);
    if(!/^\d+$/.test(id))return;
    window.APES_VILLAGE_PALETTE?.close?.();
    location.hash='#/page:village/villId:'+id;
  },true);
  document.addEventListener('keydown',event=>{
    if(event.key!=='Enter'&&event.key!==' ')return;
    const target=event.target?.closest?.(`[data-apes-ao-village], #${ROOT} .apes-vd-export-btn`);
    if(!target)return;
    event.preventDefault();target.click();
  },true);
  window.addEventListener('message',event=>{
    if(event.source!==window||event.data?.source!==SOURCE||event.data?.type!=='VILLAGE_SNAPSHOT'||!Array.isArray(event.data?.payload?.villages))return;
    snapshot=event.data.payload;recordPopulation(snapshot);render();
  });
  window.addEventListener('apes_vd_army_history_updated',()=>{lastRender='';render();});
  window.addEventListener('apes_vd_resource_production_updated',()=>{render();});
  window.addEventListener('apes_vd_resource_history_updated',()=>{lastRender='';render();});
  window.addEventListener('apes_vd_dashboard_scan_complete',()=>{lastRender='';render();});
  window.APES_ACCOUNT_OVERVIEW=Object.freeze({render, resourceDevelopmentHtml});
})();
