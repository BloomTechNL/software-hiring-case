import { Color, UUID } from '@technical/types';
import { FlowerAdded, FlowerName, FlowerRepository } from '../flower-domain';
import { CommandHandler } from '@technical/handlers';
import { Err, Ok, Result } from '@technical/result-monad';
import { DoesNotExist } from '@technical/event-store';

export type CreateFlowerError = 'FlowerAlreadyExists';

export interface CreateNewFlowerInput {
  name: FlowerName;
  color: Color;
}

export class CreateNewFlowerHandler implements CommandHandler<
  CreateNewFlowerInput,
  Result<void, CreateFlowerError>
> {
  constructor(private readonly repository: FlowerRepository) {}

  async handle(request: CreateNewFlowerInput): Promise<Result<void, CreateFlowerError>> {
    const flowerId = UUID.generate();
    let eventStream = await this.repository.get(flowerId);
    const currentState = eventStream.currentState();

    if (currentState instanceof DoesNotExist) {
      eventStream = eventStream.addEvent(
        new FlowerAdded({
          name: request.name,
          color: request.color.toString(),
        })
      );
      await this.repository.add(eventStream);
      return Ok.empty();
    } else {
      return new Err('FlowerAlreadyExists');
    }
  }
}
