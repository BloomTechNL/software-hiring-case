import { Color } from '../types/color';
import { stringParse } from './string-parse';

export const colorInput = stringParse(Color.parse, {
  InvalidColor: 'Ongeldige kleur, moet een hex kleur zijn zoals #RRGGBB of #RGB',
});
