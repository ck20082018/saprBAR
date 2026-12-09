import {it,expect} from "vitest";
import {solveBeam,beamOrdinate,type BeamInput} from "./solveBeam";
import {beamFromMethodology as read} from "./methodology";
import {beamExamples} from "./examples";

it("160 схем, 960 сочетаний: равновесие всей балки, отсечённых частей и ординаты",()=>{
 let count=0;
 for(let g=0;g<5;g++) for(let i=0;i<32;i++) for(let v=0;v<6;v++){
  const input=read(g,i,v);
  const result=solveBeam(input);
  if(!result.ok) throw new Error(`${g+1}/${i+1}/${v+1}: ${result.message}`);
  const actions=[...input.loads,...result.reactions];
  // Independently sum actions to the RIGHT of the cut, including clipped uniform loads.
  function fromRight(x:number,atRight:boolean){
   let q=0,m=0;
   for(const a of actions) {
    if(a.kind==="uniform") {
     const start=Math.max(x,a.x);
     if(start>=a.end) continue;
     const force=a.value*(a.end-start);
     q-=force;
     m+=force*((a.end+start)/2-x);
    } else if(a.x>x||a.x===x&&atRight) {
     if(a.kind==="couple") m+=a.value;
     else {q-=a.value;m+=a.value*(a.x-x);}
    }
   }
   return {q,m};
  }
  for(const interval of result.intervals){
   for(const [x,include] of [[interval.x,false],[(interval.x+interval.end)/2,false],[interval.end,true]] as const){
    const want=fromRight(x,include),got=beamOrdinate(interval,x-interval.x);
    expect(got.q).toBeCloseTo(want.q,6);
    expect(got.m).toBeCloseTo(want.m,6);
    expect(Math.abs(got.m)).toBeLessThanOrEqual(Math.abs(result.peak.m)+1e-7);
   }
  }
  for(const x of input.hinges) expect(fromRight(x,false).m).toBeCloseTo(0,6);
  expect(fromRight(0,true).m).toBeCloseTo(0,6);
  expect(fromRight(0,true).q).toBeCloseTo(0,6);
  count++;
 }
 expect(count).toBe(960);
});

it("пять фото сопоставлены с Word, знаки силы и пары в шарнирной схеме отличаются",()=>{
 const indexes=[3,4,1,2,0];
 for(let g=0;g<5;g++){
  const photo=read(g,g===4?6:5,3);
  const word=beamExamples[indexes[g]!]!.input;
  expect(photo.length).toBeCloseTo(word.length);
  expect(photo.supports).toHaveLength(word.supports.length);
  for(const l of photo.loads){
   const match=word.loads.find(w=>w.kind===l.kind&&Math.abs(w.x-l.x)<1e-10);
   expect(match).toBeDefined();
   expect(l.value).toBeCloseTo((g===4&&(l.kind==="couple"||l.x<2)?-1:1)*match!.value,8);
  }
 }
 const photo=solveBeam(read(4,6,3));
 if(!photo.ok) throw new Error(photo.message);
 expect(photo.reactions[0]!.value).toBeCloseTo(-16900,8);
 expect(photo.reactions[1]!.value).toBeCloseTo(-43940,8);
 expect(photo.reactions[2]!.value).toBeCloseTo(-6760,8);
 expect(photo.peak.m).toBeCloseTo(-48334,8);
});


it("консоль № 19, вариант 4: отмеченная на фото схема отличается от примера Word",()=>{
 const result=solveBeam(read(3,18,3));
 if(!result.ok) throw new Error(result.message);
 expect(result.reactions[0]!.value).toBeCloseTo(2475,8);
 expect(result.reactions[1]!.value).toBeCloseTo(-1485,8);
 expect(result.peak.m).toBeCloseTo(-1485,8);
});
