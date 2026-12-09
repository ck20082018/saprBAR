import type { BeamInput, BeamLoad } from "./solveBeam";

// Input data transcribed from SAPR_BAR_Beam_Calculations.docx, tasks 1–5.
function example(name: string, length: number, supports: number[], hinges: number[], loads: BeamLoad[], fixed=false) {
  const input: BeamInput={length,supports:supports.map(x=>({x,fixed})),hinges,loads};
  return {name,input};
}
const force = (x:number,value:number): BeamLoad => ({kind:"force",x,value:value*1000});
const couple = (x:number,value:number): BeamLoad => ({kind:"couple",x,value:value*1000});
const uniform = (x:number,end:number,value:number): BeamLoad => ({kind:"uniform",x,end,value:value*1000});

export const beamExamples = [
  example("Балка с промежуточным шарниром",10.4,[0,3.9,10.4],[2.6],
    [force(1.3,-33.8),force(6.5,33.8),couple(9.1,21.97)]),
  example("Балка с двумя свесами",2.1,[0.3,1.8],[],[couple(0,-2.16),force(1.2,-12),uniform(1.2,2.1,-16)]),
  example("Консоль с заделкой справа",1.2,[1.2],[],[couple(0,-1.2375),force(0.9,4.125),uniform(0.3,1.2,-5.5)],true),
  example("Балка на двух концевых опорах",3.4,[0,3.4],[],[force(0.85,-15.3),force(2.55,-15.3),uniform(0,2.55,-9)]),
  example("Балка с правым свесом",2.2,[0,1.65],[],[couple(0.55,1.96625),force(1.1,7.15),uniform(0,2.2,-6.5)])
];

// Exact source coefficients for the initial example from section 1 of the Word document.
export const initialBeamCoefficients:BeamInput<string> = {
  length:"8",supports:[{x:"0",fixed:false},{x:"3",fixed:false},{x:"8",fixed:false}],hinges:["2"],
  loads:[{kind:"force",x:"1",value:"-2"},{kind:"force",x:"5",value:"2"},{kind:"couple",x:"7",value:"1"}]
};
export const initialBeamBasis={q:13,ell:1.3};

// Нагрузки и геометрия с фотографии РГР, вариант 12.
export const sizingExample: BeamInput<string> = {
  length:"10",supports:[{x:"1",fixed:false},{x:"7",fixed:false},{x:"10",fixed:false}],hinges:["8"],
  loads:[{kind:"couple",x:"0",value:"3/2"},{kind:"force",x:"4",value:"-3/2"},{kind:"force",x:"9",value:"-3/2"}],
};
