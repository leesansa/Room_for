export const LENGTH_EPSILON = 1e-4;

export const nearlyEqual = (a: number, b: number): boolean => Math.abs(a - b) <= LENGTH_EPSILON;
