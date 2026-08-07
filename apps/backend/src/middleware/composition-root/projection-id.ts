const version = 'eb984aae768144a785da7998dab4b0b6';

export const projectionPostFix = version.slice(0, 7);

export function getProjectionId(organisatie: number, description?: string) {
  return `projection_${organisatie}_${description}_${projectionPostFix}`;
}
