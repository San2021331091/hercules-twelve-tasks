'use client';
import {useEffect,useRef} from 'react';
import * as THREE from 'three';
export default function ThreeBackground(){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const el=ref.current!; let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});}catch{return;}
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); el.appendChild(renderer.domElement);
  const scene=new THREE.Scene(); const cam=new THREE.PerspectiveCamera(60,1,0.1,100); cam.position.z=8;
  // Golden particle stars / embers
  const N=900,pos=new Float32Array(N*3);
  for(let i=0;i<N;i++){pos[i*3]=(Math.random()-0.5)*24;pos[i*3+1]=(Math.random()-0.5)*14;pos[i*3+2]=(Math.random()-0.5)*8;}
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const pts=new THREE.Points(geo,new THREE.PointsMaterial({color:0xd4af37,size:0.055,transparent:true,opacity:0.9}));
  scene.add(pts);
  // Rotating golden torus = laurel / Olympus ring behind title
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.6,0.05,16,120),new THREE.MeshStandardMaterial({color:0xd4af37,metalness:0.9,roughness:0.25}));
  ring.position.set(0,0.4,-1); scene.add(ring);
  const ring2=new THREE.Mesh(new THREE.TorusGeometry(3.1,0.02,16,120),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:0.5}));
  ring2.position.copy(ring.position); scene.add(ring2);
  scene.add(new THREE.AmbientLight(0xffffff,1.2));
  const light=new THREE.PointLight(0xffd700,60); light.position.set(4,4,5); scene.add(light);
  let mx=0,my=0; const onMove=(e:PointerEvent)=>{mx=(e.clientX/innerWidth-0.5);my=(e.clientY/innerHeight-0.5);};
  addEventListener('pointermove',onMove);
  const resize=()=>{const w=el.clientWidth,h=el.clientHeight;renderer.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();};
  resize(); addEventListener('resize',resize);
  let raf=0; const clock=new THREE.Clock();
  const tick=()=>{raf=requestAnimationFrame(tick);const t=clock.getElapsedTime();
    pts.rotation.y=t*0.03; pts.position.y=Math.sin(t*0.4)*0.2;
    ring.rotation.x=Math.sin(t*0.5)*0.35+my*0.6; ring.rotation.y=t*0.35+mx*0.8;
    ring2.rotation.x=-ring.rotation.x; ring2.rotation.y=-t*0.22;
    cam.position.x=mx*1.2; cam.position.y=-my*0.8; cam.lookAt(0,0,0);
    renderer.render(scene,cam);};
  tick();
  return ()=>{cancelAnimationFrame(raf);removeEventListener('resize',resize);removeEventListener('pointermove',onMove);renderer.dispose();el.removeChild(renderer.domElement);};
 },[]);
 return <div ref={ref} className="absolute inset-0 pointer-events-none" aria-hidden/>;
}
