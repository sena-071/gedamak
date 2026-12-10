// Independent Supabase clients. Run in Node 22+ on the authorized fresh demo target.
const {createClient} = require('@supabase/supabase-js');
const assert = require('node:assert/strict');
const clients = [];
async function rpc(client,name,params) {
 const {data,error} = await client.rpc(name,params);
 if (error) throw Error(name+' '+error.code+' '+error.message);
 return data;
}
(async()=>{
 const url=process.env.SUPABASE_URL;
 const host=new URL(url).host;
 if (host!==process.env.GEDAMAK_DEMO_HOST || host==='kcywlbwyaipjuflfgyip.supabase.co') throw Error('Select the new competition project');
 for (const role of ['CUSTOMER','SECOND','EMPLOYEE','ADMIN']) {
  const c=createClient(url,process.env.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const {error}=await c.auth.signInWithPassword({email:role.toLowerCase()+'@gedamak.example',password:process.env['DEMO_'+role+'_PASSWORD']});
  if(error)throw Error('Login failed: '+role);
  clients.push(c);
 }
 const [a,b,staff,admin]=clients;
 const seedOnly=process.argv.includes('--seed');
 const q=await rpc(a,'daily_queue',{p_service_id:seedOnly?'20000000-0000-4000-8000-000000000010':'20000000-0000-4000-8000-000000000011'});
 const qp={p_queue_id:q.id};
 if (!seedOnly) {
  const stats=await rpc(staff,'queue_stats',qp);
  assert.equal(stats.waiting+stats.called+stats.serving,0,'Test queue must be empty');
 }
 const [t,u,repeat]=await Promise.all([rpc(a,'join_queue',qp),rpc(b,'join_queue',qp),rpc(a,'join_queue',qp)]);
 assert.equal(t.id,repeat.id);assert.notEqual(t.number,u.number);
 if(seedOnly){console.log('Two active demo tickets ready');return;}
 const first=t.number<u.number?t:u, owner=first.id===t.id?a:b;
 const events=new Set();
 const channel=owner.channel('gedamak-live-'+q.id)
 .on('postgres_changes',{schema:'public',table:'tickets',event:'UPDATE',filter:'id=eq.'+first.id},p=>events.add(p.new.status))
 .on('postgres_changes',{schema:'public',table:'queue_public_state',event:'UPDATE',filter:'queue_id=eq.'+q.id},p=>events.add(p.new.current_display_number));
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Realtime subscription timeout')),15000);
  channel.subscribe(status=>{if(status==='SUBSCRIBED'){clearTimeout(timer);resolve();}});
 });
 const results=await Promise.all([rpc(staff,'call_next',qp),rpc(staff,'call_next',qp)]);
 assert.ok(results.every(x=>x.id===first.id));
 for(let i=0;i<100 && !(events.has('called') && events.has(first.display_number));i++)await new Promise(r=>setTimeout(r,100));
 assert.ok(events.has('called') && events.has(first.display_number),'Missing live database events');
 const p={p_ticket_id:first.id};
 assert.equal((await rpc(owner,'ticket_position',p)).estimated_minutes,0);
 await rpc(staff,'start_service',p);await rpc(staff,'complete_ticket',p);
 assert.equal((await rpc(owner,'ticket_position',p)).ticket.status,'completed');
 const last=await rpc(staff,'call_next',qp);await rpc(staff,'skip_ticket',{p_ticket_id:last.id});
 assert.ok((await rpc(admin,'institution_stats',{p_institution_id:q.institution_id})).completed>=1);
 console.log('PASS authenticated concurrent joins/calls, two-client Realtime and institution stats');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{
 for(const c of clients){await c.removeAllChannels();await c.auth.signOut({scope:'local'});}
});
