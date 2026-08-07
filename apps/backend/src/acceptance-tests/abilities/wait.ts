import { Ability } from '@serenity-js/core';
import { AppScope } from '@technical/composition';
import { Temporal } from 'temporal-polyfill';
import { Environment } from '../../environment';
import { clockStore } from '../../middleware/composition-root/clock';
import axios from 'axios';
import { getAcceptanceTestTargetEnvironment } from '../get-acceptance-test-target-environment';
import { getBackendUrl } from '../urls';

export class Wait extends Ability {
  constructor() {
    super();
  }

  async changeTime(organisatieId: number, newDate: Temporal.Instant): Promise<void> {
    if (getAcceptanceTestTargetEnvironment() === Environment.IN_MEMORY) {
      await clockStore(AppScope.instance)
        .getOrCreateClockForOrganisatie(organisatieId)
        .changeTime(newDate);
    } else {
      await axios.post(`${getBackendUrl()}/fake/clock/setCurrent/${organisatieId}`, {
        milliseconds: newDate.epochMilliseconds.toString(),
      });
    }
  }

  async getCurrentInstant(organisatieId: number): Promise<Temporal.Instant> {
    if (getAcceptanceTestTargetEnvironment() === Environment.IN_MEMORY) {
      return await clockStore(AppScope.instance)
        .getOrCreateClockForOrganisatie(organisatieId)
        .now();
    }
    const res = await fetch(`${getBackendUrl()}/fake/clock/current/${organisatieId}`);
    const data = await res.json();
    return Temporal.Instant.from(data as string | Temporal.Instant);
  }
}
