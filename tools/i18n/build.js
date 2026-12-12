const fs=require('fs');
const keys=Object.fromEntries(fs.readFileSync(__dirname + '/keys.txt','utf8').trim().split('\n').map(l=>{const i=l.indexOf('\t');return [l.slice(0,i),l.slice(i+1)]}));
for(const lang of process.argv.slice(2)){
  const o={}; let bad=0;
  for(const l of fs.readFileSync(`${__dirname}/${lang}.tsv`,'utf8').split('\n')){ if(!l.trim())continue; const i=l.indexOf('\t'); const id=l.slice(0,i); let v=l.slice(i+1);
    const k=keys[id]; if(k==null){console.log(lang,'unknown id',id);bad++;continue;}
    const ph=s=>(s.match(/\{\d+\}/g)||[]).sort().join(); 
    const kp=new Set(k.match(/\{\d+\}/g)||[]); for(const p of (v.match(/\{\d+\}/g)||[])) if(!kp.has(p)){console.log(lang,id,'bad placeholder',p,v);bad++;}
    if(['de','ru','zh'].includes(lang)){ const pl=[...k.matchAll(/(cliché|photo|point|manche|(?<!du )jour|partie|destination|modèle|ligne|contrat|restante|photographiée)\{(\d+)\}/g)].map(m=>m[2]); for(const n of pl){ if(v.includes('{'+n+'}')){ v=v.split('{'+n+'}').join(''); } } }
    o[k]=v; }
  const head=`// SUPERSPOT — traduction ${lang} (clé = texte français, {n} = partie variable)\nI18N_SET(`;
  fs.writeFileSync(`${__dirname}/../../i18n/${lang}.js`, head+JSON.stringify(o,null,1)+');\n');
  console.log(lang,Object.keys(o).length,'bad',bad);
}
