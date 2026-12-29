import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {RK_FRAME,RK_DIAL} from '@shared/models/r75';
import {QK_FRAME,QK_DIAL} from '@shared/models/qk75';
import type {KeyDef} from '@shared/types';

// Local XY follows the top reference, Z is height above the switch plate.
function centre(rk:boolean){
  const frame=rk?RK_FRAME:QK_FRAME;
  return {frame,cx:frame.x+frame.width/2,cy:frame.y+frame.height/2};
}
function shell(w:number,h:number,r:number,depth:number,bevel:number){
  const x=w/2-bevel,y=h/2-bevel;
  const outline=new T.Shape();
  outline.moveTo(-x+r,-y);
  outline.lineTo(x-r,-y);
  outline.quadraticCurveTo(x,-y,x,-y+r);
  outline.lineTo(x,y-r);
  outline.quadraticCurveTo(x,y,x-r,y);
  outline.lineTo(-x+r,y);
  outline.quadraticCurveTo(-x,y,-x,y-r);
  outline.lineTo(-x,-y+r);
  outline.quadraticCurveTo(-x,-y,-x+r,-y);
  return new T.ExtrudeGeometry(outline,{depth,bevelSegments:4,bevelThickness:bevel,bevelSize:bevel});
}

export function qkCase(scene:T.Scene,rk=false){
  const {frame,cx,cy}=centre(rk);
  const {width:w,height:h}=frame;
  const lower=shell(w-10,h-10,15,12,2);
  const p=lower.getAttribute('position');
  // The bottom shell is deeper along the function row.
  for(let i=0;i<p.count;i++){
    const t=(14-p.getZ(i))/16;
    p.setXYZ(i,p.getX(i)*(1-.026*t),p.getY(i)*(1-.05*t),p.getZ(i)-t*p.getY(i)*.068);
  }
  lower.computeVertexNormals();
  const base=new T.Mesh(lower,new T.MeshStandardMaterial({color:rk?0x30253e:0xd9cdb8,roughness:.72}));
  base.position.z=-32;
  scene.add(base);
  const upper=new T.Mesh(shell(w,h,16,16,3),new T.MeshStandardMaterial({color:rk?0x422e56:0xfff3e5,roughness:.58}));
  upper.position.z=-16;
  scene.add(upper);
  if(rk){
    const deck=new T.Mesh(shell(w-11,h-11,10,1,.4),new T.MeshStandardMaterial({color:0xf7f4ec}));
    deck.position.z=.6;
    scene.add(deck);
  }
  // Individual wells leave solid ivory bridges between the F-key groups.
  for(const [x,y,a,b] of rk?[[334,185,488,338],[516,185,1101,338],[1129,185,1714,338],[1743,185,2326,338],
    [2356,185,2508,338],[334,374,2651,812],[334,810,2504,955],[334,952,2147,1100],[2216,952,2651,1100]]:[[294,181,455,339],[483,181,1089,339],[1113,181,1722,339],
    [1747,181,2354,339],[2385,181,2545,339],[294,364,2694,966],[294,958,2167,1114],[2232,958,2694,1114]]){
    const well=new T.Mesh(shell((a-x)/4,(b-y)/4,2,1,.25),new T.MeshStandardMaterial({color:rk?0x30273c:0x382e28}));
    well.position.set((x+a)/8-cx,cy-(y+b)/8,2.4);
    scene.add(well);
  }
  const [u,v,r]=rk?RK_DIAL:QK_DIAL;
  const dial=[];
  for(const [radius,z,depth,color,metal] of [
    [r,5,4,rk?0x726579:0xe96621,0],[r-2,14,16,rk?0x38224e:0xdedbd6,.35],[r-2.6,22,1.8,rk?0x462e66:0xf5f4ed,.28],[rk?r-8:r-4.1,23,1,0xfffcfa,.12]
  ]){
    const geo=new T.CylinderGeometry(radius,radius,depth,192);
    if(z===14){
      const pos=geo.getAttribute('position');
      for(let i=1;i<pos.count;i++){
        if(i%193%2===1){pos.setX(i,pos.getX(i)*.988);pos.setZ(i,pos.getZ(i)*.988)}
      }
      geo.computeVertexNormals();
    }
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,metalness:metal,roughness:.43}));
    mesh.position.set(u-cx,cy-v,z);
    mesh.rotation.x=Math.PI/2;
    mesh.userData={code:-1,rest:z};
    scene.add(mesh);dial.push(mesh);
  }
  return dial;
}

// Project the supplied artwork onto each individual moulded cap. Clamp UVs
// at the rim so the vertical sides never sample an adjacent key or the plate.
export function qkCap(k:KeyDef,atlas:T.Texture,rk=false){
  const {cx,cy}=centre(rk);
  const geo=new RoundedBoxGeometry(k.w,k.h,17,4,4);
  const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const t=(z+8.5)/17;
    pos.setXYZ(i,x*(1-2.8*t/k.w),y*(1-3.5*t/k.h),z);
    const u=T.MathUtils.clamp(.5+x/k.w,3/k.w,1-3/k.w);
    const v=T.MathUtils.clamp(.5-y/k.h,3/k.h,1-5/k.h);
    uv.setXY(i,(k.x+u*k.w)/748,1-(k.y+v*k.h)/320);
  }
  geo.computeVertexNormals();
  const cap=new T.Mesh(geo,new T.MeshStandardMaterial({map:atlas,roughness:.72}));
  cap.position.set(k.x+k.w/2-cx,cy-k.y-k.h/2,14);
  cap.userData.code=k.code;
  return cap;
}
