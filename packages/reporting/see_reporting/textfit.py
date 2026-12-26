"""Estimation prudente de la place d'un texte, sans moteur de rendu.

Les largeurs majorent celles d'Arial : un texte jugé trop court ici tient dans
PowerPoint comme dans LibreOffice.
"""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass

LINE_HEIGHT = 1.22


@dataclass(frozen=True)
class Fitted:
    paragraphs: list[str]
    size: int
    cut: bool


def text_width(text: str, size: float) -> float:
    return sum(_char(char) for char in text) * size


def _char(char: str) -> float:
    if unicodedata.east_asian_width(char) in "WF":
        return 1.05
    if unicodedata.combining(char):
        return 0.0
    if char in "iljtf.,;:'|!()[] ’":
        return 0.36
    if char in "MW@mw%":
        return 0.92
    return 0.74 if char.isupper() else 0.56


def wrap(paragraph: str, width: float, size: float) -> list[str]:
    lines, line = [], ""
    for word in paragraph.split():
        while text_width(word, size) > width:
            room = width - text_width(f"{line} " if line else "", size)
            head = _head(word, room, size)
            if head:
                lines.append(f"{line} {head}".strip())
                word, line = word[len(head):], ""
            elif line:
                lines.append(line)
                line = ""
            else:
                head = word[0]
                lines.append(head)
                word = word[1:]
        candidate = f"{line} {word}".strip()
        if line and text_width(candidate, size) > width:
            lines.append(line)
            candidate = word
        line = candidate
    return [*lines, line] if line else lines


def _head(word: str, room: float, size: float) -> str:
    used, count = 0.0, 0
    for char in word:
        used += _char(char) * size
        if used > room:
            break
        count += 1
    return word[:count]


def fit(text: str, width: float, height: float, sizes: tuple[int, ...]) -> Fitted:
    """Plus grande taille où tout tient, sinon texte coupé à la plus petite."""

    paragraphs = [" ".join(part.split()) for part in text.splitlines() if part.strip()]
    for size in sizes:
        room = max(1, int(height / (size * LINE_HEIGHT)))
        if sum(len(wrap(part, width, size)) for part in paragraphs) <= room:
            return Fitted(paragraphs, size, False)
    kept: list[str] = []
    for part in paragraphs:
        lines = wrap(part, width, size)
        if len(lines) < room:
            kept.append(part)
            room -= len(lines)
            continue
        shown = lines[:room]
        last = shown[-1]
        while last and text_width(last + "…", size) > width:
            last = last[:-1]
        kept.append(_joined(part, [*shown[:-1], last]).rstrip(" ,;:.") + "…")
        break
    return Fitted(kept, size, True)


def _joined(source: str, lines: list[str]) -> str:
    """Début de ``source`` couvert par ces lignes, avec ses espaces d'origine."""

    count = sum(len(line.replace(" ", "")) for line in lines)
    for index, char in enumerate(source):
        if count == 0:
            return source[:index]
        count -= char != " "
    return source


def shorten(text: str, width: float, size: int) -> str:
    """Une seule ligne."""

    return " ".join(fit(text.replace("\n", " "), width, 1, (size,)).paragraphs)
