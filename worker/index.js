const WHOOP_BASE = "https://api.prod.whoop.com";
const APP_ORIGIN = "https://abhishekkabadi1992.github.io";

function cors(origin) {
  const allowed = origin === APP_ORIGIN ? origin : APP_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}
function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), {status, headers:{"Content-Type":"application/json; charset=utf-8",...headers}});
}
function cookie(req, name) {
  const raw = req.headers.get("Cookie") || "";
  const item = raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  return item ? decodeURIComponent(item.slice(name.length+1)) : null;
}
async function token(env) {
  const t = await env.WHOOP_DATA.get("whoop_token", "json");
  if (!t) return null;
  if (t.expires_at && Date.now() > t.expires_at - 60000) {
    const body = new URLSearchParams({
      grant_type:"refresh_token", refresh_token:t.refresh_token,
      client_id:env.WHOOP_CLIENT_ID, client_secret:env.WHOOP_CLIENT_SECRET
    });
    const r = await fetch(WHOOP_BASE+"/oauth/oauth2/token", {method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
    if (!r.ok) throw new Error("WHOOP token refresh failed: "+r.status);
    const n=await r.json();
    const saved={...n,expires_at:Date.now()+(n.expires_in||3600)*1000};
    await env.WHOOP_DATA.put("whoop_token",JSON.stringify(saved));
    return saved.access_token;
  }
  return t.access_token;
}
async function whoopGet(path, access) {
  const r=await fetch(WHOOP_BASE+"/developer/v2"+path,{headers:{Authorization:"Bearer "+access}});
  if(!r.ok) throw new Error("WHOOP API "+path+" returned "+r.status);
  return r.json();
}
async function sync(env) {
  const access=await token(env);
  if(!access) return {connected:false,reason:"WHOOP authorization is required"};
  const since=new Date(Date.now()-365*24*60*60*1000).toISOString();
  const params=new URLSearchParams({limit:"25",start:since});
  const [recovery,sleep,cycle,workout,body]=await Promise.all([
    whoopGet("/recovery?"+params,access), whoopGet("/activity/sleep?"+params,access),
    whoopGet("/cycle?"+params,access), whoopGet("/activity/workout?"+params,access),
    whoopGet("/user/measurement",access)
  ]);
  const result={updated_at:new Date().toISOString(),recovery,sleep,cycle,workout,body};
  await env.WHOOP_DATA.put("whoop_latest",JSON.stringify(result));
  return {connected:true,updated_at:result.updated_at,counts:{recovery:recovery.records?.length||0,sleep:sleep.records?.length||0,cycles:cycle.records?.length||0,workouts:workout.records?.length||0}};
}
export default {
 async fetch(req,env) {
  const origin=req.headers.get("Origin")||"";
  if(req.method==="OPTIONS") return new Response(null,{headers:cors(origin)});
  const url=new URL(req.url);
  try {
   if(url.pathname==="/health") return json({ok:true,service:"whoop-fitness-api"},200,cors(origin));
   if(url.pathname==="/oauth/start") {
    const state=crypto.randomUUID();
    await env.WHOOP_DATA.put("oauth_state",state,{expirationTtl:600});
    const redirect=url.origin+"/oauth/callback";
    const auth=new URL(WHOOP_BASE+"/oauth/oauth2/auth");
    auth.search=new URLSearchParams({client_id:env.WHOOP_CLIENT_ID,redirect_uri:redirect,response_type:"code",scope:"read:recovery read:sleep read:workout read:cycles read:profile read:body_measurement offline",state}).toString();
    return Response.redirect(auth.toString(),302);
   }
   if(url.pathname==="/oauth/callback") {
    const state=url.searchParams.get("state"), code=url.searchParams.get("code");
    const saved=await env.WHOOP_DATA.get("oauth_state");
    if(!code||!state||state!==saved) return json({error:"Invalid OAuth state"},400);
    await env.WHOOP_DATA.delete("oauth_state");
    const redirect=url.origin+"/oauth/callback";
    const body=new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:redirect,client_id:env.WHOOP_CLIENT_ID,client_secret:env.WHOOP_CLIENT_SECRET});
    const r=await fetch(WHOOP_BASE+"/oauth/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
    if(!r.ok) return json({error:"WHOOP token exchange failed",status:r.status},502);
    const t=await r.json(); t.expires_at=Date.now()+(t.expires_in||3600)*1000;
    await env.WHOOP_DATA.put("whoop_token",JSON.stringify(t));
    const session=crypto.randomUUID();
    await env.WHOOP_DATA.put("session:"+session,"1",{expirationTtl:60*60*24*30});
    return new Response("WHOOP account connected. You can close this tab and return to your dashboard.",{headers:{"Content-Type":"text/plain","Set-Cookie":"whoop_session="+session+"; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=2592000"}});
   }
   if(url.pathname==="/api/sync" && req.method==="POST") {
    const session=cookie(req,"whoop_session");
    if(!session || !(await env.WHOOP_DATA.get("session:"+session))) return json({error:"Not authorized"},401,cors(origin));
    return json(await sync(env),200,cors(origin));
   }
   if(url.pathname==="/api/data") {
    const session=cookie(req,"whoop_session");
    if(!session || !(await env.WHOOP_DATA.get("session:"+session))) return json({error:"Not authorized"},401,cors(origin));
    const data=await env.WHOOP_DATA.get("whoop_latest","json");
    return json(data||{connected:true,recordsAvailable:false},200,cors(origin));
   }
   if(url.pathname==="/api/status") {
    const t=await env.WHOOP_DATA.get("whoop_token","json");
    return json({authorized:!!t,updated_at:(await env.WHOOP_DATA.get("whoop_latest","json"))?.updated_at||null},200,cors(origin));
   }
   return json({error:"Not found"},404,cors(origin));
  } catch(e) { return json({error:e.message},500,cors(origin)); }
 },
 async scheduled(event,env,ctx) { ctx.waitUntil(sync(env)); }
};