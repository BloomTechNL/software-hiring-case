import { AnswersQuestions, Interaction, Question, UsesAbilities } from '@serenity-js/core';
import { NotAllowedBySystem } from '../abilities/useApi';

export { NotAllowedBySystem };

export function isAbleTo(interaction: Interaction) {
  return Question.about(
    `is able to "${interaction.toString()}"`,
    async (actor: UsesAbilities & AnswersQuestions) => {
      try {
        await interaction.performAs(actor);
        return true;
      } catch (error) {
        if (error instanceof NotAllowedBySystem) return false;
        throw error;
      }
    }
  );
}
