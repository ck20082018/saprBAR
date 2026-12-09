function gcd(a: bigint,b: bigint): bigint {
  while (b) [a,b]=[b,a%b];
  return a<0n?-a:a;
}

export class Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;

  constructor(n: bigint,d=1n) {
    if (!d) throw new Error("Знаменатель должен быть отличен от нуля.");
    const divisor=gcd(n,d)*(d<0n?-1n:1n);
    this.numerator=n/divisor;
    this.denominator=d/divisor;
  }

  static parse(source: string): Fraction {
    const value=source.trim().replaceAll("−","-").replaceAll(",",".");
    const ratio=value.match(/^([+-]?\d{1,80})\s*\/\s*([+-]?\d{1,80})$/);
    if (ratio) return new Fraction(BigInt(ratio[1]!),BigInt(ratio[2]!));
    const decimal=value.match(/^([+-]?)(\d{0,80})(?:\.(\d{0,80}))?(?:e([+-]?\d{1,3}))?$/i);
    if (!decimal||!(decimal[2]||decimal[3])) throw new Error("Введите число или дробь вида 9/8.");
    const digits=decimal[3]??"";
    const shift=Number(decimal[4]??0)-digits.length;
    const numerator=BigInt((decimal[2]||"0")+digits)*(decimal[1]==="-"?-1n:1n);
    return shift>=0?new Fraction(numerator*10n**BigInt(shift)):new Fraction(numerator,10n**BigInt(-shift));
  }

  add(b:Fraction) {return new Fraction(this.numerator*b.denominator+b.numerator*this.denominator,this.denominator*b.denominator);}
  sub(b:Fraction) {return this.add(b.neg());}
  mul(b:Fraction) {return new Fraction(this.numerator*b.numerator,this.denominator*b.denominator);}
  div(b:Fraction) {return new Fraction(this.numerator*b.denominator,this.denominator*b.numerator);}
  neg() {return new Fraction(-this.numerator,this.denominator);}
  abs() {return this.numerator<0n?this.neg():this;}
  cmp(b:Fraction) {const d=this.numerator*b.denominator-b.numerator*this.denominator;return d<0n?-1:d>0n?1:0;}
  get zero() {return this.numerator===0n;}
  number() {
    const numerator=this.numerator.toString(), denominator=this.denominator.toString();
    const direct=Number(this.numerator)/Number(this.denominator);
    if (Number.isFinite(direct)&&direct!==0) return direct;
    const parts=(s:string)=>{const digits=s.replace("-","");return {mantissa:Number(digits.slice(0,15))*(s.startsWith("-")?-1:1),exponent:Math.max(0,digits.length-15)};};
    const a=parts(numerator),b=parts(denominator);
    return a.mantissa/b.mantissa*10**(a.exponent-b.exponent);
  }
  toString() {return this.denominator===1n?String(this.numerator):`${this.numerator}/${this.denominator}`;}
}

export const zero=new Fraction(0n), one=new Fraction(1n), two=new Fraction(2n);
export const fractionLabel=(value:Fraction)=>value.toString().replace("-","−");
