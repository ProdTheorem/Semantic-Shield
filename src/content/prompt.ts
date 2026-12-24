import page from '../../docs/prompts/new-topic.md?raw';

const SUBJECT = '[SUBJECT]';

/** The prompt that makes a topic, as docs/prompts/new-topic.md has it, about this subject. */
export function promptFor(subject: string): string {
  const prompt = /^```text\n(.*?)^```$/ms.exec(page)?.[1];
  if (!prompt?.includes(SUBJECT)) throw new Error('docs/prompts/new-topic.md has no prompt with [SUBJECT] in it');
  // A function, because "$&" in a subject would mean something in a replacement text.
  return prompt.replace(SUBJECT, () => subject);
}

/** What to send back to Claude when a topic does not load. */
export function askForFix(problem: string): string {
  return [
    'The topic file you made for Semantic-Shield does not load. This is what the app says:',
    '',
    problem,
    '',
    'Card numbers are positions, counted from 0: "Card 0.1" is the second card inside the top card.',
    'Fix this, check the rest of the file for the same mistake, and give me the whole JSON again in one code block.',
  ].join('\n');
}
