import { CommandHandler } from '@technical/handlers';
import { Ok, Result } from '@technical/result-monad';
import { TableProjectionReader } from '@technical/event-store';
import { FlowerRecord } from '../flower-projection';

export type GetFlowersInput = void;

export type GetFlowersOutput = {
  flowers: FlowerRecord[];
};

export class GetFlowersHandler implements CommandHandler<
  GetFlowersInput,
  Result<GetFlowersOutput, Error>
> {
  constructor(private readonly projection: TableProjectionReader<FlowerRecord>) {}

  async handle(): Promise<Result<GetFlowersOutput, Error>> {
    const flowers = await this.projection.query({});
    return new Ok({ flowers });
  }
}
