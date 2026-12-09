import type {BeamInput, BeamLoad} from "./solveBeam";

// Transcribed from the supplied methodology photos. For tables 4–7,
// coordinates are multiples of ℓ. For table 9, the leading letters give
// segment lengths (uppercase means twice the length), then support and hinge
// stations. L/R mark fixed ends. F, D and M stand for F, 2F and a couple; the
// sign follows the arrows on the photos. A + after a distributed interval
// indicates upward intensity.
const schemeRows=[
`04 1-F 3+F
04 1-F 3-M
04 1-F 3-F
03 1+M 3-F
03 1-M 3+F
03 1-F 3-F
03 1+F 3-F
13 1-F 3-M
04 1+F 3+F
04 1+M 3+F
04 1+F 3-M
14 1-M 3-F
14 1+M 3+F
14 1+F 3-F
14 1+F 3+F
13 1+F 3-M
13 1-F 3-F
13 1+F 3+D
13 1+M 3-F
02 2+F 3-M
02 2-F 3+M
02 2+F 3+F
02 2-F 3+F
04 1+M 3-F
13 1-F 3+F
13 1+D 3+F
13 1-M 3-F
24 1-F 2-M
24 1+F 2+M
24 1-F 2-F
24 1-F 2+F
04 1-F 3+M`,
`14 1+F 2-M
14 1-M 2+F
14 1-F 2-M
14 1+M 2-F
04 1-F 2+M
04 1+M 2+F
04 1+F 2-M
04 1-M 2-F
03 2+F 3-M
03 2-M 3-F
03 2-F 3+M
03 2-M 3+F
04 2-F 3-M
04 2-M 3+F
04 2+F 3+M
04 2+M 3-F
13 0-F 2+M
13 0+F 2-M
02 2+F 3-M
02 2-M 3-F
13 0+F 2+M
02 2+F 3+M
02 2+M 3+F
14 0-F 2+M 3-M
02 1-M 4-F
02 1+M 4+F
13 2+M 4-F
02 1+M 4-F
02 1-M 4+F
24 1+M 2-F
24 1+F 2+M
03 1-M 2+M 4-F`,
`06 3-M 7-F
06 3-F 7-M
04 4+M 7-F
04 4+F 7+M
47 0-F 4-M
47 0-M 4-F
07 4+F
07 4-M
06 3+F 7+M
06 3+M 7+F
04 4-M 7+F
04 4-F 7-M
47 0+F 4+M
47 0+M 4+F
07 4-F
07 4+M
16 0-F 4+F 7+M
16 0+M 4+F 7-F
14 0+F 7-F
14 0-M 7+F
04 4-M 7+F
04 4-F 7+M
01 47 4+M
01 47 4+F
16 0+F 4-M 7-F
16 0-F 4+M 7+F
14 0+F 7+F
14 0-F 7-M
04 4+M 7-F
04 4+F 7-M
01 47 4-M
01 47 4-F`,
`14 0-F 2-M
14 0+F 3+M
14+ 0-F 2-M
14+ 0-M 3-F
14 0+F 2-M
14 0-M 3+F
14+ 0-F 3+M
14+ 0+M 2+F
02 3+M 4-F
02 3-M 4+F
02+ 3-M 4-F
02+ 3-M 4+F
14 2+M 4+F
14 1+M 3+F
14 2+F 4+M
14+ 3+M 4-F
14 0+M 2+F
14+ 0-M 2-F
04 1+F 3+M
04+ 2-F 3+M
04 1-M 3+F
13 0-F 1-M
13+ 0-F 3+M
13 0+F 1+M
14 1+F 3+M
14+ 1+F 2-M
04 2+F 3-M
04+ 2-M 3-F
04 1-F 2+M
13+ 3+M 4-F
13 3+F 4+M
13+ 1-F 4-M`,
`aabbcc 035 2 1-F 4-F 6+M
abbcca 035 4 1-M 2+F 6+F
abbcca 035 4 1-F 2+F 6-M
abbcca 035 2 1-F 4-M 6-F
aabbcc 025 4 1+M 3-F 6+F
aabccb 036 2 1-F 4-M 5-F
abbcca 036 2 1+F 4+F 5-M
aabbcc 026 3 1-M 4-F 5-F
aaabcc 146 3 0+F 2+M 5-F
aabbcc 136 4 0-F 2-F 5-M
aabbcc 136 2 0-F 4+M 5-F
abbcca 136 4 0+M 2-F 5-F
abcabc 136 2 0-M 4-F 5-F
abacba 036 2 1-F 4-F 5+M
aabccb 036 2 1-M 4-F 5-F
abbcca 036 2 1-F 4+M 5+F
aabbcc 036 2 1+M 4-F 5+F
abbcca 026 3 1+F 4-F 5-M
abbcca 135 2 0-F 4-M 6+F
abbcca 135 4 0-F 2+F 6+M
aBccc L4 3 1-F 2-M 5-F
aBcca L4 3 1+F 2-F 5-M
aaBcc L4 3 1+F 2-M 5+F
Abbcc L4 3 1-F 2+F 5+M
abbcca 026 3 1-M 4+F 5-F
aabcca 026 3 1-F 4+M 5-F
aabbcc 135 4 0-F 2+M 6-F
abbcca 135 2 0-M 4-F 6-F
aaBcc 1R 3 0-M 2+F 4-F
aBcca 1R 3 0+F 2-F 4+M
abCba 1R 3 0+M 2+F 4-F
abCba 1R 3 0-F 2+M 4+F`
];
const variantRows: readonly (readonly BeamVariant[])[]=[
[[12,80,1,1],[10,90,1,2],[14,60,1.5,2.5],[9,85,2,1],[7,95,2.5,1.5],[8,70,2,2]],
[[8,40,2,2],[6,60,1,2.5],[7.5,50,1.5,1],[6.5,55,2,1],[7,65,1,1],[8.5,45,2.5,1.5]],
[[12,70,2,1],[14,80,1.5,2],[15,90,1,1],[16,30,2.5,1.5],[11,75,2,2],[13,50,1,2]],
[[6,40,1.5,2],[5,45,1,2.5],[7,50,2,1],[5.5,30,2.5,2.5],[6.5,60,1,1],[7.5,55,1.5,1]],
[[9,120,2,2,2,1],[11,100,1,1,1,3],[12,125,1.5,1.5,3,1],[13,130,2,1,1,2],[14,110,1,1.5,2,3],[10,115,1.5,2,3,2]]
];

type BeamVariant = readonly [q: number, lengthCm: number, forceFactor: number, coupleFactor: number, bFactor?: number, cFactor?: number];

export const beamFamilies = [
  {name:"Однопролётная балка", table:4},
  {name:"Двухопорная балка с одним свесом", table:5},
  {name:"Двухопорная балка с двумя свесами", table:6},
  {name:"Консольная балка с заделкой", table:7},
  {name:"Балка с промежуточным шарниром", table:9}
].map((family,index)=>({...family,variants:variantRows[index]!,schemes:schemeRows[index]!.split("\n")}));

export function beamFromMethodology(g:number,i:number,v:number,normalized=false):BeamInput {
 const family=beamFamilies[g];
 const variant=family?.variants[v];
 const scheme=family?.schemes[i];
 if(!variant||!scheme) throw new RangeError("Неизвестный тип балки, схема или вариант.");
 const [q,cm,f,m,b=1,c=1]=variant;
 const l=normalized?1:cm/100;
 const intensity=normalized?1:q*1000;
 const tokens=scheme.split(" ");
 const lengths:Record<string,number>={a:1,b,c,A:2,B:2*b,C:2*c};
 const stations=[0];
 let supports:BeamInput["supports"];
 const hinges:number[]=[];
 const loads:BeamLoad[]=[];
 let length=[4,4,7,4][g]!*l;
 if(g===4) {
  for(const k of tokens.shift()!) stations.push(stations.at(-1)!+lengths[k]!);
  length=stations.at(-1)!*l;
  supports=[...tokens.shift()!].map(k=>({x:k==="L"?0:k==="R"?length:stations[Number(k)]!*l,fixed:k==="L"||k==="R"}));
  hinges.push(stations[Number(tokens.shift())]!*l);
 } else {
  supports=(g===0?[0,4]:g===1?(i<8||i>=24&&i!==28?[0,3]:i===28?[0,4]:[1,4]):g===2?[1,6]:[i<8||i>=16&&i<24?4:0]).map(x=>({x:x*l,fixed:g===3}));
  while(tokens[0]?.match(/^\d\d\+?$/)) {
   const [start,end,up]=tokens.shift()!;
   loads.push({kind:"uniform",x:Number(start)*l,end:Number(end)*l,value:(up?1:-1)*intensity});
  }
 }
 for(const [at,sign,kind] of tokens) {
  const x=(g===4?stations[Number(at)]!:Number(at))*l;
  const value=(sign==="+"?1:-1)*intensity*l*(kind==="M"?m*l:f*(kind==="D"?2:1));
  loads.push({kind:kind==="M"?"couple":"force",x,value});
 }
 return {length,supports,hinges,loads};
}
