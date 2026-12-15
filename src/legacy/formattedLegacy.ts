import type {LegacyEditableSet} from "./templates";

export type LegacyTextFormat="numeric"|"formatted";
type Kind=keyof LegacyEditableSet;

const separator="*".repeat(77);
const records=(title:string,columns:string[],rows:string[],minimum=0)=>[
  `******** ${title} `.padEnd(77,"*"),
  ...columns.map(text=>`*  ${text}`.padEnd(76," ")+"*"),
  separator,
  ...Array.from({length:Math.max(rows.length,minimum)},(_,i)=>`=${String(i+1).padStart(2,"0")}`+(rows[i]?`   ${rows[i]}`:"")),
];
const lines=(text:string)=>text.trimEnd().split(/\r?\n/);
function formatted(kind:Kind,name:string,body:string[]){
  return {name,text:[`${kind}: ${name}`,...body,`*** ${kind}: End `.padEnd(77,"*"),"",""].join("\r\n")};
}

/** Decorations and reserved rows observed in the original GOLOBORO B files. */
export function formatLegacyFiles(input:LegacyEditableSet):LegacyEditableSet {
  return {
    CN:formatLegacyFile("CN",input.CN),
    LD:formatLegacyFile("LD",input.LD),
    MD:formatLegacyFile("MD",input.MD),
  };
}

export function formatLegacyFile(kind:Kind,file:LegacyEditableSet[Kind]){
  const [head="",...rows]=lines(file.text);
  const counts=head.trim().split(/\s+/).map(Number);
  if(kind==="CN"){
    const [nr,ns,nc,nd]=counts as [number,number,number,number];
    const cn=rows;
    return formatted(kind,file.name,[
      "************* NR    NS    NC    ND    NM  ***********************************",
      `               ${head}`,
      ...records("XR(NR,1:2)",["X1        X2"],cn.slice(0,nr),10),
      ...records("XS(NS,1:3)",["I    J    Ig"],cn.slice(nr,nr+ns),10),
      ...records("XC(NC,0:9)",[
        "*1* E Ro aT  A Iz y- y+ [Sp] [Sc]",
        "*2* E Ro aT  D d *0* *0* [Sp] [Sc]",
        "*3* E Ro aT  B H b h [Sp] [Sc]",
        "*4* E Ro aT  B H d *0* [Sp] [Sc]",
      ],cn.slice(nr+ns,nr+ns+nc)),
      ...records("XD(ND,0:2)",["I       Kb     Ke"],cn.slice(nr+ns+nc,nr+ns+nc+nd)),
      ...records("XM(NM,0:2)",["I       M      Im"],cn.slice(nr+ns+nc+nd)),
    ]);
  }
  if(kind==="LD"){
    const [na,nqr,nqs]=counts as [number,number,number];
    const ld=rows;
    return formatted(kind,file.name,[
      "************* NA  NQR  NQS  NT **********************************************",
      `               ${head}`,
      ...records("NB(NA,0:6)",["I    K1   K2   K3    U    V    F"],ld.slice(0,na),3),
      ...records("QR(NQR,0:3)",["I    F1   F2   M"],ld.slice(na,na+nqr),4),
      ...records("QS(NQS,0:4)",["I    qx   qy   mz   T"],ld.slice(na+nqr,na+nqr+nqs),3),
      ...records("FT(NT,0:1)",["t    F(t)"],ld.slice(na+nqr+nqs),2),
    ]);
  }
  const [md2,...ms]=rows;
  return formatted(kind,file.name,[
      "*** EPS ***** q_0 ***** q_k ***** dq *******0*0*0*0********* g *** Ireg *****",`     ${head}`,
      "*** NP *** NL *****0*************0*0*0*0*** NG *** NZ ***********************",`     ${md2}`,
      "************  Массив MS[NS]  ************************************************",...ms,"",separator,
  ]);
}

export function encodeLegacy866(text:string):Uint8Array<ArrayBuffer> {
  const decoder=new TextDecoder("ibm866");
  const high=decoder.decode(Uint8Array.from({length:128},(_,i)=>i+128));
  return Uint8Array.from(text,char=>{
    const code=char.charCodeAt(0);
    if(code<128)return code;
    const index=high.indexOf(char);
    if(index<0)throw new Error(`Символ «${char}» отсутствует в кодировке CP866.`);
    return index+128;
  });
}
