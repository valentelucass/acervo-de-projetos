// Optional DOM integration check. JSDOM is a test-only input, never a game dependency.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { MessageChannel } from 'node:worker_threads';
import { rolldown } from 'rolldown';
import ts from 'typescript';

const directory = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(directory, '../..');
if (!process.argv[2]) throw new Error('Pass the absolute path to the test-only jsdom/lib/api.js.');
const { JSDOM } = await import(pathToFileURL(process.argv[2]).href);
const entry = `import {act,createElement} from ${JSON.stringify(path.join(frontend, 'node_modules/react/index.js').replaceAll('\\', '/'))};
import {createRoot} from ${JSON.stringify(path.join(frontend, 'node_modules/react-dom/client.js').replaceAll('\\', '/'))};
import {AmbientControls} from ${JSON.stringify(path.join(frontend, 'src/audio/ambient-controls.tsx').replaceAll('\\', '/'))};
import {MusicControls} from ${JSON.stringify(path.join(frontend, 'src/audio/music-controls.tsx').replaceAll('\\', '/'))};
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.runControlsTest=async()=>{
let writes=0,activations=0,musicWrites=0;
const state={activated:true,needsGesture:false,muted:true,volume:.17,error:null,music:{state:'ready',muted:true,volume:.08,activeVoices:1,error:null}};
const engine={getStatus:()=>({...state,music:{...state.music}}),setMuted:(value)=>{writes++;state.muted=value},setVolume:(value)=>{writes++;state.volume=value},activate:async()=>{activations++},setMusicMuted:(value)=>{musicWrites++;state.music.muted=value},setMusicVolume:(value)=>{musicWrites++;state.music.volume=value}};
const container=document.getElementById('root');
let root=createRoot(container);
await act(async()=>{root.render(createElement(AmbientControls,{engine}))});
const first={writes,muted:state.muted,volume:state.volume,pressed:container.querySelector('[aria-pressed]').getAttribute('aria-pressed'),range:container.querySelector('input').value};
await act(async()=>root.unmount());
root=createRoot(container);
await act(async()=>{root.render(createElement(AmbientControls,{engine}))});
const remount={writes,muted:state.muted,volume:state.volume};
await act(async()=>container.querySelector('[aria-pressed]').dispatchEvent(new MouseEvent('click',{bubbles:true})));
const afterClick={writes,muted:state.muted,activations};
await act(async()=>container.querySelector('button').dispatchEvent(new MouseEvent('click',{bubbles:true})));
await act(async()=>root.unmount());
root=createRoot(container);
await act(async()=>root.render(createElement(MusicControls,{engine})));
const musicFirst={writes:musicWrites,pressed:container.querySelector('[aria-pressed]').getAttribute('aria-pressed'),volume:container.querySelector('input').value};
await act(async()=>root.unmount());
root=createRoot(container);
await act(async()=>root.render(createElement(MusicControls,{engine})));
const musicRemount={writes:musicWrites,muted:state.music.muted,volume:state.music.volume};
await act(async()=>container.querySelector('button').dispatchEvent(new MouseEvent('click',{bubbles:true})));
const musicAfterClick={writes:musicWrites,muted:state.music.muted,masterMuted:state.muted,masterVolume:state.volume};
await act(async()=>root.unmount());
return {first,remount,afterClick,activations,finalWrites:writes,musicFirst,musicRemount,musicAfterClick};
};`;
const bundle = await rolldown({ input: 'virtual:ambient-controls-test', plugins: [{
  name: 'controls-dom-test',
  resolveId(id) { if (id === 'virtual:ambient-controls-test') return id; if (id.endsWith('.css')) return '\0empty-css'; },
  load(id) { if (id === 'virtual:ambient-controls-test') return entry; if (id === '\0empty-css') return ''; },
  async transform(code, id) {
    if (!id.endsWith('.tsx')) return;
    return ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX }, fileName: id }).outputText;
  },
}] });
const generated = await bundle.generate({ format: 'iife' });
await bundle.close();
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://audio-test.invalid/', runScripts: 'outside-only' });
dom.window.process = { env: { NODE_ENV: 'development' } };
const channels = [];
dom.window.MessageChannel = class extends MessageChannel {
  constructor() { super(); channels.push(this); }
};
vm.runInContext(generated.output[0].code, dom.getInternalVMContext());
const result = await dom.window.runControlsTest();
assert.equal(result.first.writes, 0); assert.equal(result.first.muted, true); assert.equal(result.first.volume, .17);
assert.equal(result.first.pressed, 'true'); assert.equal(result.first.range, '17');
assert.equal(result.remount.writes, 0); assert.equal(result.remount.muted, true); assert.equal(result.remount.volume, .17);
assert.equal(result.afterClick.writes, 1); assert.equal(result.afterClick.muted, false); assert.equal(result.afterClick.activations, 0);
assert.equal(result.activations, 1); assert.equal(result.finalWrites, 1);
assert.equal(result.musicFirst.writes, 0); assert.equal(result.musicFirst.pressed, 'true'); assert.equal(result.musicFirst.volume, '8');
assert.equal(result.musicRemount.writes, 0); assert.equal(result.musicRemount.muted, true); assert.equal(result.musicRemount.volume, .08);
assert.equal(result.musicAfterClick.writes, 1); assert.equal(result.musicAfterClick.muted, false);
assert.equal(result.musicAfterClick.masterMuted, false); assert.equal(result.musicAfterClick.masterVolume, .17);
dom.window.close();
for (const channel of channels) { channel.port1.close(); channel.port2.close(); }
const jsdomPackage = JSON.parse(await readFile(path.resolve(process.argv[2], '../../package.json'), 'utf8'));
console.log(JSON.stringify({ passed: true, assertions: 23, dom: `jsdom ${jsdomPackage.version}`, result }));
