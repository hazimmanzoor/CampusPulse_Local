const fs=require('fs'),path=require('path');
const keys=['venue','budget','schedule','participant','communication'];
const names=Object.fromEntries(keys.map(k=>[k,k[0].toUpperCase()+k.slice(1)+' Agent']));
function knowledgeLines(file){return fs.readFileSync(path.join(__dirname,'knowledge',file+'.txt'),'utf8').trim().split(/\r?\n/);}
function loadKnowledge(key){
 const rows=knowledgeLines(key).map(row=>{
  const [id,qs,...rest]=row.split('|'),questions=qs.split('~');
  return {id:key+'.'+id,agent:key,questions:[...questions],fuzzyQuestions:questions,answer:rest.join('|')};
 });
 const byId=new Map(rows.map(row=>[row.id,row]));
 for(const row of knowledgeLines(key+'-additional')){
  const [id,qs,answer]=row.split('|'),entry=byId.get(key+'.'+id),questions=qs.split('~');
  if(entry)entry.questions.push(...questions);
  else if(answer)rows.push({id:key+'.'+id,agent:key,questions,fuzzyQuestions:[],answer});
  else throw Error('Unknown specialist topic '+key+'.'+id);
 }
 return rows;
}
const knowledge=Object.fromEntries(keys.map(key=>[key,loadKnowledge(key)]));
const entries=Object.values(knowledge).flat();
const clean=s=>String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bwheel\s+chair\b/g,'wheelchair').replace(/\bcheck[ -]*in\b/g,'checkin').replace(/\bwhere['’]s\b/g,'where is').replace(/\bcan['’]?t\b/g,'cannot').replace(/([a-z])\1{2,}/g,'$1$1').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const offTopic=new Set(knowledgeLines('off-topic').map(clean));
const scopeHints={
 venue:'the venue, seating, access or equipment',
 budget:'the event budget, a cost or approved pay',
 schedule:'the event date, time window or a duty',
 participant:'a registration, ticket or check-in',
 communication:'the intended audience, purpose and channel'
};
function variedReply(agent,kind,previous,target){
 const hint=scopeHints[agent];
 const replies=kind==='off-topic'?[
  "That question is outside campus event support. I can help if you ask about "+hint+".",
  "I don't cover that subject in this workspace. Bring the question back to a campus event and tell me what you need to know about "+hint+".",
  "That topic falls outside my specialist area. I can help with "+hint+". Tell me which event or task you’re working on."
 ]:kind==='redirect'?[
  "Please ask the "+names[target]+" for the preferred answer. Mention the event and the specific detail you need.",
  "Please ask the "+names[target]+" about that part. Include the detail you want to check so the specialist has enough context.",
  "Please ask the "+names[target]+" for that topic. Open its conversation and share the specific issue. Add the event if it’s relevant."
 ]:[
  "I need a little more detail to answer accurately. Tell me which event or task you mean and what you want to check about "+hint+".",
  "I couldn't identify a reliable answer from that wording. Ask one specific question about "+hint+". Include the event if it affects the answer.",
  "I’m not sure which detail you’re asking for yet. Rephrase it with the name of the event or the issue you need help with."
 ];
 const last=replies.indexOf(previous);
 return replies[last===-1?Math.floor(Math.random()*replies.length):(last+1)%replies.length];
}
const stop=new Set('get a an the i me my our your you we us please pls plz can could would should do does did is are am be been was were to for of in on at by with and or about some any tell know need want help explain show give how what where when who which it its this that there these those have has had may much many'.split(' '));
const synonyms={acros:'across',allready:'already',checkedin:'checked',who:'authority',pays:'pay',salary:'pay',hall:'venue',room:'venue',attendees:'participant',attendee:'participant',attendes:'participant',registered:'registration',register:'registration',needed:'need',anounce:'announce',announce:'announcement',where:'location',when:'time',strt:'start',tym:'time',wrte:'write',invitashun:'invitation',invatation:'invitation',mic:'microphone',wrking:'working',cant:'cannot',u:'you',ur:'your',r:'are',whr:'where',wher:'where',wer:'where',wen:'when',hw:'how',abt:'about',loc:'location',locn:'location',addr:'address',ppl:'people',hrs:'hours',hr:'hour',tmrw:'tomorrow',msg:'message',msgs:'messages',asap:'urgent',evnt:'event',tkt:'ticket',tkts:'tickets',reg:'registration',regn:'registration',amt:'amount',budgt:'budget',budjet:'budget',veneu:'venue',venu:'venue',schedual:'schedule',schedul:'schedule',sched:'schedule',comm:'communication',comunication:'communication',partcipant:'participant',particpant:'participant',paymnt:'payment',reimbursment:'reimbursement',salry:'salary',wages:'wage',earnings:'earning',fees:'fee',timings:'time',timing:'time',hours:'hour',participants:'participant',attendees:'attendee',workers:'worker',duties:'duty',tasks:'task',queries:'query',paid:'payment',wheres:'where',whats:'what'};
function rawTokens(q){return clean(q).split(' ').filter(Boolean).map(w=>synonyms[synonyms[w]||w]||synonyms[w]||w).filter(w=>!stop.has(w)).map(w=>w.length>4&&w.endsWith('s')&&!w.endsWith('ss')&&!w.endsWith('us')?w.slice(0,-1):w);}
const vocabCount=new Map();for(const e of entries)for(const t of new Set(e.fuzzyQuestions.flatMap(rawTokens)))vocabCount.set(t,(vocabCount.get(t)||0)+1);
const vocab=[...new Set([...vocabCount.keys(),...Object.keys(synonyms)])];
function distance(a,b){const d=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));for(let i=0;i<=a.length;i++)d[i][0]=i;for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);}return d[a.length][b.length];}
const corrections=new Map();function correct(t){if(vocabCount.has(t)||/^\d+$/.test(t)||t.length<4)return t;if(corrections.has(t))return corrections.get(t);let best=t,dist=t.length>=8?3:2,frequency=-1;for(const v of vocab){if(Math.abs(t.length-v.length)>=dist||v[0]!==t[0]&&t.length<6)continue;const n=distance(t,v);if(n<dist||(n===dist&&n<2&&(vocabCount.get(v)||0)>frequency)){if(n>(t.length>=8?2:1))continue;dist=n;best=v;frequency=vocabCount.get(v)||0;}}if(corrections.size>1500)corrections.clear();const normalized=rawTokens(best)[0]||best;corrections.set(t,normalized);return normalized;}
const weight=t=>1+Math.log((entries.length+1)/(1+(vocabCount.get(t)||0)));
const index=entries.map(e=>({...e,variants:e.fuzzyQuestions.map(q=>new Set(rawTokens(q)))}));
const exact=new Map();for(const e of entries)for(const q of e.questions){const n=clean(q);if(!exact.has(n))exact.set(n,[]);exact.get(n).push(e);}
function rank(q){const literal=exact.get(clean(q));if(literal?.length){const ids=new Set(literal.map(e=>e.id));if(ids.size===1)return [{...literal[0],score:1,coverage:1,exact:true}];}const query=new Set(rawTokens(q).map(correct));if(!query.size)return [];const total=[...query].reduce((n,t)=>n+weight(t),0);return index.map(e=>{let best=0,coverage=0;for(const v of e.variants){const common=[...query].filter(t=>v.has(t)),hit=common.reduce((n,t)=>n+weight(t),0),recall=hit/total,precision=hit/[...v].reduce((n,t)=>n+weight(t),0),score=.76*recall+.24*precision;if(score>best){best=score;coverage=recall;}}return {...e,score:best,coverage};}).sort((a,b)=>b.score-a.score);}
function choose(q){const ranked=rank(q),best=ranked[0],next=ranked[1];if(!best||!best.exact&&rawTokens(q).length===1&&['time','budget','event','venue','worker','payment','participant','communication','schedule','ticket','location','money','pay'].includes(rawTokens(q)[0])||best.coverage<.64||best.score<.7)return null;if(!best.exact&&next&&best.id!==next.id&&best.score-next.score<(best.score>=.9?.03:.055))return null;return best;}
function match(agent,message,lastIntent){if(!names[agent])throw Error('Choose a valid specialist');const q=clean(message);if(offTopic.has(q))return {kind:'off-topic',fallback:true};if(/^(hi|hello|hey|good morning|good evening)$/.test(q))return {kind:'greeting',answer:'Hello. I’m the '+names[agent]+'. Tell me what you need help with.'};if(/^(thanks|thank you|thankyou)$/.test(q))return {kind:'greeting',answer:'You’re welcome. Let me know if you need anything else in my specialist area.'};if(/^(more|more details|explain that|explain more)$/.test(q)&&lastIntent){const e=entries.find(e=>e.id===lastIntent&&e.agent===agent);if(e)return {kind:'answer',entry:e};}
 const direct=choose(message);if(direct?.exact){if(direct.agent!==agent)return {kind:'redirect',target:direct.agent,answer:'Please ask the '+names[direct.agent]+' for the preferred answer.'};return {kind:'answer',entry:direct};}
 const parts=String(message).split(/\s+(?:and|also|plus)\s+|[?;]\s*/i).map(s=>s.trim()).filter(s=>rawTokens(s).length>0),strong=parts.map(choose).filter(Boolean),domains=[...new Set(strong.map(e=>e.agent))];if(domains.length>1){const others=domains.filter(k=>k!==agent);return {kind:'redirect',target:others[0],answer:'Please ask the '+others.map(k=>names[k]).join(' and the ')+' for the preferred answer. Ask one topic at a time so each specialist can help accurately.'};}
 const best=choose(message);if(!best){const words=new Set(rawTokens(message).map(correct));let preferred=null;if(['draft','write','announcement','email','message','caption','communication'].some(w=>words.has(w)))preferred='communication';else if(['budget','money','pay','wage','earning','expense','reimbursement','hourly','fee','cost','fund'].some(w=>words.has(w)))preferred='budget';else if(['schedule','time','date','start','duration','deadline','rehearsal','reporting'].some(w=>words.has(w)))preferred='schedule';else if(['participant','registration','ticket','attendee','checkin','guest'].some(w=>words.has(w)))preferred='participant';else if(['venue','auditorium','projector','microphone','sound','lighting','parking','toilet','wheelchair'].some(w=>words.has(w)))preferred='venue';if(preferred&&preferred!==agent)return {kind:'redirect',target:preferred,fallback:true};}if(!best)return {kind:'clarify',fallback:true};if(best.agent!==agent)return {kind:'redirect',target:best.agent,answer:'Please ask the '+names[best.agent]+' for the preferred answer.'};return {kind:'answer',entry:best};}
function respond(agent,message,context={},lastIntent,previousFallback){const result=match(agent,message,lastIntent);if(result.fallback){const {kind,target}=result;return {kind,target,intent:'fallback.'+kind,answer:variedReply(agent,kind,previousFallback,target)};}if(result.entry){return {kind:'answer',intent:result.entry.id,answer:result.entry.answer.replace(/\{([a-zA-Z]+)\}/g,(_,key)=>String(context[key]??'This detail is not recorded. Please confirm it with your organizer.'))};}return result;}
module.exports={knowledge,entries,names,keys,match,respond,rank};
