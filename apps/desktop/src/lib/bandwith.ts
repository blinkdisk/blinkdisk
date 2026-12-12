import { BITS_PER_UNIT, type ZBandwithType } from "@blinkdisk/schemas/vault";

export function fromBits(bits: number): ZBandwithType {
  const unit =
    bits >= BITS_PER_UNIT.Gbps
      ? "Gbps"
      : bits >= BITS_PER_UNIT.Mbps
        ? "Mbps"
        : bits >= BITS_PER_UNIT.Kbps
          ? "Kbps"
          : "bps";

  return {
    value: bits === undefined ? undefined : bits / BITS_PER_UNIT[unit],
    unit,
  };
}

export function toBits(size: ZBandwithType): number | undefined {
  if (size.value === undefined) return undefined;
  if (size.unit === "bps") return size.value;
  const bits = size.value * BITS_PER_UNIT[size.unit];
  const rounded = Math.round(bits);
  // Decimal rates like 1.001 Mbps can land one floating-point step below
  // an integer. Preserve genuine fractional bits.
  return Math.abs(bits - rounded) <= Number.EPSILON * Math.abs(bits)
    ? rounded
    : bits;
}
