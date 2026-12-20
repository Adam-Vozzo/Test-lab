// One mark per sixteenth, measured in paper coordinates. Only the marks are
// persisted. Playback never needs a viewport, camera, or pointer event clock.
const spacing=.058, maxMarks=192, maxStrokes=24, maxPool=8;
const distance=(a,b)=>Math.hypot(a.u-b.u,a.v-b.v);
export function studyPoint(i){
  const angle=i/16*Math.PI*2;
  return {u:.5+Math.cos(angle)*.26,v:.5+Math.sin(angle*2)*.22,hold:0};
}
export const study=Array.from({length:16},(_,i)=>studyPoint(i));

export function readRoute(data){
  if(!Array.isArray(data)||data.length>maxStrokes)return [];
  let count=0;
  const route=[];
  for(const stroke of data){
    if(!Array.isArray(stroke)||!stroke.length||(count+=stroke.length)>maxMarks)return [];
    const marks=[];
    for(const p of stroke){
      if(!Number.isFinite(p?.u)||!Number.isFinite(p.v)||p.u<0||p.u>1||p.v<0||p.v>1||
          !Number.isInteger(p.hold)||p.hold<0||p.hold>maxPool)return [];
      marks.push({u:p.u,v:p.v,hold:p.hold});
    }
    route.push(marks);
  }
  return route;
}

export function beginStroke(point,time){
  return {points:[{...point,hold:0}],movedAt:time};
}
export function poolSize(stroke,time,bpm){
  const elapsed=time-stroke.movedAt;
  return !Number.isFinite(elapsed)||elapsed<250?0:Math.min(maxPool,Math.max(1,Math.round(elapsed*bpm/15000)));
}
export function traceStroke(stroke,point,time,bpm,finish=false){
  const previous=stroke.points.at(-1),moved=distance(previous,point)>.007;
  if(!moved&&!finish)return;
  previous.hold=poolSize(stroke,time,bpm);
  if(moved){
    if(stroke.points.length>=2048)stroke.overflow=true;
    else stroke.points.push({...point,hold:0});
    stroke.movedAt=time;
  }
}

// Resample each span between pools by arc length, retaining both endpoints.
// A held note is one sustained gate, never a string of repeated attacks.
export function sampleStroke(points){
  const marks=[{...points[0]}];
  let start=0,length=0;
  for(let i=1;i<points.length;i++){
    length+=distance(points[i-1],points[i]);
    if(!points[i].hold&&i<points.length-1)continue;
    const steps=Math.max(1,Math.round(length/spacing));
    if(marks.length+steps>maxMarks)return null;
    let j=start+1,offset=0;
    for(let n=1;n<steps;n++){
      const target=length*n/steps;
      while(j<i&&offset+distance(points[j-1],points[j])<target){
        offset+=distance(points[j-1],points[j]);j++;
      }
      const a=points[j-1],b=points[j],f=(target-offset)/distance(a,b);
      marks.push({u:a.u+(b.u-a.u)*f,v:a.v+(b.v-a.v)*f,hold:0});
    }
    marks.push({...points[i]});
    start=i;length=0;
  }
  return marks;
}

export function nearestMark(route,point,rect){
  let closest=null,best=Math.min(15,Math.min(rect.w,rect.h)*.06);
  route.forEach((stroke,line)=>stroke.forEach((p,index)=>{
    const d=Math.hypot((p.u-point.u)*rect.w,(p.v-point.v)*rect.h);
    if(d<best){best=d;closest={line,index,point:p};}
  }));
  return closest;
}

export function inkStroke(route,stroke,rect){
  const marks=!stroke.overflow&&sampleStroke(stroke.points);
  if(!marks)return null;
  const a=nearestMark(route,marks[0],rect),b=nearestMark(route,marks.at(-1),rect);
  const result=route.slice();
  if(a&&b&&a.line===b.line&&a.index!==b.index){
    const line=route[a.line],lo=Math.min(a.index,b.index),hi=Math.max(a.index,b.index);
    if(a.index>b.index)marks.reverse();
    // Snap joins so both neighbouring notes keep their pitch and old pools.
    marks[0]={...line[lo],hold:marks[0].hold||line[lo].hold};
    marks[marks.length-1]={...line[hi],hold:marks.at(-1).hold||line[hi].hold};
    result[a.line]=[...line.slice(0,lo),...marks,...line.slice(hi+1)];
  }else if(a&&marks.length===1&&marks[0].hold){
    const line=route[a.line].slice();
    line[a.index]={...a.point,hold:marks[0].hold};
    result[a.line]=line;
  }else result.push(marks);
  if(result.length>maxStrokes||result.reduce((n,s)=>n+s.length,0)>maxMarks)return null;
  return result;
}

export function phrase(route){
  if(!route.length)return study.map(point=>({point}));
  const steps=[];
  for(const stroke of route){
    let remaining=stroke.reduce((n,p)=>n+p.hold+1,0);
    stroke.forEach((point,i)=>{
      const first=i===0,last=i===stroke.length-1;
      steps.push({point,first,last,remaining});
      remaining-=point.hold+1;
      for(let j=0;j<point.hold;j++)steps.push(null);
    });
    steps.push({rest:true,stroke},null);
  }
  return steps;
}
