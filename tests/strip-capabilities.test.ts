import { expect, it } from 'vitest';
import { STRIP_CAPABILITIES, requestStripRgb } from '../src/shared/stripCapabilities';
it('keeps edge presets distinct from the indicator capabilities', () => {
 expect(STRIP_CAPABILITIES.edge.presetModes).toEqual([32,33,34,35,36]);
 expect(STRIP_CAPABILITIES.indicator.presetModes).toEqual([]);
});
it('refuses unknown RGB commands for either strip', async () => {
 await expect(requestStripRgb('edge', [1,2,3])).rejects.toThrow('NOT_SUPPORTED');
 await expect(requestStripRgb('indicator', [1,2,3])).rejects.toThrow('NOT_SUPPORTED');
});
