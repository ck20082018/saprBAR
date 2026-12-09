const numberFormat = new Intl.NumberFormat("ru", { maximumSignificantDigits: 7 });
const scientificFormat = new Intl.NumberFormat("ru", { notation: "scientific", maximumSignificantDigits: 7 });

export function reportNumber(value: number) {
  const magnitude = Math.abs(value);
  if (magnitude === 0 || (magnitude >= 0.0001 && magnitude < 1e7)) {
    return numberFormat.format(value || 0).replace("-", "−");
  }
  const [mantissa, exponent] = scientificFormat.format(value).split("E");
  const power = exponent!.replace(/[0-9-]/g, digit => digit === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(digit)]!);
  return mantissa!.replace("-", "−") + "·10" + power;
}
