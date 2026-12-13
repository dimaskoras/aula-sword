/** Hardware capabilities established from the reviewed S75Pro protocol. */
export const STRIP_CAPABILITIES = {
  edge: { customRgb: false, presetModes: [0x20, 0x21, 0x22, 0x23, 0x24] },
  indicator: { customRgb: false, presetModes: [] },
} as const;
export async function requestStripRgb(area: keyof typeof STRIP_CAPABILITIES, _color: [number, number, number]): Promise<void> {
  throw new Error(`NOT_SUPPORTED: custom RGB for ${area} is not documented; no device command sent`);
}
