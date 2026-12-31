// The render window and the interactive engineering note use the same thresholds.
export const windowPadding = (span: number) => Math.ceil(span / 4);
export const beyondMargin = (movement: number, padding: number) =>
  Math.abs(movement) > padding * 0.8;
