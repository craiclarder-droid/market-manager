const SUPABASE_URL = "https://svbappqtjnkivjbcxcpg.supabase.co";
const SUPABASE_KEY = "sb_publishable_ZzpDMdUmxkcHu00qnaA4QA_OBaT5KJi";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const CLOUD_TABLE = "market_manager_data";

const KEY='market-manager-v1';
const CRAIC_MASTER_CHECKLIST=["Popcorn", "Apron", "Seasoning for popcorn", "Allergen cards", "Signage", "Bucket for waste water", "Soap", "Blue roll", "Bags", "Gloves", "Honey", "Blends x 7", "Craic stickers", "First aid kit", "Blackboard", "Blue tack", "Tubs", "Spoons", "Elevators (plastic crates)", "Tester cups", "Strut cards", "Card machine", "Change", "Tablecloth", "Water tank & tap", "Lights", "Clips", "Crates", "Banners", "Bungees", "Fairy lights"];
const CRAIC_BLENDS=['Garlic / Herb','Salt / Chilli','Smokey / Sweet','Highlander Salt','Kebab House','Mexican Mix','Lemon / Herb'];
const statuses=['Discovered','Interested','Applying','Applied','Waiting List','Offered','Booked','Paid','Completed','Declined','Cancelled','Ignored'];
const defaultChecklist=["Popcorn", "Apron", "Seasoning for popcorn", "Allergen cards", "Signage", "Bucket for waste water", "Soap", "Blue roll", "Bags", "Gloves", "Honey", "Blends x 7", "Craic stickers", "First aid kit", "Blackboard", "Blue tack", "Tubs", "Spoons", "Elevators (plastic crates)", "Tester cups", "Strut cards", "Card machine", "Change", "Tablecloth", "Water tank & tap", "Lights", "Clips", "Crates", "Banners", "Bungees", "Fairy lights"];
const demo={organisers:[{id:'o1',name:'Scottish Markets',contactName:'',email:'',phone:'',website:'',instagram:'',facebook:'',notes:'Demo organiser – delete when ready'}],markets:[{id:'m1',name:'Newton Mearns Market',organiserId:'o1',venue:'Avenue area',town:'Newton Mearns',address:'',frequency:'1st Saturday',typicalFee:60,setting:'Outdoor',applicationUrl:'',notes:'DEMO DATA – use this to test then delete'}],events:[{id:'e1',marketId:'m1',date:'2026-11-07',status:'Booked',pitchFee:60,paid:false,applicationDeadline:'',paymentDeadline:'',setupFrom:'08:00',arrivalDeadline:'09:00',vehicleOut:'09:30',tradeStart:'10:00',tradeFinish:'14:00',packStart:'14:00',packFinish:'15:00',pitch:'',parking:'',instructions:'Demo event',notes:'',checklist:defaultChecklist.map((text,i)=>({id:'c'+i,text,done:false}))}],personal:[],settings:{defaultChecklist:[...defaultChecklist]}};
let data=load(); let page='home'; let calendarCursor=new Date(); let settingFilter='All';
function load(){try{return JSON.parse(localStorage.getItem(KEY))||structuredClone(demo)}catch{return structuredClone(demo)}}

// One-time master-checklist migration. Existing event checklists are intentionally untouched.
data.settings = data.settings || {};
data.settings.basePostcode = data.settings.basePostcode || 'PA2 8TR';
data.settings.mileageRate = Number(data.settings.mileageRate || 0.55);
if (data.settings.craicChecklistVersion !== 1) {
  data.settings.defaultChecklist = [...CRAIC_MASTER_CHECKLIST];
  data.settings.craicChecklistVersion = 1;
  localStorage.setItem(KEY, JSON.stringify(data));
}
function save(){
  localStorage.setItem(KEY,JSON.stringify(data));
  render();
  saveToCloud();
}
async function saveToCloud(){
  const { data: { user } } = await supabaseClient.auth.getUser();
  if(!user) return false;
  const { error } = await supabaseClient.from(CLOUD_TABLE).upsert({
    id:user.id,
    data,
    updated_at:new Date().toISOString()
  },{onConflict:"id"});
  if(error){console.error("Market Manager cloud save failed:",error);return false;}
  return true;
}
async function loadFromCloud(){
  mmInvalidateExport();
  const exportEpoch=mmExportEpoch;
  const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
  if(!user) return "no-user";
  const { data:row,error } = await supabaseClient.from(CLOUD_TABLE).select("data").eq("id",user.id).maybeSingle();
  if(error){console.error("Market Manager cloud load failed:",error);return "error";}
  if(row?.data){
    data=row.data;
    localStorage.setItem(KEY,JSON.stringify(data));
    if(mmExportObserverReady&&!authError&&mmExportEpoch===exportEpoch&&typeof user.id==='string'&&user.id&&(mmExportAuthObserved===undefined||mmExportAuthObserved===user.id)&&Array.isArray(data.markets)&&Array.isArray(data.events))mmExportOwner=user.id;
    return "loaded";
  }
  const ok=await saveToCloud();
  return ok?"seeded":"error";
}
async function marketManagerLogin(){
  const email=document.getElementById("mmLoginEmail").value.trim();
  const password=document.getElementById("mmLoginPassword").value;
  const status=document.getElementById("mmLoginStatus");
  if(!email||!password){status.textContent="Enter your email and password.";return;}
  status.textContent="Connecting...";
  const {error}=await supabaseClient.auth.signInWithPassword({email,password});
  if(error){status.textContent="Login failed: "+error.message;return;}
  await startMarketManager();
}
function showMarketLogin(){
  document.getElementById("app").innerHTML=`<div class="card" style="max-width:520px;margin:32px auto">
    <h2>Market Manager Cloud Login</h2>
    <p class="muted">Use the same Craic cloud login as Craic HQ.</p>
    <label>Email</label><input id="mmLoginEmail" type="email" autocomplete="email">
    <label>Password</label><input id="mmLoginPassword" type="password" autocomplete="current-password">
    <div class="actions"><button class="primary" onclick="marketManagerLogin()">Log in & connect cloud</button></div>
    <p id="mmLoginStatus" class="muted"></p>
  </div>`;
}
window.marketManagerLogin=marketManagerLogin;
const $=s=>document.querySelector(s); const uid=p=>p+Date.now()+Math.random().toString(16).slice(2);
function esc(s=''){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function market(id){return data.markets.find(x=>x.id===id)} function organiser(id){return data.organisers.find(x=>x.id===id)}
function fmtDate(x){if(!x)return'';return new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(new Date(x+'T12:00:00'))}
function money(x){return new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(Number(x||0))}
function hoursBetween(a,b){if(!a||!b)return 0;let [ah,am]=a.split(':').map(Number),[bh,bm]=b.split(':').map(Number);let mins=(bh*60+bm)-(ah*60+am);return mins>0?mins/60:0}
function expenseTotal(e){const xs=e.results?.expenses;if(Array.isArray(xs))return xs.reduce((a,x)=>a+Number(x.amount||0),0);return Number(e.results?.otherCosts||0)}
function eventNet(e){return Number(e.results?.takings||0)-Number(e.pitchFee||0)-Number(e.results?.travelCost||0)-expenseTotal(e)}
function eventHourly(e){let h=hoursBetween(e.tradeStart,e.tradeFinish);return h?eventNet(e)/h:0}
function today(){return new Date().toISOString().slice(0,10)}
function daysUntil(ds){if(!ds)return null;return Math.ceil((new Date(ds+'T12:00:00')-new Date(today()+'T12:00:00'))/86400000)}
function activeEvent(e){return !['Cancelled','Declined','Ignored'].includes(e.status)}
function traderName(e){return String(e.assignedTrader||'James').trim()||'James'}
function coverReady(e){return traderName(e)==='James'||e.coverConfirmed===true}
function clashMinutes(t){const m=String(t||'').match(/^(\d{1,2}):(\d{2})$/);return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:null}
function clashWindow(e){const starts=[e.setupFrom,e.arrivalDeadline,e.tradeStart].map(clashMinutes).filter(x=>x!==null),ends=[e.tradeFinish,e.packStart,e.packFinish].map(clashMinutes).filter(x=>x!==null);if(!starts.length||!ends.length)return null;const start=Math.min(...starts),end=Math.max(...ends);return end>start?{start,end}:null}
function timeClash(a,b){const x=clashWindow(a),y=clashWindow(b);if(!x||!y)return true;return x.start<y.end&&y.start<x.end}
function personalOnDay(p,day){return !!p.date&&p.date<=day&&day<=(p.endDate||p.date)}
function personalWindow(p,day){return {start:day===p.date?(clashMinutes(p.startTime)??0):0,end:day===(p.endDate||p.date)?(clashMinutes(p.endTime)??1440):1440}}
function personalClash(p,e){if(!personalOnDay(p,e.date))return false;const w=personalWindow(p,e.date),m=clashWindow(e);return w.end>w.start&&(!m||(w.start<m.end&&m.start<w.end))}
function personalLabel(p,day){const w=personalWindow(p,day);return p.title+(w.start===0&&w.end===1440?'':' · '+calTime(w.start)+'–'+calTime(w.end))}
function eventClashes(e){if(!e.date||!activeEvent(e))return 0;return data.events.filter(x=>x.id!==e.id&&x.date===e.date&&activeEvent(x)&&(!coverReady(e)||!coverReady(x)||traderName(e).toLowerCase()===traderName(x).toLowerCase())&&timeClash(e,x)).length+(traderName(e).toLowerCase()==='james'?data.personal.filter(x=>personalClash(x,e)).length:0)}

function actionQueue(){
  let out=[];
  data.events.filter(activeEvent).forEach(e=>{
    let m=market(e.marketId), name=eventDisplayName(e);
    if(e.applicationDeadline&&!['Applied','Waiting List','Offered','Booked','Paid','Completed'].includes(e.status)){
      let d=daysUntil(e.applicationDeadline); if(d!==null&&d>=-7)out.push({event:e,kind:'Application',date:e.applicationDeadline,due:d,text:name+' application'});
    }
    if(e.paymentDeadline&&!e.paid&&['Offered','Booked'].includes(e.status)){
      let d=daysUntil(e.paymentDeadline); if(d!==null&&d>=-7)out.push({event:e,kind:'Payment',date:e.paymentDeadline,due:d,text:name+' payment'});
    }
    if(e.status==='Offered'&&!e.paid&&!e.paymentDeadline)out.push({event:e,kind:'Payment',date:e.date,due:daysUntil(e.date),text:name+' offer needs action'});
  });
  return out.sort((a,b)=>a.date.localeCompare(b.date));
}
function pipelineGroups(){return ['Discovered','Interested','Applying','Applied','Waiting List','Offered','Booked','Paid'].map(status=>({status,events:data.events.filter(e=>e&&e.status===status).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')))}))}
function blendSalesFromEvent(e){return e.results?.blendSales&&typeof e.results.blendSales==='object'?e.results.blendSales:{}}
function blendProfile(mid){
 let es=data.events.filter(e=>e.marketId===mid&&Object.values(blendSalesFromEvent(e)).some(Number));
 let totals=Object.fromEntries(CRAIC_BLENDS.map(x=>[x,0])),all=0;
 es.forEach(e=>CRAIC_BLENDS.forEach(x=>{let n=Number(blendSalesFromEvent(e)[x]||0);totals[x]+=n;all+=n}));
 return {events:es.length,totals,shares:Object.fromEntries(CRAIC_BLENDS.map(x=>[x,all?totals[x]/all:0])),units:all};
}
function confidenceLabel(count,blendEvents){if(count>=4&&blendEvents>=3)return'High';if(count>=2||blendEvents>=1)return'Medium';return'Low'}
function forecastForEvent(e){
 let st=marketStats(e.marketId), expected=st?.avg||0, profile=blendProfile(e.marketId);
 let pouches=expected?Math.ceil(expected/12*3):0,buffer=pouches?Math.ceil(pouches*1.2):0;
 let fallback={'Salt / Chilli':.22,'Lemon / Herb':.17,'Garlic / Herb':.16,'Smokey / Sweet':.14,'Kebab House':.12,'Mexican Mix':.10,'Highlander Salt':.09};
 let shares=profile.units?profile.shares:fallback;
 let byBlend=Object.fromEntries(CRAIC_BLENDS.map(x=>[x,buffer?Math.max(1,Math.round(buffer*(shares[x]||0))):0]));
 let assigned=Object.values(byBlend).reduce((a,b)=>a+b,0),diff=buffer-assigned;
 if(buffer&&diff)byBlend['Salt / Chilli']=Math.max(1,byBlend['Salt / Chilli']+diff);
 return {expected,pouches,buffer,byBlend,profile,confidence:confidenceLabel(st?.count||0,profile.events)};
}
function marketStats(mid){let es=data.events.filter(e=>e.marketId===mid&&e.results&&e.results.takings!==''&&e.results.takings!=null);if(!es.length)return null;let vals=es.map(e=>Number(e.results.takings||0));return {count:es.length,avg:vals.reduce((a,b)=>a+b,0)/vals.length,best:Math.max(...vals),worst:Math.min(...vals),avgNet:es.reduce((a,e)=>a+eventNet(e),0)/es.length,avgHourly:es.reduce((a,e)=>a+eventHourly(e),0)/es.length}}

function bookingEconomics(revenue,fee,travel,extras,hours,margin,target){
 const fixed=fee+travel+extras, contribution=revenue*margin-fixed;
 return {fixed,contribution,hourly:hours>0?contribution/hours:null,breakEven:fixed/margin,required:(fixed+hours*target)/margin,maxFee:Math.max(0,Math.min(revenue*.15,revenue*margin-travel-extras-hours*target))};
}
function investmentHistory(mid,type){
 return data.events.filter(e=>e.marketId===mid&&e.status==='Completed'&&e.results?.takings!==''&&e.results?.takings!=null&&Number.isFinite(Number(e.results.takings))&&(!type||(e.eventType||'')===type));
}

function importedCostEstimate(e,rev){
 const snapshot=data.settings.marketCosts;if(!snapshot?.costs?.length)return null;
 const norm=s=>String(s).toLowerCase().replace(/[^a-z]/g,'');
 const map=new Map(snapshot.costs.map(x=>[norm(x.name),x.cost]));
 const sales=blendSalesFromEvent(e),units=Object.values(sales).reduce((s,n)=>s+Number(n||0),0);
 const avg=snapshot.costs.reduce((s,x)=>s+x.cost,0)/snapshot.costs.length;
 const price=Number(data.settings.marketAveragePrice||4);
 const known=Object.entries(sales).reduce((s,[k,n])=>s+Number(n||0)*(map.get(norm(k))??avg),0);
 return {cost:units?known+Math.max(0,rev/price-units)*avg:rev/price*avg,date:snapshot.date,method:units?'Recorded blend quantities plus estimated remaining sales':'Estimated units from revenue'};
}
function marketCostSettings(){
 const s=data.settings.marketCosts;
 return '<div class="card"><h3>Craic HQ product costs</h3><p>Import the cost-only JSON from Craic HQ → Costing. No stock or other business records are imported.</p><p>'+ (s?esc(s.date)+' · '+s.costs.length+' blends':'No costs imported')+'</p><input type="file" id="marketCostFile" accept=".json,application/json"><label>Average selling price per pouch (£)</label><input id="marketAveragePrice" type="number" min=".01" step=".01" value="'+Number(data.settings.marketAveragePrice||4)+'"><button data-action="importMarketCosts">Import costs</button></div>';
}
async function importMarketCosts(){
 try{const file=$('#marketCostFile').files[0],price=Number($('#marketAveragePrice').value);if(!file||!(price>0)||!Number.isFinite(price))throw Error('Choose a cost file and valid selling price.');const s=JSON.parse(await file.text());if(s.format!=='craic-market-costs-v1'||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||!Array.isArray(s.costs)||!s.costs.length||s.costs.some(x=>typeof x.name!=='string'||!x.name.trim()||typeof x.cost!=='number'||!Number.isFinite(x.cost)||x.cost<=0))throw Error('Invalid Craic HQ cost export.');data.settings.marketCosts={date:s.date,costs:s.costs.map(x=>({name:x.name,cost:x.cost}))};data.settings.marketAveragePrice=price;save()}catch(e){alert(e.message)}
}

function investmentActual(e){
 const r=e.results||{},p=e.investment||{},rev=Number(r.takings||0),margin=Number(p.margin??75)/100;
 const travel=r.travelCost!==''&&r.travelCost!=null?Number(r.travelCost):r.returnMiles!==''&&r.returnMiles!=null?Number(r.returnMiles)*Number(data.settings.mileageRate||.55):null;
 const hours=Number(r.totalHours||0);
 const product=r.productCost!==''&&r.productCost!=null?Number(r.productCost):rev*(1-margin);
 const contribution=rev-product-Number(r.paymentCharges||0)-Number(e.pitchFee||0)-(travel??0)-expenseTotal(e);
 return {rev,contribution,hourly:hours>0&&travel!==null?contribution/hours:null,estimated:r.productCost===''||r.productCost==null,missingTravel:travel===null};
}
function investmentFields(e){
 const p=e.investment||{};
 return '<h3>Booking safeguard</h3><p class="muted">Assess before paying. Margin is after product and variable selling costs; extras include other event costs. Enter total hours including travel, prep and packing.</p>'+field('Expected takings (£; blank uses comparable history)','investRevenue',p.revenue??'','number')+field('Estimated return miles','investMiles',p.miles??'','number')+field('Other estimated costs (£)','investExtras',p.extras??0,'number')+field('Total hours committed','investHours',p.hours??'','number')+field('Contribution margin (%) before event costs','investMargin',p.margin??75,'number')+field('Target contribution per hour (£)','investTarget',p.target??25,'number')+'<button type="button" id="investmentCheck">Assess booking</button><div id="investmentResult"></div>';
}
function assessInvestment(e){
 const get=k=>document.querySelector('[name="'+k+'"]').value, hist=investmentHistory(e.marketId,get('eventType')).filter(x=>x.id!==e.id&&x.date<=(get('date')||today()));
 const avg=hist.length?hist.reduce((s,x)=>s+Number(x.results.takings),0)/hist.length:null;
 const raw=get('investRevenue'),rev=raw.trim()?Number(raw):avg,fee=Number(get('pitchFee')),miles=Number(get('investMiles')),extras=Number(get('investExtras')),hours=Number(get('investHours')),margin=Number(get('investMargin'))/100,target=Number(get('investTarget')),out=$('#investmentResult');
 if(rev===null||!get('pitchFee').trim()||!get('investMiles').trim()||!get('investHours').trim()||![rev,fee,miles,extras,hours,margin,target].every(Number.isFinite)||Math.min(rev,fee,miles,extras,target)<0||hours<=0||margin<=0||margin>1){out.textContent='Enter expected revenue (or use history), pitch, return miles (0 if none), total hours and valid costs/margin.';return}
 const travel=miles*Number(data.settings.mileageRate||.55),a=bookingEconomics(rev,fee,travel,extras,hours,margin,target),down=bookingEconomics(rev*.7,fee,travel,extras,hours,margin,target);
 const verdict=a.hourly<target||fee>rev*.15?'Review / avoid at these assumptions':hist.length<2?'Unproven — investigate before paying':down.hourly<target?'Retest — downside misses target':'Worth considering';
 out.innerHTML='<div class="card"><b>'+verdict+'</b><p>'+hist.length+' comparable completed results'+(avg!==null?' · historical average '+money(avg):'')+' · forecast '+money(rev)+'</p><p>Break-even '+money(a.breakEven)+' · approx. '+Math.ceil(a.breakEven/4)+' pouches at £4 (seasoning-only equivalent)</p><p>Minimum worthwhile takings '+money(a.required)+' · contribution '+money(a.contribution)+' · '+money(a.hourly)+'/hour</p><p>30% lower sales: '+money(down.contribution)+' · '+money(down.hourly)+'/hour</p><p>Suggested maximum pitch '+money(a.maxFee)+' (15% revenue cap and hourly target)</p><p class="muted">Estimates, not guaranteed sales or accounting profit. Check organiser evidence, clashes and refund terms before paying.</p></div>';
}
function investmentInsights(){
 const rows=data.markets.map(m=>{const es=investmentHistory(m.id,'');const xs=es.map(investmentActual),known=xs.filter(x=>x.hourly!==null);return {m,n:xs.length,known:known.length,avg:known.length?known.reduce((s,x)=>s+x.hourly,0)/known.length:null}}).filter(x=>x.n).sort((a,b)=>(b.avg??-Infinity)-(a.avg??-Infinity));
 return '<h3>Booking safeguards — historical hourly return</h3><p class="muted">Uses completed events with total hours and travel recorded. Product cost estimated at 25% of takings unless overridden; before owner wages and overheads. Mixed event types may differ.</p>'+rows.map(x=>'<div class="card"><b>'+esc(x.m.name)+'</b><p>'+(x.avg===null?'Insufficient cost/time data':money(x.avg)+'/hour · '+(x.known<2?'Retest / limited evidence':x.avg>=25?'Worth considering':'Review / avoid'))+' · '+x.known+'/'+x.n+' usable results</p></div>').join('');
}

function marketDecision(mid){
 let st=marketStats(mid),es=data.events.filter(e=>e.marketId===mid&&e.results&&e.results.takings!==''&&e.results.takings!=null);
 if(!st)return {label:'Unproven',tone:'neutral',reason:'No trading results logged yet.',score:null};
 let yes=es.filter(e=>e.results?.bookAgain==='Yes').length,no=es.filter(e=>e.results?.bookAgain==='No').length;
 let score=0;
 if(st.avgNet>=300)score+=3;else if(st.avgNet>=180)score+=2;else if(st.avgNet>=100)score+=1;else if(st.avgNet<60)score-=2;
 if(st.avgHourly>=60)score+=2;else if(st.avgHourly>=35)score+=1;else if(st.avgHourly&&st.avgHourly<20)score-=1;
 score+=yes?1:0;score-=no?1:0;
 let label=score>=4?'Strong':score>=1?'Retest':score<=-2&&st.count>=2?'Avoid':'Weak';
 if(st.count===1&&label==='Avoid')label='Retest';
 let reason=st.count+' result'+(st.count===1?'':'s')+' · avg net '+money(st.avgNet)+' · '+money(st.avgHourly)+'/hr';
 if(st.count===1)reason+=' · one result is not enough to write it off';
 return {label,tone:label.toLowerCase(),reason,score};
}
function clashSummary(e){let n=eventClashes(e);return n?'<span class="badge warning">⚠ '+n+' clash'+(n===1?'':'es')+'</span>':''}
function prepSummary(){
 let next=data.events.filter(e=>e.date>=today()&&['Booked','Paid'].includes(e.status)).sort((a,b)=>a.date.localeCompare(b.date))[0];
 if(!next)return null;let f=forecastForEvent(next);return {event:next,forecast:f};
}

$('#nav').onclick=e=>{if(e.target.dataset.page){page=e.target.dataset.page;document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));render()}};
$('#addBtn').onclick=()=>openMarket();
function render(){const a=$('#app'); if(page==='home')a.innerHTML=home(); else if(page==='markets')a.innerHTML=marketsPage(); else if(page==='calendar')a.innerHTML=calendarPage(); else if(page==='applications')a.innerHTML=applicationsPage(); else if(page==='stock')a.innerHTML=stockPage(); else if(page==='insights')a.innerHTML=insightsPage(); else if(page==='organisers')a.innerHTML=organisersPage(); else if(page==='week')a.innerHTML=weekPage(); else a.innerHTML=settingsPage(); bind();}
let dashboardFilter='';
function home(){
 const upcoming=[...data.events].filter(e=>e.date>=today()&&activeEvent(e)).sort((a,b)=>a.date.localeCompare(b.date));
 const unpaid=upcoming.filter(e=>['Offered','Booked','Paid'].includes(e.status)&&!e.paid), q=actionQueue(),prep=prepSummary();
 const clashes=upcoming.filter(e=>eventClashes(e));
 const groups={upcoming:{label:'Upcoming events',count:upcoming.length,rows:()=>upcoming.map(eventCard).join('')},unpaid:{label:'Need paid',count:unpaid.length,rows:()=>unpaid.map(eventCard).join('')},actions:{label:'Actions due',count:q.length,rows:()=>q.map(x=>`<div class="card action-card"><div class="row"><div><b>${esc(x.text)}</b><div class="muted">${esc(x.kind)} · ${fmtDate(x.date)} · ${x.due<0?Math.abs(x.due)+' days overdue':x.due===0?'due today':x.due+' days'}</div></div><button data-action="editEvent" data-id="${esc(x.event.id)}">Open</button></div></div>`).join('')},clashes:{label:'Clashes',count:clashes.length,rows:()=>clashes.map(eventCard).join('')}};
 const selected=groups[dashboardFilter];
 return `<h2>Dashboard</h2><button class="primary" data-action="importBooking">Import booking</button><div class="grid">${Object.entries(groups).map(([key,g])=>`<button type="button" class="card" style="text-align:left;width:100%;${dashboardFilter===key?'outline:2px solid #2563eb':''}" data-action="dashboardFilter" data-id="${key}" aria-expanded="${dashboardFilter===key}"><div class="muted">${g.label}</div><div class="stat">${g.count}</div><small>View details ›</small></button>`).join('')}</div>
 ${selected?`<section><div class="row"><h3>${selected.label} (${selected.count})</h3><button data-action="dashboardFilter" data-id="">Close</button></div>${selected.rows()||'<div class="card empty">Nothing to show.</div>'}</section>`:''}
 ${prep?`<div class="card focus-card"><div class="row"><div><div class="muted">NEXT MARKET PREP</div><h3>${esc(eventDisplayName(prep.event))} · ${fmtDate(prep.event.date)}</h3>${prep.forecast.buffer?`<div>Plan around <b>${prep.forecast.buffer} pouches</b> · ${prep.forecast.confidence} forecast confidence</div>`:'<div>Log previous results to unlock a stock forecast.</div>'}</div><button data-action="editEvent" data-id="${prep.event.id}">Open event</button></div></div>`:''}
 <h3>Action queue</h3>${q.slice(0,8).map(x=>`<div class="card action-card"><div class="row"><div><b>${esc(x.text)}</b><div class="muted">${x.kind} · ${fmtDate(x.date)} · ${x.due<0?Math.abs(x.due)+' days overdue':x.due===0?'due today':x.due+' days'}</div></div><button data-action="editEvent" data-id="${x.event.id}">Open</button></div></div>`).join('')||'<div class="card empty">Nothing urgent. You are clear.</div>'}
 <h3>Next up</h3>${upcoming.slice(0,4).map(eventCard).join('')||'<div class="card empty">Nothing upcoming yet.</div>'}`;
}
let marketSearch='',marketSort='next',marketView='active',marketExpanded=new Set();
function marketNextDate(mid){return data.events.filter(e=>e.marketId===mid&&e.date>=today()&&activeEvent(e)).map(e=>e.date).sort()[0]||''}
function insightsPage(){
const es=data.events.filter(e=>e.results&&e.results.takings!==''&&e.results.takings!=null),sum=(xs,fn)=>xs.reduce((n,e)=>n+fn(e),0);
const takings=sum(es,e=>Number(e.results.takings||0)),net=sum(es,eventNet);
const markets=data.markets.map(m=>{const rows=es.filter(e=>e.marketId===m.id);return {name:m.name,count:rows.length,avg:rows.length?sum(rows,eventNet)/rows.length:0}}).filter(x=>x.count).sort((a,b)=>b.avg-a.avg);
const months={};es.forEach(e=>{const k=(e.date||'Unknown').slice(0,7);if(!months[k])months[k]={count:0,net:0};months[k].count++;months[k].net+=eventNet(e)});
const products={};es.forEach(e=>{Object.entries(blendSalesFromEvent(e)).forEach(([k,v])=>products[k]=(products[k]||0)+Number(v||0));(e.results.productSales||[]).forEach(p=>products[p.name]=(products[p.name]||0)+Number(p.quantity||0))});
const row=(name,value,detail='')=>`<div class="card"><div class="row"><div><b>${esc(name)}</b><div class="muted">${esc(detail)}</div></div><b>${value}</b></div></div>`;
return `<h2>Insights</h2><p class="muted">Analysis of saved results. Contribution excludes product costs and labour.</p><div class="grid"><div class="card"><div class="muted">Takings</div><div class="stat">${money(takings)}</div></div><div class="card"><div class="muted">Event contribution</div><div class="stat">${money(net)}</div></div><div class="card"><div class="muted">Results logged</div><div class="stat">${es.length}</div></div></div>${investmentInsights()}${experienceInsights()}<h3>Markets by average contribution</h3><p class="muted">One result isn't enough to establish a trend.</p>${markets.map(x=>row(x.name,money(x.avg),x.count+' recorded events')).join('')||'<p>No results yet.</p>'}<h3>Monthly contribution</h3>${Object.keys(months).sort().reverse().map(k=>row(k,money(months[k].net),months[k].count+' events')).join('')||'<p>No results yet.</p>'}<h3>Products sold</h3>${Object.entries(products).filter(([k,v])=>v>0).sort((a,b)=>b[1]-a[1]).map(([k,v])=>row(k,v+' sold')).join('')||'<p>No product sales logged.</p>'}`;
}
function weekPage(){const start=today(),end=new Date(Date.now()+6*86400000).toISOString().slice(0,10),es=data.events.filter(e=>e.date>=start&&e.date<=end&&['Booked','Paid'].includes(e.status)).sort((a,b)=>a.date.localeCompare(b.date)),known=es.filter(e=>marketStats(e.marketId)),fees=es.reduce((n,e)=>n+Number(e.pitchFee||0),0),expected=known.reduce((n,e)=>n+forecastForEvent(e).expected,0),stock=known.reduce((n,e)=>n+forecastForEvent(e).buffer,0);return `<h2>Next 7 days</h2><p class="muted">${fmtDate(start)} – ${fmtDate(end)} · confirmed bookings only</p><div class="grid"><div class="card"><div class="muted">Bookings</div><div class="stat">${es.length}</div></div><div class="card"><div class="muted">Pitch fees</div><div class="stat">${money(fees)}</div></div><div class="card"><div class="muted">Forecast takings (known markets)</div><div class="stat">${money(expected)}</div></div><div class="card"><div class="muted">Forecast pouches (known markets)</div><div class="stat">${stock}</div></div></div><p class="muted">${es.length-known.length} booking(s) without sales history are excluded from forecasts. Check stock and equipment for simultaneous events.</p>${es.map(eventCard).join('')||'<p>No confirmed bookings in the next seven days.</p>'}`}

function openOrganiser(id){
 const o=organiser(id);if(!o)return;
 const fields=[['Name','name'],['Contact name','contactName'],['Email','email','email'],['Phone','phone','tel'],['Website','website'],['Instagram','instagram'],['Facebook','facebook']];
 $('#formBody').innerHTML='<h2>Edit organiser</h2><p class="muted">Changes apply to all linked markets. Bookings and results remain unchanged.</p>'+fields.map(([label,k,type])=>field(label,k,o[k],type||'text')).join('')+'<div class="field"><label>Shared trader instructions</label><textarea name="rules">'+esc(o.rules||'')+'</textarea></div><div class="field"><label>Notes</label><textarea name="notes">'+esc(o.notes||'')+'</textarea></div>';
 $('#modal').showModal();
 $('#form').onsubmit=ev=>{ev.preventDefault();if(ev.submitter?.value==='cancel'){$('#modal').close();return}const f=new FormData(ev.target),name=String(f.get('name')||'').trim();if(!name){alert('Enter an organiser name.');return}const updated={...o,name};for(const k of ['contactName','email','phone','website','instagram','facebook','rules','notes'])updated[k]=String(f.get(k)||'').trim();upsert(data.organisers,updated);$('#modal').close();save()};
}

function organisersPage(){return `<h2>Organisers</h2><p class="muted">Reuse existing contacts. Each location keeps its own history.</p>${data.organisers.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(o=>`<div class="card"><h3>${esc(o.name)}</h3><p>${esc(o.contactName||'')} · ${esc(o.email||'')} · ${esc(o.phone||'')}</p><p>${esc(o.rules||'')}</p><button data-action="editOrganiser" data-id="${esc(o.id)}">Edit organiser</button> <button data-action="organiserMarket" data-id="${esc(o.id)}">+ New location</button>${data.markets.filter(m=>m.organiserId===o.id).map(m=>`<div class="row"><b>${esc(m.name)}</b><button data-action="editMarket" data-id="${esc(m.id)}">Edit</button></div>`).join('')}</div>`).join('')||'<p>No organisers yet.</p>'}`}
function marketsPage(){
 const q=marketSearch.trim().toLowerCase();
 const rows=data.markets.filter(m=>{
   const o=organiser(m.organiserId), es=data.events.filter(e=>e.marketId===m.id);
   const match=[m.name,m.town,m.venue,m.address,o?.name].join(' ').toLowerCase().includes(q);
   const view=marketView==='all'||(marketView==='archived'?m.archived:marketView==='favourites'?m.favourite:marketView==='booked'?!!marketNextDate(m.id):!m.archived);
   return match&&view&&(settingFilter==='All'||m.setting===settingFilter);
 }).sort((a,b)=>{
   if(marketSort==='az')return a.name.localeCompare(b.name);
   if(marketSort==='za')return b.name.localeCompare(a.name);
   if(marketSort==='net')return (marketStats(b.id)?.avgNet??-Infinity)-(marketStats(a.id)?.avgNet??-Infinity);
   if(marketSort==='hourly')return (marketStats(b.id)?.avgHourly??-Infinity)-(marketStats(a.id)?.avgHourly??-Infinity);
   if(marketSort==='recent'){const last=m=>data.events.filter(e=>e.marketId===m.id&&e.date<=today()).map(e=>e.date).sort().pop()||'';return last(b).localeCompare(last(a))}
   const an=marketNextDate(a.id),bn=marketNextDate(b.id);
   return (an?0:1)-(bn?0:1)||(an||'').localeCompare(bn||'')||a.name.localeCompare(b.name);
 });
 return `<div class="row"><div><h2>Markets</h2><div class="muted">Find, compare and manage your markets</div></div><button class="primary" data-action="addMarket">+ Add market</button></div>
 <div class="card"><div class="field"><label>Search markets, towns, venues or organisers</label><input id="marketSearch" type="text" placeholder="Search markets..." value="${esc(marketSearch)}"></div>
 <div class="two"><div class="field"><label>Sort by</label><select id="marketSort">${[['next','Next up'],['az','A–Z'],['za','Z–A'],['net','Best average event contribution'],['hourly','Best contribution per hour'],['recent','Recently attended']].map(([v,l])=>`<option value="${v}" ${marketSort===v?'selected':''}>${l}</option>`).join('')}</select></div>
 <div class="field"><label>Show</label><select id="marketView">${[['active','Active markets'],['booked','Upcoming bookings'],['favourites','Favourites'],['archived','Archived'],['all','All markets']].map(([v,l])=>`<option value="${v}" ${marketView===v?'selected':''}>${l}</option>`).join('')}</select></div></div>
 <div class="field"><label>Indoor / outdoor</label><select id="settingFilter">${['All','Indoor','Outdoor','Mixed'].map(v=>`<option value="${v}" ${settingFilter===v?'selected':''}>${v==='All'?'All settings':v}</option>`).join('')}</select></div></div>
 <p class="muted">${rows.length} market${rows.length===1?'':'s'} shown · Contribution excludes product costs</p>
 ${rows.map(m=>{const o=organiser(m.organiserId),es=data.events.filter(e=>e.marketId===m.id).sort((a,b)=>(a.date||'').localeCompare(b.date||'')),st=marketStats(m.id),dec=marketDecision(m.id),next=marketNextDate(m.id),expanded=marketExpanded.has(m.id);
 return `<div class="card"><div class="row"><div><h3>${esc(m.name)} <span class="decision ${dec.tone}">${dec.label}</span></h3><div class="muted">${esc(m.town||'')} · ${esc(o?.name||'No organiser')} · ${esc(m.setting||'Setting unknown')}</div><div class="muted">Next: ${next?fmtDate(next):'Not booked'} · ${st?st.count+' result(s) · Avg contribution '+money(st.avgNet)+' · '+money(st.avgHourly)+'/hr':'No results yet'}</div></div><div><button data-action="favouriteMarket" data-id="${m.id}">${m.favourite?'★ Favourite':'☆ Favourite'}</button> <button data-action="toggleMarket" data-id="${m.id}">${expanded?'Hide events':'Show events ('+es.length+')'}</button></div></div>
 <div class="row"><div><button data-action="editMarket" data-id="${m.id}">Edit</button> <button data-action="duplicateMarket" data-id="${m.id}">Duplicate</button> <button data-action="archiveMarket" data-id="${m.id}">${m.archived?'Restore':'Archive'}</button></div><button data-action="bulkEvents" data-id="${m.id}">+ Multiple dates</button> <button class="primary" data-action="addEvent" data-id="${m.id}">+ Event</button></div>
 ${expanded?(es.length?es.map(eventCard).join(''):'<p class="muted">No event dates yet.</p>'):''}</div>`}).join('')||'<div class="card empty">No matching markets.</div>'}`;
}
function eventDisplayName(e){return String(e.eventTitle||'').trim()||market(e.marketId)?.name||'Market'}
function eventTypeLabel(e){return e.eventType?`<span class="badge">${esc(e.eventType)}</span>`:''}

function experienceFields(e){
 const rating=(key,label,labels)=>'<div class="field"><label>'+label+'</label><select name="'+key+'"><option value="">Not rated</option>'+labels.map((x,i)=>'<option value="'+(i+1)+'" '+(Number(e.results?.[key])===i+1?'selected':'')+'>'+(i+1)+' — '+x+'</option>').join('')+'</select></div>';
 return '<h3>Market experience</h3>'+rating('customerFit','Customer fit',['Very poor fit','Poor fit','Mixed','Good fit','Excellent fit'])+rating('traderExperience','Trader experience',['Would not return','Unpleasant','Fine','Enjoyable','Excellent']);
}
function experienceInsights(){
 const avg=(es,k)=>{const xs=es.map(e=>Number(e.results?.[k])).filter(x=>Number.isInteger(x)&&x>=1&&x<=5);return xs.length?(xs.reduce((a,b)=>a+b,0)/xs.length).toFixed(1)+'/5 ('+xs.length+' ratings)':'Not rated'};
 const rows=data.markets.map(m=>({m,es:data.events.filter(e=>e.marketId===m.id&&activeEvent(e)&&(Number(e.results?.customerFit)>0||Number(e.results?.traderExperience)>0))})).filter(x=>x.es.length);
 return '<h3>Customer fit and trader experience</h3><p class="muted">Subjective ratings, separate from financial performance.</p>'+ (rows.map(({m,es})=>'<div class="card"><b>'+esc(m.name)+'</b><p>Customer fit: '+avg(es,'customerFit')+' · Trader experience: '+avg(es,'traderExperience')+'</p></div>').join('')||'<p>No ratings yet.</p>');
}

function quickResults(id){const e=data.events.find(x=>x.id===id);if(!e)return;const old=e.results||{};$('#formBody').innerHTML=`<h2>Quick results · ${esc(eventDisplayName(e))}</h2><p class="muted">Only these fields change. Product sales, notes and other expenses stay intact.</p>${field('Total takings (£)','takings',old.takings??'','number')}${field('Cash (£)','cash',old.cash??'','number')}${field('Card (£)','card',old.card??'','number')}${field('Travel cost (£)','travelCost',old.travelCost??'','number')}${experienceFields(e)}<label class="check"><input type="checkbox" name="completed" ${e.status==='Completed'?'checked':''}> Mark completed</label>`;$('#modal').showModal();$('#form').onsubmit=ev=>{ev.preventDefault();if(ev.submitter?.value==='cancel'){$('#modal').close();return}const f=new FormData(ev.target);const values=Object.fromEntries(['takings','cash','card','travelCost'].map(k=>[k,f.get(k)]));if(Object.values(values).some(v=>v!==''&&(!Number.isFinite(Number(v))||Number(v)<0))){alert('Enter valid non-negative amounts.');return}e.results={...old,...values,customerFit:f.get('customerFit'),traderExperience:f.get('traderExperience')};if(f.get('completed')==='on')e.status='Completed';$('#modal').close();save()}}
function eventCard(e){const m=market(e.marketId);return `<div class="card event"><div class="row"><div><b>${esc(eventDisplayName(e))}</b> ${eventTypeLabel(e)} ${clashSummary(e)}<div>Honey: ${esc(honeyPermission(e))}</div><div>${fmtDate(e.date)} · ${esc(e.tradeStart||'?')}–${esc(e.tradeFinish||'?')}</div><span class="badge">${esc(e.status)}</span> <span class="badge">${esc(traderName(e))}${!coverReady(e)?' · unconfirmed':''}</span>${e.paid?'<span class="badge">Paid ✓</span>':'<span class="badge">Unpaid</span>'}${e.results&&e.results.takings!==''&&e.results.takings!=null?`<span class="badge">Takings ${money(e.results.takings)}</span><span class="badge">Net ${money(eventNet(e))}</span>`:''}</div><div><button data-action="editEvent" data-id="${e.id}">Open</button> <button data-action="quickResults" data-id="${e.id}">Results</button>${!e.paid&&['Booked','Offered','Paid'].includes(e.status)?` <button data-action="quickPaid" data-id="${e.id}">Mark paid</button>`:''}</div></div></div>`}

let calendarView='month';
function calDate(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function calShift(d,n){return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)}
function calEvents(ds){return data.events.filter(e=>e.date===ds&&activeEvent(e)).sort((a,b)=>(clashWindow(a)?.start??1440)-(clashWindow(b)?.start??1440))}
function calColour(e){return e.status==='Completed'?'#64748b':['Booked','Paid'].includes(e.status)?'#15803d':e.status==='Offered'?'#b45309':'#2563eb'}
function calTime(n){return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function calCard(e,compact=false){const w=clashWindow(e);return `<button data-action="editEvent" data-id="${esc(e.id)}" style="display:block;text-align:left;width:100%;min-width:0;overflow:hidden;border-left:4px solid ${calColour(e)};margin:3px 0;padding:${compact?'4px':'9px'};white-space:normal"><b>${esc(eventDisplayName(e))}</b><div style="font-size:11px">${w?calTime(w.start)+'–'+calTime(w.end):'Time TBC'} · ${esc(traderName(e))}${eventClashes(e)?' ⚠':''}</div>${compact?'':`<div class="muted">${esc(e.status)} · Trading ${esc(e.tradeStart||'TBC')}–${esc(e.tradeFinish||'TBC')}</div>`}</button>`}
function calendarPage(){
 const d=calendarCursor,y=d.getFullYear(),mo=d.getMonth(),first=new Date(y,mo,1),last=new Date(y,mo+1,0),ds=calDate(d),week=calShift(d,-((d.getDay()+6)%7)),dates=Array.from({length:7},(_,i)=>calShift(week,i));
 const header=`<div class="row"><h2>Calendar</h2><button data-action="addPersonal">+ Personal</button></div><div class="actions">${['month','week','day'].map(v=>`<button class="${calendarView===v?'primary':''}" data-action="calView" data-id="${v}">${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}</div><div class="row" style="margin:12px 0"><button data-action="prevMonth">←</button><b>${calendarView==='month'?first.toLocaleString('en-GB',{month:'long',year:'numeric'}):calendarView==='week'?fmtDate(calDate(week))+' – '+fmtDate(calDate(dates[6])):fmtDate(ds)}</b><button data-action="nextMonth">→</button><button data-action="thisMonth">Today</button></div>`;
 const personal=day=>data.personal.filter(p=>personalOnDay(p,day)).map(p=>`<div class="calitem personal">${esc(personalLabel(p,day))}</div>`).join('');
 let body='';
 if(calendarView==='month'){
 let cells='';for(let i=0;i<(first.getDay()+6)%7;i++)cells+='<div></div>';
 for(let i=1;i<=last.getDate();i++){const day=calDate(new Date(y,mo,i)),es=calEvents(day),clash=es.some(e=>eventClashes(e));cells+=`<button data-action="calDay" data-id="${day}" style="min-width:0;min-height:82px;padding:3px;text-align:left;align-content:start;border:${day===calDate(new Date())?'2px solid #2563eb':'1px solid #8884'};border-radius:8px"><b>${i}${clash?' ⚠':''}</b><div style="display:flex;gap:3px;flex-wrap:wrap;margin-top:5px">${es.map(e=>`<span title="${esc(eventDisplayName(e))}" style="display:block;width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:${calColour(e)};color:white;border-radius:3px;padding:3px 2px;font-size:10px;line-height:1.25;box-sizing:border-box">${esc(market(e.marketId)?.town||market(e.marketId)?.name||eventDisplayName(e))}</span>`).join('')}${data.personal.filter(p=>personalOnDay(p,day)).map(p=>`<span title="${esc(p.title)}" style="display:block;width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#7c3aed;color:white;border-radius:3px;padding:3px 2px;font-size:10px;box-sizing:border-box">${esc(personalLabel(p,day))}</span>`).join('')}</div></button>`}
 body=`<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px">${['M','T','W','T','F','S','S'].map(x=>'<b style="text-align:center">'+x+'</b>').join('')}${cells}</div><h3>This month</h3>${Array.from({length:last.getDate()},(_,i)=>calDate(new Date(y,mo,i+1))).filter(day=>calEvents(day).length||personal(day)).map(day=>`<section class="card"><b>${fmtDate(day)}</b>${calEvents(day).map(e=>calCard(e)).join('')}${personal(day)}</section>`).join('')}`;
 }else if(calendarView==='week'){
 body=dates.map(day=>{const key=calDate(day);return `<section class="card"><button data-action="calDay" data-id="${key}"><b>${fmtDate(key)}</b></button>${calEvents(key).map(e=>calCard(e)).join('')}${personal(key)||''}${!calEvents(key).length&&!personal(key)?'<p class="muted">Free day</p>':''}</section>`}).join('');
 }else{
 const es=calEvents(ds),timed=es.filter(clashWindow),lo=Math.min(6,...timed.map(e=>Math.floor(clashWindow(e).start/60))),hi=Math.max(22,...timed.map(e=>Math.ceil(clashWindow(e).end/60)));
 body=`<div class="card"><h3>Day timeline</h3>${personal(ds)}${es.filter(e=>!clashWindow(e)).map(e=>calCard(e)).join('')}<div style="position:relative;height:${(hi-lo)*48}px;margin:12px 0">${Array.from({length:hi-lo},(_,i)=>`<div style="position:absolute;top:${i*48}px;left:0;right:0;border-top:1px solid #8884;font-size:11px;padding-top:3px">${calTime((lo+i)*60)}</div>`).join('')}${timed.map((e,i)=>{const w=clashWindow(e),over=timed.filter(x=>x!==e&&timeClash(e,x)),lane=over.length?i%2:0;return `<button data-action="editEvent" data-id="${esc(e.id)}" style="position:absolute;top:${(w.start-lo*60)*.8}px;height:${Math.max(24,(w.end-w.start)*.8)}px;left:${over.length?(lane? '55%':'48px'):'48px'};right:${over.length&&!lane?'46%':'0'};overflow:hidden;text-align:left;background:${calColour(e)};color:white;border:1px solid white;border-radius:7px;padding:4px;font-size:12px"><b>${esc(eventDisplayName(e))}</b> · ${esc(traderName(e))}<div>${calTime(w.start)}–${calTime(w.end)}${eventClashes(e)?' ⚠':''}</div></button>`}).join('')}</div></div><h3>Booking details</h3>${es.map(e=>calCard(e)).join('')||'<p class="muted">No markets today.</p>'}`;
 }
 return header+body+'<p class="muted">Green: booked/paid · Amber: offered · Blue: applications · Grey: completed. ⚠ Check clashes or missing times. Travel time is not calculated.</p>';
}
function applicationsPage(){
 const groups=pipelineGroups();
 return `<h2>Applications & bookings</h2><p class="muted">Track upcoming applications and pitch payments. Open any event to update its status.</p><button class="primary" data-action="importBooking">Import booking</button><div class="stack">${groups.map(g=>`<section class="card"><details ${g.events.length?'open':''}><summary><b>${esc(g.status)}</b> · ${g.events.length}</summary>${g.events.map(e=>`<div class="card mini"><b>${esc(eventDisplayName(e))}</b> ${eventTypeLabel(e)}<div>${fmtDate(e.date)||'Date not set'}</div>${e.applicationDeadline?`<div class="muted">Apply by ${fmtDate(e.applicationDeadline)}</div>`:''}${e.paymentDeadline&&!e.paid?`<div class="muted">Pay by ${fmtDate(e.paymentDeadline)}</div>`:''}<div class="actions"><button data-action="editEvent" data-id="${esc(e.id)}">Open</button>${!e.paid&&['Offered','Booked','Paid'].includes(e.status)?`<button data-action="quickPaid" data-id="${esc(e.id)}">Mark paid</button>`:''}</div></div>`).join('')||'<p class="muted">No events in this stage.</p>'}</details></section>`).join('')}</div>`;
}
function stockPage(){
 let es=data.events.filter(e=>e.date>=today()&&['Booked','Paid'].includes(e.status)).sort((a,b)=>a.date.localeCompare(b.date));
 return `<h2>Stock forecast</h2><p class="muted">Uses each market's takings history and, when you log it, the actual blend mix sold there. Low-confidence forecasts use Craic's current general sales pattern until that market teaches us better.</p>${es.map(e=>{let f=forecastForEvent(e),st=marketStats(e.marketId);return `<div class="card"><div class="row"><div><h3>${esc(eventDisplayName(e))}</h3><div class="muted">${fmtDate(e.date)} · ${st?st.count+' previous result'+(st.count===1?'':'s'):'no history yet'} · <b>${f.confidence} confidence</b></div></div><button data-action="editEvent" data-id="${e.id}">Open</button></div>${st?`<div class="result-grid"><div class="metric"><span class="muted">Expected takings</span><b>${money(f.expected)}</b></div><div class="metric"><span class="muted">Core pouch guide</span><b>${f.pouches}</b></div><div class="metric"><span class="muted">Pack with 20% buffer</span><b>${f.buffer}</b></div></div><h4>Suggested blend load</h4><div class="blend-forecast">${CRAIC_BLENDS.map(x=>`<div><span>${esc(x)}</span><b>${f.byBlend[x]}</b></div>`).join('')}</div><p class="muted">${f.profile.events?`Based on ${f.profile.events} event${f.profile.events===1?'':'s'} with blend-level sales logged at this market.`:'No blend-level history here yet, so this uses Craic’s general mix as a starting point.'}</p>`:'<p>Add a result from this market before relying on a stock number.</p>'}</div>`}).join('')||'<div class="card empty">No booked markets to forecast yet.</div>'}`;
}

let mmExportOwner=null,mmExportEpoch=0,mmExportAuthObserved,mmExportObserverReady=false,mmExportBusy=false,mmPreparedExport=null;
function mmInvalidateExport(){const pending=mmPreparedExport&&!mmPreparedExport.clicked;mmExportOwner=null;mmExportEpoch++;mmClearPrepared();if(pending)mmExportMessage('Download stopped: cloud account changed. Reconnect or reload first.')}
function mmDisposePrepared(p){clearTimeout(p.timer);URL.revokeObjectURL(p.url);p.link.remove();if(mmPreparedExport===p)mmPreparedExport=null}
function mmClearPrepared(){const p=mmPreparedExport;mmPreparedExport=null;if(p){p.link.remove();if(!p.clicked)mmDisposePrepared(p)}}
if(typeof supabaseClient.auth.onAuthStateChange==='function'){
 try{
   supabaseClient.auth.onAuthStateChange((event,session)=>{
     const current=session?.user?.id??null;
     if(event==='SIGNED_OUT'||(mmExportAuthObserved!==undefined&&current!==mmExportAuthObserved)||(mmExportOwner&&current!==mmExportOwner))mmInvalidateExport();
     mmExportAuthObserved=current;
   });
   mmExportObserverReady=true;
 }catch(error){console.error('Market Manager export account monitor unavailable');}
}
function mmExportMessage(message){
 const status=document.getElementById('mmExportStatus');
 if(status)status.textContent=message;
}
async function mmRequestExport(kind){
 // Only exports are gated here; no cloud save or authentication policy changes.
 const owner=mmExportOwner,epoch=mmExportEpoch;
 if(!owner){mmExportMessage('Export unavailable until your cloud account has loaded. Reconnect or reload first.');return}
 if(mmExportBusy)return;
 const status=document.getElementById('mmExportStatus');if(!status)return;
 mmClearPrepared();
 mmExportBusy=true;
 mmExportMessage('Checking your signed-in account...');
 try{
   const result=await supabaseClient.auth.getUser();
   if(result.error||result.data?.user?.id!==owner||mmExportOwner!==owner||mmExportEpoch!==epoch||(mmExportAuthObserved!==undefined&&mmExportAuthObserved!==owner)){
     if(mmExportEpoch===epoch)mmInvalidateExport();
     mmExportMessage('Export stopped: cloud account not confirmed. Reconnect or reload first.');return;
   }
   if(document.getElementById('mmExportStatus')!==status)return;
   mmPrepareExport(data,kind,owner,epoch,status);
 }catch(error){
   if(mmExportEpoch===epoch)mmInvalidateExport();
   mmExportMessage('Export stopped: could not confirm cloud account. Reconnect or reload first.');
 }finally{mmExportBusy=false}
}
function mmHistoryExport(raw){
 if(!raw||!Array.isArray(raw.markets)||!Array.isArray(raw.events))throw Error('Market Manager data is unavailable.');
 if(raw.markets.length>10000||raw.events.length>10000)throw Error('MarketFinder history export is limited to 10,000 records. Use the full backup instead.');
 // Keep importer fields only. Preserve missing/invalid values and original IDs, including duplicates.
 const prim=(v)=>['string','number','boolean'].includes(typeof v)?v:null;
 const pick=(obj,names)=>Object.fromEntries(names.map(k=>[k,prim(obj?.[k])]));
 const markets=raw.markets.map(m=>m===null?null:{
   ...pick(m,['id','name','venue','town']),
   ...(/\bdemo data\b/i.test(String(m?.notes||''))?{notes:'DEMO DATA'}:{})
 });
 const events=raw.events.map(e=>e===null?null:{
   ...pick(e,['id','marketId','date','eventTitle','status','pitchFee','paid','eventType','applicationDeadline','paymentDeadline','setupFrom','tradeStart','tradeFinish','packFinish']),
   ...(/^demo event$/i.test(String(e?.instructions||'').trim())?{instructions:'Demo event'}:{}),
   results:{
     ...pick(e?.results,['takings','travelCost','productCost','paymentCharges','totalHours','otherCosts','bookAgain']),
     ...(Array.isArray(e?.results?.expenses)?{expenses:e.results.expenses.map(x=>({amount:prim(x?.amount)}))}:{}),
     ...(/estimated/i.test(typeof e?.results?.costSource==='string'?e.results.costSource.trim().slice(0,500):'')?{costSource:'estimated'}:{})
   }
 });
 return {format:'market-manager-history-v1',markets,events};
}
function mmBackupStamp(d=new Date()){
 // Local date and time preserve separate copies, regardless of UTC offset.
 const pad=n=>String(n).padStart(2,'0');
 return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds())+'-'+String(d.getMilliseconds()).padStart(3,'0');
}
function mmPrepareExport(raw,kind,owner,epoch,status){
 try{
  const selected=kind==='history'?mmHistoryExport(raw):raw;
  if(!selected||!Array.isArray(selected.events)||!Array.isArray(selected.markets))throw Error('Market Manager data is unavailable.');
  const json=JSON.stringify(selected,null,2);
  const blob=new Blob([json],{type:'application/json'});
  const link=document.createElement('a'),message=document.createElement('span');
  const url=URL.createObjectURL(blob);
  link.href=url;link.download=(kind==='history'?'market-manager-history-':'market-manager-backup-')+mmBackupStamp()+'.json';
  link.textContent=kind==='history'?'Download MarketFinder history':'Download full backup';
  link.style.cssText='display:inline-block;padding:12px 14px;margin:8px 0;color:white;background:#111827;border-radius:10px;font-weight:600;text-decoration:none';
  message.textContent='Your file is ready. Tap to download.';
  const prepared={owner,epoch,url,link,clicked:false,expires:Date.now()+60000};
  mmPreparedExport=prepared;
  prepared.timer=setTimeout(()=>{
    if(mmPreparedExport===prepared){mmExportMessage('Download link expired. Prepare another export.');}
    mmDisposePrepared(prepared);
  },60000);
  link.onclick=event=>{
   // The actual download starts from the second, real user tap (iOS-friendly).
   if(mmPreparedExport!==prepared||prepared.clicked||mmExportOwner!==owner||mmExportEpoch!==epoch||(mmExportAuthObserved!==undefined&&mmExportAuthObserved!==owner)||document.getElementById('mmExportStatus')!==status||Date.now()>=prepared.expires){
    event.preventDefault();
    if(mmPreparedExport===prepared){mmClearPrepared();mmExportMessage('Download expired or account changed. Prepare a new export.');}
    return;
   }
   prepared.clicked=true;
   message.textContent='Download requested: '+selected.events.length+' market dates. Check your Files or Downloads folder.';
   // Keep the URL valid during browser download handling, then release it.
   clearTimeout(prepared.timer);
   prepared.timer=setTimeout(()=>mmDisposePrepared(prepared),60000);
   setTimeout(()=>link.remove(),0);
  };
  status.replaceChildren(message,document.createElement('br'),link);
 }catch(error){
  mmClearPrepared();
  if(status)status.textContent=error instanceof Error&&error.message.startsWith('MarketFinder history export is limited')?error.message:'Could not prepare the export. Try again.';
 }
}
function settingsPage(){return `<h2>Settings</h2>${marketCostSettings()}<div class="card"><h3>Business profile</h3><label>Business name</label><input id="businessName" value="${esc(data.settings.businessName||'Craic Larder')}"><button data-action="saveBusiness">Save business name</button></div><div class="card"><h3>Travel</h3><div class="two">${field('Craic base postcode','basePostcode',data.settings.basePostcode)}${field('Mileage rate (£/mile)','mileageRate',data.settings.mileageRate,'number')}</div><p class="muted">Return mileage × rate. Default rate is 55p/mile for 2026/27.</p><button data-action="saveTravel">Save travel settings</button></div><div class="card"><h3>Default market checklist</h3><p class="muted">New events copy this list. Editing an event checklist never changes this master list.</p><div id="defaultChecks">${data.settings.defaultChecklist.map((x,i)=>`<div class="row"><span>${esc(x)}</span><button data-action="removeDefault" data-i="${i}">Remove</button></div>`).join('')}</div><br><button data-action="addDefault">+ Add item</button></div><div class="card"><h3>Data</h3><p class="muted">Your account uses cloud sync and a local browser copy. Export a dated full JSON backup regularly. Export requires a successfully loaded, signed-in cloud account. It contains private records, including contacts and personal commitments.</p><button data-action="export">Prepare full backup</button><h4>MarketFinder trader history</h4><p class="muted">Export only market dates, event and venue names, payment status and recorded sales/costs. Leaves out personal commitments, organiser contacts, separate street-address fields and private notes/instructions. Event and venue names are kept as entered. This is still private business data and is not a full backup. Select it in MarketFinder → Trader workspace → Bring your Market Manager history. Nothing is sent automatically. Both exports give you a download button after the account check.</p><button data-action="exportHistory">Prepare MarketFinder history</button><p class="muted" id="mmExportStatus" role="status" aria-live="polite"></p></div>`}
function placeholder(t,s){return `<h2>${t}</h2><div class="card empty">${s}</div>`}
function bind(){let filter=document.getElementById('settingFilter');if(filter)filter.onchange=()=>{settingFilter=filter.value;render()};let search=document.getElementById('marketSearch');if(search)search.oninput=()=>{marketSearch=search.value;const pos=search.selectionStart;render();const next=document.getElementById('marketSearch');if(next){next.focus();next.setSelectionRange(pos,pos)}};let sort=document.getElementById('marketSort');if(sort)sort.onchange=()=>{marketSort=sort.value;render()};let view=document.getElementById('marketView');if(view)view.onchange=()=>{marketView=view.value;render()};document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action,b.dataset.id,b.dataset.i))}
function action(a,id,i){if(a==='importMarketCosts'){importMarketCosts();return}if(a==='dashboardFilter'){dashboardFilter=dashboardFilter===id?'':id;render();return}if(a==='editOrganiser'){openOrganiser(id);return}if(a==='importBooking'){importBooking();return}if(a==='quickResults'){quickResults(id);return}if(a==='quickPaid'){const e=data.events.find(x=>x.id===id);if(e&&!e.paid&&confirm('Mark pitch as paid?')){e.paid=true;save()}return}if(a==='saveBusiness'){data.settings.businessName=String(document.getElementById('businessName').value||'').trim();save();return}if(a==='organiserMarket'){openMarket(null,{organiserId:id});return}if(a==='bulkEvents'){openBulkDates(id);return}if(a==='toggleMarket'){marketExpanded.has(id)?marketExpanded.delete(id):marketExpanded.add(id);render();return}if(a==='favouriteMarket'){let m=market(id);if(m){m.favourite=!m.favourite;save()}return}if(a==='archiveMarket'){let m=market(id);if(m){m.archived=!m.archived;save()}return}if(a==='calView'){calendarView=id;render();return}if(a==='calDay'){calendarCursor=new Date(id+'T12:00:00');calendarView='day';render();return}if(a==='prevMonth'||a==='nextMonth'){const n=a==='prevMonth'?-1:1;calendarCursor=calendarView==='month'?new Date(calendarCursor.getFullYear(),calendarCursor.getMonth()+n,1):calShift(calendarCursor,n*(calendarView==='week'?7:1));render();return}if(a==='thisMonth'){calendarCursor=new Date();render();return}if(a==='saveTravel'){let bp=document.querySelector('[name="basePostcode"]'),mr=document.querySelector('[name="mileageRate"]');data.settings.basePostcode=(bp?.value||'PA2 8TR').trim().toUpperCase();data.settings.mileageRate=Number(mr?.value||0.55);save();return;}if(a==='addMarket')openMarket(); if(a==='editMarket')openMarket(id); if(a==='duplicateMarket'){const m=market(id);if(m)openMarket(null,{...m,id:undefined,name:'',venue:'',town:'',address:'',notes:'',honeyPermission:'Awaiting confirmation',defaultParking:'',defaultInstructions:''})} if(a==='addEvent')openEvent(null,id); if(a==='editEvent')openEvent(id); if(a==='addPersonal')openPersonal(); if(a==='removeDefault'){data.settings.defaultChecklist.splice(+i,1);save()} if(a==='addDefault'){let x=prompt('Checklist item');if(x){data.settings.defaultChecklist.push(x);save()}} if(a==='export'||a==='exportHistory'){mmRequestExport(a==='exportHistory'?'history':'full');return} if(a==='reset'&&confirm('Reset everything back to demo data?')){data=structuredClone(demo);save()}}
function field(label,name,val='',type='text'){let extra=type==='number'?' step="0.01" inputmode="decimal"':'';return `<div class="field"><label>${label}</label><input type="${type}"${extra} name="${name}" lang="en-GB" value="${esc(val??'')}"></div>`}

function importSuggestions(raw){
 const dates=new Set(),months=['january','february','march','april','may','june','july','august','september','october','november','december'];
 function add(y,m,d){const v=String(y)+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');if(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)dates.add(v)}
 for(const x of raw.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g))add(x[1],x[2],x[3]);
 for(const x of raw.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/g))add(x[3],x[2],x[1]);
 for(const x of raw.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/gi))add(x[3],months.indexOf(x[2].toLowerCase())+1,x[1]);
 const fee=raw.match(/(?:pitch|stall|trader)\s*(?:fee|cost|price)\s*[:–-]?\s*£\s*(\d+(?:\.\d{1,2})?)/i);
 return {dates:[...dates].sort(),fee:fee?.[1]||''};
}

function importDetails(raw,markets,organisers){
 const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const n=norm(raw), hits=x=>{const v=norm(x);return v.length>=5&&(' '+n+' ').includes(' '+v+' ')};
 const ranked=markets.map(m=>({m,score:(hits(m.name)?8:0)+(hits(m.venue)?5:0)+(hits(m.town)?2:0)+(hits(m.address)?5:0)})).sort((a,b)=>b.score-a.score);
 const match=ranked[0]?.score>=5&&ranked[0].score>(ranked[1]?.score||0)?ranked[0].m.id:'';
 const orgs=organisers.filter(o=>hits(o.name)||(o.email&&raw.toLowerCase().includes(o.email.toLowerCase())));
 const time=x=>{const m=String(x).match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);if(!m)return '';let h=+m[1],min=+(m[2]||0);if(m[3]){if(h<1||h>12)return '';h=h%12+(m[3].toLowerCase()==='pm'?12:0)}else if(!m[2])return '';return h<24&&min<60?String(h).padStart(2,'0')+':'+String(min).padStart(2,'0'):''};
 const t='(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?)';
 const pick=label=>{const m=raw.match(new RegExp('(?:'+label+')\\s*(?:from|by|at|:)?\\s*'+t,'i'));return m?time(m[1].trim()):''};
 const range=raw.match(new RegExp('(?:trading|market hours|open to public|opening hours)\\s*(?:hours|times|from|:)?\\s*'+t+'\\s*(?:–|—|-|to)\\s*'+t,'i'));
 const lines=raw.split(/\n+/).map(x=>x.trim()).filter(Boolean);
 return {match,organiser:orgs.length===1?orgs[0].id:'',setupFrom:pick('set[ -]?up|setup'),arrivalDeadline:pick('arrive by|arrival deadline|fully set up by'),vehicleOut:pick('vehicles? out|vehicles? removed by'),tradeStart:range?time(range[1].trim()):'',tradeFinish:range?time(range[2].trim()):'',packFinish:pick('pack[ -]?down complete|clear site by'),parking:lines.filter(x=>/\b(parking|car park|unload|loading|vehicle access)\b/i.test(x)).join('\n'),postcode:raw.match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i)?.[0]||''};
}


function tradingPackDetails(raw){
 const flat=raw.replace(/\s+/g,' '),time=v=>{const m=v?.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);return m?String(+m[1]%12+(m[3].toLowerCase()==='pm'?12:0)).padStart(2,'0')+':'+(m[2]||'00'):''};
 const t='(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm))', range=flat.match(new RegExp('market is open from '+t+'\\s*(?:until|to|–|-)\\s*'+t,'i'));
 const setup=flat.match(new RegExp('(?:building can be accessed|access to the venue) from '+t,'i')),pack=flat.match(new RegExp('(?:do not pack away until|pack down from) '+t,'i'));
 const parking=flat.match(/\bParking\s+(?:Please note[,\s]*)?([\s\S]*?)(?=Parking\s*[-–]\s*Continued|Setting Up|$)/i);
 return {setupFrom:time(setup?.[1]),tradeStart:time(range?.[1]),tradeFinish:time(range?.[2]),packStart:time(pack?.[1]),parking:parking?.[1]?.trim()||'',eventType:/\bNight Market\b/i.test(flat)?'Night Market':''};
}

function importUsefulFields(raw){
 const flat=raw.replace(/\s+/g,' '),section=(a,b)=>flat.match(new RegExp('\\b'+a+'\\b\\s*([\\s\\S]*?)(?=\\b(?:'+b+')\\b|$)','i'))?.[1]?.trim()||'';
 const venue=section('The Venue','Market Day|Parking|Setting Up'),contact=section('Contact Details','After the Market');
 const email=contact.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]||'';
 const phone=contact.match(/\b(?:07\d{3}\s?\d{6}|(?:\+44\s?7)\d{3}\s?\d{6})\b/)?.[0]||'';
 const name=contact.match(/\bT:\s*([A-Za-z][A-Za-z ]{0,40})\s+07/)?.[1]?.trim()||'';
 const address=venue.match(/^(.{1,180}?\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b)/i)?.[1]||'';
 const pitch=flat.match(/(?:allocated|provided with)\s+(?:a\s+)?(\d+\s*[x×]\s*\d+\s*ft\s+table(?:\s+and\s+chair)?)/i)?.[1]||'';
 const parts=[section('Market Day','Parking|Setting Up'),section('Setting Up','During the Market'),section('After the Market','Contact Details')].filter(Boolean);
 return {address,email,phone,name,pitch,instructions:parts.join('\n\n'),eventType:/\bNight Market\b/i.test(flat)?'Night Market':''};
}
function applyImportShared(m,o,f){
 if(!m||f.get('reuseDetails')!=='on')return;
 for(const [key,input] of [['address','newAddress'],['defaultParking','importParking'],['defaultInstructions','importInstructions']]){const v=String(f.get(input)||'').trim();if(v&&!m[key])m[key]=v}
 if(o)for(const [key,input] of [['email','importEmail'],['phone','importPhone'],['contactName','importContact']]){const v=String(f.get(input)||'').trim();if(v&&!o[key])o[key]=v}
}

function dateChoices(values=[]){return '<div id="chosenDates"></div><div class="field"><label>Choose a date</label><input id="pickDate" type="date" lang="en-GB"><button type="button" id="addPickedDate">+ Add date</button></div><input type="hidden" name="importDates" value="'+esc(values.join(', '))+'">'}
function wireDateChoices(){const f=$('#form'),hidden=f.elements.importDates,box=$('#chosenDates');const get=()=>hidden.value.split(/[\s,]+/).filter(Boolean);const draw=()=>{box.innerHTML=get().map(d=>'<button type="button" data-remove-date="'+esc(d)+'">'+esc(d.split('-').reverse().join('/'))+' ×</button>').join(' ');box.querySelectorAll('[data-remove-date]').forEach(b=>b.onclick=()=>{hidden.value=get().filter(d=>d!==b.dataset.removeDate).join(', ');draw()})};$('#addPickedDate').onclick=()=>{const d=$('#pickDate').value;if(d){hidden.value=[...new Set([...get(),d])].sort().join(', ');$('#pickDate').value='';draw()}};draw();return draw}
function openBulkDates(id){const m=market(id);if(!m)return;$('#formBody').innerHTML='<h2>Choose market dates</h2><p>Select each date and tap Add date.</p>'+dateChoices();$('#modal').showModal();wireDateChoices();$('#form').onsubmit=ev=>{ev.preventDefault();if(ev.submitter?.value==='cancel'){$('#modal').close();return}const dates=[...new Set(ev.target.elements.importDates.value.split(/[\s,]+/).filter(Boolean))],fresh=dates.filter(d=>!data.events.some(e=>e.marketId===id&&e.date===d));if(!fresh.length){alert('Choose at least one new date.');return}if(!confirm('Create '+fresh.length+' Interested event drafts?'))return;const org=organiser(m.organiserId);fresh.forEach(date=>data.events.push({id:uid('e'),marketId:id,date,status:'Interested',paid:false,pitchFee:m.typicalFee||0,parking:m.defaultParking||'',instructions:m.defaultInstructions||org?.rules||'',checklist:(data.settings.defaultChecklist||CRAIC_MASTER_CHECKLIST).map(text=>({id:uid('c'),text,done:false}))}));$('#modal').close();save()}}

function importBooking(){
 $('#formBody').innerHTML=`<h2>Import booking</h2><p class="muted">Paste an email or extract text from a PDF or image. Review everything before creating an event. Dates may include payment deadlines.</p><div class="field"><label>1. Choose PDF, Word document, email file or photo</label><input id="importFile" type="file" accept=".pdf,.docx,.txt,.eml,image/*"><button type="button" id="extractFile">Retry extraction</button><p id="importStatus" class="muted"></p></div><div class="field"><label>2. Or paste an email</label><textarea id="importText" rows="9"></textarea></div><button type="button" id="analyseImport">Extract booking details</button><div class="field"><label>Where to save</label><select name="importMode"><option value="instructions">Save trader instructions only</option><option value="booking">Create dated bookings</option></select><label>Existing event (optional)</label><select name="targetEvent"><option value="">Create new booking instead</option>${data.events.filter(e=>activeEvent(e)&&e.date>=today()).sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(e=>`<option value="${esc(e.id)}">${esc(eventDisplayName(e))} · ${esc(e.date)}</option>`).join('')}</select></div><div class="field"><label>Existing market</label><select name="importMarket"><option value="">Choose market</option>${data.markets.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(m=>`<option value="${esc(m.id)}">${esc(m.name)} · ${esc(m.town||'')}</option>`).join('')}</select></div><p class="muted">Suggested matches must be checked. If no match, enter the new location below.</p><label>New location organiser (optional)</label><select name="newOrg"><option value="">Choose existing organiser</option>${data.organisers.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select>${field('New market name (only if no existing market selected)','newMarket','')}${field('New organiser name (if needed)','newOrgName','')}${field('New venue / address','newAddress','')}${field('Organiser contact','importContact','')}${field('Organiser email','importEmail','')}${field('Organiser phone','importPhone','')}${field('Pitch / table provided','importPitch','')}${field('Event type (optional)','importType','')}<label class="check"><input type="checkbox" name="reuseDetails"> Fill missing organiser and market defaults for future bookings (existing defaults stay unchanged)</label>${dateChoices()}${field('Pitch fee per event (£)','importFee','','number')}${field('Setup from','setupFrom','','time')}${field('Arrival deadline','arrivalDeadline','','time')}${field('Vehicle out','vehicleOut','','time')}${field('Trading starts','tradeStart','','time')}${field('Trading ends','tradeFinish','','time')}${field('Pack-down starts','packStart','','time')}${field('Pack-down finish','packFinish','','time')}<div class="field"><label>Parking / loading</label><textarea name="importParking"></textarea></div><div class="field"><label>Trader instructions (review and edit)</label><textarea name="importInstructions" rows="5"></textarea></div><p class="muted">Trader instructions mode ignores extracted dates and fees. Choose a market or event above. Existing notes are retained.</p>`;
 $('#modal').showModal();const redrawDates=wireDateChoices();
 $('#analyseImport').onclick=()=>{const raw=$('#importText').value, found=importSuggestions(raw),f=$('#form').elements;f.importDates.value=found.dates.join(', ');redrawDates();f.importFee.value=found.fee;f.importInstructions.value=raw;const d=importDetails(raw,data.markets,data.organisers),p=tradingPackDetails(raw);for(const k of Object.keys(p))if(p[k])d[k]=p[k];f.importMarket.value=d.match;f.importMode.value=found.dates.length&&found.fee?'booking':'instructions';f.newOrg.value=d.organiser;const u=importUsefulFields(raw);f.newAddress.value=u.address||d.postcode;f.importContact.value=u.name;f.importEmail.value=u.email;f.importPhone.value=u.phone;f.importPitch.value=u.pitch;f.importType.value=u.eventType;f.importInstructions.value=u.instructions||raw;f.importParking.value=d.parking;for(const k of ['setupFrom','arrivalDeadline','vehicleOut','tradeStart','tradeFinish','packStart','packFinish'])f[k].value=d[k]||'';$('#importStatus').textContent='Review candidate dates, fee and instructions. Remove deadlines and unrelated text.'};
 $('#extractFile').onclick=async()=>{const file=$('#importFile').files[0],status=$('#importStatus');if(!file)return;if(file.size>15000000){status.textContent='File too large (15 MB limit).';return}status.textContent='Extracting text…';const form=$('#form'),buttons=[...form.querySelectorAll('button[type=submit],button:not([type])')].filter(b=>b.value!=='cancel');buttons.forEach(b=>b.disabled=true);$('#extractFile').disabled=true;try{let raw='';const ext=file.name.split('.').pop().toLowerCase();if(ext==='txt'||ext==='eml'){raw=await file.text()}else if(ext==='docx'){if(!window.mammoth)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js';script.onload=resolve;script.onerror=reject;document.head.appendChild(script)});raw=(await window.mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value}else if(file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf')){const pdfjs=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';const doc=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;if(doc.numPages>30)throw Error('PDF exceeds 30 pages');for(let i=1;i<=doc.numPages;i++){const p=await doc.getPage(i),t=await p.getTextContent();raw+=t.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('')+'\n'}if(!raw.trim()){if(doc.numPages>10)throw Error('Scanned PDF exceeds 10 pages');if(!window.Tesseract)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';script.onload=resolve;script.onerror=reject;document.head.appendChild(script)});const worker=await window.Tesseract.createWorker('eng');try{for(let i=1;i<=doc.numPages;i++){status.textContent='Reading scanned page '+i+' of '+doc.numPages;const p=await doc.getPage(i),viewport=p.getViewport({scale:1.8}),canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;raw+=(await worker.recognize(canvas)).data.text+'\n'}}finally{await worker.terminate()}}}else{if(!window.Tesseract)await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';script.onload=resolve;script.onerror=reject;document.head.appendChild(script)});const worker=await window.Tesseract.createWorker('eng');try{raw=(await worker.recognize(file)).data.text}finally{await worker.terminate()}}$('#importText').value=raw;$('#analyseImport').click();status.textContent='Text extracted. Check all details before saving.'}catch(e){status.textContent='Extraction failed. Paste the email text instead. '+e.message}finally{buttons.forEach(b=>b.disabled=false);const retry=form.querySelector('#extractFile');if(retry)retry.disabled=false}};
 $('#importFile').onchange=()=>$('#extractFile').click();
 $('#form').onsubmit=ev=>{ev.preventDefault();if(ev.submitter?.value==='cancel'){$('#modal').close();return}const f=new FormData(ev.target),target=data.events.find(e=>e.id===f.get('targetEvent'));if(target){const patch=Object.fromEntries(['setupFrom','arrivalDeadline','vehicleOut','tradeStart','tradeFinish','packStart','packFinish'].map(k=>[k,f.get(k)]).filter(([k,v])=>v));const append=(old,v)=>!v||String(old||'').includes(v)?old:[old,v].filter(Boolean).join('\n\n');if(!confirm('Update instructions and supplied timings for '+eventDisplayName(target)+' on '+target.date+'? Date, fee, payment and results stay unchanged.'))return;applyImportShared(market(target.marketId),organiser(market(target.marketId)?.organiserId),f);if(f.get('importPitch')&&!target.pitch)target.pitch=f.get('importPitch');if(f.get('importType')&&!target.eventType)target.eventType=f.get('importType');Object.assign(target,patch,{parking:append(target.parking,f.get('importParking')),instructions:append(target.instructions,f.get('importInstructions'))});$('#modal').close();save();return}const existing=market(f.get('importMarket'));if(existing&&f.get('importMode')==='instructions'){if(!confirm('Save reusable instructions for '+existing.name+' without creating a dated booking?'))return;const append=(old,v)=>!v||String(old||'').includes(v)?old:[old,v].filter(Boolean).join('\n\n');existing.defaultParking=append(existing.defaultParking,f.get('importParking'));existing.defaultInstructions=append(existing.defaultInstructions,f.get('importInstructions'));applyImportShared(existing,organiser(existing.organiserId),f);$('#modal').close();save();return}if(f.get('importMode')==='instructions'){alert('Choose the market or existing event to save these instructions against.');ev.target.elements.importMarket.scrollIntoView({block:'center'});ev.target.elements.importMarket.focus();return}const newName=String(f.get('newMarket')||'').trim(),newOrgName=String(f.get('newOrgName')||'').trim(),org=organiser(f.get('newOrg')),m=existing||{id:uid('m'),name:newName,organiserId:org?.id||uid('o'),address:String(f.get('newAddress')||''),typicalFee:Number(f.get('importFee')||0)},dates=[...new Set(String(f.get('importDates')||'').split(/[\s,]+/).filter(Boolean))],fee=f.get('importFee');if((!existing&&(!newName||(!org&&!newOrgName)))||!dates.length||dates.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)||fee===''||!Number.isFinite(Number(fee))||Number(fee)<0){alert('Select an existing event to update its instructions, or select a market and leave dates blank to save reusable instructions. New dated bookings require a valid date and confirmed fee.');return}const fresh=dates.filter(d=>!data.events.some(e=>e.marketId===m.id&&e.date===d));if(!fresh.length){alert('All dates already exist. Nothing changed.');return}if(!confirm('Create '+fresh.length+' Interested event(s)? '+(dates.length-fresh.length)+' existing dates skipped.'))return;if(!existing){if(!org)data.organisers.push({id:m.organiserId,name:newOrgName});data.markets.push(m)}applyImportShared(m,organiser(m.organiserId),f);fresh.forEach(date=>data.events.push({id:uid('e'),marketId:m.id,date,status:'Interested',paid:false,pitch:f.get('importPitch')||'',eventType:f.get('importType')||'',pitchFee:Number(fee),...Object.fromEntries(['setupFrom','arrivalDeadline','vehicleOut','tradeStart','tradeFinish','packStart','packFinish'].map(k=>[k,f.get(k)||''])),parking:f.get('importParking'),instructions:f.get('importInstructions'),checklist:(data.settings.defaultChecklist||CRAIC_MASTER_CHECKLIST).map(text=>({id:uid('c'),text,done:false}))}));$('#modal').close();save()};
}

function honeyPermission(e){return e.honeyPermission||market(e.marketId)?.honeyPermission||'Awaiting confirmation'}
function honeySelect(value,inherit=false){return '<div class="field"><label>Honey permission</label><select name="honeyPermission">'+(inherit?['','Allowed','Not allowed','Awaiting confirmation']:['Awaiting confirmation','Allowed','Not allowed']).map(x=>'<option value="'+x+'" '+((value|| (inherit?'':'Awaiting confirmation'))===x?'selected':'')+'>'+(x||'Use market permission')+'</option>').join('')+'</select></div>'}
function openMarket(id,draft=null){let m=draft||(id?market(id):{}), o=(m.organiserId?organiser(m.organiserId):{})||{};$('#formBody').innerHTML=`<h2>${id?'Edit':'Add'} market</h2><div class="stack">${field('Market name','name',m.name)}<div class="two">${field('Venue','venue',m.venue)}${field('Town / city','town',m.town)}</div>${field('Address / postcode','address',m.address)}<div class="two">${field('Typical frequency','frequency',m.frequency)}${field('Typical pitch fee (£)','typicalFee',m.typicalFee,'number')}</div><div class="field"><label>Indoor / outdoor</label><select name="setting">${['','Indoor','Outdoor','Mixed'].map(x=>`<option ${m.setting===x?'selected':''}>${x}</option>`).join('')}</select></div>${honeySelect(m.honeyPermission)}${field('Application URL','applicationUrl',m.applicationUrl)}<hr><h3>Organiser</h3><div class="field"><label>Reuse existing organiser</label><select id="existingOrg"><option value="">New organiser</option>${data.organisers.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(x=>`<option value="${esc(x.id)}" ${o.id===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div><p class="muted">Selecting an organiser fills their shared details. Editing these details updates that organiser for all linked markets.</p>${field('Organiser name','orgName',o.name)}<div class="two">${field('Contact name','contactName',o.contactName)}${field('Email','email',o.email,'email')}</div><div class="two">${field('Phone','phone',o.phone)}${field('Website','website',o.website)}</div>${field('Instagram','instagram',o.instagram)}${field('Facebook','facebook',o.facebook)}<div class="field"><label>Shared organiser instructions</label><textarea name="orgRules">${esc(o.rules||'')}</textarea></div><div class="field"><label>Default market parking</label><textarea name="defaultParking">${esc(m.defaultParking||'')}</textarea></div><div class="field"><label>Default market instructions</label><textarea name="defaultInstructions">${esc(m.defaultInstructions||'')}</textarea></div><div class="field"><label>Notes</label><textarea name="notes">${esc(m.notes||'')}</textarea></div>${id?'<button type="button" id="duplicateMarket">Duplicate market</button> <button type="button" class="danger" id="deleteMarket">Delete market</button>':''}</div>`;$('#modal').showModal();$('#existingOrg').onchange=()=>{o=organiser($('#existingOrg').value)||{};for(const k of ['orgName','contactName','email','phone','website','instagram','facebook','orgRules']){const key=k==='orgName'?'name':k==='orgRules'?'rules':k;$('#form').elements[k].value=o[key]||''}};$('#form').onsubmit=e=>{e.preventDefault();let f=new FormData(e.target), oid=o.id||uid('o'), mid=m.id||uid('m');let org={...o,id:oid,rules:f.get('orgRules'),name:f.get('orgName'),contactName:f.get('contactName'),email:f.get('email'),phone:f.get('phone'),website:f.get('website'),instagram:f.get('instagram'),facebook:f.get('facebook'),notes:o.notes||''};let nm={...m,id:mid,honeyPermission:f.get('honeyPermission'),defaultParking:f.get('defaultParking'),defaultInstructions:f.get('defaultInstructions'),name:f.get('name'),organiserId:oid,venue:f.get('venue'),town:f.get('town'),address:f.get('address'),frequency:f.get('frequency'),typicalFee:+f.get('typicalFee')||0,setting:f.get('setting'),applicationUrl:f.get('applicationUrl'),notes:f.get('notes')};upsert(data.organisers,org);upsert(data.markets,nm);$('#modal').close();save()};if(id)$('#duplicateMarket').onclick=()=>{const copy={...m,id:undefined,name:'',venue:'',town:'',address:'',notes:'',defaultParking:'',defaultInstructions:''};$('#modal').close();openMarket(null,copy)};if(id)$('#deleteMarket').onclick=()=>{if(confirm('Delete this market AND all its event dates?')){data.events=data.events.filter(e=>e.marketId!==id);data.markets=data.markets.filter(x=>x.id!==id);$('#modal').close();save()}}}
function upsert(arr,x){let i=arr.findIndex(y=>y.id===x.id);if(i>=0)arr[i]=x;else arr.push(x)}
function openEvent(id,marketId,draft=null){
  let e=draft||(id?data.events.find(x=>x.id===id):{marketId,status:'Interested',paid:false,checklist:(data.settings.defaultChecklist||CRAIC_MASTER_CHECKLIST).map(x=>({id:uid('c'),text:x,done:false}))});
  let m=market(e.marketId);
  if(!id&&!draft){const prev=data.events.filter(x=>x.marketId===e.marketId&&(!x.eventType||x.eventType==='Regular Market')&&['Booked','Paid','Completed'].includes(x.status)).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];const org=organiser(m?.organiserId);for(const k of ['setupFrom','arrivalDeadline','vehicleOut','tradeStart','tradeFinish','packFinish'])if(prev?.[k])e[k]=prev[k];e.parking=m?.defaultParking||prev?.parking||'';e.instructions=m?.defaultInstructions||prev?.instructions||org?.rules||'';}
  let checklist=structuredClone(e.checklist||[]);
  let expenses=Array.isArray(e.results?.expenses)?structuredClone(e.results.expenses):[];
  if(!expenses.length && Number(e.results?.otherCosts||0)>0) expenses=[{id:uid('x'),description:'Previous other event costs',amount:Number(e.results.otherCosts)}];

  function checkRow(c,i){
    return `<div class="check" data-check-row="${i}">
      <input type="checkbox" data-check="${i}" ${c.done?'checked':''}>
      <input data-text="${i}" value="${esc(c.text)}">
      <button type="button" data-rm="${i}">×</button>
    </div>`;
  }

  $('#formBody').innerHTML=`<h2>${id?'Event':'New event'} · ${esc(m?.name||'')}</h2><div class="stack">
    ${field('Date','date',e.date,'date')}${honeySelect(e.honeyPermission,true)}<p class="muted">Market default: ${esc(m?.honeyPermission||'Awaiting confirmation')}</p><h3>Trader cover</h3>${field('Assigned trader','assignedTrader',e.assignedTrader||'James')}<label class="check"><input type="checkbox" name="coverConfirmed" ${e.coverConfirmed?'checked':''}> Cover confirmed</label>${field('Stock / handover notes','coverNotes',e.coverNotes||'')}
    <div class="two"><div class="field"><label>Event type (optional)</label><select name="eventType">${['','Regular Market','Christmas Special','Summer Special','Night Market','Other'].map(x=>`<option value="${esc(x)}" ${(e.eventType||'')===x?'selected':''}>${esc(x||'Not specified')}</option>`).join('')}</select></div>${field('Special event name (optional)','eventTitle',e.eventTitle||'')}</div>
    <div class="two">
      <div class="field"><label>Status</label><select name="status">${statuses.map(x=>`<option ${e.status===x?'selected':''}>${x}</option>`).join('')}</select></div>
      ${field('Pitch fee (£)','pitchFee',e.pitchFee??m?.typicalFee,'number')}
    </div>
    <label class="check"><input type="checkbox" name="paid" ${e.paid?'checked':''}> Pitch paid</label>
    <div class="two">${field('Application deadline','applicationDeadline',e.applicationDeadline,'date')}${field('Payment deadline','paymentDeadline',e.paymentDeadline,'date')}</div>
    <h3>Times</h3>
    <div class="two">
      ${field('Setup from','setupFrom',e.setupFrom,'time')}
      ${field('Arrival deadline','arrivalDeadline',e.arrivalDeadline,'time')}
      ${field('Vehicle out by','vehicleOut',e.vehicleOut,'time')}
      ${field('Trading starts','tradeStart',e.tradeStart,'time')}
      ${field('Trading finishes','tradeFinish',e.tradeFinish,'time')}
      ${field('Pack down finishes','packFinish',e.packFinish,'time')}
    </div>
    ${field('Pitch / stall number','pitch',e.pitch)}
    <div class="field"><label>Parking / loading</label><textarea name="parking">${esc(e.parking||'')}</textarea></div>
    <div class="field"><label>Organiser instructions</label><textarea name="instructions">${esc(e.instructions||'')}</textarea></div>
    ${investmentFields(e)}<h3>Market results</h3>${field("Actual total hours including prep/travel","actualTotalHours",e.results?.totalHours??"","number")}${field("Actual product cost (£; optional; exclude payment charges)","actualProductCost",e.results?.productCost??"","number")}${field("Payment charges (£)","paymentCharges",e.results?.paymentCharges??"","number")}<button type="button" id="applyHQCost">Estimate product cost from Craic HQ</button><p id="hqCostNote" class="muted">${esc(e.results?.costSource||"Estimate assumes remaining revenue is seasoning sales; adjust for honey or other products.")}</p>
    <p class="muted">Fill this in after trading. Leave it blank beforehand.</p>
    <div class="two">${field('Total takings (£)','takings',e.results?.takings??'','number')}${field('Cash (£) - optional','cash',e.results?.cash??'','number')}</div>
    <div class="two">${field('Card (£) - optional','card',e.results?.card??'','number')}${field('Return mileage','returnMiles',e.results?.returnMiles??'','number')}</div>
    <div class="two">${field('Travel cost (£)','travelCost',e.results?.travelCost??'','number')}<div class="field"><label>Mileage calculator</label><button type="button" id="calcMileage">Calculate from return miles</button><div class="muted">${esc(data.settings.basePostcode)} · ${money(data.settings.mileageRate)}/mile</div></div></div>
    <div class="field"><label>Event expenses</label><div id="expenses"></div><div class="two"><input id="expenseDesc" placeholder="e.g. Curry / networking"><input id="expenseAmount" type="number" step="0.01" inputmode="decimal" placeholder="£"></div><button type="button" id="addExpense">+ Add expense</button><p class="muted">Parking, networking food, one-off supplies etc. Mileage stays separate.</p></div>
    <div class="two"><div class="field"><label>Footfall</label><select name="footfall">${['','Poor','Average','Busy'].map(x=>`<option ${e.results?.footfall===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="field"><label>Weather</label><select name="weather">${['','Poor','OK','Good'].map(x=>`<option ${e.results?.weather===x?'selected':''}>${x}</option>`).join('')}</select></div></div>
    <div class="field"><label>Blend pouches sold (optional, makes stock forecasts smarter)</label><div class="blend-sales">${CRAIC_BLENDS.map(x=>`<div class="field"><label>${esc(x)}</label><input type="number" min="0" step="1" inputmode="numeric" name="blend_${esc(x)}" value="${esc(blendSalesFromEvent(e)[x]??'')}"></div>`).join('')}</div></div>
    <div class="field"><label>Products sold (optional)</label><p class="muted">Track honey, gift sets or any product. Leave blank if you aren't counting individual items. Existing blend tracking stays separate.</p><div id="productSales"></div><button type="button" id="addProductSale">+ Add product sold</button></div>
    ${experienceFields(e)}<div class="field"><label>Would you book again?</label><select name="bookAgain">${['','Yes','Maybe','No'].map(x=>`<option ${e.results?.bookAgain===x?'selected':''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label>Result notes / context</label><textarea name="resultNotes">${esc(e.results?.notes||'')}</textarea></div>
    ${e.results&&e.results.takings!==''&&e.results.takings!=null?`<div class="result-grid"><div class="metric"><span class="muted">Net after event costs</span><b>${money(eventNet(e))}</b></div><div class="metric"><span class="muted">Trading hours</span><b>${hoursBetween(e.tradeStart,e.tradeFinish).toFixed(1)}</b></div><div class="metric"><span class="muted">Net / hour</span><b>${money(eventHourly(e))}</b></div></div>`:''}
    <h3>Event checklist</h3>
    <div id="checks">${checklist.map(checkRow).join('')}</div>
    <button type="button" id="addCheck">+ Add checklist item</button>
    ${id?'<button type="button" id="duplicateEvent">Duplicate event</button> <button type="button" class="danger" id="deleteEvent">Delete event</button>':''}
  </div>`;

  $('#modal').showModal();
  $('#investmentCheck').onclick=()=>assessInvestment(e);
  let hqCostSource=e.results?.costSource||'';
  document.querySelector('[name="actualProductCost"]').oninput=()=>{hqCostSource='Manual cost';$('#hqCostNote').textContent=hqCostSource};
  $('#applyHQCost').onclick=()=>{const rev=Number(document.querySelector('[name="takings"]').value);const temp={...e,results:{...e.results,blendSales:Object.fromEntries(CRAIC_BLENDS.map(x=>[x,Number(document.querySelector('[name="blend_'+x+'"]').value||0)]))}};const estimate=importedCostEstimate(temp,rev);if(!estimate||!document.querySelector('[name="takings"]').value.trim()||!Number.isFinite(rev)||rev<0)return alert('Import costs in Settings and enter takings first.');document.querySelector('[name="actualProductCost"]').value=estimate.cost.toFixed(2);hqCostSource='Estimated from Craic HQ '+estimate.date+' — '+estimate.method;$('#hqCostNote').textContent=hqCostSource;};

  function renderExpenses(){
    let box=$('#expenses'); if(!box)return;
    box.innerHTML=expenses.length?expenses.map((x,i)=>`<div class="row"><span>${esc(x.description)} · ${money(x.amount)}</span><button type="button" data-exp-rm="${i}">Remove</button></div>`).join(''):'<div class="muted">No extra expenses.</div>';
    box.querySelectorAll('[data-exp-rm]').forEach(b=>b.onclick=()=>{expenses.splice(+b.dataset.expRm,1);renderExpenses()});
  }
  let productSales=Array.isArray(e.results?.productSales)?structuredClone(e.results.productSales):[];
  function syncProductSales(){
    document.querySelectorAll('[data-product-row]').forEach((row,i)=>{
      if(productSales[i]){
        productSales[i].name=row.querySelector('[data-product-name]').value;
        productSales[i].quantity=row.querySelector('[data-product-qty]').value;
      }
    });
  }
  function renderProductSales(){
    const box=$('#productSales');
    box.innerHTML=productSales.length?productSales.map((p,i)=>`<div class="row" data-product-row="${i}"><input data-product-name aria-label="Product name" placeholder="e.g. Honey 340g" value="${esc(p.name||'')}"><input data-product-qty aria-label="Quantity sold" type="number" min="0" step="1" inputmode="numeric" placeholder="Qty" value="${esc(p.quantity??'')}" style="max-width:90px"><button type="button" data-product-rm="${i}">Remove</button></div>`).join(''):'<p class="muted">No products added. Optional.</p>';
    box.querySelectorAll('[data-product-rm]').forEach(b=>b.onclick=()=>{syncProductSales();productSales.splice(Number(b.dataset.productRm),1);renderProductSales()});
  }
  renderProductSales();
  $('#addProductSale').onclick=()=>{syncProductSales();productSales.push({name:'',quantity:''});renderProductSales()};
  renderExpenses();
  $('#addExpense').onclick=()=>{
    let d=$('#expenseDesc').value.trim(), a=Number($('#expenseAmount').value);
    if(!d || !(a>0))return;
    expenses.push({id:uid('x'),description:d,amount:a});
    $('#expenseDesc').value=''; $('#expenseAmount').value=''; renderExpenses();
  };
  $('#calcMileage').onclick=()=>{
    let miles=Number(document.querySelector('[name="returnMiles"]').value||0);
    document.querySelector('[name="travelCost"]').value=(miles*Number(data.settings.mileageRate||0.55)).toFixed(2);
  };

  function syncChecklistFromDom(){
    document.querySelectorAll('[data-text]').forEach(inp=>{
      let i=+inp.dataset.text;
      if(checklist[i]){
        checklist[i].text=inp.value;
        let cb=document.querySelector(`[data-check="${i}"]`);
        checklist[i].done=!!cb?.checked;
      }
    });
  }

  function renderChecklist(){
    $('#checks').innerHTML=checklist.map(checkRow).join('');
    bindChecklist();
  }

  function bindChecklist(){
    document.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{
      syncChecklistFromDom();
      checklist.splice(+b.dataset.rm,1);
      renderChecklist();
    });
  }

  bindChecklist();

  $('#addCheck').onclick=()=>{
    syncChecklistFromDom();
    let x=prompt('Checklist item');
    if(x && x.trim()){
      checklist.push({id:uid('c'),text:x.trim(),done:false});
      renderChecklist();
    }
  };

  $('#form').onsubmit=ev=>{
    ev.preventDefault();
    syncChecklistFromDom();
    syncProductSales();
    productSales=productSales.filter(p=>p.name.trim() && p.quantity!=='' && Number(p.quantity)>=0).map(p=>({name:p.name.trim(),quantity:Number(p.quantity)}));
    let f=new FormData(ev.target), ne={
      ...e,id:e.id||uid('e'),marketId:e.marketId,date:f.get('date'),eventType:f.get('eventType'),eventTitle:String(f.get('eventTitle')||'').trim(),status:f.get('status'),
      pitchFee:+f.get('pitchFee')||0,paid:f.get('paid')==='on',honeyPermission:f.get('honeyPermission'),assignedTrader:String(f.get('assignedTrader')||'James').trim()||'James',coverConfirmed:f.get('coverConfirmed')==='on',coverNotes:f.get('coverNotes')||'',
      applicationDeadline:f.get('applicationDeadline'),paymentDeadline:f.get('paymentDeadline'),
      setupFrom:f.get('setupFrom'),arrivalDeadline:f.get('arrivalDeadline'),vehicleOut:f.get('vehicleOut'),
      tradeStart:f.get('tradeStart'),tradeFinish:f.get('tradeFinish'),packStart:e.packStart||'',
      packFinish:f.get('packFinish'),pitch:f.get('pitch'),parking:f.get('parking'),
      instructions:f.get('instructions'),notes:e.notes||'',checklist,
      investment:{revenue:f.get('investRevenue'),miles:f.get('investMiles'),extras:f.get('investExtras'),hours:f.get('investHours'),margin:f.get('investMargin'),target:f.get('investTarget')},
      results:{...e.results,totalHours:f.get('actualTotalHours'),productCost:f.get('actualProductCost'),paymentCharges:f.get('paymentCharges'),costSource:hqCostSource,takings:f.get('takings'),cash:f.get('cash'),card:f.get('card'),returnMiles:f.get('returnMiles'),travelCost:f.get('travelCost'),expenses,otherCosts:expenses.reduce((a,x)=>a+Number(x.amount||0),0),footfall:f.get('footfall'),weather:f.get('weather'),blendSales:Object.fromEntries(CRAIC_BLENDS.map(x=>[x,Number(f.get('blend_'+x)||0)])),productSales,customerFit:f.get('customerFit'),traderExperience:f.get('traderExperience'),bookAgain:f.get('bookAgain'),notes:f.get('resultNotes')}
    };
    upsert(data.events,ne);
    $('#modal').close();
    save();
  };

  if(id)$('#duplicateEvent').onclick=()=>{
    const copy=structuredClone(e);
    delete copy.id;
    copy.date='';
    copy.status='Booked';
    copy.paid=false;
    copy.applicationDeadline='';
    copy.paymentDeadline='';
    copy.results={};delete copy.investment;copy.assignedTrader='James';copy.coverConfirmed=false;copy.coverNotes='';
    copy.checklist=(copy.checklist||[]).map(c=>({...c,id:uid('c'),done:false}));
    $('#modal').close();
    openEvent(null,copy.marketId,copy);
  };

  if(id)$('#deleteEvent').onclick=()=>{
    if(confirm('Delete this event?')){
      data.events=data.events.filter(x=>x.id!==id);
      $('#modal').close();
      save();
    }
  };
}
function openEventObject(obj,id){let idx=data.events.findIndex(x=>x.id===obj.id); if(idx>=0)data.events[idx]=obj; else if(id){} openEvent(id||null,obj.marketId)}
function openPersonal(){$('#formBody').innerHTML='<h2>Personal commitment</h2>'+field('What is it?','title')+field('Start date','date',today(),'date')+field('End date (optional, inclusive)','endDate','','date')+field('Start time (optional)','startTime','','time')+field('Finish time (optional)','endTime','','time')+'<p class="muted">Leave both times blank for an all-day commitment. For multiple days, times apply to the first and last day.</p>';$('#modal').showModal();$('#form').onsubmit=ev=>{ev.preventDefault();if(ev.submitter?.value==='cancel'){$('#modal').close();return}const f=new FormData(ev.target),title=String(f.get('title')||'').trim(),date=f.get('date');if(!title||!date){alert('Enter a title and choose a date.');return}const endDate=String(f.get('endDate')||date);if(endDate<date){alert('End date must be on or after the start date.');return}const startTime=String(f.get('startTime')||''),endTime=String(f.get('endTime')||'');if(Boolean(startTime)!==Boolean(endTime)){alert('Enter both times or leave both blank for all day.');return}if(date===endDate&&startTime&&endTime<=startTime){alert('Finish time must be after start time. For overnight commitments choose the next end date.');return}data.personal.push({id:uid('p'),title,date,endDate,startTime,endTime});$('#modal').close();save()}}
async function startMarketManager(){
  const { data: { user } } = await supabaseClient.auth.getUser();
  if(!user){showMarketLogin();return;}
  const result=await loadFromCloud();
  if(result==="error"){
    document.getElementById("app").innerHTML='<div class="card"><h2>Cloud connection failed</h2><p>Market Manager could not read/write Supabase. Check the market_manager_data permissions.</p></div>';
    return;
  }
  render();
}
startMarketManager();
