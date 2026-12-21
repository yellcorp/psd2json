// Super rudimentary for now - only '*' is supported as a placeholder.
// Could later expand to e.g. {stem}, {path}, perhaps some way of specifying
// alternate folders, etc, but I've only got a finite hours left on this
// planet

export function parseFileTemplate(template: string): (path: string) => string {
  const parts = template.split("*");
  return (path) => parts.join(path);
}

export function isValidTemplate(template: string): boolean {
  const firstStar = template.indexOf("*");
  if (firstStar === -1) return false;
  const secondStar = template.indexOf("*", firstStar + 1);
  return secondStar === -1;
}
