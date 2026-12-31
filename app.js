'use strict';
{
const $=i=>document.getElementById(i),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const R=n=>Math.round(((+n||0)+Number.EPSILON)*100)/100,F=n=>(n<0?'-':'')+Math.abs(R(n)).toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2}),RM=n=>(n<0?'-':'')+'RM\u00a0'+F(Math.abs(n));
const num=s=>{const n=Number(String(s??'').replace(/rm|,|\s/gi,''));return Number.isFinite(n)?R(n):NaN};
const p2=n=>String(n).padStart(2,'0'),Y=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),D=s=>{const[a,b,c]=s.split('-');return new Date(+a,b-1,+(c||1))};
const today=()=>Y(new Date()),add=(s,n)=>{const d=D(s);d.setDate(d.getDate()+n);return Y(d)},addM=(m,n)=>{const d=D(m);d.setMonth(d.getMonth()+n);return Y(d).slice(0,7)};
const dayIn=(m,d)=>m+'-'+p2(Math.min(d,new Date(+m.slice(0,4),+m.slice(5),0).getDate()));
const nice=s=>D(s).toLocaleDateString('en-MY',{day:'numeric',month:'short'}),mon=m=>D(m).toLocaleDateString('en-MY',{month:'long',year:'numeric'});
const weekOf=s=>add(s,-((D(s).getDay()+6)%7)),gap=(a,b)=>Math.round((D(b)-D(a))/864e5),nid=p=>p+'-'+crypto.randomUUID().slice(0,13);
const CATS=['Food','Groceries','Petrol and transport','Bills','Shopping','Family','Health','Fun','Other'],KIND=['Salary','Claim','Commission','Bonus','Other'];
const TABS=['home','income','commitments','spending','planning','increment','next'];
let col,photos,docs=new Map(),ready=false,failed='',month=today().slice(0,7),chain=Promise.resolve(),form=null,photo=null,rInit=false,tt;

/* dark first; light is remembered on this device */
const root=document.documentElement,isLight=()=>root.dataset.mode==='light',lookLabel=()=>document.querySelectorAll('[data-look] span').forEach(e=>e.textContent=isLight()?'Dark mode':'Light mode');
try{if(localStorage.getItem('look')==='light')root.dataset.mode='light'}catch{}
document.querySelectorAll('[data-look]').forEach(b=>b.onclick=()=>{root.dataset.mode=isLight()?'dark':'light';try{localStorage.setItem('look',root.dataset.mode)}catch{}lookLabel()});lookLabel();

/* storage */
const say=(m,...acts)=>{const t=$('toast');(['bill','grp'].map($).find(x=>x.open)||document.body).append(t);t.innerHTML='';const s=document.createElement('span');s.textContent=m;t.append(s);acts.forEach(([l,f])=>{const b=document.createElement('button');b.textContent=l;b.onclick=()=>{t.hidden=true;f()};t.append(b)});t.hidden=false;clearTimeout(tt);t.onclick=()=>t.hidden=true;tt=setTimeout(()=>t.hidden=true,acts.length?6000:2500)};
const run=f=>{const p=chain.then(f);chain=p.catch(e=>say(e?.name==='QuotaExceededError'?'Not saved. This device is out of space.':'Not saved. Close the app, open it again and retry.'));return p.then(()=>true,()=>false)};
const put=(id,d)=>run(()=>col.doc(id).set(d)),del=id=>run(()=>col.doc(id).delete());
const all=k=>[...docs].filter(([,d])=>d.k===k).map(([id,d])=>({id,...d}));
const spends=()=>all('spend').flatMap(m=>Object.entries(m.items||{}).filter(([,v])=>v).map(([id,v])=>({id,...v})));
const putS=(m,id,v)=>run(async()=>{const r=col.doc('spend-'+m),s=await r.get();if(s.exists)await r.update({items:{[id]:v}});else if(v)await r.set({k:'spend',items:{[id]:v}})});
const remove=(id,msg)=>{const old=docs.get(id);const{...c}=old;del(id).then(ok=>ok&&say(msg||'Deleted.',['Undo',()=>put(id,c)]))};

/* money rules */
const S=()=>docs.get('settings');
const dueOn=(c,m)=>m<c.start||(c.end&&m>c.end)||(c.rep==='once'&&m!==c.start)||(c.rep==='yearly'&&m.slice(5)!==c.start.slice(5))?null:dayIn(m,c.day);
const occ=m=>all('commit').map(c=>({c,m,due:dueOn(c,m),pid:'pay_'+c.id+'_'+m})).filter(o=>o.due).map(o=>({...o,pay:docs.get(o.pid)}));
const nextPay=()=>{const t=today(),m=t.slice(0,7),a=dayIn(m,S().payday);return a>t?a:dayIn(addM(m,1),S().payday)};
const payOn=(d,k)=>{let m=d.slice(0,7);if(dayIn(m,S().payday)>d)m=addM(m,-1);return dayIn(addM(m,k),S().payday)};
const base=()=>payOn(S().date,0),cycle=k=>[payOn(today(),k),payOn(today(),k+1)];
const dueIn=(a,b)=>{const l=[];for(let m=a.slice(0,7);m<=b.slice(0,7);m=addM(m,1))l.push(...occ(m).filter(x=>x.due>=a&&x.due<b));return l};
let cyc=0,showPaid=false;
// plans that repeat every day or week; a tick is a spending entry with a matching id
const repeats=()=>all('plan').filter(p=>['daily','weekdays','weekly'].includes(p.rep)),tickId=(p,key)=>'pl_'+p.id+'_'+key,ticked=()=>new Set(spends().map(x=>x.id));
const byDay=p=>p.rep!=='weekly',offDay=(p,d)=>p.rep==='weekdays'&&[0,6].includes(D(d).getDay());
const keepFor=(p,pay,has)=>{let n=0;const t=today();for(let d=byDay(p)?(p.start>t?p.start:t):weekOf(t);d<pay;d=add(d,byDay(p)?1:7))if(!offDay(p,d)&&!has.has(tickId(p,d)))n++;return R(n*p.amt)};
function calc(){
 const s=S(),o=s.date,t=today(),ok=d=>d&&d>=o,sum=(a,f)=>a.reduce((x,y)=>x+f(y),0),sp=spends();
 const bal=R(s.open+sum(all('income').filter(i=>i.got&&(ok(i.date)||i.count)),i=>i.amt)-sum(all('pay').filter(p=>ok(p.date)),p=>p.amt)-sum(sp.filter(x=>ok(x.date)),x=>x.amt)-sum(all('plan').filter(p=>p.done&&ok(p.date)),p=>p.amt)-sum(all('goal'),g=>sum(Object.values(g.moves||{}).filter(Boolean),m=>ok(m.date)?m.amt:0)));
 const pay=nextPay(),last=add(pay,-1).slice(0,7),due=[];
 due.push(...dueIn(base(),pay).filter(x=>!x.pay));
 due.sort((a,b)=>a.due<b.due?-1:1);
 const plans=all('plan').filter(p=>!p.done&&p.month<=last),bills=R(sum(due,x=>x.c.amt)),has=ticked(),reg=R(sum(repeats(),p=>keepFor(p,pay,has))),pl=R(sum(plans,p=>p.amt)+reg),safe=R(bal-bills-pl);
 const w=weekOf(t),wk=R(sum(sp.filter(x=>x.date>=w&&x.date<=t&&ok(x.date)&&!x.plan),x=>x.amt));
 const allow=R((safe+wk)*Math.min(1,7/gap(w,pay)));
 return{bal,pay,due,plans,bills,pl,safe,wk,allow,left:R(Math.min(allow-wk,safe))}
}

/* screens */
const IC={cal:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',home:'M3 11l9-7 9 7v9H3zM10 20v-6h4v6',car:'M4 17v-5l2-5h12l2 5v5zM6 17v2M18 17v2M4 12h16M7.5 14.6h.01M16.5 14.6h.01',phone:'M7 3h10v18H7zM11 18h2',bolt:'M13 3L5 14h6l-1 7 8-11h-6z',drop:'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',wifi:'M4 10c5-4.5 11-4.5 16 0M7.5 14c3-2.4 6-2.4 9 0M12 18h.01',shield:'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',card:'M3 6h18v12H3zM3 10h18M6 15h4',book:'M5 4h14v16H5zM9 4v16',tv:'M3 5h18v12H3zM8 21h8',people:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 2.5-6 6-6s6 2 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3 2.6 3 5.5',receipt:'M6 3v18l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5V3zM9 8h6M9 12h6',fork:'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2.5 1.5-3.5 5-3 10h3',basket:'M3 9h18l-2 11H5zM8 9l3-6M16 9l-3-6',fuel:'M5 21V4h9v17M3 21h13M5 10h9M14 8h3l2 3v7a1.5 1.5 0 0 1-3 0v-4h-2',bag:'M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2',heart:'M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20z',star:'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z',dots:'M5 12h.01M12 12h.01M19 12h.01',in:'M12 3v12M7 10l5 5 5-5M4 20h16',flag:'M5 21V4h13l-3 4.5 3 4.5H5',up:'M4 17l6-6 4 4 6-8M14 7h6v6',scan:'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16',moon:'M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z',sync:'M4 9h16M4 15h16',cash:'M3 6h18v12H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',gift:'M4 10h16v11H4zM3 6h18v4H3zM12 6v15'};
const svg=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`,tile=(n,c)=>`<span class="ic"${c?` style="--c:${c}"`:''}>${svg(n)}</span>`;
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=e.parentElement.classList.contains('scan')?`<i>${svg(e.dataset.i)}</i>`:svg(e.dataset.i));
const CI={'Food':['fork','#ff9d5c'],'Groceries':['basket','#6fd08c'],'Petrol and transport':['fuel','#ffd166'],'Bills':['receipt','#7fb2ff'],'Shopping':['bag','#ff8fc0'],'Family':['people','#b79bff'],'Health':['heart','#ff7f7a'],'Fun':['star','#5fd3d8'],'Other':['dots','#a3a8b3']},cat=k=>tile(...(CI[k]||CI.Other));
const KI={Salary:'cash',Claim:'receipt',Commission:'up',Bonus:'gift',Other:'in'};
const billIcon=n=>(([[/house|home|rent|rumah|sewa|mortgage|condo|maint/,'home'],[/car|kereta|motor|road ?tax|park|toll|tng/,'car'],[/petrol|fuel|minyak/,'fuel'],[/phone|celcom|maxis|digi|umobile|u mobile|hotlink|telco|mobile/,'phone'],[/tnb|electric|elektrik|power/,'bolt'],[/water|air|syabas/,'drop'],[/wifi|internet|unifi|fibre|broadband|time/,'wifi'],[/insur|takaful|medical|prudential|aia/,'shield'],[/card|kad|loan|ptptn|shopee|spay|atome|bnpl/,'card'],[/school|tuition|taska|tadika|kid|child|anak|nursery/,'book'],[/netflix|astro|spotify|disney|youtube|tv/,'tv'],[/parent|mak|ayah|family|mum|mom|dad|wife|husband/,'people'],[/sav|asb|tabung|invest/,'gift']].find(([r])=>r.test(String(n).toLowerCase()))||[0,'receipt'])[1]);
const li=(a,empty)=>a.length?a.join(''):`<li class="mut">${empty}</li>`;
let quick=[];
function chips(){const from=add(today(),-60),m=new Map();spends().filter(x=>x.date>=from&&!x.claim&&!x.plan).forEach(x=>{const k=x.name.toLowerCase()+'|'+x.amt+'|'+x.cat,o=m.get(k)||{...x,n:0};o.n++;m.set(k,o)});quick=[...m.values()].filter(x=>x.n>1).sort((a,b)=>b.n-a.n).slice(0,6);
 document.querySelectorAll('[data-chips]').forEach(e=>{e.hidden=!quick.length;e.innerHTML=quick.map((x,i)=>`<button data-q="${i}">${cat(x.cat)}<span>${E(x.name)} ${RM(x.amt)}</span></button>`).join('')});$('h-quick').hidden=!quick.length}
// looks ahead one pay period at a time; each starts with what the one before leaves
let ahead=1;const opened=new Set();
const lastPay=()=>all('income').filter(i=>i.kind==='Salary'&&i.got).sort((a,b)=>a.date<b.date?1:-1)[0];
const usual=()=>S().salary??lastPay()?.amt??0;
function fore(k){const c=calc(),t=today(),[a,b]=cycle(k),from=k?a:t,sum=l=>R(l.reduce((s,x)=>s+x.amt,0)),label=add(b,-1).slice(0,7);
 const exp=all('income').filter(i=>!i.got&&i.date>=from&&i.date<b).map(i=>({name:i.name||i.kind,amt:i.amt,sub:'Expected '+nice(i.date),form:'income',arg:i.id,kind:i.kind}));
 const early=all('income').some(i=>i.got&&i.kind==='Salary'&&k===1&&i.date>=add(a,-7)&&i.date<a);
 if(k&&!early&&!exp.some(x=>x.kind==='Salary'))exp.unshift({name:'Salary',amt:usual(),sub:usual()?'Your usual salary, tap to change':'Tap to type your salary',form:'usual',arg:'1'});
 const com=(k?dueIn(a,b).filter(x=>!x.pay):c.due).map(x=>({name:x.c.name,amt:x.c.amt,sub:'Due '+nice(x.due),form:'commit',arg:x.c.id}));
 const has=ticked(),reg=repeats().map(p=>{let n=0;const step=byDay(p)?1:7;let d=byDay(p)?(p.start>from?p.start:from):weekOf(from);if(k&&!byDay(p)&&d<a)d=add(d,7);for(;d<b;d=add(d,step))if(!offDay(p,d)&&!has.has(tickId(p,d)))n++;return{name:p.name,amt:R(n*p.amt),sub:`${n} ${byDay(p)?'day':'week'}${n===1?'':'s'} at ${RM(p.amt)}`,form:'plan',arg:p.id}}).filter(x=>x.amt);
 const once=(k?all('plan').filter(p=>!p.rep&&!p.done&&p.month===label):c.plans).map(p=>({name:p.name,amt:p.amt,sub:mon(p.month),form:'plan',arg:p.id}));
 const start=k?fore(k-1).end:c.bal,inn=sum(exp),need=R(sum(com)+sum(reg)+sum(once));
 return{a,b,label,start,exp,com,reg,once,inn,need,end:R(start+inn-need)}}
const V={
next(){const f=fore(ahead),wait=all('income').filter(i=>!i.got&&i.date<today());
 $('n-cyc').innerHTML=`<button data-ahead="-1" aria-label="Earlier" ${ahead?'':'disabled'}>‹</button><span>${nice(f.a)} to ${nice(add(f.b,-1))}</span><button data-ahead="1" aria-label="Later" ${ahead<6?'':'disabled'}>›</button>`;
 $('n-t').textContent=['This month','Next month'][ahead]||'Looking ahead';
 $('n-lab').textContent=f.end<0?'You will be short by':'You will have left';$('n-end').textContent=RM(Math.abs(f.end));$('n-end').className=f.end<0?'late':'';
 $('n-say').innerHTML=`You need <b>${RM(f.need)}</b> and <b>${RM(f.inn)}</b> is coming in.`;
 const sec=(id,h,sign,l,empty)=>`<li class="fold"><button data-fold="${id}" aria-expanded="${opened.has(id)}"><span class="nm">${h}</span><span class="amt">${sign} ${RM(l.reduce((s,x)=>s+x.amt,0))}</span><span class="pm" aria-hidden="true">›</span></button>${opened.has(id)?`<ul class="list calm">${l.map(x=>`<li><button class="bill" data-form="${x.form}" data-arg="${E(x.arg)}"><span class="nm">${E(x.name)}<small>${E(x.sub)}</small></span><span class="amt">${RM(x.amt)}</span></button></li>`).join('')||`<li class="mut">${empty}</li>`}</ul>`:''}</li>`;
 $('n-list').innerHTML=`<li class="fold plain"><span class="nm">${ahead?'Left from before':'In your account now'}</span><span class="amt ${f.start<0?'late':''}">${RM(f.start)}</span></li>`+sec('in','Money coming in','+',f.exp,'Nothing expected.')+sec('com','Commitments','−',f.com,'No commitments.')+sec('reg','Regular plans','−',f.reg,'No daily or weekly plans.')+sec('once','One-time plans','−',f.once,'Nothing planned yet.')+`<li class="fold plain tot"><span class="nm">Left on ${nice(add(f.b,-1))}</span><span class="amt ${f.end<0?'late':'hi'}">${RM(f.end)}</span></li>`;
 $('n-wait').hidden=!wait.length;$('n-wait').textContent=`Not counted: ${RM(wait.reduce((s,i)=>s+i.amt,0))} you are still waiting for. To count it, open Income and change its date to the day you expect it.`},
home(){const c=calc(),who=S().name,t=today(),over=c.left<0,none=c.safe<=0&&c.left<=0,txt=F(Math.abs(c.left)),used=c.allow>0?Math.min(1,c.wk/c.allow):1;
 $('h-ring').style.strokeDashoffset=100-(used<.005?0:used*100);$('h-ring').style.opacity=used<.005?0:1;$('h-ring').style.stroke=over||none?'var(--bad)':'';
 $('h-mid').innerHTML=`<span>${none?'You are short by':over?'Over this week by':'You can spend'}</span><strong style="font-size:${txt.length>9?36:txt.length>7?42:48}px" class="${over||none?'late':''}"><span style="font-size:.45em;letter-spacing:0">RM</span> ${none?F(Math.abs(c.safe)):txt}</strong><span>${none?'before payday':over?`budget was RM ${F(Math.max(0,c.allow))}`:repeats().length?'extra this week':'this week'}</span>`;
 $('h-name').textContent=who?`Hi ${who}`:'Hi there';$('h-addname').hidden=!!who;$('h-say').innerHTML=`You have <b style="color:var(--ink)">${RM(c.bal)}</b> in the bank. `+(none?`<b class="late">You are short by ${RM(Math.abs(c.safe))}</b> before payday, so hold your spending for now.`:over?`<b class="late">You are over by ${RM(-c.left)}</b> this week.`:`You can spend only <b style="color:var(--ink)">${RM(c.left)}</b>${repeats().length?' extra':''} this week.`);
 $('h-note').textContent=`Payday is ${nice(c.pay)}.`;
 const w=weekOf(t),sp=spends(),tot=f=>sp.filter(f).reduce((s,x)=>s+x.amt,0);
 $('h-days').innerHTML=[['Spent today',tot(x=>x.date===t)],['Spent this week',tot(x=>x.date>=w&&x.date<=t)]].map(([l,v])=>`<div>${l}<b>${RM(v)}</b></div>`).join('');
 $('h-figs').innerHTML=[['In your account',RM(c.bal)],['Commitments still to pay','- '+RM(c.bills),c.bills],['Plans','- '+RM(c.pl),c.pl]].filter(x=>x.length<3||x[2]).map(([l,v])=>`<li><span class="nm">${l}</span><span class="amt">${v}</span></li>`).join('')+`<li class="tot"><span class="nm">Left until payday</span><span class="amt ${c.safe<0?'late':'hi'}">${RM(c.safe)}</span></li>`;
 const reps=repeats().filter(p=>p.start<=t&&!(byDay(p)&&offDay(p,t)));$('h-today').hidden=!reps.length;$('h-rep').innerHTML=reps.map(p=>repRow(p,ticked(),0)).join('');
 const nx=fore(1);$('h-next').innerHTML=`<span class="nm">Next month<small>${nice(nx.a)} to ${nice(add(nx.b,-1))}</small></span><span class="amt ${nx.end<0?'late':''}">${nx.end<0?'Short '+RM(-nx.end):RM(nx.end)+' left'}</span><span aria-hidden="true">›</span>`;
 $('h-cnt').textContent=c.due.length?`${c.due.length} left`:'';
 const ents=entries(c.due);$('h-due').innerHTML=li(ents.slice(0,4).map(e=>entry(e,`<span class="${e.due<=t?'late':''}">${e.due<t?'Late, was due '+nice(e.due):e.due===t?'Due today':'Due '+nice(e.due)}</span>`)),all('commit').length?'All paid. Nothing left before payday.':'Add your commitments and they will show here.');$('h-all').hidden=ents.length<5;$('h-all').textContent=`See all ${c.due.length}`;
 $('h-inc').hidden=!all('income').some(i=>!i.got);
 $('h-in').innerHTML=li(all('income').filter(i=>!i.got).sort((a,b)=>a.date<b.date?-1:1).map(incRow),'Nothing waiting. Claims you have not been paid for show here.');chips()},
income(){const a=all('income').filter(i=>i.date.startsWith(month)).sort((x,y)=>x.date<y.date?1:-1),t=k=>a.filter(i=>i.got&&(k?i.kind===k:1)).reduce((s,i)=>s+i.amt,0);
 $('i-figs').innerHTML=[['Received',t(),1],['Salary',t('Salary')],['Claims',t('Claim')],['Commission',t('Commission')]].map(([l,v,h])=>`<div>${l}<b class="${h?'hi':''}">${RM(v)}</b></div>`).join('');
 $('i-list').innerHTML=li(a.map(incRow),`No income in ${mon(month)} yet.`)},
commitments(){const t=today(),[a,b]=cycle(cyc),o=[...(cyc?[]:dueIn(base(),a).filter(x=>!x.pay)),...dueIn(a,b)].sort((x,y)=>!!x.pay-!!y.pay||(x.due<y.due?-1:1)),orph=all('pay').filter(p=>p.date>=a&&p.date<b&&!docs.get(p.id.slice(4,-8))),paid=o.filter(x=>x.pay).reduce((s,x)=>s+x.pay.amt,0)+orph.reduce((s,p)=>s+p.amt,0),un=o.filter(x=>!x.pay).reduce((s,x)=>s+x.c.amt,0),np=o.filter(x=>x.pay).length+orph.length,n=o.length+orph.length,ex=R(o.reduce((s,y)=>s+extra(y.pay),0));
 $('c-cyc').innerHTML=`<button data-cyc="-1" aria-label="Previous pay period">‹</button><span>${nice(a)} to ${nice(add(b,-1))}</span><button data-cyc="1" aria-label="Next pay period">›</button>`;
 $('c-top').hidden=!n;$('c-prog').textContent=un?RM(un):'All paid';$('c-bar').style.width=(n?np/n*100:0)+'%';
 $('c-sum').textContent=`${un?'left to pay, ':''}${np} of ${n} done${ex?`. You paid ${RM(Math.abs(ex))} ${ex>0?'more':'less'} than planned`:''}`;
 const left=o.filter(x=>!x.pay),todo=entries(left),late=todo.filter(x=>x.due<t),next=todo.filter(x=>x.due>=t),group=(h,l,cls)=>`<h3 class="${cls||''}">${h}</h3><ul class="list">${l.map(x=>entry(x)).join('')}</ul>`;
 $('c-list').innerHTML=n?[...new Set(late.map(x=>x.due))].map(d=>group('Late, was due '+nice(d),late.filter(x=>x.due===d),'late')).join('')+[...new Set(next.map(x=>x.due))].map(d=>group(d===t?'Due today':'Due '+nice(d),next.filter(x=>x.due===d),d===t?'late':'')).join(''):'<p class="mut">No commitments in this pay period. Add house, car, phone and other bills once, and they come back every month.</p>';
 $('c-list').hidden=!!n&&!todo.length;$('c-done').hidden=!np;$('c-dt').innerHTML=`<span class="nm">Paid (${np})</span><span>${RM(paid)}</span><span aria-hidden="true">${showPaid?'−':'+'}</span>`;$('c-dt').setAttribute('aria-expanded',showPaid);$('c-dl').hidden=!showPaid;
 $('c-dl').innerHTML=o.filter(x=>x.pay).map(x=>line(x,nice(x.pay.date)+extraText(extra(x.pay)))).join('')+orph.map(p=>`<li class="done"><input type="checkbox" class="tick" checked data-pay="${E(p.id)}" aria-label="${E(p.name)} paid"><span class="nm">${E(p.name)}<small>${nice(p.date)}, commitment deleted</small></span><span class="amt">${RM(p.amt)}</span></li>`).join('')},
spending(){const a=spends(),q=$('s-q').value.trim().toLowerCase(),t=today(),w0=weekOf(t),wk=[];for(let i=5;i>=0;i--){const w=add(w0,-7*i);wk.push([w,a.filter(x=>x.date>=w&&x.date<add(w,7)).reduce((s,x)=>s+x.amt,0)])}
 const mx=Math.max(1,...wk.map(x=>x[1]));$('s-weeks').innerHTML=wk.map(([w,v])=>`<span>${w===w0?'This week':'From '+nice(w)}</span><div class="bar"><i class="${w===w0?'h':''}" style="width:${v/mx*100}%"></i></div><b>${RM(v)}</b>`).join('');
 const mth=a.filter(x=>x.date.startsWith(month)),c=CATS.map(k=>[k,mth.filter(x=>x.cat===k).reduce((s,x)=>s+x.amt,0)]).filter(x=>x[1]).sort((x,y)=>y[1]-x[1]);
 $('s-cath').textContent=mon(month)+' by category';$('s-cats').innerHTML=c.length?c.map(([k,v])=>`${cat(k)}<div>${k}<div class="bar" style="margin-top:4px"><i style="--c:${CI[k][1]};width:${v/c[0][1]*100}%"></i></div></div><b>${RM(v)}</b>`).join(''):'<span class="mut" style="grid-column:1/-1">Nothing spent this month yet.</span>';
 const l=mth.filter(x=>!q||(x.name+' '+x.cat).toLowerCase().includes(q)).sort((x,y)=>x.date<y.date?1:x.date>y.date?-1:(y.at||0)-(x.at||0)),days=[...new Set(l.map(x=>x.date))];
 $('s-list').innerHTML=days.length?days.map(d=>{const g=l.filter(x=>x.date===d);return`<p class="day row sp"><span>${d===t?'Today':D(d).toLocaleDateString('en-MY',{weekday:'long',day:'numeric',month:'short'})}</span><span>${RM(g.reduce((s,x)=>s+x.amt,0))}</span></p><ul class="list">${g.map(x=>`<li>${cat(x.cat)}<button class="ed nm" data-form="spend" data-arg="${E(x.id)}"><b>${E(x.name)}</b><small>${E(x.cat)}${x.claim?', claimable':''}${x.date<S().date?', before your starting balance':''}</small></button><span class="amt">${RM(x.amt)}</span></li>`).join('')}</ul>`}).join(''):`<p class="mut" style="padding-top:16px">${q?'Nothing matches that search.':'No spending here yet. Scan a receipt or type it in.'}</p>`;chips()},
planning(){const rp=repeats(),has=ticked(),pay=nextPay();$('p-rep').hidden=!rp.length;$('p-reps').innerHTML=rp.map(p=>repRow(p,has,1)).join('');$('p-keep').textContent=`${RM(rp.reduce((s,p)=>s+keepFor(p,pay,has),0))} kept for these until payday, ${nice(pay)}.`;
 const a=all('plan').filter(p=>p.month===month&&!p.rep),un=a.filter(p=>!p.done).reduce((s,p)=>s+p.amt,0);
 $('p-sum').innerHTML=`<b style="color:var(--ink)">${RM(un)}</b> set aside for plans in ${mon(month)}. Tick a plan when you have paid for it.`;
 $('p-list').innerHTML=li(a.sort((x,y)=>x.done-y.done).map(p=>`<li class="${p.done?'done':''}"><input type="checkbox" class="tick" data-plan="${E(p.id)}" ${p.done?'checked':''} aria-label="${E(p.name)} done"><button class="ed nm" data-form="plan" data-arg="${E(p.id)}"><b>${E(p.name)}</b><small>${p.done?'Paid '+nice(p.date):'Not paid yet'}</small></button><span class="amt">${RM(p.amt)}</span></li>`),`Nothing planned for ${mon(month)}.`);
 $('g-list').innerHTML=all('goal').map(g=>{const v=saved(g),n=g.by&&v<g.target?Math.max(1,(D(g.by)-D(today().slice(0,7)))/2.63e9):0;return`<div class="card"><div class="row sp"><h3 class="nm">${E(g.name)}</h3><button class="txt" data-form="goal" data-arg="${E(g.id)}">Edit</button></div><p style="margin-bottom:8px"><b>${RM(v)}</b> of ${RM(g.target)}</p><div class="bar"><i class="h" style="width:${Math.min(100,v/g.target*100)}%"></i></div><div class="row sp" style="margin-top:10px"><span class="mut sm">${v>=g.target?'Goal reached':n?`About ${RM((g.target-v)/Math.round(n))} a month until ${mon(g.by)}`:RM(g.target-v)+' to go'}</span><button data-form="move" data-arg="${E(g.id)}">Add or take out</button></div></div>`}).join('')||'<p class="mut">No goals yet. Try an emergency fund, Raya or road tax.</p>'},
increment(){if(!rInit){rInit=true;const r=docs.get('raise');RF.forEach(k=>{if(r?.[k]!=null&&!$('r-'+k).dataset.t)$('r-'+k).value=r[k]})}raise()}};
const repRow=(p,has,full)=>{const t=today(),day=byDay(p),key=day?t:weekOf(t),on=has.has(tickId(p,key)),x=on&&spends().find(s=>s.id===tickId(p,key));
 const strip=full&&day?`<div class="wkd" style="grid-template-columns:repeat(${p.rep==='weekdays'?5:7},1fr)">${(p.rep==='weekdays'?[0,1,2,3,4]:[0,1,2,3,4,5,6]).map(i=>{const d=add(weekOf(t),i),off=d>t||d<p.start;return`<label>${'MTWTFSS'[i]}<input type="checkbox" class="tick" data-rep="${E(p.id)}" data-key="${d}" ${has.has(tickId(p,d))?'checked':''} ${off?'disabled':''} aria-label="${E(p.name)}, ${nice(d)}"></label>`}).join('')}</div>`:'';
 return`<li class="${on&&!strip?'done':''}" style="flex-wrap:wrap">${strip?'':`<input type="checkbox" class="tick" data-rep="${E(p.id)}" data-key="${key}" ${on?'checked':''} ${p.start>t?'disabled':''} aria-label="${E(p.name)} ${day?'today':'this week'}">`}<button class="bill" data-form="${full?'plan':'rep'}" data-arg="${E(full?p.id:p.id+'|'+key)}">${cat(p.cat)}<span class="nm"><b>${E(p.name)}</b><small>${strip?(p.rep==='weekdays'?'Monday to Friday':'Every day'):on?'Done'+(extraText(R(x.amt-(x.pamt||x.amt)))||', '+nice(x.date)):day?'Today':'This week'}</small></span><span class="amt">${RM(x&&!strip?x.amt:p.amt)}</span></button>${strip}</li>`};
const saved=g=>R(Object.values(g.moves||{}).filter(Boolean).reduce((s,m)=>s+m.amt,0));
const line=(x,sub)=>`<li class="${x.pay?'done':''}"><input type="checkbox" class="tick" data-pay="${E(x.pid)}" data-c="${E(x.c.id)}" data-m="${x.m}" ${x.pay?'checked':''} aria-label="${E(x.c.name)} paid"><button class="bill" data-bill="${E(x.pid)}"><span class="nm">${E(x.c.name)}${sub?`<small>${sub}</small>`:''}</span><span class="amt">${RM(x.pay?x.pay.amt:x.c.amt)}</span></button></li>`;
// bills going to the same account become one transfer
const acct=c=>String(c.acc||'').replace(/[\s-]/g,'');let groups=new Map();
const entries=l=>{const m=new Map();groups=new Map();l.forEach(x=>{const k=acct(x.c);if(k)m.set(k,[...(m.get(k)||[]),x])});const out=[];l.forEach(x=>{const k=acct(x.c),g=m.get(k);if(!k||g.length<2)out.push({due:x.due,x});else if(!groups.has(k)){const e={due:g.reduce((d,y)=>y.due<d?y.due:d,x.due),k,xs:g,bank:g.map(y=>y.c.bank).find(Boolean)||'Bank',amt:R(g.reduce((t,y)=>t+y.c.amt,0))};groups.set(k,e);out.push(e)}});return out.sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:0)};
const entry=(e,sub)=>e.x?line(e.x,sub):`<li><input type="checkbox" class="tick" data-gpay="${E(e.k)}" aria-label="${E(e.bank)} transfer paid, ${e.xs.length} bills"><button class="bill" data-group="${E(e.k)}"><span class="nm">${E(e.bank)} transfer<small>${sub?sub+'<br>':''}${E(e.xs.map(y=>y.c.name).join(', '))}</small></span><span class="amt">${RM(e.amt)}</span></button></li>`;
let grp=null;
function drawGroup(){const e=groups.get(grp);if(!e){if($('grp').open)$('grp').close();return}
 $('g-t').textContent=e.bank+' transfer';$('g-a').textContent=RM(e.amt);$('g-no').textContent=e.xs[0].c.acc;$('g-l').innerHTML=e.xs.map(x=>line(x)).join('');$('g-pay').textContent=`Mark all ${e.xs.length} as paid`}
const payGroup=async k=>{const e=groups.get(k);if(!e)return;const d=today(),done=[];for(const x of e.xs)if(await put(x.pid,{k:'pay',m:x.m,name:x.c.name,amt:x.c.amt,plan:x.c.amt,date:d}))done.push(x.pid);draw();if(done.length===e.xs.length)say(`${e.bank} transfer paid, ${RM(e.amt)}.`,['Undo',async()=>{for(const p of done)await del(p)}])};
const extra=p=>p?.plan==null?0:R(p.amt-p.plan),extraText=n=>n?`, ${RM(Math.abs(n))} ${n>0?'more':'less'} than planned`:'';
const incRow=i=>`<li>${i.got?tile(KI[i.kind]||"in"):''}<button class="ed nm" data-form="income" data-arg="${E(i.id)}"><b>${E(i.name||i.kind)}</b><small>${E(i.kind)}, ${i.got?'received '+nice(i.date)+(i.date<S().date&&!i.count?', already in your starting balance':''):(i.kind==='Claim'?'submitted ':'expected ')+nice(i.date)}</small></button><span class="amt">${RM(i.amt)}</span>${i.got?'':`<button data-got="${E(i.id)}">Received</button>`}</li>`;

/* pay estimate */
const RF=['now','inc','incu','bon','bonu','epf','rel','yr'];
const BANDS={2026:[[5e3,0],[2e4,1],[35e3,3],[5e4,6],[7e4,11],[1e5,19],[4e5,25],[6e5,26],[2e6,28],[1/0,30]],2027:[[5e3,0],[2e4,1],[35e3,3],[5e4,6],[7e4,11],[1e5,18],[15e4,24],[4e5,25],[6e5,26],[1e6,28],[1/0,30]]},SELF={2026:9000,2027:12000};
const tax=(c,y)=>{if(c<=0)return 0;let t=0,l=0;for(const[u,r]of BANDS[y]){if(c>l)t+=(Math.min(c,u)-l)*r/100;l=u}return Math.max(0,c<=35e3?t-400:t)};
const up5=x=>Math.ceil(R(x*1e3)/1e3*20-1e-6)/20;
function slip(m,rate,rel,y){const epf=m?Math.ceil((m<=5e3?Math.ceil(m/20)*20:Math.ceil(m/100)*100)*rate/100-1e-9):0,b=m?Math.ceil(Math.min(m,6e3)/100)*100-50:0,so=up5(b*.005),ei=up5(b*.002),li=up5(b*.0075),yr=tax(m*12-SELF[y]-rel-Math.min(4e3,epf*12),y),pcb=R(yr/12);return{m,epf,so,ei,li,pcb,yr,net:R(m-epf-so-ei-li-pcb)}}
function raise(){const g=k=>num($('r-'+k).value||0)||0,now=g('now'),y=$('r-yr').value,rate=g('epf'),rel=g('rel');if(now<=0){$('r-out').innerHTML='<p class="mut">Type your salary to see your new take-home pay.</p>';return}
 const nw=R($('r-incu').value==='p'?now*(1+g('inc')/100):now+g('inc')),a=slip(now,rate,rel,y),b=slip(nw,rate,rel,y),bo=R($('r-bonu').value==='m'?nw*g('bon'):g('bon')),be=Math.ceil(bo*rate/100),bt=R(tax(nw*12+bo-SELF[y]-rel-Math.min(4e3,b.epf*12+be),y)-b.yr);
 $('r-out').innerHTML=`<div style="display:grid;gap:20px;grid-template-columns:minmax(0,1fr)"><div class="figs" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))"><div>New take-home a month<b style="font-size:clamp(28px,8vw,38px)">${RM(b.net)}</b></div><div>Extra in your pocket a month<b style="font-size:clamp(28px,8vw,38px)" class="hi">${RM(b.net-a.net)}</b></div>${bo?`<div>Bonus after EPF and tax<b style="font-size:clamp(28px,8vw,38px)">${RM(bo-be-bt)}</b></div>`:''}</div><div class="card"><table><thead><tr><th>Each month</th><th>Now</th><th>New</th></tr></thead><tbody>${[['Salary','m'],['EPF','epf'],['SOCSO','so'],['EIS','ei'],['LINDUNG 24 JAM','li'],['PCB tax','pcb']].map(([l,k])=>`<tr><td>${l}</td><td>${F(a[k])}</td><td>${F(b[k])}</td></tr>`).join('')}<tr class="tot"><td>Take-home</td><td>${F(a.net)}</td><td>${F(b.net)}</td></tr></tbody></table></div><p>Over 12 months the increment adds <b>${RM((nw-now)*12)}</b> before deductions and <b>${RM((b.net-a.net)*12)}</b> after.${bo?` The ${RM(bo)} bonus loses ${RM(be)} to EPF and about ${RM(bt)} to tax.`:''}</p></div>`}
let rt;$('r-form').addEventListener('input',e=>{e.target.dataset.t=1;raise();clearTimeout(rt);rt=setTimeout(()=>{if(ready&&S())put('raise',{k:'raise',...Object.fromEntries(RF.map(k=>[k,$('r-'+k).value]))})},900)});$('r-form').onsubmit=e=>e.preventDefault();

/* forms */
const amt=v=>({id:'amt',label:'Amount (RM)',money:1,v}),want=(v,...k)=>{for(const x of k){if(x==='amt'||x==='target'){const n=num(v[x]);if(!(n>0))return'Enter an amount above zero.'}else if(!v[x])return'Fill in every box first.'}};
const FORMS={
spend(id,pre){const x=id?spends().find(s=>s.id===id):null;if(id&&!x)return;const v=x||pre||{};return{title:x?'Edit spending':pre?'Check your receipt':'Add spending',note:pre?'Compare the amount with the receipt before you save.':'',img:pre&&photo,f:[amt(v.amt),{id:'name',label:'Shop or item',v:v.name},{id:'cat',label:'Category',pick:1,v:v.cat||'Food'},{id:'date',label:'Date',type:'date',v:v.date||today(),max:today()},{id:'claim',label:'I can claim this back',type:'checkbox',v:!!v.claim}],
 save(q){const er=want(q,'amt','date');if(er)return er;if(q.date>today())return'The date is in the future.';const nid_=x?.id||nid('x'),d={amt:num(q.amt),name:q.name||q.cat,cat:q.cat,date:q.date,claim:q.claim,at:x?.at||Date.now(),plan:x?.plan||'',pamt:x?.pamt||0},m=q.date.slice(0,7),cid='claim-'+nid_,cl=docs.get(cid),pic=photo;
  if(x&&x.date.slice(0,7)!==m)putS(x.date.slice(0,7),nid_,null);putS(m,nid_,d).then(ok=>ok&&say('Saved.'+(q.claim&&!cl?' Added to your claims.':'')));
  if(q.claim){if(!cl||!cl.got)put(cid,{k:'income',kind:'Claim',name:d.name,amt:d.amt,date:cl?.date||q.date,got:false});if(pic&&pre)run(async()=>photos.doc(cid).set({img:await shrink(pic,900,.6)}))}else if(cl&&!cl.got)del(cid);month=m},
 kill:x&&(()=>{const{id:i,...d}=x,m=d.date.slice(0,7),cid='claim-'+i,cl=docs.get(cid);putS(m,i,null).then(ok=>ok&&say('Deleted.',['Undo',()=>{putS(m,i,d);if(cl&&!cl.got)put(cid,{...cl})}]));if(cl&&!cl.got)del(cid)})}},
usual(){return{title:'Your usual salary',note:'Take-home pay each month. The app uses it to look ahead.',f:[{id:'amt',label:'Amount (RM)',money:1,v:usual()||''}],save(q){const er=want(q,'amt');if(er)return er;put('settings',{...S(),salary:num(q.amt)}).then(ok=>ok&&say('Saved.'))}}},
income(id,pre){const x=id&&docs.get(id);if(id&&!x)return;const last=pre?null:all('income').filter(i=>i.kind==='Salary').sort((a,b)=>a.date<b.date?1:-1)[0];return{title:x?'Edit income':'Add income',note:!x&&last?'Filled in with your last salary. Change anything that is different.':'',photoOf:x&&x.kind==='Claim'?id:null,f:[{id:'kind',label:'Type',opt:KIND,v:x?.kind||(pre?'Commission':'Salary')},amt(x?x.amt:last?.amt),{id:'name',label:'Note (optional)',v:x?.name},{id:'date',label:'Date received, submitted or expected',type:'date',v:x?.date||pre?.date||today()},{id:'got',label:'Already in my account',type:'checkbox',v:x?x.got:!pre}],
 save(q){const er=want(q,'amt','date');if(er)return er;if(q.got&&q.date>today())return'It is not in your account yet. Untick the box or change the date.';const iid=id||nid('inc'),rec={k:'income',kind:q.kind,amt:num(q.amt),name:q.name,date:q.date,got:q.got,count:!!x?.count},early=q.got&&q.date<S().date&&!rec.count;put(iid,rec).then(ok=>ok&&(early?say(`Saved, but your balance did not change. This is dated before you started on ${nice(S().date)}, so the app takes it as already in your starting balance.`,['Add it to my balance',()=>put(iid,{...rec,count:true}).then(k=>k&&say(`${RM(rec.amt)} added to your balance.`,['Undo',()=>put(iid,rec)]))]):say('Saved.')));month=q.date.slice(0,7)},kill:x&&(()=>remove(id))}},
commit(id){const x=id&&docs.get(id);if(id&&!x)return;return{title:x?'Edit commitment':'Add commitment',note:x?'A new amount applies to every month you have not ticked.':'',f:[{id:'name',label:'Name',v:x?.name,ph:'Car loan'},amt(x?.amt),{id:'day',label:'Due day of the month',type:'number',v:x?.day||1},{id:'bank',label:'Pay to: bank name (optional)',v:x?.bank,list:1,ph:'Maybank'},{id:'acc',label:'Pay to: account number (optional)',v:x?.acc,mode:'numeric'},{id:'rep',label:'Repeats',opt:[['monthly','Every month'],['yearly','Every year'],['once','Only once']],v:x?.rep||'monthly'},{id:'start',label:'First month',type:'month',v:x?.start||today().slice(0,7)},{id:'end',label:'Last month (optional)',type:'month',v:x?.end}],
 save(q){const er=want(q,'name','amt','start');if(er)return er;const d=+q.day;if(!(d>=1&&d<=31))return'The due day must be from 1 to 31.';if(!/^\d{4}-\d\d$/.test(q.start)||(q.end&&!/^\d{4}-\d\d$/.test(q.end)))return'Write months like 2027-01.';if(q.end&&q.end<q.start)return'The last month is before the first month.';put(id||nid('com'),{k:'commit',name:q.name,amt:num(q.amt),day:Math.round(d),rep:q.rep,start:q.start,end:q.end||'',bank:q.bank.slice(0,60),acc:q.acc.slice(0,40)}).then(ok=>ok&&say('Saved.'))},kill:x&&(()=>remove(id,'Deleted. Months you already paid are kept.'))}},
paid(pid){const m=pid.slice(-7),c=docs.get(pid.slice(4,-8)),x=docs.get(pid);if(!c&&!x)return;const plan=x?.plan??c?.amt??x.amt;return{title:x?.name||c.name,note:`Planned amount is ${RM(plan)}. Next month stays the same.`,diff:plan,f:[{id:'amt',label:'Amount you paid (RM)',money:1,v:x?.amt??plan},{id:'date',label:'Date paid',type:'date',v:x?.date||today(),max:today()}],
 save(q){const er=want(q,'amt','date');if(er)return er;if(q.date>today())return'The date is in the future.';const rec={k:'pay',m,name:x?.name||c.name,amt:num(q.amt),plan,date:q.date};put(pid,rec).then(ok=>ok&&say(`${rec.name} paid, ${RM(rec.amt)}${extraText(extra(rec))}.`,['Undo',()=>x?put(pid,x):del(pid)]))}}},
plan(id){const x=id&&docs.get(id);if(id&&!x)return;const rep=x?.rep||'once';return{title:x?'Edit plan':'Add plan',when:1,f:[{id:'name',label:'What is it for?',v:x?.name,ph:'Food, badminton, new tyres'},{id:'rep',label:'How often?',opt:[['once','Only once'],['weekdays','Monday to Friday'],['daily','Every day'],['weekly','Every week']],v:rep},amt(x?.amt),{id:'pcat',label:'Category',opt:CATS,v:x?.cat||'Food'},{id:'month',label:'Month',type:'month',v:x?.month||month}],
 save(q){const er=want(q,'name','amt');if(er)return er;const pid=id||nid('plan'),d={k:'plan',name:q.name,amt:num(q.amt)};if(q.rep==='once'){if(!/^\d{4}-\d\d$/.test(q.month))return'Write the month like 2027-01.';Object.assign(d,{month:q.month,done:x?.done||false,date:x?.date||''});month=q.month}else Object.assign(d,{rep:q.rep,cat:q.pcat,start:x?.start||(q.rep==='weekly'?weekOf(today()):today())});put(pid,d).then(ok=>ok&&say('Saved.'))},kill:x&&(()=>remove(id,x.rep?'Deleted. What you already spent is kept.':'Deleted.'))}},
rep(arg){const[pid,key]=arg.split('|'),p=docs.get(pid);if(!p)return;const id=tickId({id:pid},key),x=spends().find(s=>s.id===id),pamt=x?.pamt||p.amt;return{title:p.name+(byDay(p)?' today':' this week'),note:`You planned ${RM(pamt)}. Type what you really spent.`,diff:pamt,f:[{id:'amt',label:'Amount you spent (RM)',money:1,v:x?.amt??p.amt}],
 save(q){const er=want(q,'amt');if(er)return er;const date=x?.date||(byDay(p)?key:today()),n=num(q.amt);putS(date.slice(0,7),id,{amt:n,name:p.name,cat:p.cat,date,claim:false,at:x?.at||Date.now(),plan:pid,pamt}).then(ok=>ok&&say(`${p.name}, ${RM(n)}${extraText(R(n-pamt))}.`))},
 kill:x&&(()=>{const{id:i,...o}=x,m=o.date.slice(0,7);putS(m,i,null).then(ok=>ok&&say(`${p.name} taken out of Spending.`,['Undo',()=>putS(m,i,o)]))})}},
goal(id){const x=id&&docs.get(id);if(id&&!x)return;return{title:x?'Edit goal':'Add savings goal',f:[{id:'name',label:'Saving for',v:x?.name},{id:'target',label:'Target (RM)',money:1,v:x?.target},{id:'by',label:'Target month (optional)',type:'month',v:x?.by}],save(q){const er=want(q,'name','target');if(er)return er;put(id||nid('goal'),{k:'goal',name:q.name,target:num(q.target),by:/^\d{4}-\d\d$/.test(q.by)?q.by:'',moves:x?.moves||{}}).then(ok=>ok&&say('Saved.'))},kill:x&&(()=>remove(id,'Deleted. Its savings are back in your balance.'))}},
move(id){const g=docs.get(id);if(!g)return;return{title:g.name,note:`${RM(saved(g))} saved. Money you add here leaves your spending balance.`,f:[{id:'way',label:'Do you want to',opt:[['in','Add money'],['out','Take money out']],v:'in'},amt()],save(q){const er=want(q,'amt');if(er)return er;const n=num(q.amt);if(q.way==='out'&&n>saved(g))return'That is more than you have saved here.';run(()=>col.doc(id).update({moves:{[nid('m')]:{amt:q.way==='in'?n:-n,date:today()}}})).then(ok=>ok&&say('Saved.'))}}},
settings(){const s=S(),b=calc().bal;return{title:'Name, balance and payday',note:`The tracker says ${RM(b)}. If your bank app shows something else, type that amount and tracking continues from there.`,f:[{id:'name',label:'Your name',v:s.name},{id:'bal',label:'Balance in your bank app (RM)',money:1,v:b},{id:'payday',label:'Payday, day of the month',type:'number',v:s.payday}],save(q){const n=num(q.bal),d=+q.payday;if(q.bal===''||Number.isNaN(n))return'Enter your balance.';if(!(d>=1&&d<=31))return'Payday must be from 1 to 31.';put('settings',{...s,k:'settings',v:2,name:q.name.slice(0,30),open:R(s.open+n-calc().bal),date:s.date,payday:Math.round(d)}).then(ok=>ok&&say('Updated.'))}}}};
function read(){return Object.fromEntries(form.cfg.f.map(f=>{if(f.pick)return[f.id,$('d-f').querySelector('[name=f-cat]:checked')?.value||'Other'];const e=$('f-'+f.id);return[f.id,f.type==='checkbox'?e.checked:e.value.trim()]}))}
const coarse=matchMedia('(pointer:coarse)').matches;
function open(key,arg,pre,vals){if(!S())return say('Set your starting balance first.');if(!pre)photo=null;const cfg=FORMS[key](arg,pre);if(!cfg)return;form={key,arg,cfg};$('d-t').textContent=cfg.title;$('d-n').textContent=cfg.note||'';$('d-n').hidden=!cfg.note;$('d-e').textContent='';$('d-x').style.visibility=cfg.kill?'':'hidden';
 $('d-b').innerHTML=cfg.f.map(f=>{const v=vals?.[f.id]??f.v??'',a=`id="f-${f.id}"`;return f.pick?`<fieldset class="pick"><legend>${f.label}</legend>${CATS.map((k,i)=>`<label><input type="radio" name="f-cat" id="f-cat${i}" value="${k}" ${k===v?'checked':''}>${cat(k)}${k}</label>`).join('')}</fieldset>`:f.type==='checkbox'?`<label class="chk"><input type="checkbox" class="tick" ${a} ${v?'checked':''}>${f.label}</label>`:f.opt?`<label>${f.label}<select ${a}>${f.opt.map(o=>{const[k,l]=[].concat(o,o);return`<option value="${E(k)}" ${k===v?'selected':''}>${E(l)}</option>`}).join('')}</select></label>`:`<label class="${f.money?'money':''}">${f.label}<input ${a} type="${f.type||'text'}" ${f.money?`inputmode="${key==='spend'&&coarse&&!arg&&!pre?'none':'decimal'}" placeholder="0.00"`:`placeholder="${E(f.ph||'')}" ${f.list?'list="banks"':''} ${f.mode?`inputmode="${f.mode}"`:''}`} ${f.max?`max="${f.max}"`:''} value="${E(v)}" autocomplete="off"></label>${f.money&&key==='spend'&&!arg&&!pre?`<div class="pad">${['1','2','3','4','5','6','7','8','9','.','0','del'].map(k=>`<button type="button" data-key="${k}" ${k==='del'?'aria-label="Delete last digit"':''}>${k==='del'?'\u232b':k}</button>`).join('')}</div>`:''}`}).join('');
 const im=$('d-i');im.hidden=true;if(cfg.img){im.src=URL.createObjectURL(cfg.img);im.hidden=false}else if(cfg.photoOf){const mine=form;photos.doc(cfg.photoOf).get().then(s=>{const u=s.exists&&s.data().img;if(form===mine&&/^data:image\/jpeg;base64,/.test(u)){im.src=u;im.hidden=false}}).catch(()=>{})}
 diff();if(!$('dlg').open)$('dlg').showModal();if(!arg&&!pre){const e=cfg.f.find(f=>f.money);if(e)$('f-'+e.id).focus()}}
const shut=()=>{$('dlg').close()};$('dlg').addEventListener('close',()=>{form=null;photo=null});$('d-c').onclick=shut;
$('d-x').onclick=()=>{const k=form.cfg.kill;shut();k()};
$('d-f').onsubmit=e=>{e.preventDefault();const er=form.cfg.save(read());if(er)$('d-e').textContent=er;else{shut();draw()}};
const when=()=>{if(!form?.cfg.when)return;const v=$('f-rep').value;$('f-month').parentElement.hidden=v!=='once';$('f-pcat').parentElement.hidden=v==='once';$('f-amt').parentElement.firstChild.data=v==='daily'||v==='weekdays'?'Amount each day (RM)':v==='weekly'?'Amount each week (RM)':'Amount (RM)'};
const diff=()=>{when();const p=form?.cfg.diff;$('d-d').hidden=p==null;if(p==null)return;const n=R(num($('f-amt').value)-p);$('d-d').innerHTML=Number.isNaN(n)?'':n>0?`Over: <b>${RM(n)} more</b> than planned`:n<0?`Under: <b>${RM(-n)} less</b> than planned`:'Same as planned'};$('d-b').addEventListener('input',diff);
$('d-b').addEventListener('change',e=>{if(e.target.id==='f-kind'&&!form.arg&&e.target.value==='Claim')$('f-got').checked=false});

/* receipts */
async function canvas(b,max){const u=URL.createObjectURL(b);try{const i=new Image();i.src=u;await i.decode();const k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);return c}finally{URL.revokeObjectURL(u)}}
async function shrink(b,max,q){let u;for(let i=0;i<4;i++){u=(await canvas(b,max)).toDataURL('image/jpeg',q);if(u.length<2e5)break;max*=.75}return u}
const byHand=m=>say(m,['Type it in',()=>open('spend')]);
async function scan(file){
 document.querySelectorAll('[data-scan]').forEach(b=>{b.disabled=true;const s=b.querySelector('span');s.dataset.l??=s.textContent;s.textContent='Reading...'});
 try{const c=await canvas(file,2000),r=await Receipt.read(c,today());if(!r.receipt)return byHand('Could not read that receipt. Try a flatter, brighter photo.');
 if(form)return say('Close the open form, then scan again.');
 photo=await new Promise(k=>c.toBlob(k,'image/jpeg',.85));open('spend',null,{amt:r.total??'',name:r.shop,cat:CATS.includes(r.category)?r.category:'Other',date:r.date||today()});if(r.total==null)$('d-e').textContent='The total was not clear. Type it in from the receipt.'
 }catch(e){console.error(e);byHand('Could not read that photo. The first scan needs internet to load the reader.')}
 finally{document.querySelectorAll('[data-scan]').forEach(b=>{b.disabled=false;const s=b.querySelector('span');s.textContent=s.dataset.l||s.textContent})}}
$('scan-file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)scan(f)};

let bill=null;
function showBill(pid){const c=docs.get(pid.slice(4,-8)),p=docs.get(pid);if(!c)return;bill=pid;
 $('b-t').textContent=c.name;$('b-a').textContent=RM(p?p.amt:c.amt);$('b-s').textContent=p?'Paid '+nice(p.date)+extraText(extra(p)):'Due '+nice(dayIn(pid.slice(-7),c.day));
 $('b-acc').hidden=!(c.acc||c.bank);$('b-bank').textContent=c.bank||'Account number';$('b-no').textContent=c.acc||'';$('b-c1').hidden=!c.acc;$('b-add').hidden=!!(c.acc||c.bank);
 $('b-c1').dataset.c=$('b-c2').dataset.c=pid.slice(4,-8);$('b-pay').textContent=p?'Mark as not paid':'Mark as paid';$('b-pay').className=p?'':'go';$('b-dif').textContent=p?'Change amount paid':'Paid a different amount';$('bill').showModal()}
const payBill=(pid,on,after)=>{const cid=pid.slice(4,-8),m=pid.slice(-7),s=S();
 if(on){const c=docs.get(cid),rec={k:'pay',m,name:c.name,amt:c.amt,plan:c.amt,date:today()};put(pid,rec).then(ok=>{if(!ok)return after?.();const a=[['Undo',()=>del(pid)]];if(s.date===today())a.push(['Paid before I started this app',()=>put(pid,{...rec,date:add(s.date,-1)})]);say(`${c.name} paid.`,...a)})}
 else{const{...o}=docs.get(pid);del(pid).then(ok=>ok?say(`${o.name} is unpaid again.`,['Undo',()=>put(pid,o)]):after?.())}};
async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch{const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.append(a);a.select();let ok=false;try{ok=document.execCommand('copy')}catch{}a.remove();return ok}}
/* events */
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if($('more').open&&b.id!=='moreb')$('more').close();
 if(d.key){const i=$('f-amt'),v=i.value;if(d.key==='del')i.value=v.slice(0,-1);else if(!(d.key==='.'&&v.includes('.'))&&!/\.\d\d$/.test(v)&&v.length<10)i.value=(v==='0'&&d.key!=='.'?'':v)+d.key;return}
 if(b.id==='c-dt'){showPaid=!showPaid;draw();return}
 if(d.ahead){ahead=Math.min(6,Math.max(0,ahead+ +d.ahead));draw();return}
 if(d.fold){opened.has(d.fold)?opened.delete(d.fold):opened.add(d.fold);draw();return}
 if(d.nadd){const f=fore(ahead);if(d.nadd==='plan'){month=f.label;open('plan')}else open('income',null,{date:ahead?f.a:today()});return}
 if(d.cyc){cyc+=+d.cyc;draw();return}
 if(d.bill){if($('grp').open)$('grp').close();showBill(d.bill);return}
 if(d.group){grp=d.group;drawGroup();$('grp').showModal();return}
 if(b.id==='g-x'){$('grp').close();return}
 if(b.id==='g-pay'){const k=grp;$('grp').close();payGroup(k);return}
 if(d.gcopy){const e=groups.get(grp),n=acct(e.xs[0].c);copyText(d.gcopy==='acc'?n:[e.bank,n,'RM '+e.amt.toFixed(2)].join('\n')).then(ok=>say(ok?(d.gcopy==='acc'?'Account number copied.':'Bank, account number and total copied.'):'Could not copy. Press and hold the number to copy it.'));return}
 if(b.closest('#bill')&&!d.copy){const id=bill,on=!docs.get(id);$('bill').close();if(b.id==='b-pay')payBill(id,on);else if(b.id==='b-dif')open('paid',id);else if(b.id==='b-edit'||b.id==='b-add')open('commit',id.slice(4,-8));return}
 if(d.copy){const c=docs.get(d.c),n=String(c.acc||'').replace(/[\s-]/g,'');copyText(d.copy==='acc'?n:[c.name,c.bank,n,'RM '+c.amt.toFixed(2)].filter(Boolean).join('\n')).then(ok=>say(!ok?'Could not copy. Press and hold the number to copy it.':d.copy==='acc'?`Account number copied.`:'Name, bank, account number and amount copied.'));return}
 if(d.q){const{n,id,claim,...x}=quick[d.q],i=nid('x'),t=today();putS(t.slice(0,7),i,{...x,claim:false,date:t,at:Date.now()}).then(ok=>ok&&say(`${x.name} ${RM(x.amt)} added.`,['Undo',()=>putS(t.slice(0,7),i,null)]));return}
 if('scan'in d)$('scan-file').click();else if(d.form)open(d.form,d.arg);else if(d.step){month=addM(month,+d.step);draw()}
 else if(d.got){const{...o}=docs.get(d.got);put(d.got,{...o,got:true,date:today()}).then(ok=>ok&&say(`${RM(o.amt)} added to your balance.`,['Undo',()=>put(d.got,o)]))}});
document.addEventListener('change',e=>{const d=e.target.dataset;
 if(d.gpay)payGroup(d.gpay);
 else if(d.pay)payBill(d.pay,e.target.checked,draw);
 else if(d.rep){const p={id:d.rep,...docs.get(d.rep)},id=tickId(p,d.key);if(e.target.checked){const date=byDay(p)?d.key:today(),m=date.slice(0,7);putS(m,id,{amt:p.amt,name:p.name,cat:p.cat,date,claim:false,at:Date.now(),plan:p.id,pamt:p.amt}).then(ok=>ok?say(`${p.name} ${RM(p.amt)} added to Spending.`,['Undo',()=>putS(m,id,null)],['Different amount',()=>open('rep',p.id+'|'+d.key)]):draw())}
  else{const{id:i,...x}=spends().find(s=>s.id===id),m=x.date.slice(0,7);putS(m,id,null).then(ok=>ok?say(`${p.name} taken out of Spending.`,['Undo',()=>putS(m,id,x)]):draw())}}
 else if(d.plan){const{...o}=docs.get(d.plan);put(d.plan,{...o,done:e.target.checked,date:e.target.checked?today():''}).then(ok=>ok?say(e.target.checked?'Marked as paid.':'Back in your plans.',['Undo',()=>put(d.plan,o)]):draw())}});
['bill','grp'].forEach(i=>$(i).addEventListener('close',()=>{if($(i).contains($('toast')))document.body.append($('toast'))}));$('s-q').oninput=()=>V.spending();$('moreb').onclick=()=>$('more').showModal();$('more').onclick=e=>{if(e.target===$('more')||e.target.closest('a'))$('more').close()};
$('setf').onsubmit=e=>{e.preventDefault();const n=num($('set-open').value),d=+$('set-pay').value;if($('set-open').value.trim()===''||Number.isNaN(n))return say('Type your balance as a number.');put('settings',{k:'settings',v:2,name:$('set-name').value.trim(),open:n,date:today(),payday:Math.round(d)})};

function draw(){const s=S(),t=TABS.includes(location.hash.slice(1))?location.hash.slice(1):'home',up=ready||s;
 $('state').hidden=!!up;$('setup').hidden=!(ready&&!s);
 if(['income','planning','increment','next'].includes(t))$('moreb').setAttribute('aria-current','true');else $('moreb').removeAttribute('aria-current');
 document.querySelectorAll('[data-nav]').forEach(a=>{const on=a.hash==='#'+t;if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 TABS.forEach(k=>$('v-'+k).hidden=!s||k!==t);if(!s)return;
 const bk=lastBk();$('bk-card').hidden=docs.size<8||(bk&&gap(bk,today())<30);
 document.querySelectorAll('[data-month]').forEach(m=>m.innerHTML=`<button data-step="-1" aria-label="Previous month">‹</button><h3>${mon(month)}</h3><button data-step="1" aria-label="Next month">›</button>`);V[t]();if($('grp').open)drawGroup()}
addEventListener('hashchange',()=>{ahead=1;draw();scrollTo(0,0)});
let shown=today();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&shown!==today()){shown=today();draw()}});

/* backup */
let pending=null;const lastBk=()=>{try{return localStorage.getItem('backup')||''}catch{return''}};
async function saveBackup(){const d=today(),f=new File([JSON.stringify(Store.backup())],`money-backup-${d}.json`,{type:'application/json'});
 try{if(coarse&&navigator.canShare?.({files:[f]}))await navigator.share({files:[f]});else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}catch(e){if(e.name==='AbortError')return;return say('The backup was not saved. Try again.')}
 try{localStorage.setItem('backup',d)}catch{}$('bk').close();draw();say('Backup ready. Keep the file somewhere safe, such as Google Drive or iCloud.')}
function bkOpen(ask){$('bk-c').hidden=!ask;$('bk-a').hidden=!!ask;$('bk-p').textContent=ask||('The backup file holds all your records. Keep it private.'+(lastBk()?` Last backup: ${nice(lastBk())}.`:' You have not saved one yet.'));if(!$('bk').open)$('bk').showModal()}
document.addEventListener('click',e=>{const k=e.target.closest('[data-bk]')?.dataset.bk;if(!k)return;
 if(k==='save')S()?saveBackup():say('There is nothing to back up yet.');else if(k==='open')bkOpen();else if(k==='restore')$('bk-file').click();else if(k==='close')$('bk').close();
 else if(k==='yes'&&pending){const old=Store.backup(),b=pending;pending=null;$('bk').close();Store.restore(b).then(()=>{rInit=false;draw();say('Records restored.',...(old.records.settings?[['Undo',()=>Store.restore(old)]]:[]))},()=>say('Could not restore that file. Your records were not changed.'))}});
$('bk-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;let b;try{b=JSON.parse(await f.text())}catch{}if(!Store.valid(b))return say('That is not a backup file from this app.');pending=b;const n=nice(Y(new Date(b.saved||Date.now())));S()?bkOpen(`This backup is from ${n}. It replaces everything on this device now.`):bkOpen(`This backup is from ${n}. Restore it to this device?`);$('bk-c').querySelector('.go').textContent=S()?'Replace my records':'Restore'};

/* install */
const installed=matchMedia('(display-mode:standalone)').matches||navigator.standalone,ios=/iphone|ipad/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);let ask=null;
$('inst').hidden=!!installed;$('inst-p').textContent=ios?'In Safari, tap Share, then Add to Home Screen. Open it from the new icon before you type anything, because the icon keeps its own records.':'In your browser menu, choose Install app or Add to Home screen. It then opens like any other app and works without internet.';
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('inst-b').hidden=false});$('inst-b').onclick=async()=>{ask?.prompt();ask=null;$('inst-b').hidden=true};
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});

function fixOld(){const s=S();if(!s||s.v)return;const now=dueIn(...cycle(0)),b0=base();
 for(const p of all('pay')){const cid=p.id.slice(4,-8),c=docs.get(cid);if(!c||p.date<s.date||dayIn(p.m,c.day)>=b0)continue;const o=now.find(x=>x.c.id===cid&&!x.pay);if(o){const{id,...d}=p;put(o.pid,{...d,m:o.m});del(id)}}
 put('settings',{...s,v:2})}
async function start(){
 draw();try{const s=await Store.open();col=s.records;photos=s.photos}catch{$('sth').textContent='Your records could not be opened';$('stp').textContent='This browser is blocking storage. Turn off private browsing, then open the app again.';return}
 col.onSnapshot(s=>{docs=new Map(s.docs.map(d=>[d.id,d.data()]));ready=true;fixOld();draw()})}
start();
}
