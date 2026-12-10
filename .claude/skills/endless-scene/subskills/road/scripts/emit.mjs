import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = path.dirname(fileURLToPath(import.meta.url));
const source = name => readFile(path.join(scripts, name + '.js'), 'utf8');

export function validate(c) {
  const number = (key, min, max) => assert(Number.isFinite(c[key]) && c[key] >= min && c[key] <= max, key);
  assert(['garden-city', 'road-only'].includes(c.setting), 'setting');
  number('sections', 4, 20); number('behind', 1, c.sections-2);
  assert(Number.isInteger(c.sections) && Number.isInteger(c.behind), 'whole section counts');
  number('length', 28, 60); number('laneWidth', 2.8, 4.5);
  number('unitsPerMetre', 1, 1000); number('speedKmh', 0, 300); number('cameraPush', 0, 1);
  if(c.bendAmplitude !== undefined) number('bendAmplitude',0,c.sections*c.length/(4*Math.PI));
  assert(Number.isInteger(c.seed), 'seed');
  for (const key of ['eye','aim']) {
    assert(Array.isArray(c.camera[key]) && c.camera[key].length===3 && c.camera[key].every(Number.isFinite), 'camera '+key);
  }
  assert(c.camera.eye[1]>.1 && c.camera.aim[0]>c.camera.eye[0], 'camera must face along the road');
  const clearance=Math.max(4,-c.camera.eye[0]+5);
  assert(clearance<c.length,'rear clearance');
  number('fogNear',0,1000); number('fogFar',c.fogNear+1,5000);
  const visibleFront=(c.sections-c.behind-1)*c.length-clearance-c.camera.eye[0]-c.cameraPush;
  assert(c.fogFar <= visibleFront,'fog must hide the front section handoff');
  for(const key of ['Asphalt','Markings','Limestone','Ceramic','Steel','Glazing','Facade','Window','Alloy','Bark','Foliage','Canopy','Amber','Screen','Luminous']){
    assert(/^#[0-9a-f]{6}$/i.test(c.palette?.[key]),'palette '+key);
  }
}

export async function recipes(cfg) {
  validate(cfg);
  const head='const CFG='+JSON.stringify(cfg)+';\n';
  const track=await source('track');
  const common=track+'\n'+await source('geometry');
  const outputs=[];
  const add=(label,code)=>outputs.push([String(outputs.length+1).padStart(2,'0')+'-'+label+'.js',head+code]);
  add('stage',await source('stage'));
  add('materials',await source('materials'));
  if(cfg.setting==='garden-city') add('signage',await source('signage'));
  const types=cfg.setting==='garden-city'?['section','planting','street-life','conservatory']:['section'];
  for(const type of types){
    const body=await source(type);
    for(let i=0;i<cfg.sections;i++) add(type+'-'+i,'const INDEX='+i+';\n'+common+'\n'+body);
  }
  if(cfg.setting==='garden-city') add('horizon','const INDEX=0; const BACKDROP=true;\n'+common+'\n'+await source('landmarks'));
  const ride=track+'\n'+await source('ride');
  const html='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent;pointer-events:none}output{background:#402020;color:white;font:16px system-ui;padding:8px}</style></head><body><script>\n'+head+ride+'\n</script></body></html>';
  outputs.push(['ride.html',html]);
  return outputs;
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [, , config, dest]=process.argv;
  if(!config || !dest) throw new Error('Usage: node scripts/emit.mjs road.json output-folder');
  const outputs=await recipes(JSON.parse(await readFile(config,'utf8')));
  await mkdir(dest,{recursive:true});
  if((await readdir(dest)).length) throw new Error('Choose an empty output directory.');
  for(const [name,body] of outputs) await writeFile(path.join(dest,name),body,{flag:'wx'});
  console.log(outputs.length+' recipes and documents written to '+dest);
}
