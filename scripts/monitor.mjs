const site = 'https://tungg203-deutsch.vercel.app';
const endpoint = 'https://ppsvpaurnsxoathmlzzc.supabase.co/functions/v1/report-health';
const env = process.env;
const timer = () => {
  const start = performance.now();
  return () => Math.round(performance.now()-start);
};

async function probe(word) {
  const elapsed = timer();
  const sample = {kind:word?'new':'grammar',word,ok:false};
  try {
    const res = await fetch(site+'/api/'+(word?'vocab-lookup':'grammar-check'), {
      method:'POST', headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},
      body:JSON.stringify(word?{query:word}:{text:'Ich bin gestern ein Buch gelesen.'}),
      signal:AbortSignal.timeout(45000)
    });
    sample.status = res.status;
    if (!res.ok) throw Error();
    let buffer = '';
    const read = line => {
      const data = JSON.parse(line);
      if (data.error) throw Error();
      if (data.preview) sample.first ??= elapsed();
      if (word && data.vocab && ['inserted','exists'].includes(data.dbStatus)) {
        sample.kind = data.dbStatus==='exists'?'cached':'new';
        sample.ok = true;
      }
      if (!word && data.corrected_text && typeof data.is_correct==='boolean') sample.ok = true;
    };
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      const lines = (buffer+chunk).split('\n');
      buffer = lines.pop();
      for (const line of lines) if(line.trim()) read(line);
    }
    if(buffer.trim()) read(buffer);
  } catch { sample.ok = false; }
  return {...sample,ms:elapsed()};
}

const elapsed = timer();
let online = false;
try {
  const home = await fetch(site,{signal:AbortSignal.timeout(20000)});
  online = home.ok && /Tungg203/i.test(await home.text());
} catch {}
const report = {online,ms:elapsed(),samples:[]};
if (online && env.AI==='true') {
  const words = ('Fahrradklingel Fahrradständer Fahrradschloss Fahrradpumpe Fahrradkorb Fahrradhelm Fahrradkette Fahrradlicht Fahrradsattel Fahrradanhänger Fahrradreifen Fahrradwerkstatt Fahrradverleih Fahrradweg Fahrradträger Fahrradschlüssel Fahrradlenker Fahrradtasche Fahrradrahmen Fahrradgeschäft Fahrradhandschuhe Fahrradcomputer Fahrradpedal Fahrradschuppen Fahrradparkplatz Fahrradgarage Fahrradlampe Fahrradunfall Fahrradfahrer Fahrradtour Fahrradmitnahme Fahrradversicherung Fahrradrikscha Fahrradsitz Fahrradmechaniker Fahrradkurier Fahrradverkäufer Fahrradabstellplatz Fahrradständeranlage Fahrradmontageständer').split(' ');
  const start = env.GITHUB_EVENT_NAME==='push'?0:Math.floor(Date.now()/86400000)%words.length;
  let fresh = 0;
  for(let i=0;i<7 && fresh<3;i++) {
    const sample = await probe(words[(start+i)%words.length]);
    report.samples.push(sample);
    if(!sample.ok) break;
    if(sample.kind==='new') fresh++;
  }
  report.samples.push(await probe());
}
console.log(report);
const url = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
url.searchParams.set('audience',endpoint);
const token = await fetch(url,{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});
if(!token.ok) throw Error('OIDC '+token.status);
const saved = await fetch(endpoint,{method:'POST',headers:{
  'Content-Type':'application/json','x-actions-token':(await token.json()).value
},body:JSON.stringify(report)});
if(!saved.ok) throw Error('Supabase '+saved.status);
if(!online || report.samples.some(s=>!s.ok)) process.exitCode=1;
