import { UUID } from '../types/uuid';
import { stringParse } from './string-parse';

export const uuidInput = stringParse(UUID.parse, { InvalidUUID: 'Geen geldig UUID' });
