export type Problem = { screen: string; kind: string; text: string };

const FILLER = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor ";

/** Ajoute 40 % de texte, en mots, sans toucher aux variables `{nom}`. */
export function lengthen(text: string): string {
  const extra = Math.ceil(text.replace(/\{\w+\}/g, "").length * 0.4);
  return `${text} ${FILLER.repeat(Math.ceil(extra / FILLER.length)).slice(0, extra).trim()}`;
}

function ownText(element: Element): string {
  return [...element.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent ?? "")
    .join("")
    .trim();
}

/** Panneau défilant le plus proche : un texte ne doit pas s'y cacher sur le côté. */
function scroller(element: Element): Element | null {
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowX)) return parent;
  }
  return null;
}

export function findProblems(screen: string): Problem[] {
  const problems: Problem[] = [];
  const width = document.documentElement.clientWidth;
  for (const element of document.querySelectorAll("body *")) {
    const text = ownText(element);
    const box = element.getBoundingClientRect();
    if (!text || box.width === 0 || element.closest("title, option, script")) continue;
    const report = (kind: string) =>
      problems.push({ screen, kind, text: `${element.tagName.toLowerCase()} « ${text.slice(0, 60)} »` });
    if (element instanceof SVGElement) {
      const svg = element.closest("svg")?.getBoundingClientRect();
      if (svg && (box.left < svg.left - 1 || box.right > svg.right + 1)) report("sort du graphique");
      continue;
    }
    const panel = scroller(element);
    if (!panel && (box.left < -1 || box.right > width + 1)) report("sort de la fenêtre");
    if (panel && !element.closest("table, pre") && box.right > panel.getBoundingClientRect().right + 1) {
      report("sort de son panneau");
    }
    const style = getComputedStyle(element);
    if (element.scrollWidth > element.clientWidth + 1 && style.display !== "inline" && !/auto|scroll/.test(style.overflowX)) {
      report("déborde de son cadre");
    }
  }
  return problems;
}
