import { createRemoteJWKSet, jwtVerify } from "npm:jose@6";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
const repo = "tungg203/tungg203-vokabelntest";
const url = Deno.env.get("SUPABASE_URL");
const duration = n => Number.isInteger(n) && n >= 0 && n < 600000;

Deno.serve(async req => {
  if (req.method !== "POST") return new Response(null,{status:405});
  let run;
  try {
    const {payload:p} = await jwtVerify(req.headers.get("x-actions-token") || "", keys, {
      issuer, audience:url + "/functions/v1/report-health", algorithms:["RS256"], maxTokenAge:"5m"
    });
    if (p.repository.toLowerCase() !== repo || p.ref !== "refs/heads/main" ||
        p.workflow_ref.toLowerCase() !== repo + "/.github/workflows/monitor.yml@refs/heads/main" ||
        !["push","schedule","workflow_dispatch"].includes(p.event_name)) throw Error();
    run = p.run_id + "-" + p.run_attempt;
  } catch { return new Response(null,{status:401}); }
  const {online,ms,samples} = await req.json().catch(()=>({}));
  if (typeof online !== "boolean" || !duration(ms) || !Array.isArray(samples) || samples.length>10 ||
      !samples.every(s=>s && ["new","cached","grammar"].includes(s.kind) && typeof s.ok==="boolean" &&
      duration(s.ms) && (s.first==null || duration(s.first)) && JSON.stringify(s).length<300))
    return new Response(null,{status:400});
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const result = await fetch(url + "/rest/v1/site_checks", {
    method:"POST", headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify({run,online,ms,samples})
  });
  return new Response(null,{status:result.ok ? 201 : result.status});
});
