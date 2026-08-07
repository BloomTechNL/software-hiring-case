import { Err, Ok, Result } from '@technical/result-monad';

type ParseError = 'IsLeeg' | 'TeLang';

export class Naam {
  private constructor(public readonly value: string) {}

  public toString(): string {
    return this.value;
  }

  public equals(other: Naam): boolean {
    return this.value === other.value;
  }

  public static parse(value: string): Result<Naam, ParseError> {
    const normalized = value.trim().normalize('NFC');

    if (normalized.length === 0) {
      return new Err('IsLeeg');
    }

    if (normalized.length > 100) {
      return new Err('TeLang');
    }

    return new Ok(new Naam(normalized));
  }
}

export function parseNaam(volledigeNaam: string): {
  voornaam: string;
  initialen: string;
  tussenvoegsel: string;
  achternaam: string;
} {
  const trimmed = volledigeNaam.trim();
  const firstSpaceIndex = trimmed.indexOf(' ');

  if (firstSpaceIndex === -1) {
    return { voornaam: '', initialen: '', tussenvoegsel: '', achternaam: trimmed };
  }

  const voornaam = trimmed.substring(0, firstSpaceIndex);
  const achternaam = trimmed.substring(firstSpaceIndex + 1);

  return { voornaam, initialen: '', tussenvoegsel: '', achternaam };
}
