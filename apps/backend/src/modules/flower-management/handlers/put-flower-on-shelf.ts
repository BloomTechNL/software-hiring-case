import { DoesNotExist } from '@technical/event-store';
import { CommandHandler } from '@technical/handlers';
import { Err, Ok, Result } from '@technical/result-monad';
import { FlowerId, FlowerPutOnShelf, FlowerRepository } from '../flower-domain';

export type PutFlowerOnShelfError = 'FlowerNotFound' | 'FlowerNotInStorage';

export interface PutFlowerOnShelfInput {
  flowerId: FlowerId;
}

export class PutFlowerOnShelfHandler implements CommandHandler<
  PutFlowerOnShelfInput,
  Result<void, PutFlowerOnShelfError>
> {
  constructor(private readonly repository: FlowerRepository) {}

  async handle(input: PutFlowerOnShelfInput): Promise<Result<void, PutFlowerOnShelfError>> {
    const stream = await this.repository.get(input.flowerId);
    const state = stream.currentState();

    if (state instanceof DoesNotExist) return new Err('FlowerNotFound');
    if (state.status !== 'InStorage') return new Err('FlowerNotInStorage');

    await this.repository.add(stream.addEvent(new FlowerPutOnShelf()));
    return Ok.empty();
  }
}
