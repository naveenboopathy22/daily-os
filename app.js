
'use strict';
/* ============ storage ============ */
const KEY = 'dailyos.v1';
const GUEST_IMPORT='dailyos.guestImport';
let S = load();
// Signed-in data is remembered on the device (localStorage). Without an account it lives only
// for this visit (sessionStorage), so opening the link again starts fresh.
function load(){
  try{
    const raw=localStorage.getItem(KEY);
    if(raw){
      const d=JSON.parse(raw);
      if(d && d._uid) return d;
      // saved before accounts were required: keep a copy to offer on first sign-in
      if(d && d.setupDone && !localStorage.getItem(GUEST_IMPORT)) localStorage.setItem(GUEST_IMPORT, raw);
      localStorage.removeItem(KEY);
    }
    const ss=sessionStorage.getItem(KEY); if(ss) return JSON.parse(ss);
  }catch(e){}
  return null;
}
function persist(){
  const j=JSON.stringify(S);
  if(S._uid){ localStorage.setItem(KEY,j); try{ sessionStorage.removeItem(KEY); }catch(e){} }
  else { sessionStorage.setItem(KEY,j); try{ localStorage.removeItem(KEY); }catch(e){} }
}
function takeGuestImport(){ try{ const r=localStorage.getItem(GUEST_IMPORT); localStorage.removeItem(GUEST_IMPORT); return r?JSON.parse(r):null; }catch(e){ return null; } }
function hasGuestImport(){ try{ return !!localStorage.getItem(GUEST_IMPORT); }catch(e){ return false; } }
function save(){ try{ persist(); }catch(e){ toast('Could not save — storage full?'); } try{ markDirty(); }catch(e){} }
function fresh(){
  return {
    v:1, setupDone:false, welcomeSeen:false,
    profile:{
      name:'', age:'', sex:'male', heightCm:'', weightKg:'', activity:'1.375', steps:'3-7k',
      wake:'06:30', sleep:'23:00', workStart:'09:30', workEnd:'18:30', workDays:[1,2,3,4,5],
      goals:{cyber:true, gym:true, food:true, money:true},
      career:'', checkpoints:[], cyberLevel:'beginner', trainDays:4, trainPlace:'gym', gymTime:'07:00',
      studyTime:'19:30', studyMins:45, bodyGoal:'recomp',
      diet:'nonveg', avoid:'',
      salary:'', bills:'', savingsTarget:'', currency:'INR', alsoCur:'', fxRate:'',
      briefMorning:'06:45', briefNight:'21:30'
    },
    ntfy:{ server:'https://ntfy.sh', topic: 'dailyos-' + rand(10) },
    days:{}, xp:0, streak:0, best:0, lastStreakDate:null,
    cyberDone:0, reminders:[], scheduled:{}
  };
}
if(!S) S = fresh();

/* ============ helpers ============ */
function rand(n){ const c='abcdefghijkmnpqrstuvwxyz23456789'; let s=''; const a=new Uint32Array(n); crypto.getRandomValues(a); for(const x of a) s+=c[x%c.length]; return s; }
function esc(s){ return String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function pad(n){ return String(n).padStart(2,'0'); }
function dkey(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function addDays(d,n){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
function today(){ return new Date(); }
function parseKey(k){ const [y,m,d]=k.split('-').map(Number); return new Date(y,m-1,d); }
function atTime(d, hhmm){ const [h,m]=hhmm.split(':').map(Number); const x=new Date(d); x.setHours(h,m,0,0); return x; }
function minus(hhmm, mins){ const [h,m]=hhmm.split(':').map(Number); let t=h*60+m-mins; t=(t+1440)%1440; return pad(Math.floor(t/60))+':'+pad(t%60); }
function fmt12(hhmm){ const [h,m]=hhmm.split(':').map(Number); const ap=h>=12?'pm':'am'; const hh=h%12||12; return hh+(m?':'+pad(m):'')+ap; }
const CURRENCIES=[['INR','₹','Indian Rupee'],['USD','$','US Dollar'],['EUR','€','Euro'],['GBP','£','British Pound'],['AED','AED','UAE Dirham'],['SAR','SAR','Saudi Riyal'],['QAR','QAR','Qatari Riyal'],['KWD','KWD','Kuwaiti Dinar'],['OMR','OMR','Omani Rial'],['BHD','BHD','Bahraini Dinar'],['SGD','S$','Singapore Dollar'],['MYR','RM','Malaysian Ringgit'],['AUD','A$','Australian Dollar'],['CAD','C$','Canadian Dollar'],['NZD','NZ$','New Zealand Dollar'],['JPY','¥','Japanese Yen'],['CHF','CHF','Swiss Franc'],['LKR','Rs','Sri Lankan Rupee']];
function curCode(){ return (S&&S.profile&&S.profile.currency)||'INR'; }
function sym(code=curCode()){ const c=CURRENCIES.find(x=>x[0]===code); return c?c[1]:code; }
function fmtCur(n, code){
  n=Number(n)||0; const big=Math.abs(n)>=100||code==='JPY';
  try{ return new Intl.NumberFormat(code==='INR'?'en-IN':'en-US',{style:'currency',currency:code,maximumFractionDigits:big?0:2,minimumFractionDigits:0}).format(n); }
  catch(e){ return sym(code)+' '+Math.round(n).toLocaleString('en-US'); }
}
function cur(n){ return fmtCur(n, curCode()); }
function curAlso(n){ const p=S.profile, r=num(p.fxRate); if(!p.alsoCur||p.alsoCur===curCode()||!r) return ''; return ' <span class="muted small">≈ '+fmtCur(n*r,p.alsoCur)+'</span>'; }
function curOptions(sel, withNone){ return (withNone?'<option value="">None</option>':'')+CURRENCIES.map(([c,sy,n])=>`<option value="${c}" ${sel===c?'selected':''}>${n} (${sy})</option>`).join(''); }
function currencyFields(p){
  return `<label>Currency you earn in</label><select name="currency">${curOptions(p.currency||'INR')}</select>
    <div class="grid2"><div><label>Also show in (optional)</label><select name="alsoCur">${curOptions(p.alsoCur||'',true)}</select></div>
    ${field('Exchange rate','fxRate',p.fxRate,'number','inputmode="decimal" step="any" placeholder="e.g. 22.7"')}</div>
    <p class="small muted">Earn abroad but think in rupees? Example: you earn AED and want ₹ shown too. 1 AED ≈ ₹22.7, so type 22.7. Update the rate now and then.</p>`;
}
function num(v){ const n=parseFloat(v); return isNaN(n)?0:n; }
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const DOWFULL=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function day(k){ if(!S.days[k]) S.days[k]={tasks:{}, food:[], spend:[], checkin:null}; return S.days[k]; }
let toastT;
function toast(msg){ const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove('show'),1800); }

/* ============ knowledge: cybersec roadmap ============ */
const ROADMAP = [
  {phase:'Foundations', t:'How the internet works: OSI & TCP/IP models'},
  {phase:'Foundations', t:'IP addresses, subnets & CIDR'},
  {phase:'Foundations', t:'Ports & protocols: DNS, HTTP(S), SSH, FTP'},
  {phase:'Foundations', t:'Linux basics: files, navigation, terminal'},
  {phase:'Foundations', t:'Linux permissions, users & processes'},
  {phase:'Foundations', t:'Bash scripting basics'},
  {phase:'Foundations', t:'Windows basics: CMD, PowerShell, users'},
  {phase:'Security basics', t:'CIA triad, threats & attack types'},
  {phase:'Security basics', t:'TryHackMe: Pre Security path (free rooms)'},
  {phase:'Security basics', t:'Wireshark: capture & read traffic'},
  {phase:'Security basics', t:'Nmap: scanning basics'},
  {phase:'Security basics', t:'Web basics: HTTP, cookies, OWASP Top 10'},
  {phase:'Security basics', t:'Cryptography: hashing vs encryption'},
  {phase:'Hands-on', t:'OverTheWire Bandit: levels 0–10'},
  {phase:'Hands-on', t:'OverTheWire Bandit: levels 11–20'},
  {phase:'Hands-on', t:'PortSwigger Academy: SQL injection labs'},
  {phase:'Hands-on', t:'PortSwigger Academy: XSS labs'},
  {phase:'Hands-on', t:'Python for security scripts'},
  {phase:'Hands-on', t:'Build a homelab: Kali + a target VM'},
  {phase:'Hands-on', t:'picoCTF: solve 10 practice challenges'},
  {phase:'Career', t:'Pick a track: SOC analyst or pentester'},
  {phase:'Career', t:'Security+ syllabus: work through domain by domain'},
  {phase:'Career', t:'Write up 3 projects on GitHub / a blog'},
  {phase:'Career', t:'Apply: resume + 5 applications'}
];
function currentCheckpoint(){ return ROADMAP[Math.min(S.cyberDone, ROADMAP.length-1)]; }

/* ============ knowledge: workouts ============ */
const TRAIN_DOW = {2:[2,5],3:[1,3,5],4:[1,2,4,5],5:[1,2,3,4,5],6:[1,2,3,4,5,6]};
const SPLITS = {2:['Full body A','Full body B'],3:['Push','Pull','Legs'],4:['Upper','Lower','Upper','Lower'],5:['Push','Pull','Legs','Upper','Lower'],6:['Push','Pull','Legs','Push','Pull','Legs']};
const EX = {
  gym:{
    'Push':['Bench press 4×8','Overhead press 3×10','Incline DB press 3×10','Lateral raises 3×15','Triceps pushdown 3×12'],
    'Pull':['Deadlift 3×5','Lat pulldown / pull-ups 4×8','Barbell row 3×10','Face pulls 3×15','Biceps curl 3×12'],
    'Legs':['Squat 4×8','Romanian deadlift 3×10','Leg press 3×12','Leg curl 3×12','Calf raises 4×15'],
    'Upper':['Bench press 4×6','Barbell row 4×8','Overhead press 3×8','Pull-ups 3×max','Curls + pushdowns 3×12'],
    'Lower':['Squat 4×6','Romanian deadlift 3×8','Walking lunges 3×10/leg','Leg curl 3×12','Calf raises 4×15'],
    'Full body A':['Squat 3×8','Bench press 3×8','Barbell row 3×10','Plank 3×45s'],
    'Full body B':['Deadlift 3×5','Overhead press 3×8','Pull-ups 3×max','Lunges 3×10/leg']
  },
  home:{
    'Push':['Push-ups 4×max','Pike push-ups 3×10','Diamond push-ups 3×10','Chair dips 3×12'],
    'Pull':['Pull-ups / door rows 4×8','Backpack rows 3×12','Superman holds 3×20s','Towel curls 3×12'],
    'Legs':['Squats 4×20','Bulgarian split squats 3×12','Glute bridges 3×15','Wall sit 3×45s','Calf raises 4×20'],
    'Upper':['Push-ups 4×max','Door rows 4×10','Pike push-ups 3×10','Chair dips 3×12'],
    'Lower':['Bulgarian split squats 4×12','Glute bridges 3×15','Reverse lunges 3×12','Calf raises 4×20'],
    'Full body A':['Squats 3×20','Push-ups 3×max','Backpack rows 3×12','Plank 3×45s'],
    'Full body B':['Lunges 3×12','Pike push-ups 3×10','Door rows 3×10','Glute bridges 3×15']
  }
};
function workoutFor(d){
  const p=S.profile; if(!p.goals.gym) return null;
  const n=Number(p.trainDays)||4, dows=TRAIN_DOW[n]||TRAIN_DOW[4];
  const i=dows.indexOf(d.getDay()); if(i<0) return null;
  const name=(SPLITS[n]||SPLITS[4])[i];
  return {name, ex:(EX[p.trainPlace]||EX.gym)[name]};
}

/* ============ knowledge: food ============ */
// Per 100 g (or 100 ml): kcal, protein, carbs, fat. Typical cooked/home values (approximate).
// [keywords, kcal, p, c, f, serving grams, serving label, unit]
const FOOD = [
  [['roti','chapati','chapathi','phulka'],300,10,50,7,40,'roti'],
  [['paratha'],300,6,40,13,80,'paratha'],
  [['rice','chawal'],130,2.7,28,0.3,150,'cup cooked rice'],
  [['raw rice','uncooked rice'],360,7,79,0.6,75,'raw rice'],
  [['brown rice'],112,2.3,24,0.8,150,'cup brown rice'],
  [['biryani','chicken biryani'],180,8,22,6,300,'plate biryani'],
  [['veg biryani','pulao'],150,3.5,24,4.5,300,'plate veg biryani'],
  [['dal','daal'],116,7,17,2.5,150,'bowl dal'],
  [['sambar','sambhar'],60,3,8,2,150,'bowl sambar'],
  [['rajma'],140,7,18,4.5,150,'bowl rajma'],
  [['chole','chana','chickpea','chickpeas'],160,7,20,6,150,'bowl chole'],
  [['paneer'],265,18,1.2,20.8,100,'paneer'],
  [['tofu'],145,15,3,8,100,'tofu'],
  [['soya','soy chunks','soya chunks'],345,52,33,0.5,50,'soya chunks (dry)'],
  [['sprouts'],30,3,6,0.2,100,'sprouts'],
  [['curd','dahi','yogurt','yoghurt'],61,3.5,4.7,3.3,150,'bowl curd'],
  [['greek yogurt','greek yoghurt','hung curd'],59,10,3.6,0.4,100,'greek yogurt'],
  [['milk'],58,3.1,4.8,3,250,'glass milk','ml'],
  [['whey','protein shake','protein powder'],400,80,8,6,30,'scoop whey'],
  [['oats','oatmeal'],389,17,66,7,40,'oats (dry)'],
  [['poha'],130,2.5,23,3,200,'plate poha'],
  [['upma'],140,3.5,20,5,200,'plate upma'],
  [['idli'],130,4,27,0.4,40,'idli'],
  [['dosa'],168,3.9,29,3.7,80,'dosa'],
  [['bread','toast'],265,9,49,3.2,30,'slice bread'],
  [['peanut butter'],588,25,20,50,16,'tbsp peanut butter'],
  [['peanuts','groundnut','groundnuts'],567,26,16,49,30,'peanuts'],
  [['almonds','almond','badam'],579,21,22,50,12,'almonds (10)'],
  [['banana'],89,1.1,23,0.3,120,'banana'],
  [['apple'],52,0.3,14,0.2,180,'apple'],
  [['fruit','fruits','orange','papaya','guava','watermelon'],50,0.8,12,0.3,150,'fruit'],
  [['potato','aloo'],87,1.9,20,0.1,150,'potato'],
  [['sweet potato'],86,1.6,20,0.1,150,'sweet potato'],
  [['salad','cucumber'],20,1,4,0.2,150,'bowl salad'],
  [['sabzi','sabji','vegetables','veggies','bhindi','palak'],90,2.5,9,5,150,'bowl sabzi'],
  [['tea','chai'],40,1.2,6,1.2,150,'cup tea','ml'],
  [['coffee'],50,2,6,2,150,'cup coffee','ml'],
  [['egg','eggs','boiled egg','boiled eggs','omelette','omelet','egg bhurji'],143,12.6,0.7,9.5,50,'egg'],
  [['egg white','egg whites'],52,11,0.7,0.2,33,'egg white'],
  [['chicken'],190,26,0,9,100,'chicken'],
  [['chicken breast'],165,31,0,3.6,100,'chicken breast'],
  [['chicken curry','butter chicken'],150,14,4,8.5,200,'bowl chicken curry'],
  [['fish'],150,22,0,6,100,'fish'],
  [['fish curry'],120,12,4,6,200,'bowl fish curry'],
  [['mutton','lamb','goat'],250,25,0,16,100,'mutton'],
  [['prawn','prawns','shrimp'],100,24,0.2,0.3,100,'prawns'],
  [['egg curry'],150,8,5,11,200,'bowl egg curry'],
  [['samosa'],300,5,32,17,85,'samosa'],
  [['maggi','noodles'],440,9,62,17,70,'pack noodles'],
  [['pizza'],266,11,33,10,110,'slice pizza'],
  [['burger'],250,13,30,10,160,'burger'],
  [['biscuit','biscuits','cookies','cookie'],480,7,70,20,10,'biscuit'],
  [['sweet','sweets','laddu','gulab jamun','dessert','halwa'],400,6,55,18,45,'sweet'],
  [['sugar'],400,0,100,0,5,'tsp sugar'],
  [['ghee','butter','oil'],900,0,0,100,5,'tsp ghee/oil']
];
const WORDNUM={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,half:0.5};
function r1(x){ return Math.round(x*10)/10; }
function parseFood(text){
  const parts=text.toLowerCase().split(/,|\+|\band\b|\bwith\b|&|\n/).map(s=>s.trim()).filter(Boolean);
  const items=[], unknown=[];
  for(const part of parts){
    const manual=part.match(/(\d+)\s*kcal/);
    if(manual){
      const g=(re)=>{ const m=part.match(re); return m?+m[1]:0; };
      items.push({label:part, kcal:+manual[1], p:g(/(\d+)\s*g?\s*(p|protein)\b/), c:g(/(\d+)\s*g?\s*(c|carbs?)\b/), f:g(/(\d+)\s*g?\s*(f|fat)\b/)});
      continue;
    }
    let best=null;
    for(const f of FOOD){ for(const k of f[0]){ if(new RegExp('\\b'+k+'\\b').test(part) && (!best || k.length>best.k.length)) best={f,k}; } }
    if(!best){ unknown.push(part); continue; }
    const [,kcal,p,c,fat,serv,lbl,unit]=best.f;
    let grams, label;
    const gm=part.match(/(\d+(?:\.\d+)?)\s*(g|gm|gms|gram|grams|ml|kg)\b/);
    if(gm){ grams=+gm[1]*(gm[2]==='kg'?1000:1); label=Math.round(grams)+(unit==='ml'?'ml ':'g ')+lbl.replace(/^(cup|bowl|plate|glass|slice|scoop|tbsp|tsp|pack) /,''); }
    else{
      let q=1; const n=part.match(/(\d+(?:\.\d+)?)/);
      if(n) q=+n[1]; else { for(const w in WORDNUM){ if(new RegExp('\\b'+w+'\\b').test(part)){ q=WORDNUM[w]; break; } } }
      if(q>=20){ grams=q; label=Math.round(q)+'g '+lbl; }   // "150 chicken" -> assume grams
      else { grams=q*serv; label=(q!==1?q+' × ':'')+lbl+' ('+Math.round(grams)+(unit==='ml'?'ml':'g')+')'; }
    }
    const m=grams/100;
    items.push({label, kcal:Math.round(kcal*m), p:r1(p*m), c:r1(c*m), f:r1(fat*m)});
  }
  return {items, unknown};
}
function sumFood(list){ return list.reduce((a,x)=>({k:a.k+(x.kcal||0),p:a.p+(x.p||0),c:a.c+(x.c||0),f:a.f+(x.f||0)}),{k:0,p:0,c:0,f:0}); }
// Donut chart of where calories come from: protein & carbs 4 kcal/g, fat 9 kcal/g
function macroDonut(t, size=132){
  const parts=[['Protein',t.p*4,t.p,'var(--m-p)'],['Carbs',t.c*4,t.c,'var(--m-c)'],['Fat',t.f*9,t.f,'var(--m-f)']];
  const total=parts.reduce((a,x)=>a+x[1],0);
  const R=52, C=2*Math.PI*R; let off=0;
  const rings = total>0 ? parts.map(([n,kc,,col])=>{ const len=kc/total*C; const s=`<circle cx="66" cy="66" r="${R}" fill="none" stroke="${col}" stroke-width="20" stroke-dasharray="${len} ${C-len}" stroke-dashoffset="${-off}" transform="rotate(-90 66 66)"/>`; off+=len; return s; }).join('')
    : `<circle cx="66" cy="66" r="${R}" fill="none" stroke="var(--line)" stroke-width="20"/>`;
  const legend=parts.map(([n,kc,g,col])=>`<div class="lg"><i style="background:${col}"></i><span>${n}</span><b>${Math.round(g)} g</b><span class="muted">${total?Math.round(kc/total*100):0}%</span></div>`).join('');
  return `<div class="donut"><svg viewBox="0 0 132 132" width="${size}" height="${size}" role="img" aria-label="Calories by macro">${rings}<text x="66" y="64" text-anchor="middle" font-size="22" font-weight="700" fill="var(--ink)" style="font-family:var(--sf-rounded)">${Math.round(t.k)}</text><text x="66" y="82" text-anchor="middle" font-size="11" fill="var(--muted)">kcal</text></svg><div class="legend">${legend}</div></div>`;
}
const STEPS=[['lt3k','Under 3,000','Mostly sitting',1.2],['3-7k','3,000 – 7,000','Some walking',1.375],['7-10k','7,000 – 10,000','On my feet a lot',1.55],['10-15k','10,000 – 15,000','Very active',1.725],['15k+','15,000+','Athlete-level',1.9]];
const DIETS=[
  ['vegan','Vegan','Plants only. No meat, fish, eggs or dairy.',[]],
  ['vegetarian','Vegetarian','No meat or fish. Dairy is fine.',['dairy']],
  ['ovo','Ovo-vegetarian','Eggs and plants. No meat, fish or dairy.',['egg']],
  ['eggetarian','Veg + eggs','Vegetarian plus eggs and dairy.',['dairy','egg']],
  ['pescatarian','Pescatarian','Fish and plants, plus eggs and dairy. No meat.',['dairy','egg','fish']],
  ['carnitarian','Carnitarian','Meat, eggs and dairy, but no fish or seafood.',['dairy','egg','meat']],
  ['nonveg','Everything','Meat, fish, eggs, dairy and plants.',['dairy','egg','fish','meat']]
];
const MEAL_LIST=[
  ['Chana masala + rice',[]],['Tofu stir-fry + roti',[]],['Rajma chawal + salad',[]],['Soya chunk curry + rice',[]],
  ['Oats + soy milk + banana + peanut butter',[]],['Sprouts chaat + lemon',[]],['Dal tadka + rice + salad',[]],['Besan chilla + mint chutney',[]],
  ['Paneer bhurji + 2 roti',['dairy']],['Dal + rice + curd',['dairy']],['Greek yogurt + berries + nuts',['dairy']],['Palak paneer + roti',['dairy']],
  ['4-egg omelette + toast',['egg']],['Egg bhurji + roti',['egg']],['Boiled eggs + banana',['egg']],['Egg curry + rice',['egg']],
  ['Fish curry + rice',['fish']],['Grilled fish + salad + roti',['fish']],['Prawn stir-fry + rice',['fish']],['Tuna salad wrap',['fish']],
  ['Chicken curry + rice',['meat']],['Grilled chicken + 2 roti + salad',['meat']],['Chicken rice bowl + curd',['meat','dairy']],['Mutton keema + roti',['meat']]
];
function dietOf(p){ const m={v:'vegetarian',egg:'eggetarian'}; const id=m[p.diet]||p.diet; return DIETS.find(d=>d[0]===id)||DIETS[6]; }
function stepsFactor(p){ const st=STEPS.find(x=>x[0]===p.steps); if(st) return st[3]; return num(p.activity)||1.375; }
const CAREER_SUGGEST=['Study 45 min','Do one practice lab','Read 10 pages','Watch one lesson + take notes','Build for 30 min','Apply to 1 job','Share progress online','Review yesterday\'s notes'];
function isCyber(p){ return /cyber|security|infosec|pentest|ethical hack|\bsoc\b|red team|blue team/i.test(p.career||''); }
function mealIdeas(){
  const p=S.profile, ok=dietOf(p)[3]; let list=MEAL_LIST.filter(([,tags])=>tags.every(t=>ok.includes(t))).map(m=>m[0]);
  const avoid=(p.avoid||'').toLowerCase().split(/[,\s]+/).filter(w=>w.length>2);
  return list.filter(m=>!avoid.some(a=>m.toLowerCase().includes(a)));
}
function mealFor(d, slot){ const l=mealIdeas(); if(!l.length) return ''; const seed=d.getDate()*7+d.getMonth()*31+slot*13; return l[seed%l.length]; }

/* ============ numbers: body & money ============ */
function body(){
  const p=S.profile, w=num(p.weightKg), h=num(p.heightCm), a=num(p.age)||25;
  if(!w||!h) return null;
  const bmi=w/((h/100)**2);
  const bmr=10*w+6.25*h-5*a+(p.sex==='female'?-161:5);
  const tdee=bmr*stepsFactor(p);
  const adj={bulk:300,cut:-400,recomp:0}[p.bodyGoal]||0;
  const kcal=Math.round((tdee+adj)/10)*10;
  const protein=Math.round(w*(p.bodyGoal==='cut'?2.0:1.8));
  const fat=Math.round(kcal*0.25/9);
  const carbs=Math.max(0,Math.round((kcal-protein*4-fat*9)/4));
  const cat=bmi<18.5?'Underweight':bmi<25?'Healthy':bmi<30?'Overweight':'Obese';
  return {bmi:Math.round(bmi*10)/10, cat, bmr:Math.round(bmr), tdee:Math.round(tdee), kcal, protein, fat, carbs};
}
function money(ref=today()){
  const p=S.profile, sal=num(p.salary), bills=num(p.bills), save=num(p.savingsTarget);
  const spendable=Math.max(0,sal-bills-save);
  const dim=new Date(ref.getFullYear(),ref.getMonth()+1,0).getDate();
  const daily=spendable/dim;
  let month=0, week=0, todaySpent=0;
  const mon=addDays(ref, -((ref.getDay()+6)%7)); const monK=dkey(mon), refK=dkey(ref);
  for(const k in S.days){
    const d=parseKey(k); const sum=(S.days[k].spend||[]).reduce((a,x)=>a+num(x.amt),0);
    if(d.getFullYear()===ref.getFullYear() && d.getMonth()===ref.getMonth()) month+=sum;
    if(k>=monK && k<=refK) week+=sum;
    if(k===refK) todaySpent=sum;
  }
  const dayOfMonth=ref.getDate();
  return {sal,bills,save,spendable,daily,month,week,todaySpent,left:spendable-month,
    weekBudget:daily*7, weekLeft:daily*7-week, onPace: month <= daily*dayOfMonth,
    projectedSave: sal-bills-month - Math.max(0,(dim-dayOfMonth))*daily };
}

/* ============ daily plan ============ */
function planFor(d){
  const p=S.profile, b=body(), m=money(d), tasks=[];
  const add=(id,time,title,detail,xp,goal)=>tasks.push({id,time,title,detail,xp,goal});
  if(p.goals.food) add('breathe', p.wake, 'Wake up + 5-min breathing', 'Phone away. Breathe in 4s, out 6s.', 10, 'mind');
  const w=workoutFor(d);
  if(w) add('gym', p.gymTime, w.name+' day', w.ex.join('\n')+'\nBeat last week by 1 rep or 2.5kg.', 30, 'gym');
  if(p.goals.food){
    add('lunch','13:00','Mindful lunch, no screens', 'Idea: '+mealFor(d,1), 10, 'food');
    add('protein', minus(p.briefNight,30), 'Log food & hit protein', b?('Target: '+b.protein+'g protein · '+b.kcal+' kcal'):'Log what you ate', 15, 'food');
  }
  if(p.goals.cyber){
    const career=p.career||'Cybersecurity';
    const detail=isCyber(p)&&S.cyberDone<ROADMAP.length?currentCheckpoint().t:'Deep work on '+career+'. One focused block, no phone.';
    add('study', p.studyTime, career+' · '+p.studyMins+' min', detail, 25, 'cyber');
    (p.checkpoints||[]).forEach(c=>add('cp-'+c.id, c.time||minus(p.studyTime,-60), c.t, 'Your checkpoint for '+career, 15, 'cyber'));
  }
  if(p.goals.money) add('spend', minus(p.briefNight,25), "Log today's spending", m.daily?('Daily budget '+cur(m.daily)):'Log anything you spent', 5, 'money');
  add('checkin', minus(p.briefNight,15), 'Evening check-in', 'How did today go?', 15, 'mind');
  tasks.sort((a,b)=>a.time.localeCompare(b.time));
  return tasks;
}

/* ============ XP & streak ============ */
function level(){ return Math.floor(S.xp/200)+1; }
function shownStreak(){
  if(!S.lastStreakDate) return 0;
  const t=dkey(today()), y=dkey(addDays(today(),-1));
  return (S.lastStreakDate===t||S.lastStreakDate===y)?S.streak:0;
}
function completion(k){
  const tasks=planFor(parseKey(k)), dd=day(k);
  const done=tasks.filter(t=>dd.tasks[t.id]).length;
  return {done,total:tasks.length,pct:tasks.length?done/tasks.length:0};
}
function setTask(id, on, silent){
  const k=dkey(today()), dd=day(k);
  if(!!dd.tasks[id]===on) return;
  const t=planFor(today()).find(x=>x.id===id); const xp=t?t.xp:10;
  dd.tasks[id]=on; S.xp=Math.max(0,S.xp+(on?xp:-xp)); if(on) justTicked=id;
  if(on && !silent) toast('+'+xp+' XP');
  checkStreak(); save();
}
function checkStreak(){
  const k=dkey(today()); const c=completion(k);
  if(c.pct>=0.7 && S.lastStreakDate!==k){
    const y=dkey(addDays(today(),-1));
    S.streak = S.lastStreakDate===y ? S.streak+1 : 1;
    S.lastStreakDate=k; S.best=Math.max(S.best||0,S.streak); S.xp+=20;
    setTimeout(()=>{ toast('🔥 '+S.streak+'-day streak! +20 XP'); confetti(); },500);
  }
}

/* ============ reminders: quick-type parser ============ */
function parseReminder(input){
  let s=' '+input.trim().toLowerCase()+' ';
  const now=new Date(); let date=null, time=null, repeat=null, dow=null, dom=null, relative=null;
  const take=(re)=>{ const m=s.match(re); if(m){ s=s.replace(m[0],' '); } return m; };
  let m;
  if(m=take(/\bin\s+(\d+)\s*(minutes?|mins?|m|hours?|hrs?|h)\b/)){ relative=(+m[1])*(m[2].startsWith('h')?60:1); }
  if(take(/\b(every\s*day|daily|everyday)\b/)) repeat='daily';
  else if(take(/\b(every\s+weekday|weekdays)\b/)) repeat='weekdays';
  else if(take(/\b(every\s+month|monthly)\b/)) repeat='monthly';
  else if(m=take(/\bevery\s+(sun|mon|tue|wed|thu|fri|sat)(day|nesday|sday|urday|rsday)?\b/)){ repeat='weekly'; dow=DOWFULL.findIndex(x=>x.startsWith(m[1])); }
  else if(take(/\b(every\s+week|weekly)\b/)){ repeat='weekly'; dow=now.getDay(); }
  if(m=take(/\b(on\s+(the\s+)?)?(\d{1,2})(st|nd|rd|th)\b/)) dom=+m[3];
  if(m=take(/\b(at\s+)?(\d{1,2})(?::|\.)?(\d{2})?\s*(am|pm)\b/)){ let h=+m[2]%12; if(m[4]==='pm') h+=12; time=pad(h)+':'+pad(+(m[3]||0)); }
  else if(m=take(/\b(at\s+)?(\d{1,2})[:.](\d{2})\b/)){ time=pad(+m[2])+':'+m[3]; }
  else if(m=take(/\bat\s+(\d{1,2})\b/)){ let h=+m[1]; if(h<7) h+=12; time=pad(h)+':00'; }
  if(take(/\btonight\b/)){ date=dkey(now); time=time||'21:00'; }
  else if(take(/\bday after tomorrow\b/)) date=dkey(addDays(now,2));
  else if(take(/\b(tomorrow|tmrw|tmr|tomo)\b/)) date=dkey(addDays(now,1));
  else if(take(/\btoday\b/)) date=dkey(now);
  else if(!repeat && (m=take(/\b(on\s+|next\s+)?(sun|mon|tue|wed|thu|fri|sat)(day|nesday|sday|urday|rsday)?\b/))){
    const target=DOWFULL.findIndex(x=>x.startsWith(m[2])); let diff=(target-now.getDay()+7)%7; if(diff===0) diff=7; date=dkey(addDays(now,diff));
  }
  if(!time){ if(take(/\bmorning\b/)) time='08:00'; else if(take(/\b(noon|afternoon)\b/)) time='13:00'; else if(take(/\bevening\b/)) time='18:00'; else if(take(/\bnight\b/)) time='21:00'; }
  let title=s.replace(/\b(remind me to|remind me|to|on|at|the|every)\b(?=\s*$)/g,' ').replace(/^\s*(remind me to|remind me)\b/,' ').replace(/\s+/g,' ').trim();
  title=title.replace(/^(to|at|on)\s+/,'').replace(/\s+(to|at|on)$/,'');
  if(!title) return null;
  title=title[0].toUpperCase()+title.slice(1);
  const r={id:rand(8), title, repeat, created:Date.now()};
  if(relative!=null){ const t=new Date(now.getTime()+relative*60000); r.once=t.getTime(); return r; }
  r.time=time||'09:00';
  if(repeat==='monthly'){ r.dom=dom||now.getDate(); return r; }
  if(repeat==='weekly'){ r.dow=dow; return r; }
  if(repeat) return r;
  if(!date && dom){ let d=new Date(now.getFullYear(),now.getMonth(),dom); if(atTime(d,r.time)<now) d=new Date(now.getFullYear(),now.getMonth()+1,dom); date=dkey(d); }
  if(!date){ date=dkey(now); if(atTime(now,r.time)<now) date=dkey(addDays(now,1)); }
  r.once=atTime(parseKey(date),r.time).getTime();
  return r;
}
function occurrences(r, from, to){
  const out=[];
  if(r.once){ if(r.once>=from && r.once<=to) out.push(r.once); return out; }
  for(let d=new Date(from); d.getTime()<=to+86400000; d=addDays(d,1)){
    const t=atTime(d,r.time).getTime(); if(t<from||t>to) continue;
    const g=d.getDay();
    if(r.repeat==='daily' || (r.repeat==='weekdays'&&g>0&&g<6) || (r.repeat==='weekly'&&g===r.dow) || (r.repeat==='monthly'&&d.getDate()===r.dom)) out.push(t);
  }
  return out;
}
function nextOcc(r){ if(r.once) return r.once>=Date.now()?r.once:undefined;
  // Monthly dates can skip a short month.
  const now=Date.now(); return occurrences(r, now, now+65*86400000)[0]; }
function describe(r){
  if(r.once){ const d=new Date(r.once); const k=dkey(d); const lbl=k===dkey(today())?'Today':k===dkey(addDays(today(),1))?'Tomorrow':DOW[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()]; return lbl+' · '+fmt12(pad(d.getHours())+':'+pad(d.getMinutes())); }
  const t=fmt12(r.time);
  if(r.repeat==='daily') return 'Every day · '+t;
  if(r.repeat==='weekdays') return 'Weekdays · '+t;
  if(r.repeat==='weekly') return 'Every '+DOW[r.dow]+' · '+t;
  if(r.repeat==='monthly') return 'Monthly on the '+r.dom+(['th','st','nd','rd'][(r.dom%10<4&&Math.floor(r.dom/10)!==1)?r.dom%10:0])+' · '+t;
  return t;
}

/* ============ notifications via ntfy ============ */
const HORIZON_H=60;
function appUrl(){ return location.href.split('#')[0]; }
async function ntfySend(msg){
  if(!S.ntfy.topic) return false;
  const body={topic:S.ntfy.topic, title:msg.title, message:msg.message, tags:msg.tags||[], priority:msg.priority||3, click:appUrl()};
  if(msg.at) body.delay=String(Math.floor(msg.at/1000));
  try{
    // no Content-Type header => simple CORS request (no preflight); ntfy reads JSON posted to the root URL
    const res=await fetch(S.ntfy.server.replace(/\/$/,'')+'/', {method:'POST', body:JSON.stringify(body)});
    return res.ok;
  }catch(e){ return false; }
}
function plannedNotifications(){
  const p=S.profile, out=[], now=Date.now(), end=now+HORIZON_H*3600000;
  for(let i=0;i<=3;i++){
    const d=addDays(today(),i), k=dkey(d), plan=planFor(d), w=workoutFor(d), next=addDays(d,1), nplan=planFor(next), nw=workoutFor(next);
    const bits=(pl,wk,dd)=>{ const b=[]; if(wk) b.push('🏋️ '+wk.name+' '+fmt12(p.gymTime)); if(p.goals.cyber) b.push('🎯 '+(p.career||'Career')+' '+fmt12(p.studyTime)); b.push(pl.length+' tasks'); return b.join(' · '); };
    out.push({key:k+':morning', at:atTime(d,p.briefMorning).getTime(), title:'☀️ Good morning'+(p.name?', '+p.name:''), message:'Today: '+bits(plan,w,d)+'. Let\'s go.', tags:['sunny']});
    out.push({key:k+':night', at:atTime(d,p.briefNight).getTime(), title:'🌙 Heads-up for tomorrow', message:bits(nplan,nw,next)+'. Sleep by '+fmt12(p.sleep)+'.', tags:['crescent_moon']});
    if(w) out.push({key:k+':gym', at:atTime(d,minus(p.gymTime,10)).getTime(), title:'🏋️ '+w.name+' day in 10 min', message:'Get your shoes on. Streak is watching.', priority:4});
    if(p.goals.cyber) out.push({key:k+':study', at:atTime(d,p.studyTime).getTime(), title:'🎯 '+(p.career||'Career')+': '+p.studyMins+' min', message:isCyber(p)&&S.cyberDone<ROADMAP.length?currentCheckpoint().t:'Time for your focus block.', priority:4});
    if(p.goals.food) out.push({key:k+':lunch', at:atTime(d,'13:30').getTime(), title:'🍽️ Log lunch', message:'What did you eat? Takes 10 seconds.'});
    out.push({key:k+':nag1', at:atTime(d,'20:30').getTime(), title:'🔥 Streak check', message:'Anything left today? Tick it off before midnight.', priority:4});
    out.push({key:k+':nag2', at:atTime(d,'23:15').getTime(), title:'💀 Your streak dies at midnight', message:'If today\'s tasks aren\'t done, the streak resets. Open DailU-Os now.', priority:5, tags:['skull']});
  }
  for(const r of S.reminders){ for(const t of occurrences(r, now, end)) out.push({key:'r:'+r.id+':'+t, at:t, title:'⏰ '+r.title, message:describe(r), priority:4}); }
  return out.filter(n=>n.at>now+30000 && n.at<end);
}
let syncing=false;
async function syncNotifications(manual){
  if(syncing||!S.setupDone||!notifierOn()) return; syncing=true;
  // forget keys older than 4 days
  const cutoff=Date.now()-4*86400000; for(const k in S.scheduled) if(S.scheduled[k]<cutoff) delete S.scheduled[k];
  const todo=plannedNotifications().filter(n=>!S.scheduled[n.key]);
  let ok=0, fail=0; const snap=S;
  for(const n of todo){
    if(S!==snap) break;
    if(await ntfySend(n)){ S.scheduled[n.key]=n.at; ok++; save(); } else fail++;
    await new Promise(r=>setTimeout(r,250));
  }
  syncing=false;
  if(manual) toast(fail?('Scheduled '+ok+', '+fail+' failed — check connection'):(ok?'Scheduled '+ok+' notifications':'All notifications already scheduled'));
}

/* ============ UI shell ============ */
let tab='today', obStep=0, editing=false, draftReminder=null, foodPreview=null, cpOpen=false;
const app=document.getElementById('app'), nav=document.getElementById('nav');
const TABS=[['today','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16 9.7"/></svg>','Today'],['remind','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>','Remind'],['food','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10"/><path d="M17 21V3c-2 1.5-3 4-3 7v3h3"/></svg>','Food'],['money','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/></svg>','Money'],['me','<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.2 7.5-5.2s6.3 1.6 7.5 5.2"/></svg>','Me']];
function bgOn(){ try{ return localStorage.getItem('dailyos.bg')!=='0'; }catch(e){ return true; } }
let lastScreen='';
function appBackground(){ if(bgOn()){ document.body.classList.remove('static-bg'); Shader.start(true); } else { Shader.stop(); document.body.classList.add('static-bg'); } }
function migrate(){
  const p=S.profile; if(!p) return;
  if(!p.checkpoints) p.checkpoints=[];
  if(p.goals&&p.goals.cyber&&!p.career) p.career='Cybersecurity';
  if(p.diet==='v') p.diet='vegetarian'; if(p.diet==='egg') p.diet='eggetarian';
  if(!p.steps){ const a=num(p.activity); p.steps=a<=1.2?'lt3k':a<=1.375?'3-7k':a<=1.55?'7-10k':'10-15k'; }
}
function render(){
  migrate();
  if(!(authView || (!S.setupDone && !S.welcomeSeen))){ document.body.classList.remove('landing-mode'); app.classList.remove('wide'); appBackground(); }
  if(authView || (!S.setupDone && !S.welcomeSeen)){ nav.classList.add('hidden'); document.body.classList.remove('has-nav'); renderWelcome(); return; }
  if(!S.setupDone || editing){ nav.classList.add('hidden'); document.body.classList.remove('has-nav'); renderOnboarding(); if(lastScreen!=='ob'+obStep){ window.scrollTo(0,0); lastScreen='ob'+obStep; } return; }
  nav.classList.remove('hidden'); document.body.classList.add('has-nav');
  const ti=TABS.findIndex(t=>t[0]===tab);
  if(!nav.querySelector('.ind')) nav.innerHTML='<div class="nav-brand">'+logoMark(30)+'<span>DailU-Os</span></div><span class="ind"></span>'+TABS.map(([id,ic,l])=>`<button data-tab="${id}"><span class="ic">${ic}</span>${l}</button>`).join('');
  nav.style.setProperty('--i',ti); nav.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  if(lastScreen!==tab) ringPrev=null;
  ({today:renderToday, remind:renderRemind, food:renderFood, money:renderMoney, me:renderMe})[tab]();
  if(tab!=='today' && !app.querySelector(':scope > .gd')){ const kids=[...app.children].slice(1); if(kids.length){ const gd=document.createElement('div'); gd.className='gd gd-'+tab; kids.forEach(k=>gd.appendChild(k)); app.appendChild(gd); } }
  requestAnimationFrame(()=>requestAnimationFrame(()=>app.querySelectorAll('.ring .val').forEach(c=>{ c.style.strokeDashoffset=c.dataset.off; })));
  if(lastScreen!==tab){ app.classList.remove('screen'); void app.offsetWidth; app.classList.add('screen'); window.scrollTo(0,0); countUp(); lastScreen=tab; }
  else app.classList.remove('screen');
  justTicked=null;
}
nav.addEventListener('click',e=>{ const b=e.target.closest('[data-tab]'); if(b){ tab=b.dataset.tab; render(); } });

/* ============ onboarding ============ */
const OB_STEPS=['You','Routine','Goals','Food','Money','Alerts'];
function chips(name, options, value, multi){
  return `<div class="chips" data-chips="${name}" data-multi="${multi?1:0}">`+options.map(([v,l])=>{
    const on=multi?(value||[]).map(String).includes(String(v)):String(value)===String(v);
    return `<button type="button" class="chip ${on?'on':''}" data-v="${v}">${l}</button>`;}).join('')+`</div>`;
}
function field(label, name, val, type='text', extra=''){ return `<div><label>${label}</label><input name="${name}" type="${type}" value="${esc(val)}" ${extra}></div>`; }
function renderOnboarding(){
  const p=S.profile;
  const head=`<div class="steps">${OB_STEPS.map((_,i)=>`<i class="${i<=obStep?'on':''}"></i>`).join('')}</div><p class="muted small">Step ${obStep+1} of ${OB_STEPS.length} · ${OB_STEPS[obStep]}</p>`;
  let html='';
  if(obStep===0) html=`<h1>${editing?'Edit setup':'Hey, let\'s set you up'}</h1><p class="muted">A few questions so the plan fits your real life. Takes about a minute.</p>
    ${field('Your name','name',p.name,'text','autocomplete="given-name"')}
    <div class="grid2">${field('Age','age',p.age,'number','inputmode="numeric"')}<div><label>Sex (for calorie maths)</label><select name="sex"><option value="male" ${p.sex==='male'?'selected':''}>Male</option><option value="female" ${p.sex==='female'?'selected':''}>Female</option></select></div></div>
    <div class="grid2">${field('Height (cm)','heightCm',p.heightCm,'number','inputmode="decimal"')}${field('Weight (kg)','weightKg',p.weightKg,'number','inputmode="decimal"')}</div>
    <label>How many steps do you walk on a normal day?</label>
    <div class="opt-grid" data-chips="steps" data-multi="0">${STEPS.map(([id,t,sub])=>`<button type="button" class="chip opt ${(p.steps||'3-7k')===id?'on':''}" data-v="${id}"><b>${t}</b><span>${sub}</span></button>`).join('')}</div>
    <p class="small muted">Not sure? Your phone's Health app shows your daily average. This sets your calorie burn.</p>`;
  if(obStep===1) html=`<h1>How does your day look?</h1>
    <div class="grid2">${field('Wake up','wake',p.wake,'time')}${field('Sleep','sleep',p.sleep,'time')}</div>
    <div class="grid2">${field('Work starts','workStart',p.workStart,'time')}${field('Work ends','workEnd',p.workEnd,'time')}</div>
    <label>Work days</label>${chips('workDays',[[1,'Mon'],[2,'Tue'],[3,'Wed'],[4,'Thu'],[5,'Fri'],[6,'Sat'],[0,'Sun']],p.workDays,true)}
    <div class="grid2">${field('Morning brief','briefMorning',p.briefMorning,'time')}${field('Night heads-up','briefNight',p.briefNight,'time')}</div>`;
  if(obStep===2) html=`<h1>What are you working on?</h1>
    <label>Pick what you want to stay on top of</label>${chips('goals',[['cyber','🎯 Career or skill'],['gym','🏋️ Fitness'],['food','🥗 Mindful eating'],['money','💰 Savings']],Object.keys(p.goals).filter(k=>p.goals[k]),true)}
    <h3>Career or skill</h3>
    ${field('What are you working towards?','career',p.career,'text','placeholder="e.g. Cybersecurity, UX design, Data science, Spanish"')}
    <div class="grid2">${field('Daily focus time','studyTime',p.studyTime,'time')}<div><label>Minutes per day</label><select name="studyMins">${[20,30,45,60,90,120].map(v=>`<option ${+p.studyMins===v?'selected':''}>${v}</option>`).join('')}</select></div></div>
    <label>Your daily checkpoints</label>
    <div class="cp-list">${(p.checkpoints||[]).map(c=>`<div class="cp-item"><span class="cp-dot"></span><div class="cp-t">${esc(c.t)}${c.time?`<span>${fmt12(c.time)}</span>`:''}</div><button type="button" class="cp-x" data-delcp="${c.id}" aria-label="Remove">✕</button></div>`).join('')||'<p class="small muted" style="margin:4px 0 10px">Add 1–3 small things you\'ll do every day. They show up on your Today plan.</p>'}</div>
    <div class="cp-add"><input id="cpNew" placeholder="e.g. Finish one TryHackMe room" maxlength="60"><input id="cpTime" type="time" aria-label="Time (optional)"><button type="button" class="ghost" id="cpAdd">Add</button></div>
    <div class="chips sugg">${CAREER_SUGGEST.map(x=>`<button type="button" class="sugg-chip" data-sugg="${esc(x)}">+ ${esc(x)}</button>`).join('')}</div>
    ${isCyber(p)?`<label>Where are you starting in cybersecurity?</label>${chips('cyberLevel',[['beginner','Total beginner'],['some','Know some networking/Linux']],p.cyberLevel)}`:''}
    <h3>Fitness</h3>
    <label>Training days per week</label>${chips('trainDays',[[2,'2'],[3,'3'],[4,'4'],[5,'5'],[6,'6']],p.trainDays)}
    <label>Where?</label>${chips('trainPlace',[['gym','Gym'],['home','Home']],p.trainPlace)}
    ${field('Workout time','gymTime',p.gymTime,'time')}
    <label>Body goal</label>${chips('bodyGoal',[['bulk','Build muscle (bulk)'],['cut','Lose fat (cut)'],['recomp','Both, slowly (recomp)']],p.bodyGoal)}`;
  if(obStep===3) html=`<h1>What do you eat?</h1>
    <label>Tap the one that fits you</label>
    <div class="opt-grid diet" data-chips="diet" data-multi="0">${DIETS.map(([id,t,sub])=>`<button type="button" class="chip opt ${dietOf(p)[0]===id?'on':''}" data-v="${id}"><b>${t}</b><span>${sub}</span></button>`).join('')}</div>
    ${field('Anything you won\'t eat? (comma separated)','avoid',p.avoid,'text','placeholder="e.g. mushroom, fish"')}
    ${(()=>{ readForm(); const b=body(); return b?`<div class="card"><h2>Your numbers</h2><div class="kv"><span>BMI</span><b>${b.bmi} · ${b.cat}</b></div><div class="kv"><span>Daily calories</span><b>${b.kcal} kcal</b></div><div class="kv"><span>Protein</span><b>${b.protein} g</b></div><p class="muted small">Estimates from the Mifflin-St Jeor formula. General guidance, not medical advice.</p></div>`:''; })()}`;
  if(obStep===4) html=`<h1>Money</h1><p class="muted">Monthly, after tax. Only used for maths on this phone.</p>
    ${currencyFields(p)}
    ${field('Take-home salary per month','salary',p.salary,'number','inputmode="numeric" placeholder="e.g. 45000"')}
    ${field('Fixed bills per month (rent, EMI, phone…)','bills',p.bills,'number','inputmode="numeric"')}
    ${field('How much do you want to save per month?','savingsTarget',p.savingsTarget,'number','inputmode="numeric"')}
    ${(()=>{ readForm(); const m=money(); return m.sal?`<div class="card"><div class="kv"><span>Left to spend per month</span><b>${cur(m.spendable)}${curAlso(m.spendable)}</b></div><div class="kv"><span>That's per day</span><b>${cur(m.daily)}</b></div>${m.spendable<=0?'<p class="small" style="color:var(--bad)">Bills + savings are more than your salary. Lower the savings target.</p>':''}</div>`:''; })()}`;
  if(obStep===5) html=`<h1>Turn on the nagging</h1>
    <p>Notifications come through the free <b>ntfy</b> app.</p>
    <ol class="small" style="padding-left:20px">
      <li>Open the <b>ntfy</b> app on your iPhone.</li>
      <li>Tap <b>+</b> to subscribe to a topic.</li>
      <li>Type this topic name exactly (tap it to copy):<br><code id="topic" data-copy="${esc(S.ntfy.topic)}">${esc(S.ntfy.topic)}</code></li>
      <li>Leave the server as default and tap <b>Subscribe</b>.</li>
      <li>Come back here and tap <b>Send test</b>.</li>
    </ol>
    <p class="small muted">The topic name works like a password: anyone who knows it can read your notifications, so don't share it. Notifications never include your salary or weight.</p>
    <button type="button" class="ghost full" id="testNtfy">Send test notification</button>`;
  app.innerHTML=`<form id="ob" class="card ob-card" autocomplete="off">${head}${html}
    <div class="row between" style="margin-top:20px">
      ${obStep>0?'<button type="button" class="plain" id="back">← Back</button>':(editing?'<button type="button" class="plain" id="cancelEdit">Cancel</button>':'<span></span>')}
      <button type="submit">${obStep===OB_STEPS.length-1?(editing?'Save':'Finish'):'Next →'}</button>
    </div></form>`;
}
function readForm(){
  const f=document.getElementById('ob'); if(!f) return;
  const p=S.profile;
  for(const el of f.querySelectorAll('input[name],select[name]')) p[el.name]=el.value;
  for(const g of f.querySelectorAll('[data-chips]')){
    const name=g.dataset.chips, vals=[...g.querySelectorAll('.chip.on')].map(c=>c.dataset.v);
    if(name==='goals'){ p.goals={cyber:vals.includes('cyber'),gym:vals.includes('gym'),food:vals.includes('food'),money:vals.includes('money')}; }
    else if(name==='workDays') p.workDays=vals.map(Number);
    else if(g.dataset.multi==='1') p[name]=vals; else if(vals[0]!==undefined) p[name]=name==='trainDays'?Number(vals[0]):vals[0];
  }
}
app.addEventListener('click', e=>{
  const chip=e.target.closest('.chip');
  if(chip){ const g=chip.parentElement; if(g.dataset.multi!=='1') g.querySelectorAll('.chip').forEach(c=>c.classList.remove('on')); chip.classList.toggle('on', g.dataset.multi==='1'?!chip.classList.contains('on'):true); return; }
  const cp=e.target.closest('[data-copy]');
  if(cp){ navigator.clipboard?.writeText(cp.dataset.copy).then(()=>toast('Copied'),()=>{}); return; }
});
app.addEventListener('click', e=>{
  const addCp=(t,time)=>{ readForm(); t=String(t||'').trim(); if(!t) return toast('Type a checkpoint first'); const p=S.profile; p.checkpoints=p.checkpoints||[];
    if(p.checkpoints.length>=6) return toast('Keep it to 6 or fewer'); p.checkpoints.push({id:rand(6),t,time:time||''}); renderOnboarding(); };
  if(e.target.id==='cpAdd'){ addCp(document.getElementById('cpNew').value, document.getElementById('cpTime').value); }
  const sg=e.target.closest('[data-sugg]'); if(sg) addCp(sg.dataset.sugg,'');
  const dl=e.target.closest('[data-delcp]'); if(dl){ readForm(); S.profile.checkpoints=(S.profile.checkpoints||[]).filter(c=>c.id!==dl.dataset.delcp); renderOnboarding(); }
});
app.addEventListener('keydown', e=>{ if(e.target.id==='cpNew' && e.key==='Enter'){ e.preventDefault(); document.getElementById('cpAdd').click(); } });
app.addEventListener('submit', e=>{
  if(e.target.id!=='ob') return; e.preventDefault(); readForm();
  const p=S.profile;
  if(obStep===0 && (!num(p.heightCm)||!num(p.weightKg))){ toast('Add height and weight for your macros'); return; }
  if(obStep===2 && !Object.values(p.goals).some(Boolean)){ toast('Pick at least one goal'); return; }
  if(obStep===2 && p.goals.cyber && !String(p.career||'').trim()){ toast('Type the career or skill you\'re working on'); return; }
  if(obStep<OB_STEPS.length-1){ obStep++; render(); return; }
  if(!S.setupDone){ S.cyberDone = isCyber(p)&&p.cyberLevel==='some'?7:0; setNotifier(true); }
  S.setupDone=true; editing=false; obStep=0;
  save(); tab='today'; render(); syncNotifications(true);
});
app.addEventListener('click', e=>{
  if(e.target.id==='back'){ readForm(); obStep--; render(); }
  if(e.target.id==='cancelEdit'){ S=load()||S; editing=false; obStep=0; render(); }
  if(e.target.id==='testNtfy' || e.target.id==='testNtfy2'){
    e.target.disabled=true;
    ntfySend({title:'👋 DailU-Os is connected', message:'This is where your nags will show up. No escape now.', tags:['tada']}).then(ok=>{ e.target.disabled=false; toast(ok?'Sent! Check your phone':'Failed — check your internet'); });
  }
});

/* ============ premium helpers ============ */
const IC={
  flame:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/></svg>',
  bolt:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  crown:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
  check:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
};
let justTicked=null, ringPrev=null;
function initials(){ const n=(S.profile.name||'').trim(); return n?n[0].toUpperCase():'U'; }
function pageHead(eyebrow,title){ return `<div class="page-head"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1></div><button class="avatar" data-tab-go="me" aria-label="Profile">${esc(initials())}</button></div>`; }
function ringSvg(pct, done, total){
  const R=50, C=2*Math.PI*R, off=C*(1-pct); setTimeout(()=>{ ringPrev=off; },0);
  return `<div class="ring"><svg viewBox="0 0 118 118" width="118" height="118"><defs><linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d4b06a"/><stop offset="1" stop-color="#8a6326"/></linearGradient></defs>
    <circle class="trk" cx="59" cy="59" r="${R}" fill="none" stroke-width="9"/><circle class="val" cx="59" cy="59" r="${R}" fill="none" stroke-width="9" stroke-dasharray="${C}" stroke-dashoffset="${ringPrev==null?C:ringPrev}" data-off="${off}"/></svg>
    <div class="mid"><div><b><span class="count" data-to="${Math.round(pct*100)}">${Math.round(pct*100)}</span><small>%</small></b><span>${done} of ${total}</span></div></div></div>`;
}
function countUp(){
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduce) return;
  app.querySelectorAll('.count').forEach(el=>{ const to=+el.dataset.to||0, t0=performance.now(), d=900;
    const step=now=>{ const k=Math.min(1,(now-t0)/d), e=1-Math.pow(1-k,3); el.textContent=Math.round(to*e).toLocaleString('en-IN'); if(k<1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
}
function confetti(n=70){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols=['#14233f','#b0843a','#f6efe0','#a8322b','#24407a','#3d5b3e'];
  for(let i=0;i<n;i++){ const c=document.createElement('i'); c.className='confetti';
    c.style.left=(Math.random()*100)+'vw'; c.style.background=cols[i%cols.length];
    c.style.setProperty('--x',(Math.random()*160-80)+'px'); c.style.setProperty('--r',(Math.random()*900-450)+'deg'); c.style.setProperty('--dur',(1.4+Math.random()*1.2)+'s');
    c.style.animationDelay=(Math.random()*.25)+'s'; if(Math.random()<.4){ c.style.width='6px'; c.style.height='6px'; c.style.borderRadius='50%'; }
    document.body.appendChild(c); setTimeout(()=>c.remove(),3000); }
}
document.addEventListener('click',e=>{ const a=e.target.closest('[data-tab-go]'); if(a){ tab=a.dataset.tabGo; render(); } });

/* ============ Today ============ */
function renderToday(){
  const p=S.profile, d=today(), k=dkey(d), dd=day(k), plan=planFor(d), c=completion(k), b=body(), m=money();
  const lvl=level(), into=S.xp%200;
  const _t=sumFood(dd.food), eaten=_t.k, prot=Math.round(_t.p);
  const hr=d.getHours(), greet=hr<12?'Good morning':hr<17?'Good afternoon':'Good evening';
  const streakAtRisk = hr>=18 && c.pct<0.7 && S.lastStreakDate!==k && shownStreak()>0;
  const w=workoutFor(d), cp=currentCheckpoint();
  const tomorrow=planFor(addDays(d,1)), tw=workoutFor(addDays(d,1));
  app.innerHTML=`
    ${pageHead(greet+' · '+DOW[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()], p.name?'Hi, '+esc(p.name):'Today')}
    <div class="dashb"><div class="col">
    <div class="card hero-card">
      ${ringSvg(c.pct,c.done,c.total)}
      <div class="hero-stats">
        <div class="hs"><div class="ic">${IC.flame}</div><div><b><span class="count" data-to="${shownStreak()}">${shownStreak()}</span> day${shownStreak()===1?'':'s'}</b><span>streak · best ${S.best||0}</span></div></div>
        <div class="hs"><div class="ic">${IC.bolt}</div><div><b><span class="count" data-to="${S.xp}">${S.xp}</span> XP</b><span>${200-into} to level ${lvl+1}</span></div></div>
        <div class="hs"><div class="ic">${IC.crown}</div><div><b>Level ${lvl}</b><div class="bar" style="margin:6px 0 0;width:120px"><i style="width:${into/2}%"></i></div></div></div>
      </div>
    </div>
    ${!S._uid&&window.DAILYOS_FIREBASE?`<div class="card trial"><div><b>Trial mode</b><div class="small muted">Sign in so your progress isn't lost when you close the page.</div></div><button data-tab-go="me">Save it</button></div>`:''}
    ${streakAtRisk?`<div class="card alert"><b>💀 Streak at risk.</b> Finish ${Math.ceil(c.total*0.7)-c.done} more task(s) before midnight to keep your ${shownStreak()}-day streak.</div>`:''}
    <div class="card">
      <div class="card-head"><h2>Today's plan</h2><span class="pill">${c.done}/${c.total} done</span></div>
      <div>${plan.map(t=>`<div class="task ${dd.tasks[t.id]?'done':''} ${justTicked===t.id?'just':''}">
        <div class="time">${fmt12(t.time)}</div>
        <div class="body"><div class="title">${esc(t.title)}</div><div class="detail">${esc(t.detail)}</div></div>
        <div class="xp">+${t.xp}</div>
        <button class="check" data-task="${t.id}" aria-label="Done">${IC.check}</button></div>`).join('')}</div>
      ${p.goals.cyber?`<button class="link" id="editCps" style="margin-top:6px">+ Edit my daily checkpoints</button>`:''}
    </div>
    </div><div class="col">
    ${p.goals.cyber&&isCyber(p)?`<div class="card">
      <p class="eyebrow" style="margin:0 0 6px">Cybersec roadmap · ${S.cyberDone<ROADMAP.length?cp.phase+' · '+(S.cyberDone+1)+' of '+ROADMAP.length:'Roadmap complete'}</p>
      <h2 style="margin:6px 0">${S.cyberDone<ROADMAP.length?esc(cp.t):'🎉 You finished the roadmap'}</h2>
      <div class="bar"><i style="width:${Math.round(S.cyberDone/ROADMAP.length*100)}%"></i></div>
      <p class="small muted">Study it across as many sessions as you need. Tap below only when you could explain it to a friend.</p>
      ${S.cyberDone<ROADMAP.length?'<button class="ghost full" id="cpDone">Checkpoint complete · +50 XP</button>':''}
    </div>`:''}
    ${p.goals.food&&b?`<div class="card"><div class="card-head"><h2>Food today</h2><button class="link" data-goto="food">Log food</button></div>
      <div class="kv"><span>Protein</span><span>${prot} / ${b.protein} g</span></div><div class="bar ${prot>b.protein*1.3?'over':''}"><i style="width:${Math.min(100,prot/b.protein*100)}%"></i></div>
      <div class="kv"><span>Calories</span><span>${eaten} / ${b.kcal} kcal</span></div><div class="bar ${eaten>b.kcal*1.1?'over':''}"><i style="width:${Math.min(100,eaten/b.kcal*100)}%"></i></div>
    </div>`:''}
    ${p.goals.money&&m.sal?`<div class="card"><div class="card-head"><h2>Money</h2><button class="link" data-goto="money">Log spend</button></div>
      <div class="kv"><span>Spent today</span><span>${cur(m.todaySpent)} / ${cur(m.daily)}</span></div>
      <div class="kv"><span>Left this week</span><b style="color:${m.weekLeft<0?'var(--bad)':'inherit'}">${cur(m.weekLeft)}</b></div>
      <div class="kv"><span>Savings this month</span><span>${m.onPace?'<span class="pill">On track</span>':'<span class="pill warn">Over pace</span>'}</span></div>
    </div>`:''}
    <div class="card" id="checkinCard">${checkinHtml(dd)}</div>
    <div class="card"><div class="card-head"><h2>Tomorrow</h2><span class="pill">Heads-up</span></div>
      ${tomorrow.map(t=>`<div class="kv"><span>${fmt12(t.time)}</span><span style="text-align:right">${esc(t.title)}</span></div>`).join('')}
      ${tw?`<p class="small muted">${tw.name} day. Lay out your gym clothes tonight.</p>`:''}
    </div>
    </div></div>`;
}
function checkinHtml(dd){
  const c=dd.checkin;
  if(c) return `<h2>Evening check-in ✓</h2><p>${['','😞','😕','😐','🙂','😄'][c.mood]||''} ${c.trained?'Trained today. ':''}${esc(c.note||'')}</p><button class="plain" id="redoCheckin">Edit</button>`;
  return `<h2>Evening check-in</h2>
    <label>How was today?</label><div class="mood">${[1,2,3,4,5].map(i=>`<button type="button" data-mood="${i}">${['','😞','😕','😐','🙂','😄'][i]}</button>`).join('')}</div>
    <label><input type="checkbox" id="ciTrained" style="width:auto"> I trained / moved today</label>
    <label>One line about today (what went well, what didn't)</label><input id="ciNote" placeholder="e.g. Skipped study, too tired after work">
    <button class="full" id="saveCheckin" style="margin-top:12px">Save check-in · +15 XP</button>`;
}
let pickedMood=0;
app.addEventListener('click', e=>{
  const t=e.target.closest('[data-task]');
  if(t){ const id=t.dataset.task, dd=day(dkey(today())); setTask(id, !dd.tasks[id]); render(); return; }
  const g=e.target.closest('[data-goto]'); if(g){ tab=g.dataset.goto; render(); return; }
  const md=e.target.closest('[data-mood]'); if(md){ pickedMood=+md.dataset.mood; md.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('on', b===md)); return; }
  if(e.target.id==='saveCheckin'){
    if(!pickedMood){ toast('Pick how today felt'); return; }
    const dd=day(dkey(today()));
    dd.checkin={mood:pickedMood, trained:document.getElementById('ciTrained').checked, note:document.getElementById('ciNote').value.trim()};
    pickedMood=0; setTask('checkin', true); render(); return;
  }
  if(e.target.id==='redoCheckin'){ const dd=day(dkey(today())); dd.checkin=null; save(); document.getElementById('checkinCard').innerHTML=checkinHtml(dd); return; }
  if(e.target.id==='cpDone'){
    if(!confirm('Mark "'+currentCheckpoint().t+'" as complete?')) return;
    S.cyberDone++; S.xp+=50; save(); toast('🎯 Checkpoint done! +50 XP'); render();
  }
});

/* ============ Reminders ============ */
function renderRemind(){
  const list=[...S.reminders].map(r=>({r,n:nextOcc(r)})).sort((a,b)=>(a.n||9e15)-(b.n||9e15));
  app.innerHTML=`${pageHead('Never forget','Reminders')}
    <div class="card">
      <input id="remIn" placeholder="gym tomorrow 7am" autocomplete="off" enterkeyhint="done">
      <p class="small muted">Try: "pay rent 1st every month", "call mom at 6:30pm", "drink water in 30 min", "vitamins every day 9am", "review week every sunday 8pm"</p>
      <div id="remPreview"></div>
    </div>
    <div class="card"><h2>Upcoming</h2>
      ${list.length?list.map(({r,n})=>`<div class="list-item"><div><b>${esc(r.title)}</b><div class="small muted">${esc(describe(r))}${!n?' · done':''}</div></div><button class="danger" data-delrem="${r.id}">Delete</button></div>`).join(''):'<p class="muted">No reminders yet.</p>'}
      ${list.length?'<p class="small muted">Deleting stops future alerts. One already sent to ntfy in the next ~2 days may still arrive.</p>':''}
    </div>`;
  const inp=document.getElementById('remIn');
  inp.addEventListener('input', ()=>{
    draftReminder=inp.value.trim()?parseReminder(inp.value):null;
    document.getElementById('remPreview').innerHTML=draftReminder?`<div class="list-item" style="margin-top:8px"><div><b>${esc(draftReminder.title)}</b><div class="small muted">${esc(describe(draftReminder))}</div></div><button id="addRem">Add</button></div>`:'';
  });
  inp.addEventListener('keydown', e=>{ if(e.key==='Enter' && draftReminder){ e.preventDefault(); addReminder(); } });
}
function addReminder(){
  if(!draftReminder) return;
  if(draftReminder.once && draftReminder.once<Date.now()){ toast('That time has passed'); return; }
  S.reminders.push(draftReminder); draftReminder=null; save(); toast('Reminder added'); render(); syncNotifications();
}
app.addEventListener('click', e=>{
  if(e.target.id==='addRem') addReminder();
  const d=e.target.closest('[data-delrem]'); if(d){ S.reminders=S.reminders.filter(r=>r.id!==d.dataset.delrem); save(); render(); }
});

/* ============ Food ============ */
function macroBar(name, val, target, col){
  return `<div class="kv"><span>${name}</span><span>${Math.round(val)} / ${target} g</span></div><div class="bar"><i style="width:${target?Math.min(100,val/target*100):0}%;background:${col}"></i></div>`;
}
function renderFood(){
  const k=dkey(today()), dd=day(k), b=body(), t=sumFood(dd.food);
  app.innerHTML=`${pageHead(DOW[today().getDay()]+' '+today().getDate()+' '+MON[today().getMonth()],'Food')}
    <div class="card"><h2>Today</h2>
      ${macroDonut(t)}
      ${b?`<div style="margin-top:8px">
        <div class="kv"><span>Calories</span><span>${t.k} / ${b.kcal} kcal</span></div><div class="bar ${t.k>b.kcal*1.1?'over':''}"><i style="width:${Math.min(100,t.k/b.kcal*100)}%"></i></div>
        ${macroBar('Protein',t.p,b.protein,'var(--m-p)')}${macroBar('Carbs',t.c,b.carbs,'var(--m-c)')}${macroBar('Fat',t.f,b.fat,'var(--m-f)')}
        <p class="small muted">${t.p>=b.protein?'Protein done for today 💪':'Still need '+Math.round(b.protein-t.p)+' g protein'}${t.k<b.kcal?' · '+(b.kcal-t.k)+' kcal left':''}</p></div>`:''}
    </div>
    <div class="card"><h2>What did you eat?</h2>
      <textarea id="foodIn" placeholder="100g chicken breast, 200g rice, 2 roti, dal"></textarea>
      <div class="row" style="margin-top:8px"><button class="ghost" id="foodCheck">Check</button><span class="small muted">Grams work best: "150g paneer"</span></div>
      <div id="foodPrev"></div>
    </div>
    <div class="card"><h2>Today's log</h2>
      ${dd.food.length?dd.food.map((f,i)=>`<div class="list-item"><div>${esc(f.label)}<div class="small muted">${f.kcal} kcal · P ${Math.round(f.p||0)} · C ${Math.round(f.c||0)} · F ${Math.round(f.f||0)} g</div></div><button class="danger" data-delfood="${i}">✕</button></div>`).join(''):'<p class="muted">Nothing logged yet.</p>'}
    </div>
    ${b?`<div class="card"><h2>Your targets</h2>
      <div class="kv"><span>BMI</span><span>${b.bmi} · ${b.cat}</span></div>
      <div class="kv"><span>Maintenance</span><span>${b.tdee} kcal</span></div>
      <div class="kv"><span>Goal (${esc(S.profile.bodyGoal)})</span><span>${b.kcal} kcal</span></div>
      <div class="kv"><span>Protein · Carbs · Fat</span><span>${b.protein} · ${b.carbs} · ${b.fat} g</span></div>
      <p class="small muted">Estimates for general guidance, not medical advice. Food values are typical cooked portions; "rice" means cooked rice unless you write "raw rice".</p></div>`:''}
    <div class="card"><h2>Meal ideas for you</h2>${mealIdeas().map(m=>`<div class="list-item">${esc(m)}</div>`).join('')}</div>`;
}
app.addEventListener('click', e=>{
  if(e.target.id==='foodCheck'){
    const txt=document.getElementById('foodIn').value; if(!txt.trim()) return;
    foodPreview=parseFood(txt);
    const t=sumFood(foodPreview.items);
    document.getElementById('foodPrev').innerHTML=`<div style="margin-top:12px">
      ${foodPreview.items.map(x=>`<div class="list-item"><div>${esc(x.label)}<div class="small muted">P ${Math.round(x.p)} · C ${Math.round(x.c)} · F ${Math.round(x.f)} g</div></div><b>${x.kcal} kcal</b></div>`).join('')}
      ${foodPreview.unknown.length?`<p class="small" style="color:var(--warn)">Didn't recognise: ${esc(foodPreview.unknown.join(', '))}. Add it as "300 kcal 10g protein 40g carbs 8g fat" if you know.</p>`:''}
      ${foodPreview.items.length?`<h3>This meal</h3>${macroDonut(t,116)}<button class="full" id="foodAdd" style="margin-top:12px">Add to today</button>`:''}</div>`;
  }
  if(e.target.id==='foodAdd' && foodPreview){
    const dd=day(dkey(today())); dd.food.push(...foodPreview.items); foodPreview=null; save();
    const b=body(); if(b && sumFood(dd.food).p>=b.protein*0.9) setTask('protein', true, true);
    toast('Logged'); render();
  }
  const d=e.target.closest('[data-delfood]'); if(d){ day(dkey(today())).food.splice(+d.dataset.delfood,1); save(); render(); }
});

/* ============ Money ============ */
function renderMoney(){
  const m=money(), dd=day(dkey(today()));
  const recent=[]; Object.keys(S.days).sort().reverse().slice(0,10).forEach(k=>(S.days[k].spend||[]).forEach((s,i)=>recent.push({k,i,...s})));
  app.innerHTML=`${pageHead(MON[today().getMonth()]+' '+today().getFullYear(),'Money')}
    ${m.sal?`<div class="card">
      <p class="muted small" style="margin:0">Left to spend this month</p>
      <div class="big" style="color:${m.left<0?'var(--bad)':'inherit'}">${cur(m.left)}</div>${curAlso(m.left)?'<p style="margin:0">'+curAlso(m.left)+'</p>':''}
      <div class="bar ${m.month>m.spendable?'over':''}"><i style="width:${m.spendable?Math.min(100,m.month/m.spendable*100):0}%"></i></div>
      <div class="kv"><span>Spent this month</span><span>${cur(m.month)} of ${cur(m.spendable)}</span></div>
      <div class="kv"><span>Today</span><span>${cur(m.todaySpent)} of ${cur(m.daily)}</span></div>
      <div class="kv"><span>This week</span><span>${cur(m.week)} of ${cur(m.weekBudget)}</span></div>
      <div class="kv"> <span>Savings target</span><span>${cur(m.save)}${curAlso(m.save)} ${m.onPace?'<span class="pill">On track</span>':'<span class="pill warn">Over pace</span>'}</span></div>
    </div>`:'<div class="card"><p>Add your salary in Me → Edit setup to see your budget.</p></div>'}
    <div class="card"><h2>Log a spend</h2>
      <div class="grid2"><div><label>Amount (${sym()})</label><input id="spAmt" type="number" inputmode="decimal" placeholder="250"></div>
      <div><label>Category</label><select id="spCat">${['Food','Transport','Shopping','Bills','Fun','Health','Other'].map(c=>`<option>${c}</option>`).join('')}</select></div></div>
      <label>Note</label><input id="spNote" placeholder="e.g. groceries">
      <div class="row" style="margin-top:12px"><button id="spAdd" style="flex:1">Add</button><button class="ghost" id="spZero">Nothing spent today</button></div>
    </div>
    <div class="card"><h2>Recent</h2>
      ${recent.length?recent.slice(0,15).map(s=>`<div class="list-item"><div>${cur(s.amt)} · ${esc(s.cat)}<div class="small muted">${esc(s.note||'')} ${s.k===dkey(today())?'Today':s.k}</div></div><button class="danger" data-delspend="${s.k}|${s.i}">✕</button></div>`).join(''):'<p class="muted">Nothing yet.</p>'}
    </div>
    <div class="card"><h2>Savings calculator</h2>
      <div class="grid2"><div><label>Save per month (${sym()})</label><input id="scAmt" type="number" inputmode="numeric" value="${num(S.profile.savingsTarget)||5000}"></div>
      <div><label>For how many years</label><input id="scYrs" type="number" inputmode="numeric" value="5"></div></div>
      <label>Expected yearly return % (FD ~7, index fund ~10–12, not guaranteed)</label><input id="scRate" type="number" inputmode="decimal" value="7">
      <div id="scOut" style="margin-top:12px"></div>
    </div>
    <div class="card"><h2>Currency</h2><form id="curForm">${currencyFields(S.profile)}<button type="submit" class="ghost full" style="margin-top:12px">Save currency</button></form></div>`;
  calcSavings();
  ['scAmt','scYrs','scRate'].forEach(id=>document.getElementById(id).addEventListener('input',calcSavings));
}
function calcSavings(){
  const a=num(document.getElementById('scAmt').value), y=num(document.getElementById('scYrs').value), r=num(document.getElementById('scRate').value)/1200;
  const n=Math.round(y*12); const fv=r?a*((Math.pow(1+r,n)-1)/r)*(1+r):a*n; const put=a*n;
  document.getElementById('scOut').innerHTML=`<div class="kv"><span>You put in</span><span>${cur(put)}</span></div><div class="kv"><span>Growth</span><span>${cur(fv-put)}</span></div><div class="kv"><b>Total after ${y} yrs</b><b>${cur(fv)}</b></div>`;
}
app.addEventListener('click', e=>{
  if(e.target.id==='spAdd' || e.target.id==='spZero'){
    const zero=e.target.id==='spZero'; const amt=zero?0:num(document.getElementById('spAmt').value);
    if(!zero && amt<=0){ toast('Enter an amount'); return; }
    const dd=day(dkey(today()));
    if(!zero) dd.spend.push({amt, cat:document.getElementById('spCat').value, note:document.getElementById('spNote').value.trim(), at:Date.now()});
    setTask('spend', true, true); save(); toast(zero?'Nice, a no-spend day':'Logged '+cur(amt)); render();
  }
  const d=e.target.closest('[data-delspend]'); if(d){ const [k,i]=d.dataset.delspend.split('|'); S.days[k].spend.splice(+i,1); save(); render(); }
});

app.addEventListener('submit', e=>{
  if(e.target.id!=='curForm') return; e.preventDefault();
  const f=e.target; S.profile.currency=f.currency.value; S.profile.alsoCur=f.alsoCur.value; S.profile.fxRate=f.fxRate.value;
  save(); toast('Currency saved'); render();
});
/* ============ Me ============ */
function renderMe(){
  const p=S.profile;
  app.innerHTML=`<p class="eyebrow" style="margin-top:6px">Profile</p>
    <div class="card profile"><div class="avatar">${esc(initials())}</div><div style="min-width:0"><h2>${esc(p.name)||'You'}</h2><div class="small muted">${user?esc(user.email||''):'On this device'}</div><span class="badge">${IC.crown} Level ${level()} · ${S.xp} XP</span></div></div>
    <div class="stats"><div class="stat"><b>${IC.flame}<span class="count" data-to="${S.best||0}">${S.best||0}</span></b><span>best streak</span></div><div class="stat"><b>${IC.bolt}<span class="count" data-to="${S.xp}">${S.xp}</span></b><span>total XP</span></div><div class="stat"><b>${S.cyberDone}/${ROADMAP.length}</b><span>checkpoints</span></div></div>
    <div class="card"><div class="setting"><div><div class="t">Your setup</div><div class="s">Routine, goals, body and money</div></div><button class="ghost" id="editSetup">Edit</button></div>
      <div class="setting"><div><div class="t">Animated background</div><div class="s">Live shader behind the app. Off saves battery.</div></div><button class="switch ${bgOn()?'on':''}" id="bgToggle" aria-label="Toggle"><i></i></button></div></div>
    ${accountCard()}
    ${p.goals.cyber&&isCyber(p)?`<div class="card"><div class="card-head"><h2>Cybersec roadmap</h2><button class="link" id="cpToggle">${cpOpen?'Hide':'Show all'}</button></div>
      <p class="small muted">Tap a checkpoint to set your progress there.</p>
      ${ROADMAP.map((c,i)=>(cpOpen||Math.abs(i-S.cyberDone)<=2)?`<div class="cp ${i<S.cyberDone?'done':i===S.cyberDone?'cur':''}" data-cp="${i}"><span class="n">${i+1}</span><span>${esc(c.t)} <span class="small muted">· ${c.phase}</span></span></div>`:'').join('')}
    </div>`:''}
    <div class="card"><h2>Notifications</h2>
      <p class="small">ntfy topic (tap to copy):<br><code data-copy="${esc(S.ntfy.topic)}">${esc(S.ntfy.topic)}</code></p>
      <p class="small muted">${Object.keys(S.scheduled).length} scheduled. Open the app at least every 2 days so nags keep coming.</p>
      <div class="row wrap"><button class="ghost" id="testNtfy2">Send test</button><button class="ghost" id="resync">Schedule now</button></div>
    </div>
    <div class="card"><h2>Backup</h2>
      <p class="small muted">${user?'Your data is synced to your account. A backup file is an extra safety copy.':'Trial mode: nothing is kept after you close the page. Sign in above to keep it, or save a backup file.'}</p>
      <div class="row wrap"><button class="ghost" id="exportBtn">Save backup</button><button class="ghost" id="importBtn">Restore backup</button></div>
      <input type="file" id="importFile" accept="application/json,.json" class="hidden">
    </div>
    <div class="card"><button class="danger" id="resetBtn">Reset everything</button></div>
    <div class="footer-logo">${logoMark(28)}<span>DailU-Os · go ahead, no one is left behind</span></div>`;
}
app.addEventListener('click', e=>{
  if(e.target.id==='editSetup'){ editing=true; obStep=0; render(); }
  if(e.target.id==='editCps'){ editing=true; obStep=2; render(); }
  if(e.target.closest('#bgToggle')){ try{ localStorage.setItem('dailyos.bg', bgOn()?'0':'1'); }catch(_){} appBackground(); render(); }
  if(e.target.id==='cpToggle'){ cpOpen=!cpOpen; render(); }
  const c=e.target.closest('[data-cp]'); if(c){ const i=+c.dataset.cp; if(confirm('Set your progress to checkpoint '+(i+1)+'?')){ S.cyberDone=i; save(); render(); } }
  if(e.target.id==='resync') syncNotifications(true);
  if(e.target.id==='exportBtn'){
    const blob=new Blob([JSON.stringify(S,null,1)],{type:'application/json'}); const a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download='daily-os-backup-'+dkey(today())+'.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }
  if(e.target.id==='importBtn') document.getElementById('importFile').click();
  if(e.target.id==='resetBtn' && confirm('Delete all your data on this phone?') && confirm('Really? This can\'t be undone.')){ S=fresh(); save(); tab='today'; render(); }
});
app.addEventListener('change', e=>{
  if(e.target.id!=='importFile') return; const f=e.target.files[0]; if(!f) return;
  f.text().then(t=>{ const d=JSON.parse(t); if(!d.profile) throw 0; S=d; save(); toast('Restored'); render(); }).catch(()=>toast('Not a valid backup file'));
});

/* ============ logo ============ */
function logoMark(size=72){
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="DailU-Os logo"><rect width="64" height="64" rx="15" fill="#1c2541"/><circle cx="32" cy="32" r="17" fill="none" stroke="#d6b56d" stroke-width="4.2"/><path d="M24.5 32.6l5.3 5.3 10.4-10.6" fill="none" stroke="#d6b56d" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function wordmark(){ return `DailU-Os`; }
const EYE='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
let pendingName='';
const G_LOGO='<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.2C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>';

/* ============ accounts & sync (Firebase, optional) ============ */
// Data layout in Firestore:  users/{uid}/docs/core  and  users/{uid}/docs/m-YYYY-MM
// Each doc: { data: "<json>", updatedAt: <ms>, device: "<id>" }
let cloud=null;            // adapter {get(id), set(id,obj), list(), signIn..., signOut}
let user=null, cloudReady=false, pushT=null, pulling=false, lastSyncAt=0, authView=null;
const DEVICE = (()=>{ try{ let d=localStorage.getItem('dailyos.device'); if(!d){ d=rand(10); localStorage.setItem('dailyos.device',d); } return d; }catch(e){ return 'x'; } })();
function notifierOn(){ try{ return localStorage.getItem('dailyos.notifier')!=='0'; }catch(e){ return true; } }
function setNotifier(on){ try{ localStorage.setItem('dailyos.notifier', on?'1':'0'); }catch(e){} }
function hashStr(s){ let h=5381; for(let i=0;i<s.length;i++) h=((h<<5)+h+s.charCodeAt(i))|0; return String(h>>>0); }
function syncMeta(){ if(!S._sync) S._sync={hash:{},ts:{},dirtyAt:{}}; return S._sync; }
function corePart(){ const {profile,ntfy,xp,streak,best,lastStreakDate,cyberDone,reminders,setupDone,v}=S; return {profile,ntfy,xp,streak,best,lastStreakDate,cyberDone,reminders,setupDone,v}; }
function parts(){
  const out={core:corePart()};
  for(const k in S.days){ const id='m-'+k.slice(0,7); (out[id]=out[id]||{})[k]=S.days[k]; }
  return out;
}
function rawSave(){ try{ persist(); }catch(e){} }
function markDirty(){
  if(!user) return; const m=syncMeta(), now=Date.now(), ps=parts();
  for(const id in ps){ if(hashStr(JSON.stringify(ps[id]))!==m.hash[id] && !m.dirtyAt[id]) m.dirtyAt[id]=now; }
  if(!pushT) pushT=setTimeout(()=>{ pushT=null; pushAll(); }, 1500);
}
async function pushAll(){
  if(!user||!cloud) return; const m=syncMeta(), ps=parts();
  try{
    for(const id in ps){
      const json=JSON.stringify(ps[id]), h=hashStr(json);
      if(h===m.hash[id]) continue;
      const at=Date.now(); await cloud.set(id,{data:json, updatedAt:at, device:DEVICE});
      m.hash[id]=h; m.ts[id]=at; delete m.dirtyAt[id];
    }
    lastSyncAt=Date.now(); rawSave();
  }catch(e){ console.warn('push failed',e); }
}
function applyRemote(id, obj){
  const data=JSON.parse(obj.data);
  if(id==='core'){ Object.assign(S, data); }
  else { const ym=id.slice(2); for(const k of Object.keys(S.days)) if(k.startsWith(ym)) delete S.days[k]; Object.assign(S.days, data); }
  const m=syncMeta(); m.hash[id]=hashStr(obj.data); m.ts[id]=obj.updatedAt; delete m.dirtyAt[id];
}
// Pull newer cloud docs. On the very first sync of this device, ask which copy wins.
async function pullAll(first){
  if(!user||!cloud||pulling) return; pulling=true;
  try{
    const remote=await cloud.list(); const m=syncMeta();
    const hasRemote=!!remote.core;
    if(first && hasRemote && S.setupDone && m.ts.core===undefined){
      const useCloud=confirm('Your account already has DailU-Os data from another device.\n\nOK = use the account data on this device\nCancel = replace the account data with this device\'s data');
      if(useCloud){ const keepSched=S.scheduled; S.days={}; for(const id in remote) applyRemote(id, remote[id]); S.scheduled=keepSched||{}; setNotifier(false); }
      else { m.hash={}; m.ts={}; m.dirtyAt={}; rawSave(); pulling=false; await pushAll(); return; }
    } else if(first && hasRemote && !S.setupDone){
      S.days={}; for(const id in remote) applyRemote(id, remote[id]); if(!S.scheduled) S.scheduled={}; setNotifier(false);
      if(hasGuestImport() && confirm('This device also has DailU-Os data saved from before you had an account.\n\nOK = replace your account data with it\nCancel = keep your account data')){
        const g=takeGuestImport(); if(g){ const uid=user.uid; S=Object.assign(g,{_uid:uid,welcomeSeen:true,_sync:{hash:{},ts:{},dirtyAt:{}}}); setNotifier(true); rawSave(); pulling=false; await pushAll(); render(); return; }
      }
      takeGuestImport();
    } else if(!hasRemote){
      if(first && !S.setupDone && hasGuestImport()){
        const g=takeGuestImport();
        if(g && confirm('Found DailU-Os data saved on this device. Add it to your account so it\'s kept and synced?')){
          const uid=user.uid; S=Object.assign(g,{_uid:uid,welcomeSeen:true,_sync:{hash:{},ts:{},dirtyAt:{}}}); setNotifier(true); rawSave(); render();
        }
      }
      pulling=false; await pushAll(); return;
    } else {
      for(const id in remote){
        const r=remote[id]; if(r.device===DEVICE && r.updatedAt<=(m.ts[id]||0)) continue;
        if(r.updatedAt>(m.ts[id]||0)){
          const dirty=m.dirtyAt[id];
          if(!dirty || r.updatedAt>dirty) applyRemote(id, r);
        }
      }
    }
    if(!S.scheduled) S.scheduled={};
    lastSyncAt=Date.now(); rawSave(); render();
    pulling=false; await pushAll();
  }catch(e){ console.warn('pull failed',e); toast('Sync failed — check connection'); }
  pulling=false;
}

const FB_VER='10.12.2';
async function cloudInit(){
  const cfg=window.DAILYOS_FIREBASE; if(!cfg||!cfg.apiKey) return;
  try{
    const base='https://www.gstatic.com/firebasejs/'+FB_VER+'/';
    const [A,Au,F]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
    const app=A.initializeApp(cfg), auth=Au.getAuth(app), db=F.getFirestore(app);
    const col=()=>F.collection(db,'users',user.uid,'docs');
    cloud={
      async list(){ const snap=await F.getDocs(col()); const out={}; snap.forEach(d=>out[d.id]=d.data()); return out; },
      async set(id,obj){ await F.setDoc(F.doc(db,'users',user.uid,'docs',id), obj); },
      async google(){
        const p=new Au.GoogleAuthProvider(); p.setCustomParameters({prompt:'select_account'});
        try{ await Au.signInWithPopup(auth,p); }
        catch(e){ if(/popup|operation-not-supported|cancelled-popup/.test(e.code||'')) await Au.signInWithRedirect(auth,p); else throw e; }
      },
      emailIn:(e,pw)=>Au.signInWithEmailAndPassword(auth,e,pw),
      async emailUp(e,pw,name){
        const cred=await Au.createUserWithEmailAndPassword(auth,e,pw);
        try{ if(name) await Au.updateProfile(cred.user,{displayName:name}); }catch(_){}
        try{ await Au.sendEmailVerification(cred.user); }catch(_){}
        return cred;
      },
      reset:(e)=>Au.sendPasswordResetEmail(auth,e),
      signOut:()=>Au.signOut(auth)
    };
    Au.getRedirectResult(auth).catch(e=>toast(authMsg(e)));
    Au.onAuthStateChanged(auth, async u=>{
      const was=user; user=u; cloudReady=true;
      if(u){
        // a different person signed in on this device: start clean so data never mixes
        if(S._uid && S._uid!==u.uid){ S=fresh(); }
        S._uid=u.uid;
        if(!S.profile.name && (u.displayName||pendingName)) S.profile.name=(u.displayName||pendingName).split(' ')[0];
        S.welcomeSeen=true; authView=null; rawSave(); await pullAll(!was);
      } else if(S._uid){
        // signed out (or session ended): forget this account's data on the device and start fresh
        S=fresh(); rawSave(); lastScreen=''; tab='today';
      }
      render();
    });
  }catch(e){ console.warn('Firebase failed to load',e); cloudReady=true; render(); }
}
function authMsg(e){
  const c=(e&&e.code)||'';
  if(c.includes('invalid-credential')||c.includes('wrong-password')||c.includes('user-not-found')) return 'Wrong email or password';
  if(c.includes('email-already-in-use')) return 'That email already has an account. Sign in instead.';
  if(c.includes('weak-password')) return 'Password needs at least 8 characters';
  if(c.includes('too-many-requests')) return 'Too many tries. Wait a few minutes and try again.';
  if(c.includes('invalid-email')) return 'That email looks wrong';
  if(c.includes('unauthorized-domain')) return 'This website isn\'t authorised in Firebase yet';
  if(c.includes('network')) return 'No internet connection';
  if(c.includes('api-key')) return 'Firebase key looks wrong — tell Claude';
  if(c.includes('configuration-not-found')||c.includes('operation-not-allowed')) return 'This sign-in method isn\'t switched on in Firebase yet';
  if(c.includes('popup-closed')||c.includes('cancelled')) return 'Sign-in cancelled';
  return 'Sign-in failed'+(c?' ('+c.replace('auth/','')+')':'');
}

/* ============ shader background (WebGL) ============ */
const Shader=(()=>{
  let cv=null, gl=null, prog=null, raf=0, t0=0, uR, uT, uM, uMd, mx=0, my=0, tmx=0, tmy=0, running=false, low=false, last=0;
  const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VS='attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS=`precision highp float;uniform vec2 r;uniform float t;uniform vec2 m;uniform float md;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 R=mat2(.8,.6,-.6,.8);for(int i=0;i<4;i++){v+=a*n(p);p=R*p*2.03;a*=.5;}return v;}
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
float stroke(vec2 p,float T){float a=(fbm(p*.35+T*.02)-.5)*2.4+.35;vec2 q=rot(p,a)*vec2(1.,5.2);return fbm(q+vec2(0.,T*.05));}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*r)/min(r.x,r.y);p+=m*.04;float T=t;
  vec2 sp=p*vec2(3.2,3.2);float e=.012;
  float s0=stroke(sp,T),sx=stroke(sp+vec2(e,0.),T),sy=stroke(sp+vec2(0.,e),T);
  vec3 nr=normalize(vec3(-(sx-s0)/e*.09,-(sy-s0)/e*.09,1.));
  float li=clamp(dot(nr,normalize(vec3(-.45,.55,.75))),0.,1.);
  float sq=mix(s0,floor(s0*9.)/9.,.5);s0=sq;
  float big=fbm(p*1.1+T*.01);float sky=smoothstep(-.35,.55,p.y+big*.25);
  vec3 col;
  if(md<.5){
    vec3 navy=vec3(.055,.094,.18),ultra=vec3(.13,.23,.43),rose=vec3(.62,.42,.45),gold=vec3(.93,.70,.36),blue=vec3(.20,.33,.58);
    col=mix(navy,ultra,smoothstep(.25,.78,s0));
    col=mix(col,blue,smoothstep(.55,.9,s0)*sky*.5);
    col=mix(col,rose,sky*smoothstep(.45,.85,big)*.35);
    vec2 g=p*vec2(46.,58.);vec2 id=floor(g);vec2 f=fract(g)-.5;float rn=h(id);
    float dd=length(f-(vec2(h(id+3.1),h(id+7.7))-.5)*.6);
    float lights=step(.955,rn)*(1.-smoothstep(-.1,.25,p.y+big*.2))*smoothstep(.16,.0,dd)*(.55+.45*sin(T*1.3+rn*60.));
    col+=gold*lights*1.6;
    col+=gold*.07*(1.-sky)*smoothstep(.4,.9,s0);
  } else {
    vec3 iv=vec3(.953,.925,.863),cr=vec3(.91,.865,.77),sand=vec3(.86,.80,.69),sea=vec3(.80,.84,.88);
    col=mix(cr,iv,smoothstep(.25,.8,s0));
    col=mix(col,sand,smoothstep(.72,.95,s0)*.35);
    col=mix(col,sea,sky*.10);
  }
  col*=mix(.80,1.12,li);col+=pow(li,14.)*(md<.5?.10:.06);
  float v=smoothstep(1.4,.25,length(p*vec2(.85,1.05)));col*=mix(md<.5?.55:.92,1.,v);
  col+=(h(gl_FragCoord.xy+fract(t*.37))-.5)*.03;
  gl_FragColor=vec4(col,1.);}`;
  function init(){
    cv=document.getElementById('bg'); if(!cv) return false;
    gl=cv.getContext('webgl',{antialias:false,alpha:false,powerPreference:'low-power'}); if(!gl) return false;
    const sh=(type,src)=>{ const s=gl.createShader(type); gl.shaderSource(s,src); gl.compileShader(s); if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; };
    try{ prog=gl.createProgram(); gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS)); gl.linkProgram(prog); }catch(e){ console.warn(e); gl=null; return false; }
    gl.useProgram(prog);
    const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(prog,'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    uR=gl.getUniformLocation(prog,'r'); uT=gl.getUniformLocation(prog,'t'); uM=gl.getUniformLocation(prog,'m'); uMd=gl.getUniformLocation(prog,'md');
    addEventListener('pointermove',e=>{ tmx=e.clientX/innerWidth-.5; tmy=.5-e.clientY/innerHeight; },{passive:true});
    addEventListener('resize',size); t0=performance.now()-20000*Math.random(); return true;
  }
  function size(){ if(!cv) return; const d=low?.6:Math.min(devicePixelRatio||1,1.25); cv.width=Math.round(innerWidth*d); cv.height=Math.round(innerHeight*d); gl&&gl.viewport(0,0,cv.width,cv.height); }
  function frame(now){
    if(low && now-last<50){ raf=requestAnimationFrame(frame); return; } last=now;
    mx+=(tmx-mx)*.04; my+=(tmy-my)*.04;
    gl.uniform2f(uR,cv.width,cv.height); gl.uniform1f(uT,(now-t0)/1000); gl.uniform2f(uM,mx,my); gl.uniform1f(uMd,low?1:0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(running && !reduce) raf=requestAnimationFrame(frame);
  }
  return {
    start(lowPower){ const was=low; low=!!lowPower; if(running){ if(was!==low) size(); return; } if(!gl && !init()){ document.body.classList.add('no-webgl','static-bg'); return; } running=true; cv.style.opacity='1'; size(); raf=requestAnimationFrame(frame); },
    stop(){ running=false; cancelAnimationFrame(raf); if(cv) cv.style.opacity='0'; }
  };
})();
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState!=='visible') Shader.stop(); else if(document.body.classList.contains('landing-mode')) Shader.start(); else if(bgOn()) Shader.start(true); });

/* ============ landing / sign-in screens ============ */
const FEAT_ICONS={
  plan:'<path d="M4 7h16M4 12h10M4 17h7"/><circle cx="18" cy="16" r="3"/><path d="M17 16l.8.8 1.6-1.6"/>',
  bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  food:'<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10"/><path d="M17 21V3c-2 1.5-3 4-3 7v3h3"/>',
  money:'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.2"/>',
  path:'<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h6a3 3 0 0 0 0-6H11a3 3 0 0 1 0-6h6"/>',
  sync:'<path d="M20 12a8 8 0 0 1-14.3 4.9M4 12A8 8 0 0 1 18.3 7.1"/><path d="M18 3v4.5h-4.5M6 21v-4.5h4.5"/>'
};
const ico=k=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${FEAT_ICONS[k]}</svg>`;
function brandRow(){ return `<div class="brand">${logoMark(30)}<span>DailU-Os</span></div>`; }
function authCard(canSync){
  const up=authView==='signup';
  if(authView==='signin'||authView==='signup') return `<div class="glass auth-card">
      <h2>${up?'Create your account':'Welcome back'}</h2>
      <p class="muted small">${up?'Your DailU-Os login. No Google needed, works on every device.':'Sign in with the email and password you made for DailU-Os.'}</p>
      <div class="seg"><button type="button" class="${up?'':'on'}" data-auth="signin">Sign in</button><button type="button" class="${up?'on':''}" data-auth="signup">Create account</button></div>
      <form id="emailForm" autocomplete="on" novalidate>
        ${up?'<label>Your name</label><input name="name" autocomplete="given-name" placeholder="e.g. Naveen" required>':''}
        <label>Email</label><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" placeholder="you@example.com" required>
        <label>Password</label>
        <div class="pw"><input name="password" type="password" autocomplete="${up?'new-password':'current-password'}" placeholder="${up?'At least 8 characters':''}" required><button type="button" class="eye" aria-label="Show password">${EYE}</button></div>
        ${up?`<label>Confirm password</label><div class="pw"><input name="password2" type="password" autocomplete="new-password" required><button type="button" class="eye" aria-label="Show password">${EYE}</button></div>
        <ul class="pwrules small"><li data-rule="len">At least 8 characters</li><li data-rule="match">Passwords match</li></ul>`:''}
        <button type="submit" class="cta full" style="margin-top:18px">${up?'Create account':'Sign in'}</button>
      </form>
      ${up?'<p class="small muted center" style="margin-top:12px">We\'ll send a welcome email to confirm your address.</p>':'<div class="center" style="margin-top:4px"><button class="plain" id="forgotPw">Forgot password?</button></div>'}
      <div class="center"><button class="plain" id="authBack">← All sign-in options</button></div>
    </div>`;
  return `<div class="glass auth-card">
      <h2>Start your day right</h2>
      <p class="muted small">Free. Takes a minute. Works on your phone and laptop.</p>
      ${canSync?`<button class="google full" id="gSignIn">${G_LOGO}<span>Continue with Google</span></button>
      <button class="glass-btn full" id="emailSignIn">Continue with email</button>
      <div class="or"><span>or</span></div>`:''}
      <button class="${canSync?'plain':'cta'} full" id="localOnly">${canSync?'Try without an account':'Try it now'}</button>
      <p class="small muted center" style="margin-top:8px">${canSync?'Sign in to keep your data and sync it across devices. Without an account, nothing is kept after you close the page.':'Nothing is kept after you close the page.'}</p>
    </div>`;
}
function renderWelcome(){
  const canSync=!!(window.DAILYOS_FIREBASE&&window.DAILYOS_FIREBASE.apiKey);
  document.body.classList.add('landing-mode'); app.classList.add('wide');
  const feats=[
    ['plan','A plan that fits your day','Tell it your routine and goals once. Every morning you get a timed plan built around your work, gym and sleep.'],
    ['bell','Nags you can\'t ignore','Streaks, XP and Duolingo-style pushes. Miss a task and it lets you know before midnight.'],
    ['food','Food & macros in seconds','Type "200g rice, 100g chicken". Calories, protein, carbs and fat with a clean breakdown.'],
    ['money','Money on autopilot','Salary in, bills and savings out. See what you can spend today, this week and this month.'],
    ['path','Goals with checkpoints','Big goals become small steps. Follow a roadmap and tick off one checkpoint at a time.'],
    ['sync','Everywhere you are','Sign in with Google or email and your day follows you from phone to laptop.']
  ];
  app.innerHTML=`<div class="landing">
    <header class="topbar">${brandRow()}${authView?'':'<button class="plain topcta" data-scroll="auth">Sign in</button>'}</header>
    <section class="hero2">
      <div class="hero-copy reveal">
        <div class="eyebrow-pill"><i></i>Your life, one system</div>
        <h1 class="display">DailU<span class="dash">-</span><span class="gold">Os</span></h1>
        <p class="slogan2">Go ahead. No one is left behind.</p>
        <p class="lede">Plans, reminders, food, money and goals in one calm, beautiful place, with just enough pressure to keep you moving.</p>
        <div class="stats-row"><div><b>1</b><span>place for everything</span></div><div><b>0</b><span>cost, forever</span></div><div><b>24/7</b><span>on your side</span></div></div>
      </div>
      <div id="auth" class="reveal" style="--d:.12s">${authCard(canSync)}</div>
    </section>
    ${authView?'':`<section class="features">
      <p class="kicker reveal">What it does</p>
      <h2 class="section-title reveal">Everything your day needs.<br><span class="muted">Nothing it doesn't.</span></h2>
      <div class="feat-grid">${feats.map((f,i)=>`<article class="glass feat reveal" style="--d:${(i%3)*.08}s"><div class="feat-ico">${ico(f[0])}</div><h3>${f[1]}</h3><p>${f[2]}</p></article>`).join('')}</div>
    </section>
    <section class="steps2">
      <p class="kicker reveal">How it works</p>
      <h2 class="section-title reveal">Three steps. Then it runs your day.</h2>
      <div class="step-row">
        ${[['01','Tell it about you','Routine, goals, food and money. One minute.'],['02','Get your plan','A timed day, a checkpoint, a budget and a macro target.'],['03','Get nudged','Morning brief, smart reminders and a night heads-up.']].map((s,i)=>`<div class="step reveal" style="--d:${i*.08}s"><span class="num">${s[0]}</span><h3>${s[1]}</h3><p>${s[2]}</p></div>`).join('')}
      </div>
    </section>
    <section class="cta-band glass reveal">
      <h2>Go ahead.<br><span class="gold">No one is left behind.</span></h2>
      <button class="cta" data-scroll="auth">Get started, it's free</button>
    </section>`}
    <footer class="foot">${brandRow()}<span>Private by design · your data is yours</span></footer>
  </div>`;
  Shader.start();
  if(authView) requestAnimationFrame(()=>{ const el=document.getElementById('auth'); if(el && el.getBoundingClientRect().top>innerHeight*.5) el.scrollIntoView({block:'start'}); });
  const io=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }),{threshold:.12});
  app.querySelectorAll('.reveal').forEach(el=>io.observe(el));
}
app.addEventListener('click', e=>{ const s=e.target.closest('[data-scroll]'); if(s){ document.getElementById(s.dataset.scroll)?.scrollIntoView({behavior:'smooth',block:'center'}); } });

app.addEventListener('click', async e=>{
  const id=e.target.closest('button')?.id;
  if(id==='localOnly'){ S.welcomeSeen=true; save(); render(); }
  if(id==='emailSignIn'){ authView='signin'; render(); }
  if(id==='authBack'){ authView=null; render(); }
  if(id==='gSignIn'||id==='gSignIn2'){ try{ await cloud.google(); }catch(err){ toast(authMsg(err)); } }
  if(id==='emailSignIn2'){ authView='signin'; render(); }
  if(id==='forgotPw'){ const em=document.querySelector('#emailForm [name=email]').value.trim(); if(!em){ toast('Type your email first'); return; } try{ await cloud.reset(em); toast('Reset link sent to '+em); }catch(err){ toast(authMsg(err)); } }
  if(id==='syncNow'){ await pullAll(false); toast('Synced'); }
  if(id==='signOut' && confirm('Sign out?\n\nYour data is saved in your account and will be removed from this device until you sign in again.')){
    await pushAll(); await cloud.signOut(); user=null; S=fresh(); rawSave(); tab='today'; render();
  }
  if(id==='notifierToggle'){ setNotifier(!notifierOn()); if(notifierOn()) syncNotifications(true); render(); }
});
app.addEventListener('click', e=>{
  const t=e.target.closest('[data-auth]'); if(t){ authView=t.dataset.auth; render(); return; }
  const eye=e.target.closest('.eye'); if(eye){ const i=eye.previousElementSibling; i.type=i.type==='password'?'text':'password'; eye.classList.toggle('on', i.type==='text'); }
});
app.addEventListener('input', e=>{
  const f=e.target.form; if(!f||f.id!=='emailForm'||!f.password2) return;
  const pw=f.password.value, ok1=pw.length>=8, ok2=pw.length>0&&pw===f.password2.value;
  f.querySelector('[data-rule=len]').classList.toggle('ok',ok1); f.querySelector('[data-rule=match]').classList.toggle('ok',ok2);
});
app.addEventListener('submit', async e=>{
  if(e.target.id!=='emailForm') return; e.preventDefault();
  const f=e.target, up=authView==='signup', em=f.email.value.trim(), pw=f.password.value;
  if(!/^\S+@\S+\.\S+$/.test(em)){ toast('Enter a valid email'); return; }
  if(up){
    const name=f.name.value.trim();
    if(!name){ toast('Add your name'); return; }
    if(pw.length<8){ toast('Password needs at least 8 characters'); return; }
    if(pw!==f.password2.value){ toast('Passwords don\'t match'); return; }
    pendingName=name;
  } else if(!pw){ toast('Enter your password'); return; }
  const btn=f.querySelector('button[type=submit]'); btn.disabled=true; btn.textContent=up?'Creating account…':'Signing in…';
  try{
    if(up){ await cloud.emailUp(em,pw,pendingName); toast('Account created. Check your email to confirm it.'); }
    else await cloud.emailIn(em,pw);
  }catch(err){ toast(authMsg(err)); btn.disabled=false; btn.textContent=up?'Create account':'Sign in'; }
});
function accountCard(){
  const canSync=!!(window.DAILYOS_FIREBASE&&window.DAILYOS_FIREBASE.apiKey);
  if(!canSync) return `<div class="card"><h2>Account & sync</h2><p class="small muted">Sync across devices isn't connected yet. Your data lives on this device; use Backup to move it.</p></div>`;
  if(!user) return `<div class="card"><h2>Account & sync</h2><p class="small muted">You're in trial mode. Sign in to keep everything you've set up and sync it across devices. Otherwise it's cleared when you close the page.</p>
      <button class="google full" id="gSignIn2">${G_LOGO}<span>Continue with Google</span></button>
      <button class="ghost full" style="margin-top:10px" id="emailSignIn2">Continue with email</button></div>`;
  const t=lastSyncAt?new Date(lastSyncAt):null;
  return `<div class="card"><h2>Account & sync</h2>
    <div class="kv"><span>Signed in as</span><span>${esc(user.email||user.displayName||'')}</span></div>
    <div class="kv"><span>Last synced</span><span>${t?fmt12(pad(t.getHours())+':'+pad(t.getMinutes())):'—'}</span></div>
    <div class="list-item" style="border-top:1px solid var(--line);margin-top:6px"><div>Send nags from this device<div class="small muted">Turn on for one device only, so you don't get every nag twice.</div></div>
      <button class="switch ${notifierOn()?'on':''}" id="notifierToggle" aria-label="Toggle"><i></i></button></div>
    <div class="row wrap" style="margin-top:8px"><button class="ghost" id="syncNow">Sync now</button><button class="danger" id="signOut">Sign out</button></div>
  </div>`;
}

/* ============ boot ============ */
render();
syncNotifications();
cloudInit();
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible'){ render(); syncNotifications(); if(user) pullAll(false); } else if(user){ pushAll(); } });
setInterval(()=>{ if(user && document.visibilityState==='visible') pullAll(false); }, 60000);
if('serviceWorker' in navigator && location.protocol==='https:') navigator.serviceWorker.register('sw.js').catch(()=>{});
