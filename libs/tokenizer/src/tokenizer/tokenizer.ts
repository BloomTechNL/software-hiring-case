interface Tokenizer {
  tokenize(text: string): string[];
}

class Normalizer implements Tokenizer {
  tokenize(text: string): string[] {
    if (!text) return [];

    const normalised = text.normalize('NFKD').replace(/\p{Diacritic}/gu, '');

    const lower = normalised.toLowerCase();

    const cleaned = lower
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) return [];

    return cleaned.split(' ');
  }
}

export { Normalizer };
export type { Tokenizer };
