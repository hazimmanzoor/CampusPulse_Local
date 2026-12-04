const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http'),{Duplex}=require('node:stream'),{createRequire}=require('node:module'),{DatabaseSync}=require('node:sqlite');
test('specialist service uses approved, assigned records and private histories',async()=>{
 const root=path.resolve(__dirname,'..'),local=createRequire(root+'/package.json'),express=local('express'),app=express(),db=new DatabaseSync(':memory:');const databaseFile=root+'/campuspulse.db',original=fs.existsSync(databaseFile)?require('node:crypto').createHash('sha256').update(fs.readFileSync(databaseFile)).digest('hex'):null;function Database(){return db;}function exp(){return app;}exp.json=()=> (req,res,next)=>next();exp.static=express.static;const source=fs.readFileSync(root+'/server.js','utf8').replace(/app\.listen\(port,host[^\n]+/,'');vm.runInNewContext(source,{__dirname:root,require(n){if(n==='express')return exp;if(n==='node:sqlite')return {DatabaseSync:Database};if(n.startsWith('./'))return local(n);return local(n);},process,console,Intl,AbortController,setTimeout,clearTimeout,fetch:()=>{throw Error('No external request is permitted by this test');}});
 async function request(route,{method='GET',body,cookie}={}){const chunks=[],socket=new Duplex({read(){},write(chunk,enc,cb){chunks.push(Buffer.from(chunk));cb();}}),req=new http.IncomingMessage(socket),res=new http.ServerResponse(req);req.method=method;req.httpVersion='1.1';req.httpVersionMajor=1;req.httpVersionMinor=1;req.url='/api'+route;req.body=body;req.headers={'content-type':'application/json',...(cookie?{cookie}:{})};res.assignSocket(socket);return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Response timed out: '+route)),3000);res.on('finish',()=>{clearTimeout(timeout);try{const raw=Buffer.concat(chunks).toString(),payload=raw.slice(raw.indexOf('\r\n\r\n')+4),setCookie=res.getHeader('set-cookie');resolve({status:res.statusCode,data:JSON.parse(payload),cookie:(Array.isArray(setCookie)?setCookie[0]:setCookie)?.split(';')[0]});}catch(e){reject(e);}});app.handle(req,res);req.push(null);});}
 try{
 const sessions={};for(const [name,email,role] of [['worker1','arjun.menon','worker'],['worker2','kavya.iyer','worker'],['organizer1','ananya.rao','organizer'],['organizer2','vikram.shah','organizer'],['hod.cse','hod.cse','admin'],['student1','aarav.sharma','student']]){const r=await request('/login',{method:'POST',body:{email:email+'@demo.test',password:'Campus123!',role}});assert.equal(r.status,200);sessions[name]=r.cookie;}
 const chat=(name,agent,message,event_id=0)=>request('/specialists/chat',{method:'POST',cookie:sessions[name],body:{agent,message,event_id}});
 assert.equal((await request('/specialists/events')).status,401);assert.equal((await chat('student1','venue','hello')).status,403);
 assert.equal((await request('/specialists/events',{cookie:sessions.student1})).status,403);
 assert.equal((await request('/specialists/events',{cookie:sessions.worker1})).data.length,0);
 const general=await chat('worker1','venue','wher is venu');assert.equal(general.status,201);assert.match(general.data.answer,/No event is selected/);
 assert.equal((await chat('worker1','venue','where is venue',1)).status,403);
 db.prepare("UPDATE events SET event_approval='Approved',budget_approval='Approved',fee_approval='Approved' WHERE id=1").run();
 assert.equal((await request('/specialists/events',{cookie:sessions.student1})).status,403);
 assert.equal((await chat('student1','venue','where is venue',2)).status,403);
 assert.equal((await chat('student1','venue','where is venue',1)).status,403);
 assert.ok((await request('/specialists/events',{cookie:sessions.worker1})).data.some(e=>e.id===1));
 assert.equal((await chat('worker2','venue','where is venue',1)).status,403);assert.equal((await chat('organizer2','venue','where is venue',1)).status,403);
 const venue=await chat('worker1','venue','wher is venu',1);assert.equal(venue.status,201);assert.match(venue.data.answer,/Auditorium/);
 assert.deepEqual(venue.data.chart.groups.map(g=>g.count),[3,97]);
 const insights=(name,agent,id=1)=>request('/specialists/insights?event_id='+id+'&agent='+agent,{cookie:sessions[name]});
 assert.equal((await insights('student1','venue')).status,403);
 assert.equal((await insights('worker2','venue')).status,403);
 assert.equal((await insights('organizer2','venue')).status,403);
 assert.equal((await insights('worker1','venue',0)).data,null);
 assert.equal((await insights('hod.cse','schedule')).status,403);
 assert.equal((await chat('hod.cse','schedule','When does the event start?',1)).status,403);
 assert.equal((await insights('organizer1','schedule')).data.charts[0].type,'timeline');
 assert.equal((await insights('worker1','schedule')).data.charts[1].groups.reduce((n,g)=>n+g.count,0),1);
 assert.equal((await insights('organizer1','participant')).data.charts[0].type,'bars');
 db.prepare("INSERT INTO queries(user_id,event_id,question,answer,status) VALUES(11,1,'My data','Test','Answered'),(16,1,'Private student question','Test','Answered')").run();
 assert.equal((await insights('worker1','communication')).data.charts[0].groups.find(g=>g.label==='Answered').count,1);
 assert.ok((await insights('organizer1','communication')).data.charts[0].groups.find(g=>g.label==='Answered').count>=2);
 assert.ok(!JSON.stringify((await insights('organizer1','communication')).data).includes('Private student question'));
 const visual=await chat('worker1','participant','Graph registrations and check-ins',1);
 assert.equal(visual.data.chart.type,'bars');
 assert.match(visual.data.answer,/3 tickets are booked/);
 assert.equal((await chat('worker1','participant','Graph registrations and check-ins')).data.chart,null);
 const wrong=await chat('worker1','budget','wher is venu',1);assert.equal(wrong.data.kind,'redirect');assert.equal(wrong.data.target,'venue');assert.match(wrong.data.answer,/Please ask the Venue Agent/);
 for(const [message,kind] of [['quantum entanglement','clarify'],['What is the price of a flight to Tokyo?','off-topic']]){
  const answers=new Set();
  for(let attempt=0;attempt<3;attempt++){
   const unknown=await chat('worker1','venue',message,1);
   assert.equal(unknown.data.kind,kind);
   assert.ok([2,3].includes(unknown.data.answer.split('. ').length));
   assert.equal(unknown.data.chart,null);
   answers.add(unknown.data.answer);
  }
  assert.equal(answers.size,3);
 }
 db.prepare("INSERT INTO shifts(worker_id,event_id,day,hours,approved,paid,rate,paid_at,paid_by,payment_ref) VALUES(11,1,'2026-12-02',2,1,1,150,CURRENT_TIMESTAMP,6,'TEST-REFERENCE')").run();const pay=await chat('worker1','budget','Has my payment been recorded?',1);assert.match(pay.data.answer,/300\.00/);assert.equal(pay.data.chart.title,'My approved shift pay');
 const mine=await request('/specialists/chats?event_id=1&agent=venue',{cookie:sessions.worker1});assert.equal(mine.status,200);assert.ok(mine.data.length>0);const others=await request('/specialists/chats?event_id=1&agent=venue',{cookie:sessions.organizer1});assert.equal(others.data.length,0);
 assert.equal((await chat('worker1','venue','x'.repeat(1201),1)).status,400);assert.equal((await chat('worker1','not-an-agent','hello',1)).status,400);
 const previousRows=mine.data.length;db.prepare('UPDATE events SET revision=revision+1 WHERE id=1').run();assert.equal((await request('/specialists/chats?event_id=1&agent=venue',{cookie:sessions.worker1})).data.length,0);assert.ok(db.prepare("SELECT count(*) n FROM specialist_messages WHERE user_id=11 AND event_id=1 AND agent='venue'").get().n>=previousRows);
 const organizer=sessions.organizer1, worker=sessions.worker1;
 const create=db.prepare("INSERT INTO events(title,day,venue,organizer_id,start_time,end_time,capacity,event_approval,budget_approval,fee_approval) VALUES(?,'2099-01-01','Test Room',6,?,?,100,'Approved','Approved','Approved')");
 const [a,b,c,d]=[['Conflict A','09:00','11:00'],['Conflict B','10:00','12:00'],['Adjacent C','11:00','13:00'],['Later D','13:00','14:00']].map(row=>Number(create.run(...row).lastInsertRowid));
 const assign=async (event_id,worker_id=11)=>{
  const response=await request('/assignments',{method:'POST',cookie:organizer,body:{event_id,worker_id,title:'Crew duty'}});
  assert.equal(response.status,200);
 };
 for(const id of [a,b,c,d])await assign(id);
 await assign(a);
 await assign(b,12);
 const conflicts=async ()=>(await request('/assignments/conflicts',{cookie:worker})).data;
 const options=await conflicts();
 assert.deepEqual(options.map(option=>option.id),[a,b,c]);
 assert.deepEqual(options.find(option=>option.id===a).alternatives.map(o=>o.id),[b]);
 assert.ok((await request('/notifications',{cookie:worker})).data.some(n=>n.kind==='duty-conflict'));
 const select=(cookie,eventId,token)=>request('/assignments/choose',{method:'POST',cookie,body:{eventId,token}});
 assert.equal((await select(organizer,a,options[0].token)).status,403);
 assert.equal((await select(worker,a,'old')).status,409);
 const taskId=db.prepare('SELECT id FROM assignments WHERE event_id=? AND worker_id=11').get(b).id;
 assert.equal((await request('/assignments/'+taskId,{method:'PATCH',cookie:worker,body:{status:'In Progress'}})).status,409);
 const decision=await select(worker,a,options.find(option=>option.id===a).token);
 assert.equal(decision.status,200);
 assert.deepEqual(decision.data,{event:'Conflict A',released:['Conflict B']});
 assert.deepEqual(await conflicts(),[]);
 assert.equal((await select(worker,a,options[0].token)).status,409);
 assert.equal((await request('/assignments/'+taskId,{method:'PATCH',cookie:worker,body:{status:'In Progress'}})).status,409);
 const released=db.prepare('SELECT worker_id,event_id FROM assignments WHERE released_at IS NOT NULL').all();
 assert.deepEqual(released.map(row=>[row.worker_id,row.event_id]),[[11,b]]);
 assert.ok((await request('/notifications',{cookie:organizer})).data.some(n=>n.kind==='duty-released'));
 assert.ok(!(await request('/specialists/events',{cookie:worker})).data.some(event=>event.id===b));
 if(original)assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(databaseFile)).digest('hex'),original,'supplied database must stay byte-for-byte unchanged');
 }finally{db.close();}
});
