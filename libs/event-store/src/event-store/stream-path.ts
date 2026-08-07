class StreamPath {
  private static readonly SEPARATOR = '/';
  private static readonly PART_REGEX = /^[a-z0-9-_]+$/i;

  private readonly parts: string[];

  constructor(parts: string[]) {
    this.parts = parts.map((part, index) => {
      if (!StreamPath.PART_REGEX.test(part)) {
        throw new Error(
          `Invalid part '${part}' at index ${index}. Parts can only contain letters, numerals, and dashes.`,
        );
      }
      return part.toLowerCase(); // normalize to lowercase for case insensitivity
    });
  }

  add(path: StreamPath): StreamPath {
    return new StreamPath([...this.parts, ...path.getParts()]);
  }

  static fromString(id: string): StreamPath {
    if (id.length === 0) {
      return new StreamPath([]);
    }
    const parts = id.split(StreamPath.SEPARATOR);
    return new StreamPath(parts);
  }

  toString(): string {
    return this.parts.join(StreamPath.SEPARATOR);
  }

  equals(other: StreamPath): boolean {
    if (this.parts.length !== other.parts.length) return false;
    return this.parts.every((part, i) => part === other.parts[i]);
  }

  getParts(): string[] {
    return [...this.parts]; // return a copy to avoid mutation
  }

  isPartOf(other: StreamPath): boolean {
    return other.parts.every((part, i) => part === this.parts[i]);
  }
}

export { StreamPath };
