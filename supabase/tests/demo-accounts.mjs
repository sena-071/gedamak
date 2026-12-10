// Trusted terminal only. Creates confirmed, fictional users in the selected demo project.
const url = process.env.SUPABASE_URL;
if (!url || new URL(url).host !== process.env.GEDAMAK_DEMO_HOST || new URL(url).host === 'kcywlbwyaipjuflfgyip.supabase.co') throw Error('Confirm the new competition project host');
const secret=process.env.SUPABASE_ADMIN_KEY;
if (!secret) throw Error('Missing server-side SUPABASE_ADMIN_KEY');
for (const role of ['CUSTOMER','SECOND','EMPLOYEE','ADMIN']) {
 const password=process.env['DEMO_'+role+'_PASSWORD'];
 if (!password || password.length<16) throw Error('Supply a unique demo password of at least 16 characters for '+role);
 const email=role.toLowerCase()+'@gedamak.example';
 const r=await fetch(url+'/auth/v1/admin/users',{method:'POST',headers:{
 apikey:secret,...(secret.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+secret}),'Content-Type':'application/json'
 },body:JSON.stringify({email,password,email_confirm:true,app_metadata:{gedamak_demo:'v1'}})});
 if (!r.ok) {
   const err=await r.json();
   if (err.code!=='email_exists' && err.error_code!=='email_exists') throw Error('Account creation failed for '+role+' HTTP '+r.status);
 }
 console.log('Demo identity ready: '+email);
}
