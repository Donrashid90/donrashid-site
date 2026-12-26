import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as Three from '../lowrider/vendor/three.module.min.js';
import * as core from '../lowrider/core.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
// Run the shipped scene graph and input handlers, without a browser or GL context.
function loadCity(available=true) {
  let frame, camera, scene, now = 0, reloads = 0;
  const noop = () => {};
  const ctx = new Proxy({}, {get: () => noop});
  const element = () => Object.assign(new EventTarget(), {
    style: {setProperty:noop}, getContext:()=>ctx, classList:{add:noop,remove:noop},
    closest:()=>null, setPointerCapture:noop, setAttribute:noop, querySelector:()=>({}),
    focus() {document.activeElement=this;},
    showModal() {this.open=true;},
    close() {this.open=false; this.dispatchEvent(new Event('close'));},
    children:[], replaceChildren() {this.children=[];}, append(...items) {this.children.push(...items);}
  });
  const html=read('lowrider/index.html');
  const ui=Object.fromEntries([...html.matchAll(/ id="([^"]+)"/g)].map(([,id])=>[id,element()]));
  const touch=Object.fromEntries([...html.matchAll(/ data-key="([^"]+)"/g)].map(([,key])=>[key,{...element(),dataset:{key}}]));
  const controls=[element(),element()];
  ui.pauseOverlay.hidden=true;
  ui.resumeButton.textContent='Resume driving';
  ui.startButton.disabled=true;
  ui.garageButton.disabled=true;
  const {world}=ui;
  Object.assign(world,{clientWidth:390,clientHeight:844,querySelectorAll:()=>controls});
  const document=Object.assign(element(),{getElementById:id=>ui[id],createElement:element,querySelectorAll:()=>Object.values(touch)});
  class WebGLRenderer {
    constructor() {if(!available) throw new Error('No WebGL');}
    getContext() {return {isContextLost:()=>false};}
    setPixelRatio() {} setSize() {}
    render(s,c) {scene=s; camera=c;}
  }
  const window=new EventTarget();
  const context={...core,THREE:{...Three,WebGLRenderer},window,document,Event,console,
    devicePixelRatio:3,ResizeObserver:class{observe(){}},location:{reload(){reloads++;}},
    requestAnimationFrame(fn){assert.ok(!frame,'Duplicate loop');frame=fn;return 1;},
    cancelAnimationFrame(){frame=null;},
    localStorage:{getItem:()=>null,setItem:noop}};
  runInNewContext(read('game/progress.js'),context);
  runInNewContext(read('lowrider/city.js').replace(/^import .*$/gm,''),context);
  function key(code,down=true) {
    return (down?world:document).dispatchEvent(Object.assign(new Event(down?'keydown':'keyup',{cancelable:true}),{code}));
  }
  function tick(count=1) {
    for(let i=0;i<count;i++) {
      const next=frame;
      frame=null; now+=40; next?.(now);
    }
  }
  return {ui,controls,touch,document,window,scene,camera,key,tick,get reloads(){return reloads;}};
}

test('Lowrider City without WebGL leaves no unusable garage action',()=>{
  const {ui,controls}=loadCity(false);
  assert.equal(ui.startButton.disabled,true);
  assert.equal(ui.garageButton.hidden,true);
  assert.ok(controls.every(c=>c.inert));
});

test('Lowrider City builds the scene, drives and suspends missions in menus',()=>{
  const {ui,controls,touch,document,window,scene,camera,key,tick}=loadCity();
  assert.equal(ui.startButton.disabled,false);
  assert.ok(scene.isScene && camera.isPerspectiveCamera);
  let instances=0,batches=0,signs=0;
  scene.traverse(node=>{
    if(node.isInstancedMesh){instances+=node.count;batches++;}
    if(node.isMesh&&node.material.map)signs++;
  });
  assert.equal(instances,27480);
  assert.equal(batches,68);
  assert.equal(signs,15);
  assert.ok(controls.every(control=>control.inert));
  assert.equal(key('ArrowUp'),true);
  tick();
  assert.equal(ui.speed.textContent,'0');
  ui.startButton.onclick();
  assert.ok(controls.every(control=>!control.inert));
  ui.missionButton.onclick();
  assert.equal(key('ArrowUp'),false);
  tick(110);
  key('ArrowUp',false);
  assert.equal(ui.missionName.textContent,core.MISSIONS[0].name);
  assert.equal(ui.checkpoint.textContent,'Checkpoint 2 / 3');
  assert.equal(ui.districtName.textContent,'NEON TOWN');
  assert.ok(Number(ui.speed.textContent)>0);
  key('KeyP');
  const remaining=ui.timer.textContent;
  assert.equal(document.activeElement,ui.resumeButton);
  assert.ok(controls.every(control=>control.inert));
  tick(60);
  assert.equal(ui.timer.textContent,remaining);
  ui.garageButton.onclick();
  assert.ok(ui.garage.open);
  assert.equal(ui.paintGrid.children.length,window.DRProgress.rewards.length+1);
  ui.closeGarage.onclick();
  assert.equal(document.activeElement,ui.resumeButton);
  ui.resumeButton.onclick();
  assert.equal(document.activeElement,ui.world);
  ui.garageButton.onclick();
  tick(60);
  assert.equal(ui.timer.textContent,remaining);
  ui.closeGarage.onclick();
  tick(60);
  assert.notEqual(ui.timer.textContent,remaining);
  ui.cameraButton.onclick();
  key('KeyC'); tick(30);
  assert.ok(camera.position.y>40);
  ui.resetButton.onclick();
  touch.ArrowDown.onpointerdown(new Event('pointerdown'));
  tick(20);
  assert.equal(ui.gear.textContent,'R');
  touch.ArrowDown.onpointercancel();
  tick(200);
  assert.equal(ui.gear.textContent,'N');
  window.dispatchEvent(new Event('blur'));
  assert.equal(ui.pauseOverlay.hidden,false);
  ui.resumeButton.onclick();
  tick(2600);
  assert.equal(ui.missionButton.textContent,'Retry mission');
  ui.missionButton.onclick(); tick();
  assert.equal(ui.timer.textContent,'100s');
});

test('Graphics interruptions before starting, during a mission and in the garage',()=>{
  const city=loadCity();
  const {ui,controls,document,key,tick}=city;
  const lose=()=>ui.cityCanvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
  const restore=()=>ui.cityCanvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(lose(),false);
  assert.equal(ui.startOverlay.hidden,true);
  assert.equal(ui.garageButton.disabled,true);
  assert.equal(ui.resumeButton.textContent,'Reload game');
  ui.resumeButton.onclick();
  assert.equal(city.reloads,1);
  restore();
  assert.equal(document.activeElement,ui.startButton);
  assert.equal(ui.startOverlay.hidden,false);
  ui.startButton.onclick();
  ui.missionButton.onclick();
  tick(50);
  for(const fromGarage of [false,true]){
    if(fromGarage)ui.garageButton.onclick();
    const remaining=ui.timer.textContent;
    lose();
    assert.ok(!ui.garage.open);
    assert.ok(controls.every(c=>c.inert));
    key('Escape');tick(100);
    assert.equal(ui.pauseOverlay.hidden,false);
    restore();tick(50);
    assert.equal(ui.timer.textContent,remaining);
    assert.equal(ui.resumeButton.textContent,'Resume driving');
    ui.resumeButton.onclick();tick(50);
    assert.equal(document.activeElement,ui.world);
    assert.notEqual(ui.timer.textContent,remaining);
  }
});
