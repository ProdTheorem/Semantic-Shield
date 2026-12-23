/** Tells the author what is wrong with the content files, in the console and on the page. */
export function showProblems(box: HTMLElement, problems: readonly string[]): void {
  if (problems.length === 0) return;
  for (const problem of problems) console.error(problem);
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.addEventListener('click', () => {
    // A hidden button keeps the focus until the next frame, and with it the Enter key.
    close.blur();
    box.hidden = true;
  });
  const lines = problems.map((problem) => {
    const line = document.createElement('p');
    line.textContent = problem;
    return line;
  });
  box.replaceChildren(...lines, close);
  box.hidden = false;
}
