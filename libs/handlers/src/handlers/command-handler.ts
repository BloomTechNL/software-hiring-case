interface CommandHandler<X, Y> {
  handle(command: X): Promise<Y>;
}

export type { CommandHandler };
